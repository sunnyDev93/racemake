import type { DecodedFrame, LapRead, PedalUsage, TyreSummary } from "./types";

/** ~73 s full lap at this track; reject pit crawls and timing glitches. */
const MIN_LAP_TIME_SEC = 45;
const MAX_LAP_TIME_SEC = 180;
/** Must nearly complete a full circuit in normalised distance. */
const MIN_LAP_COVERAGE = 0.97;
const PIT_SPEED_KMH = 140;
const FULL_THROTTLE = 0.95;
const BRAKING = 0.05;
const COAST_THROTTLE = 0.1;

export const LAP_CLASSIFICATION_RULES = [
  "Reject individual frames with implausible physics (speed > 350 km/h, RPM > 15 000) or timestamp gaps > 2 s.",
  "Lap 0 is an out-lap: recording started mid-circuit (pos ≈ 0.4), so it is not a timed racing lap.",
  "Final lap is incomplete (ends ~pos 0.42) — exclude from lap count.",
  "A real lap must start near the line (pos < 0.05), finish past the line (pos > 0.95), and cover ≥ 97 % of track distance.",
  "Lap time must fall in 45–180 s and peak speed must exceed 140 km/h (pit-lane filter).",
];

export function groupByLap(frames: DecodedFrame[]): Map<number, DecodedFrame[]> {
  const map = new Map<number, DecodedFrame[]>();
  for (const frame of frames) {
    const list = map.get(frame.lap) ?? [];
    list.push(frame);
    map.set(frame.lap, list);
  }
  return map;
}

function trackCoverage(frames: DecodedFrame[]): number {
  let prevPos = frames[0]!.pos;
  let distance = 0;
  for (let i = 1; i < frames.length; i++) {
    let delta = frames[i]!.pos - prevPos;
    if (delta < -0.5) delta += 1;
    if (delta > 0.5) delta -= 1;
    distance += delta;
    prevPos = frames[i]!.pos;
  }
  return distance;
}

function summariseTyres(frames: DecodedFrame[]): TyreSummary {
  const corners = ["fl", "fr", "rl", "rr"] as const;
  const perCorner = Object.fromEntries(
    corners.map((corner) => {
      const values = frames.map((f) => f.tyresC[corner]);
      return [
        corner,
        {
          avgC: values.reduce((a, b) => a + b, 0) / values.length,
          minC: Math.min(...values),
          maxC: Math.max(...values),
        },
      ];
    }),
  ) as TyreSummary;

  const frontAvgC = (perCorner.fl.avgC + perCorner.fr.avgC) / 2;
  const rearAvgC = (perCorner.rl.avgC + perCorner.rr.avgC) / 2;

  return { ...perCorner, frontAvgC, rearAvgC };
}

function summarisePedals(frames: DecodedFrame[]): PedalUsage {
  const throttles = frames.map((f) => f.thr);
  const brakes = frames.map((f) => f.brk);

  let fullThrottleFrames = 0;
  let brakingFrames = 0;
  let coastingFrames = 0;

  for (const frame of frames) {
    if (frame.thr >= FULL_THROTTLE) fullThrottleFrames++;
    if (frame.brk >= BRAKING) brakingFrames++;
    if (frame.thr < COAST_THROTTLE && frame.brk < BRAKING) coastingFrames++;
  }

  const n = frames.length;

  return {
    avgThrottle: throttles.reduce((a, b) => a + b, 0) / n,
    maxThrottle: Math.max(...throttles),
    avgBrake: brakes.reduce((a, b) => a + b, 0) / n,
    maxBrake: Math.max(...brakes),
    fullThrottleFraction: fullThrottleFrames / n,
    brakingFraction: brakingFrames / n,
    coastingFraction: coastingFrames / n,
  };
}

function classifyLap(frames: DecodedFrame[]): { valid: boolean; reason?: string } {
  if (frames.length < 200) return { valid: false, reason: "too_few_frames" };

  const coverage = trackCoverage(frames);
  const startPos = frames[0]!.pos;
  const endPos = frames[frames.length - 1]!.pos;
  const lapTimeSec = frames[frames.length - 1]!.ts - frames[0]!.ts;
  const maxSpeedKmh = Math.max(...frames.map((f) => f.spd));

  if (startPos > 0.05) return { valid: false, reason: "mid_lap_start" };
  if (coverage < MIN_LAP_COVERAGE || endPos < 0.95) {
    return { valid: false, reason: "incomplete_lap" };
  }
  if (lapTimeSec < MIN_LAP_TIME_SEC || lapTimeSec > MAX_LAP_TIME_SEC) {
    return { valid: false, reason: "implausible_lap_time" };
  }
  if (maxSpeedKmh < PIT_SPEED_KMH) return { valid: false, reason: "pit_lane_speed" };

  return { valid: true };
}

export function readLap(lap: number, frames: DecodedFrame[]): LapRead {
  const sorted = [...frames].sort((a, b) => a.ts - b.ts);
  const classification = classifyLap(sorted);
  const speeds = sorted.map((f) => f.spd);

  return {
    lap,
    lapTimeSec: sorted[sorted.length - 1]!.ts - sorted[0]!.ts,
    frameCount: sorted.length,
    valid: classification.valid,
    excludeReason: classification.reason,
    avgSpeedKmh: speeds.reduce((a, b) => a + b, 0) / speeds.length,
    maxSpeedKmh: Math.max(...speeds),
    tyres: summariseTyres(sorted),
    pedals: summarisePedals(sorted),
  };
}

export function analyseLaps(frames: DecodedFrame[]): LapRead[] {
  const byLap = groupByLap(frames);
  return [...byLap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([lap, lapFrames]) => readLap(lap, lapFrames));
}

export function realLapCount(laps: LapRead[]): number {
  return laps.filter((lap) => lap.valid).length;
}
