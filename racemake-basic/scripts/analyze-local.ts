import { readFileSync } from "node:fs";
import { analyseStint } from "../src/analysis";

const path = process.argv[2] ?? "stint.telemetry.json";
const raw = JSON.parse(readFileSync(path, "utf8"));
const frames = Array.isArray(raw) ? raw : raw.frames;
const report = analyseStint(frames);

console.log(JSON.stringify(report, null, 2));
