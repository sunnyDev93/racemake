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
  ts: number; // seconds since stint start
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

export interface LapSummary {
  lap: number;
  lapTimeSec: number;
  frameCount: number;
  valid: boolean;
  reason?: string;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
}

export interface CornerPhase {
  start: number;
  end: number;
}

export interface Corner {
  id: number;
  name: string;
  start: number;
  end: number;
  apex: number;
  entry: CornerPhase;
  apexPhase: CornerPhase;
  exit: CornerPhase;
  peakSteeringDeg: number;
  envelopeMinSpeedKmh: number;
  isBrakingCorner: boolean;
}

export interface CornerDelta {
  cornerId: number;
  cornerName: string;
  deltaSec: number;
  confidence: "high" | "medium" | "low";
  evidence: {
    bestMinSpeedKmh: number;
    worstMinSpeedKmh: number;
    bestMaxBrake: number;
    worstMaxBrake: number;
    bestMinThrottle: number;
    worstMinThrottle: number;
    worstAvgFrontTyreC: number;
    bestAvgFrontTyreC: number;
  };
}

export interface StintAnalysis {
  encodingNotes: string[];
  cleaning: {
    inputFrames: number;
    keptFrames: number;
    rejectedFrames: number;
    rejectionReasons: Record<string, number>;
  };
  laps: LapSummary[];
  realLapCount: number;
  corners: Corner[];
  bestLap: number;
  worstLap: number;
  lapDeltaSec: number;
  primaryLoss: CornerDelta;
  cornerDeltas: CornerDelta[];
  radioCall: string;
}
