# Racemake Stint Analyzer (basic)

Bun + Hono service that ingests raw Racemake telemetry and returns an engineer's read on the stint as JSON.

## Recorder encoding (read this first)

From `recorder.rs` — three wire fields are **not** in the units they appear to be:

| Field | Wire example | Actual unit |
|-------|--------------|-------------|
| `ts` | `48`, `151`, `199318` | **Milliseconds** since stint start |
| `tyres` | `579`, `551` | **Deci-degrees Celsius** (÷10 → 57.9 °C) |
| `str` | `-66` … `118` | **Steering degrees**, not normalised −1…1 |

If you treat `ts` as seconds, lap times are nonsense. If you treat tyre temps as whole °C, every lap looks thermally impossible. Early `str` samples near zero are misleading — the full stint spans ±120°.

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

curl http://localhost:3000/report
```

## What the data contains

After decoding and cleaning:

- **4 real racing laps** (laps 1–4), each ~73.5–74.0 s, peak ~256 km/h
- **Lap 0** excluded — out-lap starting mid-circuit (`pos ≈ 0.4`)
- **Lap 5** excluded — incomplete in-lap (`pos` ends ~0.42)
- **2 junk frames** removed — one spike at 4021 km/h / 64k RPM on lap 2, one timestamp gap

## Cleaning thresholds

- Speed > 350 km/h or RPM > 15 000 → reject frame (sim glitch)
- Timestamp gap > 2 s → reject frame (dropout; recorder streams ~15–20 Hz)
- Real lap: start `pos < 0.05`, end `pos > 0.95`, distance coverage ≥ 97 %, lap time 45–180 s, peak speed > 140 km/h

## Per-lap read

Each lap returns lap time, average/max speed, tyre temps in °C (avg/min/max per corner), and pedal usage:

- `fullThrottleFraction` — time at WOT (thr ≥ 0.95)
- `brakingFraction` — time actively braking (brk ≥ 0.05)
- `coastingFraction` — neither pedal engaged
