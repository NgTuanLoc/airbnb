// Soak test: twenty visitors for half an hour, the load test's pace held long enough to show what a minute can't: a
// p95 that creeps up (a leak, a growing table or cache, a queue that falls behind). The report splits the run into ten
// parts of three minutes; every part must hold the 500 ms p95.
import exec from "k6/execution";
import { catalog, perTag, requireEnv } from "./lib/api.js";
import * as journeys from "./lib/journeys.js";
import { summary, TREND_STATS } from "./report.js";

const MINUTES = 30;
const PARTS = 10;
const PART_MINUTES = MINUTES / PARTS;
const pad = (n) => String(n).padStart(2, "0");
const WINDOWS = Array.from({ length: PARTS }, (_, i) => `${pad(i * PART_MINUTES)}-${pad((i + 1) * PART_MINUTES)} min`);

export const options = {
  summaryTrendStats: TREND_STATS,
  scenarios: { soak: { executor: "constant-vus", vus: 20, duration: `${MINUTES}m`, exec: "visit" } },
  thresholds: { ...perTag("window", WINDOWS, 500), ...perTag("name", journeys.ENDPOINTS, 500) },
};

export function setup() {
  requireEnv();
  return { ...catalog(), ...journeys.memberData(), start: Date.now() };
}

// Tags the visit's requests with the part of the run it starts in.
export function visit(data) {
  const part = Math.floor((Date.now() - data.start) / (PART_MINUTES * 60_000));
  exec.vu.metrics.tags.window = WINDOWS[Math.min(part, PARTS - 1)];
  journeys.visitor(data);
}

export const handleSummary = summary("soak", "Soak test");
