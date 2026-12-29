// Breakpoint test: visits (journeys.visitor, without the pause between pages) arrive faster and faster, from 10 a
// second to 300 over ten minutes, until the API can't keep up: the test stops itself once over 5% of requests fail or
// the p95 passes 2 s. visits_per_second holds the arrival rate when it stopped, about what this machine can take; it
// should take at least 100 (some 700 requests a second).
import { Gauge } from "k6/metrics";
import { catalog, requireEnv } from "./lib/api.js";
import * as journeys from "./lib/journeys.js";
import { summary, TREND_STATS } from "./report.js";

const FROM = 10;
const TO = 300;
const RAMP_SECONDS = 600;
const rate = new Gauge("visits_per_second");
const stopWhen = (threshold) => [{ threshold, abortOnFail: true, delayAbortEval: "10s" }];

export const options = {
  summaryTrendStats: TREND_STATS,
  scenarios: {
    breakpoint: {
      executor: "ramping-arrival-rate",
      startRate: FROM,
      timeUnit: "1s",
      stages: [{ duration: `${RAMP_SECONDS}s`, target: TO }],
      preAllocatedVUs: 50,
      maxVUs: 500,
      exec: "visit",
    },
  },
  thresholds: {
    http_req_failed: stopWhen("rate<0.05"),
    http_req_duration: stopWhen("p(95)<2000"),
    visits_per_second: ["value>=100"],
  },
};

export function setup() {
  requireEnv();
  return { ...catalog(), ...journeys.memberData(), start: Date.now() };
}

export function visit(data) {
  const ramped = Math.min(1, (Date.now() - data.start) / 1000 / RAMP_SECONDS);
  rate.add(Math.round(FROM + (TO - FROM) * ramped));
  journeys.visitor(data, 0);
}

export const handleSummary = summary("breakpoint", "Breakpoint test");
