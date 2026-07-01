import { cleanFrames } from "./clean";
import { decodeFrames, ENCODING_FINDINGS } from "./decode";
import { analyseLaps, LAP_CLASSIFICATION_RULES, realLapCount } from "./laps";
import type { RawFrame, StintReport } from "./types";

function round(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function roundLapRead(lap: ReturnType<typeof analyseLaps>[number]) {
  return {
    ...lap,
    lapTimeSec: round(lap.lapTimeSec, 3),
    avgSpeedKmh: round(lap.avgSpeedKmh, 1),
    maxSpeedKmh: round(lap.maxSpeedKmh, 1),
    tyres: {
      fl: {
        avgC: round(lap.tyres.fl.avgC, 1),
        minC: round(lap.tyres.fl.minC, 1),
        maxC: round(lap.tyres.fl.maxC, 1),
      },
      fr: {
        avgC: round(lap.tyres.fr.avgC, 1),
        minC: round(lap.tyres.fr.minC, 1),
        maxC: round(lap.tyres.fr.maxC, 1),
      },
      rl: {
        avgC: round(lap.tyres.rl.avgC, 1),
        minC: round(lap.tyres.rl.minC, 1),
        maxC: round(lap.tyres.rl.maxC, 1),
      },
      rr: {
        avgC: round(lap.tyres.rr.avgC, 1),
        minC: round(lap.tyres.rr.minC, 1),
        maxC: round(lap.tyres.rr.maxC, 1),
      },
      frontAvgC: round(lap.tyres.frontAvgC, 1),
      rearAvgC: round(lap.tyres.rearAvgC, 1),
    },
    pedals: {
      avgThrottle: round(lap.pedals.avgThrottle, 3),
      maxThrottle: round(lap.pedals.maxThrottle, 3),
      avgBrake: round(lap.pedals.avgBrake, 3),
      maxBrake: round(lap.pedals.maxBrake, 3),
      fullThrottleFraction: round(lap.pedals.fullThrottleFraction, 3),
      brakingFraction: round(lap.pedals.brakingFraction, 3),
      coastingFraction: round(lap.pedals.coastingFraction, 3),
    },
  };
}

function buildObservation(laps: ReturnType<typeof roundLapRead>[]): string | undefined {
  const racing = laps.filter((lap) => lap.valid);
  if (racing.length < 2) return undefined;

  const best = [...racing].sort((a, b) => a.lapTimeSec - b.lapTimeSec)[0]!;
  const worst = [...racing].sort((a, b) => b.lapTimeSec - a.lapTimeSec)[0]!;
  const deltaMs = Math.round((worst.lapTimeSec - best.lapTimeSec) * 1000);

  if (deltaMs < 50) {
    return `Four clean laps within ${deltaMs} ms — stint looks consistent once junk frames and partial laps are removed.`;
  }

  const tyreDelta = worst.tyres.frontAvgC - best.tyres.frontAvgC;
  const brakeDelta = worst.pedals.brakingFraction - best.pedals.brakingFraction;

  const hints: string[] = [`Spread ${deltaMs} ms between lap ${best.lap} (${best.lapTimeSec}s) and lap ${worst.lap} (${worst.lapTimeSec}s).`];
  if (brakeDelta > 0.02) {
    hints.push(`Lap ${worst.lap} spent ${Math.round(worst.pedals.brakingFraction * 100)}% braking vs ${Math.round(best.pedals.brakingFraction * 100)}% on the best lap.`);
  }
  if (tyreDelta > 3) {
    hints.push(`Front tyres ${worst.tyres.frontAvgC}°C on lap ${worst.lap} vs ${best.tyres.frontAvgC}°C on lap ${best.lap}.`);
  }

  return hints.join(" ");
}

export function analyseStint(rawFrames: RawFrame[]): StintReport {
  const decoded = decodeFrames(rawFrames);
  const cleaned = cleanFrames(decoded);
  const laps = analyseLaps(cleaned.frames).map(roundLapRead);

  return {
    encodingFindings: ENCODING_FINDINGS,
    cleaning: {
      inputFrames: rawFrames.length,
      keptFrames: cleaned.frames.length,
      rejectedFrames: cleaned.rejected,
      rejectionReasons: cleaned.reasons,
    },
    lapClassification: {
      realLapCount: realLapCount(laps),
      rules: LAP_CLASSIFICATION_RULES,
    },
    laps,
    observation: buildObservation(laps),
  };
}
