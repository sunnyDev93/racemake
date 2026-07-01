import { Hono } from "hono";
import { analyzeStint } from "./analysis";
import type { RawFrame, StintPayload } from "./types";

const app = new Hono();

let stint: StintPayload | null = null;
let analysis = null as ReturnType<typeof analyzeStint> | null;

function extractFrames(body: unknown): RawFrame[] {
  if (Array.isArray(body)) return body as RawFrame[];
  if (body && typeof body === "object" && Array.isArray((body as StintPayload).frames)) {
    return (body as StintPayload).frames;
  }
  throw new Error("Expected a telemetry array or { frames: [...] }");
}

app.get("/", (c) =>
  c.json({
    service: "racemake-stint-analyzer",
    endpoints: ["POST /ingest", "GET /laps", "GET /corners", "GET /analysis", "GET /report"],
  }),
);

app.post("/ingest", async (c) => {
  const body = await c.req.json();
  const frames = extractFrames(body);
  stint = Array.isArray(body) ? { frames } : (body as StintPayload);
  analysis = analyzeStint(frames);
  return c.json({
    frames: frames.length,
    realLaps: analysis.realLapCount,
    bestLap: analysis.bestLap,
    worstLap: analysis.worstLap,
  });
});

app.get("/laps", (c) => {
  if (!analysis) return c.json({ error: "No stint ingested. POST /ingest first." }, 400);
  return c.json({
    realLapCount: analysis.realLapCount,
    laps: analysis.laps,
  });
});

app.get("/corners", (c) => {
  if (!analysis) return c.json({ error: "No stint ingested. POST /ingest first." }, 400);
  return c.json({ corners: analysis.corners });
});

app.get("/analysis", (c) => {
  if (!analysis) return c.json({ error: "No stint ingested. POST /ingest first." }, 400);
  return c.json({
    encodingNotes: analysis.encodingNotes,
    bestLap: analysis.bestLap,
    worstLap: analysis.worstLap,
    lapDeltaSec: analysis.lapDeltaSec,
    primaryLoss: analysis.primaryLoss,
    cornerDeltas: analysis.cornerDeltas,
    radioCall: analysis.radioCall,
  });
});

app.get("/report", (c) => {
  if (!analysis) return c.json({ error: "No stint ingested. POST /ingest first." }, 400);
  return c.json(analysis);
});

const port = Number(process.env.PORT ?? 3000);
console.log(`Racemake stint analyzer listening on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
