import type { DecodedFrame } from "./types";

const MAX_SPEED_KMH = 350;
const MAX_RPM = 15_000;
const MAX_DT_SEC = 2;
const MIN_SPEED_KMH = 0;

export interface CleanResult {
  frames: DecodedFrame[];
  rejected: number;
  reasons: Record<string, number>;
}

function reject(reasons: Record<string, number>, reason: string) {
  reasons[reason] = (reasons[reason] ?? 0) + 1;
}

export function cleanFrames(frames: DecodedFrame[]): CleanResult {
  const reasons: Record<string, number> = {};
  const kept: DecodedFrame[] = [];

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (f.spd > MAX_SPEED_KMH || f.rpm > MAX_RPM) {
      reject(reasons, "implausible_physics");
      continue;
    }
    if (f.spd < MIN_SPEED_KMH) {
      reject(reasons, "stationary");
      continue;
    }
    if (i > 0) {
      const dt = f.ts - frames[i - 1].ts;
      if (dt <= 0 || dt > MAX_DT_SEC) {
        reject(reasons, "timestamp_gap");
        continue;
      }
    }
    if (f.thr < 0 || f.thr > 1.05 || f.brk < -0.01 || f.brk > 1.05) {
      reject(reasons, "invalid_inputs");
      continue;
    }
    kept.push(f);
  }

  return { frames: kept, rejected: frames.length - kept.length, reasons };
}
