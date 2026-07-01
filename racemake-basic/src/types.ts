export interface RawTyres {
  fl: number;
  fr: number;
  rl: number;
  rr: number;
}

export interface RawFrame {
  ts: number;
  lap: number;
  pos: number;
  spd: number;
  thr: number;
  brk: number;
  str: number;
  gear: number;
  rpm: number;
  tyres: RawTyres;
}

export interface StintPayload {
  schema?: string;
  recorder?: { name: string; version: string };
  session_id?: string;
  note?: string;
  frame_count?: number;
  frames: RawFrame[];
}

export interface DecodedFrame {
  ts: number;
  lap: number;
  pos: number;
  spd: number;
  thr: number;
  brk: number;
  strDeg: number;
  gear: number;
  rpm: number;
  tyresC: RawTyres;
}

export interface TyreSummary {
  fl: { avgC: number; minC: number; maxC: number };
  fr: { avgC: number; minC: number; maxC: number };
  rl: { avgC: number; minC: number; maxC: number };
  rr: { avgC: number; minC: number; maxC: number };
  frontAvgC: number;
  rearAvgC: number;
}

export interface PedalUsage {
  avgThrottle: number;
  maxThrottle: number;
  avgBrake: number;
  maxBrake: number;
  /** Fraction of lap time at wide-open throttle (thr ≥ 0.95). */
  fullThrottleFraction: number;
  /** Fraction of lap time actively braking (brk ≥ 0.05). */
  brakingFraction: number;
  /** Fraction coasting with neither pedal (thr < 0.1 and brk < 0.05). */
  coastingFraction: number;
}

export interface LapRead {
  lap: number;
  lapTimeSec: number;
  frameCount: number;
  valid: boolean;
  excludeReason?: string;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  tyres: TyreSummary;
  pedals: PedalUsage;
}

export interface StintReport {
  encodingFindings: string[];
  cleaning: {
    inputFrames: number;
    keptFrames: number;
    rejectedFrames: number;
    rejectionReasons: Record<string, number>;
  };
  lapClassification: {
    realLapCount: number;
    rules: string[];
  };
  laps: LapRead[];
  observation?: string;
}
