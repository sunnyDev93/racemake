# Racemake Stint Analyzer

Bun + Hono service that ingests raw Racemake telemetry and produces lap times, track-geometry corner splits, and a grounded engineer radio call.

## Recorder encoding (read this first)

From `recorder.rs` — raw numbers are **not** all in the units they appear to be:

| Field | Wire value | Actual unit |
|-------|------------|-------------|
| `ts` | `48`, `151`, … | **Milliseconds** since stint start |
| `tyres` | `579`, `551`, … | **Deci-degrees Celsius** (÷10 → 57.9 °C) |
| `str` | `-66` … `118` | **Steering degrees**, not normalised −1…1 |

## Quick start

```bash
bun install
bun run analyze                    # offline analysis of stint.telemetry.json
bun run dev                        # API on http://localhost:3000
```

Ingest the stint:

```bash
curl -X POST http://localhost:3000/ingest \
  -H "Content-Type: application/json" \
  --data-binary @stint.telemetry.json
```

Endpoints:

- `GET /laps` — cleaned lap list with times
- `GET /corners` — track-anchored corners with entry/apex/exit
- `GET /analysis` — best/worst lap, primary loss, radio call
- `GET /report` — full JSON report

## Cleaning rules

- Reject implausible physics (speed > 350 km/h, RPM > 15 000)
- Exclude lap 0 (out-lap starting mid-track) and incomplete final lap
- Require full-lap coverage (start pos < 0.05, end pos > 0.95, distance ≥ 0.97)

## Corner detection

Corners are defined from the **track**, not a single lap's braking:

1. Resample all valid laps to distance
2. Build an envelope of max \|steering\| and min speed per track position across laps
3. Peak-pick on smoothed steering envelope (catches flat corners too)
4. Split entry / apex / exit from the reference (fastest) lap speed profile inside each zone

## Time loss

Compare worst lap to best at equal track position (lap-relative time). Attribute loss per corner by integrating Δtime over each corner zone.
