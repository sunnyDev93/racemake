import type { Corner, CornerDelta, DecodedFrame, StintAnalysis } from "./types";
import { ENCODING_NOTES } from "./decode";
import { cleanFrames } from "./clean";
import { decodeFrames } from "./decode";
import { detectCorners } from "./corners";
import { realLaps, summariseLaps } from "./laps";
import { interpAtS, resampleProfile, unwrapDistance } from "./distance";

const GRID = 1000;
const WINDOW = 50;

function avgFrontTyre(frames: Array<{ tyresC: { fl: number; fr: number } }>): number {
  if (frames.length === 0) return 0;
  const sum = frames.reduce((acc, f) => acc + (f.tyresC.fl + f.tyresC.fr) / 2, 0);
  return sum / frames.length;
}

function sliceByPos(profile: ReturnType<typeof resampleProfile>, start: number, end: number) {
  return profile.filter((p) => {
    const pos = p.s / profile[profile.length - 1].s;
    return pos >= start && pos <= end;
  });
}

function cornerDelta(best: DecodedFrame[], worst: DecodedFrame[], corner: Corner): CornerDelta {
  const bestP = resampleProfile(unwrapDistance(best), GRID);
  const worstP = resampleProfile(unwrapDistance(worst), GRID);
  const len = bestP[bestP.length - 1].s;

  let deltaSec = 0;
  for (let i = 1; i < GRID; i++) {
    const s0 = ((i - 1) / (GRID - 1)) * len;
    const s1 = (i / (GRID - 1)) * len;
    const pos = s1 / len;
    if (pos < corner.start || pos > corner.end) continue;
    const b0 = interpAtS(bestP, s0);
    const b1 = interpAtS(bestP, s1);
    const w0 = interpAtS(worstP, s0);
    const w1 = interpAtS(worstP, s1);
    deltaSec += w1.lapT - w0.lapT - (b1.lapT - b0.lapT);
  }

  const bestSlice = sliceByPos(bestP, corner.start, corner.end);
  const worstSlice = sliceByPos(worstP, corner.start, corner.end);

  const evidence = {
    bestMinSpeedKmh: Math.min(...bestSlice.map((p) => p.spd)),
    worstMinSpeedKmh: Math.min(...worstSlice.map((p) => p.spd)),
    bestMaxBrake: Math.max(...bestSlice.map((p) => p.brk)),
    worstMaxBrake: Math.max(...worstSlice.map((p) => p.brk)),
    bestMinThrottle: Math.min(...bestSlice.map((p) => p.thr)),
    worstMinThrottle: Math.min(...worstSlice.map((p) => p.thr)),
    worstAvgFrontTyreC: avgFrontTyre(worstSlice),
    bestAvgFrontTyreC: avgFrontTyre(bestSlice),
  };

  const confidence: CornerDelta["confidence"] =
    Math.abs(deltaSec) >= 0.08 ? "high" : Math.abs(deltaSec) >= 0.03 ? "medium" : "low";

  return { cornerId: corner.id, cornerName: corner.name, deltaSec, confidence, evidence };
}

function findPrimaryLossRegion(best: DecodedFrame[], worst: DecodedFrame[]) {
  const bestP = resampleProfile(unwrapDistance(best), GRID);
  const worstP = resampleProfile(unwrapDistance(worst), GRID);

  let bestWindow = { pos: 0, loss: 0, start: 0, end: 0 };
  for (let i = WINDOW; i < GRID - WINDOW; i++) {
    const loss = worstP[i + WINDOW].lapT - bestP[i + WINDOW].lapT - (worstP[i - WINDOW].lapT - bestP[i - WINDOW].lapT);
    if (loss > bestWindow.loss) {
      bestWindow = {
        pos: worstP[i].s / worstP[worstP.length - 1].s,
        loss,
        start: worstP[i - WINDOW].s / worstP[worstP.length - 1].s,
        end: worstP[i + WINDOW].s / worstP[worstP.length - 1].s,
      };
    }
  }
  return bestWindow;
}

function buildRadioCall(params: {
  worstLap: number;
  bestLap: number;
  lapDeltaSec: number;
  primary: CornerDelta;
  corner: Corner;
  lossRegion: { start: number; end: number; loss: number };
}): string {
  const { worstLap, bestLap, lapDeltaSec, primary, corner, lossRegion } = params;
  const e = primary.evidence;
  const deltaMs = Math.round(primary.deltaSec * 1000);
  const lapDeltaMs = Math.round(lapDeltaSec * 1000);

  const parts: string[] = [];
  parts.push(
    `Lap ${worstLap} is +${lapDeltaMs} ms to your best (lap ${bestLap}).`,
  );

  if (primary.confidence === "low") {
    parts.push(`Low confidence on ${corner.name} — loss there is only ${deltaMs} ms.`);
    return parts.join(" ");
  }

  parts.push(
    `${corner.name} (pos ${corner.start.toFixed(2)}–${corner.end.toFixed(2)}) cost ~${deltaMs} ms.`,
  );

  if (!corner.isBrakingCorner && e.worstMaxBrake > 0.12 && e.bestMaxBrake < 0.08) {
    const spdLoss = Math.round(e.bestMinSpeedKmh - e.worstMinSpeedKmh);
    parts.push(
      `Flat corner — you braked to ${e.worstMaxBrake.toFixed(2)} pedal (${Math.round(e.worstMaxBrake * 100)} %) where lap ${bestLap} stayed at ${e.bestMinSpeedKmh.toFixed(0)} km/h; you were ${spdLoss} km/h slower at the apex.`,
    );
  } else if (e.worstMaxBrake - e.bestMaxBrake > 0.15) {
    parts.push(
      `Heavier braking (${Math.round(e.worstMaxBrake * 100)} % vs ${Math.round(e.bestMaxBrake * 100)} %) with min speed ${e.worstMinSpeedKmh.toFixed(0)} vs ${e.bestMinSpeedKmh.toFixed(0)} km/h.`,
    );
  } else if (e.worstMinThrottle < 0.2 && e.bestMinThrottle > 0.5) {
    parts.push(
      `Throttle dropped to ${Math.round(e.worstMinThrottle * 100)} % vs ${Math.round(e.bestMinThrottle * 100)} % on the best lap — early lift before the corner.`,
    );
  } else {
    const spdLoss = Math.round(e.bestMinSpeedKmh - e.worstMinSpeedKmh);
    if (spdLoss > 5) {
      parts.push(`Min speed ${e.worstMinSpeedKmh.toFixed(0)} vs ${e.bestMinSpeedKmh.toFixed(0)} km/h through the segment.`);
    }
  }

  const tyreDelta = e.worstAvgFrontTyreC - e.bestAvgFrontTyreC;
  if (tyreDelta > 3) {
    parts.push(`Front tyres ${e.worstAvgFrontTyreC.toFixed(1)} °C vs ${e.bestAvgFrontTyreC.toFixed(1)} °C on the best lap.`);
  }

  parts.push(
    `Main loss window pos ${lossRegion.start.toFixed(2)}–${lossRegion.end.toFixed(2)} (~${Math.round(lossRegion.loss * 1000)} ms).`,
  );

  if (!corner.isBrakingCorner && e.worstMaxBrake > 0.1) {
    parts.push("Stay flat — lift only if you need balance, not because you're braking.");
  }

  return parts.join(" ");
}

export function analyzeStint(rawFrames: import("./types").RawFrame[]): StintAnalysis {
  const decoded = decodeFrames(rawFrames);
  const cleaned = cleanFrames(decoded);
  const lapSummaries = summariseLaps(cleaned.frames);
  const racingLaps = realLaps(cleaned.frames);
  const corners = detectCorners(racingLaps);

  const ranked = [...racingLaps].sort((a, b) => {
    const ta = a[a.length - 1].ts - a[0].ts;
    const tb = b[b.length - 1].ts - b[0].ts;
    return ta - tb;
  });

  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  const bestLap = best[0].lap;
  const worstLap = worst[0].lap;
  const lapDeltaSec = worst[worst.length - 1].ts - worst[0].ts - (best[best.length - 1].ts - best[0].ts);

  const cornerDeltas = corners.map((c) => cornerDelta(best, worst, c)).sort((a, b) => b.deltaSec - a.deltaSec);
  const primary = cornerDeltas[0];
  const primaryCorner = corners.find((c) => c.id === primary.cornerId)!;
  const lossRegion = findPrimaryLossRegion(best, worst);

  return {
    encodingNotes: ENCODING_NOTES,
    cleaning: {
      inputFrames: rawFrames.length,
      keptFrames: cleaned.frames.length,
      rejectedFrames: cleaned.rejected,
      rejectionReasons: cleaned.reasons,
    },
    laps: lapSummaries,
    realLapCount: racingLaps.length,
    corners,
    bestLap,
    worstLap,
    lapDeltaSec,
    primaryLoss: primary,
    cornerDeltas,
    radioCall: buildRadioCall({
      worstLap,
      bestLap,
      lapDeltaSec,
      primary,
      corner: primaryCorner,
      lossRegion,
    }),
  };
}
