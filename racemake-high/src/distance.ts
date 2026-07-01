import type { DecodedFrame } from "./types";

export interface DistancePoint extends DecodedFrame {
  s: number;
  lapT: number;
}

export function unwrapDistance(frames: DecodedFrame[]): DistancePoint[] {
  if (frames.length === 0) return [];
  const t0 = frames[0].ts;
  let prevPos = frames[0].pos;
  let s = 0;
  return frames.map((f) => {
    let dp = f.pos - prevPos;
    if (dp < -0.5) dp += 1;
    if (dp > 0.5) dp -= 1;
    s += dp;
    prevPos = f.pos;
    return { ...f, s, lapT: f.ts - t0 };
  });
}

export function interpAtS(profile: DistancePoint[], targetS: number): DistancePoint {
  if (profile.length === 0) throw new Error("empty profile");
  if (targetS <= profile[0].s) return profile[0];
  const last = profile[profile.length - 1];
  if (targetS >= last.s) return last;

  let lo = 0;
  let hi = profile.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (profile[mid].s <= targetS) lo = mid;
    else hi = mid;
  }

  const a = profile[lo];
  const b = profile[hi];
  const span = b.s - a.s || 1;
  const t = (targetS - a.s) / span;
  const lerp = (x: number, y: number) => x + (y - x) * t;

  return {
    ...a,
    s: targetS,
    lapT: lerp(a.lapT, b.lapT),
    ts: lerp(a.ts, b.ts),
    spd: lerp(a.spd, b.spd),
    thr: lerp(a.thr, b.thr),
    brk: lerp(a.brk, b.brk),
    strDeg: lerp(a.strDeg, b.strDeg),
    rpm: lerp(a.rpm, b.rpm),
    tyresC: {
      fl: lerp(a.tyresC.fl, b.tyresC.fl),
      fr: lerp(a.tyresC.fr, b.tyresC.fr),
      rl: lerp(a.tyresC.rl, b.tyresC.rl),
      rr: lerp(a.tyresC.rr, b.tyresC.rr),
    },
  };
}

export function resampleProfile(profile: DistancePoint[], bins = 1000): DistancePoint[] {
  const len = profile[profile.length - 1].s;
  const out: DistancePoint[] = [];
  for (let i = 0; i < bins; i++) {
    out.push(interpAtS(profile, (i / (bins - 1)) * len));
  }
  return out;
}
