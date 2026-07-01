import type { DecodedFrame } from "./types";

/** GT/prototype dry — nothing here should exceed ~350 km/h or 15k RPM. */
const MAX_SPEED_KMH = 350;
const MAX_RPM = 15_000;
/** Recorder streams at ~15–20 Hz; gaps > 2 s are dropped frames or reconnects. */
const MAX_DT_SEC = 2;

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
    const frame = frames[i]!;
    const prev = i > 0 ? frames[i - 1]! : null;

    if (frame.spd > MAX_SPEED_KMH || frame.rpm > MAX_RPM) {
      reject(reasons, "implausible_physics");
      continue;
    }
    if (frame.spd <= 0) {
      reject(reasons, "stationary");
      continue;
    }
    if (prev) {
      const dt = frame.ts - prev.ts;
      if (dt <= 0 || dt > MAX_DT_SEC) {
        reject(reasons, "timestamp_gap");
        continue;
      }
    }
    if (frame.thr < 0 || frame.thr > 1.05 || frame.brk < -0.01 || frame.brk > 1.05) {
      reject(reasons, "invalid_pedals");
      continue;
    }

    kept.push(frame);
  }

  return { frames: kept, rejected: frames.length - kept.length, reasons };
}
