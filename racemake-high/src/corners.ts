import type { Corner, DecodedFrame } from "./types";
import { interpAtS, resampleProfile, unwrapDistance, type DistancePoint } from "./distance";

const GRID = 1000;
const STEER_PEAK_DEG = 12;
const MERGE_GAP = 0.025;
const BRAKE_CORNER_THRESHOLD = 0.35;

interface CornerSeed {
  start: number;
  end: number;
  peakSteeringDeg: number;
  envelopeMinSpeedKmh: number;
}

function envelopeAcrossLaps(profiles: DistancePoint[]): Array<{ pos: number; maxStr: number; minSpd: number; maxBrk: number }> {
  const len = profiles[0][profiles[0].length - 1].s;
  const bins: Array<{ pos: number; maxStr: number; minSpd: number; maxBrk: number }> = [];

  for (let i = 0; i < GRID; i++) {
    const s = (i / (GRID - 1)) * len;
    let maxStr = 0;
    let minSpd = Number.POSITIVE_INFINITY;
    let maxBrk = 0;
    for (const profile of profiles) {
      const pt = interpAtS(profile, s);
      maxStr = Math.max(maxStr, Math.abs(pt.strDeg));
      minSpd = Math.min(minSpd, pt.spd);
      maxBrk = Math.max(maxBrk, pt.brk);
    }
    bins.push({ pos: s / len, maxStr, minSpd, maxBrk });
  }
  return bins;
}

function smooth(values: number[], radius = 4): number[] {
  return values.map((_, i) => {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j++) {
      sum += values[j];
      count++;
    }
    return sum / count;
  });
}

function findPeaks(values: number[], positions: number[], threshold: number): CornerSeed[] {
  const peaks: CornerSeed[] = [];
  for (let i = 3; i < values.length - 3; i++) {
    if (values[i] <= threshold) continue;
    if (values[i] >= values[i - 1] && values[i] >= values[i + 1] && values[i] >= values[i - 2] && values[i] >= values[i + 2]) {
      peaks.push({
        start: positions[i],
        end: positions[i],
        peakSteeringDeg: values[i],
        envelopeMinSpeedKmh: 0,
      });
    }
  }
  return peaks;
}

function mergeSeeds(seeds: CornerSeed[], envelope: Array<{ pos: number; minSpd: number }>): CornerSeed[] {
  const merged: CornerSeed[] = [];
  for (const seed of seeds) {
    const last = merged[merged.length - 1];
    if (last && seed.start - last.end < MERGE_GAP) {
      last.end = seed.end;
      last.peakSteeringDeg = Math.max(last.peakSteeringDeg, seed.peakSteeringDeg);
    } else {
      merged.push({ ...seed });
    }
  }

  for (const corner of merged) {
    const mid = (corner.start + corner.end) / 2;
    const nearest = envelope.reduce((best, e) => (Math.abs(e.pos - mid) < Math.abs(best.pos - mid) ? e : best));
    corner.envelopeMinSpeedKmh = nearest.minSpd;
    corner.start = Math.max(0, corner.start - 0.015);
    corner.end = Math.min(0.999, corner.end + 0.02);
  }

  return merged;
}

function splitPhases(reference: DistancePoint[], corner: CornerSeed): Pick<Corner, "apex" | "entry" | "apexPhase" | "exit"> {
  const len = reference[reference.length - 1].s;
  const startS = corner.start * len;
  const endS = corner.end * len;
  const segment = reference.filter((p) => p.s >= startS && p.s <= endS);
  const apexPt = segment.reduce((min, p) => (p.spd < min.spd ? p : min), segment[0] ?? reference[0]);
  const apex = apexPt.s / len;

  const width = corner.end - corner.start;
  const entryEnd = Math.min(apex, corner.start + width * 0.45);
  const exitStart = Math.max(apex, corner.end - width * 0.45);

  return {
    apex,
    entry: { start: corner.start, end: entryEnd },
    apexPhase: { start: entryEnd, end: exitStart },
    exit: { start: exitStart, end: corner.end },
  };
}

export function detectCorners(lapSets: DecodedFrame[][]): Corner[] {
  const profiles = lapSets.map((frames) => resampleProfile(unwrapDistance(frames), GRID));
  const envelope = envelopeAcrossLaps(profiles);
  const steerSeries = smooth(envelope.map((e) => e.maxStr));
  const positions = envelope.map((e) => e.pos);

  const seeds = mergeSeeds(
    findPeaks(steerSeries, positions, STEER_PEAK_DEG),
    envelope,
  );

  const reference = profiles.reduce((best, profile) => {
    const bestTime = best[best.length - 1].lapT;
    const time = profile[profile.length - 1].lapT;
    return time < bestTime ? profile : best;
  });

  return seeds.map((seed, idx) => {
    const phases = splitPhases(reference, seed);
    const refSlice = reference.filter((p) => p.s / reference[reference.length - 1].s >= seed.start && p.s / reference[reference.length - 1].s <= seed.end);
    const maxBrk = refSlice.reduce((m, p) => Math.max(m, p.brk), 0);

    return {
      id: idx + 1,
      name: `T${idx + 1}`,
      start: seed.start,
      end: seed.end,
      peakSteeringDeg: seed.peakSteeringDeg,
      envelopeMinSpeedKmh: seed.envelopeMinSpeedKmh,
      isBrakingCorner: maxBrk >= BRAKE_CORNER_THRESHOLD,
      ...phases,
    };
  });
}

export function cornerAt(pos: number, corners: Corner[]): Corner | undefined {
  return corners.find((c) => pos >= c.start - 0.01 && pos <= c.end + 0.01);
}
