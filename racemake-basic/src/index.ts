import { Hono } from "hono";
import { analyseStint } from "./analysis";
import type { RawFrame, StintPayload, StintReport } from "./types";

const app = new Hono();

let report: StintReport | null = null;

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
    endpoints: ["POST /ingest", "GET /report", "GET /laps"],
  }),
);

app.post("/ingest", async (c) => {
  const body = await c.req.json();
  const frames = extractFrames(body);
  report = analyseStint(frames);
  return c.json({
    frames: frames.length,
    realLaps: report.lapClassification.realLapCount,
    keptFrames: report.cleaning.keptFrames,
  });
});

app.get("/report", (c) => {
  if (!report) return c.json({ error: "No stint ingested. POST /ingest first." }, 400);
  return c.json(report);
});

app.get("/laps", (c) => {
  if (!report) return c.json({ error: "No stint ingested. POST /ingest first." }, 400);
  return c.json({
    realLapCount: report.lapClassification.realLapCount,
    laps: report.laps,
  });
});

const port = Number(process.env.PORT ?? 3000);
console.log(`Racemake stint analyzer listening on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
