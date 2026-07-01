import type { DecodedFrame, RawFrame, RawTyres } from "./types";

/**
 * Wire-format quirks from recorder.rs — must decode before any math.
 *
 * - ts: milliseconds since stint start (looks like small integers, not seconds)
 * - tyres: deci-degrees Celsius (579 → 57.9 °C)
 * - str: steering angle in degrees (early samples look normalised but span ±120°)
 */
export const ENCODING_FINDINGS = [
  "ts is milliseconds since stint start, not seconds — divide by 1000 before lap-time math.",
  "tyres are stored as deci-degrees Celsius (0.1 °C units); 579 on the wire is 57.9 °C, not 579 °C.",
  "str is steering wheel angle in degrees from the sim, not a normalised −1..1 input.",
];

function decodeTyres(raw: RawTyres): RawTyres {
  return {
    fl: raw.fl / 10,
    fr: raw.fr / 10,
    rl: raw.rl / 10,
    rr: raw.rr / 10,
  };
}

export function decodeFrame(raw: RawFrame): DecodedFrame {
  return {
    ts: raw.ts / 1000,
    lap: raw.lap,
    pos: raw.pos,
    spd: raw.spd,
    thr: raw.thr,
    brk: raw.brk,
    strDeg: raw.str,
    gear: raw.gear,
    rpm: raw.rpm,
    tyresC: decodeTyres(raw.tyres),
  };
}

export function decodeFrames(frames: RawFrame[]): DecodedFrame[] {
  return frames.map(decodeFrame);
}
