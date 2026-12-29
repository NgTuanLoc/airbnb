// Stress test: the site's traffic (journeys.visitor) at 25, 50, 100 and then 200 visitors, a minute each. Each step is
// its own scenario, so the report has a row per step: where p95 climbs or requests start failing is the API's limit on
// this machine. The p95 limits loosen as the load grows; failed requests fail it at any step.
import { catalog, perTag, requireEnv } from "./lib/api.js";
import * as journeys from "./lib/journeys.js";
import { summary, TREND_STATS } from "./report.js";

// [VUs, p95 limit in ms] per step.
const STEPS = [
  [25, 500],
  [50, 500],
  [100, 1000],
  [200, 2000],
];
const stepName = (i) => `step${i + 1}_${STEPS[i][0]}vus`;
const GRACE_SECONDS = 5; // for a step's last visits, before the next step starts

export const options = {
  summaryTrendStats: TREND_STATS,
  scenarios: Object.fromEntries(
    STEPS.map(([vus], i) => [
      stepName(i),
      {
        executor: "constant-vus",
        vus,
        duration: "1m",
        startTime: `${i * (60 + GRACE_SECONDS)}s`,
        gracefulStop: `${GRACE_SECONDS}s`,
        exec: "visit",
      },
    ]),
  ),
  thresholds: Object.assign(
    {},
    ...STEPS.map(([, p95], i) => perTag("scenario", [stepName(i)], p95)),
    perTag("name", journeys.ENDPOINTS, 2000),
  ),
};

export function setup() {
  requireEnv();
  return { ...catalog(), ...journeys.memberData() };
}

export const visit = (data) => journeys.visitor(data);
export const handleSummary = summary("stress", "Stress test");
