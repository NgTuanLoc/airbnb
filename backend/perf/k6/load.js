// Load test (the `k6` resource): a busy minute at the site's normal load. Guests browse homes and record a view of
// each one they open (Kafka traffic), explorers browse experiences and services, and members, signed in once as the
// k6 user, read their account and trips and save homes to a wishlist. Every endpoint's p95 must stay under 500 ms.
import { catalog, perTag, requireEnv } from "./lib/api.js";
import * as journeys from "./lib/journeys.js";
import { summary, TREND_STATS } from "./report.js";

const SCENARIOS = {
  guests: { vus: 20, exec: "guest" },
  explorers: { vus: 5, exec: "explorer" },
  members: { vus: 10, exec: "member" },
};

export const options = {
  summaryTrendStats: TREND_STATS,
  scenarios: Object.fromEntries(
    Object.entries(SCENARIOS).map(([name, s]) => [name, { executor: "constant-vus", duration: "1m", ...s }]),
  ),
  thresholds: {
    ...perTag("scenario", Object.keys(SCENARIOS), 500),
    ...perTag("name", journeys.ENDPOINTS, 500),
  },
};

export function setup() {
  requireEnv();
  return { ...catalog(), ...journeys.memberData() };
}

export const guest = (data) => journeys.guest(data);
export const explorer = (data) => journeys.explorer(data);
export const member = (data) => journeys.member(data);
export const handleSummary = summary("load", "Load test");
