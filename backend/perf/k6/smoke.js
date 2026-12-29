// Smoke test: one visitor goes through every journey three times. Run it first, after a change or before the heavier
// tests: any failed request or check fails it, so a broken endpoint shows up here in seconds, not as noise in a
// load test.
import { catalog, perTag, requireEnv } from "./lib/api.js";
import * as journeys from "./lib/journeys.js";
import { summary, TREND_STATS } from "./report.js";

export const options = {
  summaryTrendStats: TREND_STATS,
  scenarios: { smoke: { executor: "per-vu-iterations", vus: 1, iterations: 3, exec: "everything" } },
  thresholds: {
    checks: ["rate==1"],
    // Slow only because one request at a time meets cold caches; the load tests hold the 500 ms line.
    ...perTag("name", journeys.ENDPOINTS, 2000, "rate==0"),
  },
};

export function setup() {
  requireEnv();
  return { ...catalog(), ...journeys.memberData() };
}

export function everything(data) {
  journeys.guest(data);
  journeys.explorer(data);
  journeys.member(data);
}

export const handleSummary = summary("smoke", "Smoke test");
