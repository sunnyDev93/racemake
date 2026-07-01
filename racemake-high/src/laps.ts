import type { DecodedFrame, LapSummary } from "./types";
import { unwrapDistance } from "./distance";

const MIN_LAP_TIME_SEC = 45;
const MAX_LAP_TIME_SEC = 180;
const MIN_LAP_COVERAGE = 0.97;
const PIT_SPEED_KMH = 140;

export function groupByLap(frames: DecodedFrame[]): Map<number, DecodedFrame[]> {
  const map = new Map<number, DecodedFrame[]>();
  for (const f of frames) {
    const list = map.get(f.lap) ?? [];
    list.push(f);
    map.set(f.lap, list);
  }
  return map;
}

function isRealRacingLap(frames: DecodedFrame[]): { valid: boolean; reason?: string } {
  if (frames.length < 200) return { valid: false, reason: "too_few_frames" };

  const profile = unwrapDistance(frames);
  const coverage = profile[profile.length - 1].s;
  const startPos = frames[0].pos;
  const endPos = frames[frames.length - 1].pos;

  if (startPos > 0.05) return { valid: false, reason: "mid_lap_start" };
  if (coverage < MIN_LAP_COVERAGE) return { valid: false, reason: "incomplete_lap" };
  if (endPos < 0.95) return { valid: false, reason: "incomplete_lap" };

  const lapTime = frames[frames.length - 1].ts - frames[0].ts;
  if (lapTime < MIN_LAP_TIME_SEC || lapTime > MAX_LAP_TIME_SEC) {
    return { valid: false, reason: "implausible_lap_time" };
  }

  const maxSpd = Math.max(...frames.map((f) => f.spd));
  if (maxSpd < PIT_SPEED_KMH) return { valid: false, reason: "pit_lane_speed" };

  return { valid: true };
}

export function summariseLaps(frames: DecodedFrame[]): LapSummary[] {
  const byLap = groupByLap(frames);
  const summaries: LapSummary[] = [];

  for (const [lap, lapFrames] of [...byLap.entries()].sort((a, b) => a[0] - b[0])) {
    const sorted = [...lapFrames].sort((a, b) => a.ts - b.ts);
    const validity = isRealRacingLap(sorted);
    const lapTimeSec = sorted[sorted.length - 1].ts - sorted[0].ts;
    const speeds = sorted.map((f) => f.spd);

    summaries.push({
      lap,
      lapTimeSec,
      frameCount: sorted.length,
      valid: validity.valid,
      reason: validity.reason,
      avgSpeedKmh: speeds.reduce((a, b) => a + b, 0) / speeds.length,
      maxSpeedKmh: Math.max(...speeds),
    });
  }

  return summaries;
}

export function realLaps(frames: DecodedFrame[]): DecodedFrame[][] {
  const byLap = groupByLap(frames);
  return [...byLap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, lapFrames]) => [...lapFrames].sort((a, b) => a.ts - b.ts))
    .filter((lapFrames) => isRealRacingLap(lapFrames).valid);
}
