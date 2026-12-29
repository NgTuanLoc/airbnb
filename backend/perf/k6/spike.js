// Spike test: ten visitors browse steadily while 190 more arrive within ten seconds, stay half a minute and leave. The
// report splits the run before, during and after the spike: before and after must hold the load test's 500 ms p95
// (after is the recovery), and during it the API may slow down but must keep answering.
import exec from "k6/execution";
import { catalog, perTag, requireEnv } from "./lib/api.js";
import * as journeys from "./lib/journeys.js";
import { summary, TREND_STATS } from "./report.js";

// [window tag, ends at (s since the start), p95 limit in ms, failure-rate limit]
const PHASES = [
  ["1-before", 30, 500, "rate<0.01"],
  ["2-spike", 80, 3000, "rate<0.05"],
  ["3-after", Infinity, 500, "rate<0.01"],
];

export const options = {
  summaryTrendStats: TREND_STATS,
  scenarios: {
    steady: { executor: "constant-vus", vus: 10, duration: "2m20s", exec: "visit" },
    spike: {
      executor: "ramping-vus",
      startTime: "30s",
      stages: [
        { duration: "10s", target: 190 },
        { duration: "30s", target: 190 },
        { duration: "10s", target: 0 },
      ],
      gracefulRampDown: "5s",
      exec: "visit",
    },
  },
  thresholds: Object.assign(
    {},
    ...PHASES.map(([tag, , p95, failed]) => perTag("window", [tag], p95, failed)),
    perTag("name", journeys.ENDPOINTS, 3000, "rate<0.05"),
  ),
};

export function setup() {
  requireEnv();
  return { ...catalog(), ...journeys.memberData(), start: Date.now() };
}

// Tags the visit's requests with the phase it starts in.
export function visit(data) {
  const seconds = (Date.now() - data.start) / 1000;
  exec.vu.metrics.tags.window = PHASES.find(([, end]) => seconds < end)[0];
  journeys.visitor(data);
}

export const handleSummary = summary("spike", "Spike test");
