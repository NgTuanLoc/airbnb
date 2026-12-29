// Chat test: twenty people message each other live, in pairs, through the gateway to the two chat instances. Each VU
// is its own k6 user holding a WebSocket to the hub (SignalR's JSON protocol) for 90 seconds: it sends its partner a
// message every 3 seconds (the hub takes 30 a minute) and pings every 10. It measures connecting (WebSocket and
// SignalR handshake), the hub's answer to a send, and a message's trip to the partner, who may be connected to the
// other instance (the Redis backplane).
import http from "k6/http";
import exec from "k6/execution";
import { check, fail } from "k6";
import { Counter, Trend } from "k6/metrics";
import { clearInterval, clearTimeout, setInterval, setTimeout } from "k6/timers";
import { WebSocket } from "k6/websockets";
import { API, catalog, requireEnv, signIn } from "./lib/api.js";
import { summary, TREND_STATS } from "./report.js";

const PEOPLE = 20;
const HOLD_MS = 90_000;
const SEND_EVERY_MS = 3_000;
const PING_EVERY_MS = 10_000;
const SEPARATOR = "\x1e"; // ends every SignalR message
const TYPE = { invocation: 1, completion: 3, ping: 6 };
const SETUP = { tags: { name: "setup" } };

const connecting = new Trend("chat_connect", true);
const answering = new Trend("chat_send", true);
const delivering = new Trend("chat_delivery", true);
const errors = new Counter("chat_errors");

export const options = {
  summaryTrendStats: TREND_STATS,
  scenarios: { chat: { executor: "per-vu-iterations", vus: PEOPLE, iterations: 1, maxDuration: "3m", exec: "talk" } },
  thresholds: {
    chat_connect: ["p(95)<1000"],
    chat_send: ["p(95)<500"],
    chat_delivery: ["p(95)<500"],
    chat_errors: ["count==0"],
    checks: ["rate==1"],
  },
};

function chatToken(email, name) {
  const { token, user } = signIn(email, name);
  const res = http.post(`${API}/api/auth/chat-token`, null, {
    ...SETUP,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status !== 200) fail(`${email} got no chat token: ${res.status}`);
  return { id: user.id, name: user.name, token: res.json("data.token") };
}

// Started with the service key, as the Next server does: one per pair (1 and 2, 3 and 4, ...) on a seeded home, the
// odd one the guest and the even one the host. Starting one again returns the same conversation.
function startConversation(listing, guest, host) {
  const body = {
    listingId: listing.id,
    listingTitle: listing.title,
    hostId: host.id,
    hostName: host.name,
    guestId: guest.id,
    guestName: guest.name,
    hostIsDemo: false,
  };
  const res = http.post(`${__ENV.CHAT_URL}/conversations`, JSON.stringify(body), {
    ...SETUP,
    headers: { "Content-Type": "application/json", "X-Service-Key": __ENV.CHAT_SERVICE_KEY },
  });
  if (res.status !== 200) fail(`The chat service started no conversation: ${res.status} ${res.body}`);
  return res.json("id");
}

export function setup() {
  requireEnv("GATEWAY_URL", "CHAT_URL", "CHAT_SERVICE_KEY");
  const { listings } = catalog();
  const people = Array.from({ length: PEOPLE }, (_, i) => chatToken(`k6-chat-${i + 1}@perf.test`, `k6 Chat ${i + 1}`));
  const conversations = [];
  for (let i = 0; i < PEOPLE; i += 2) conversations.push(startConversation(listings[i / 2], people[i], people[i + 1]));
  return { people, conversations };
}

const frame = (message) => JSON.stringify(message) + SEPARATOR;

export function talk({ people, conversations }) {
  const me = people[exec.vu.idInTest - 1];
  const conversationId = conversations[Math.floor((exec.vu.idInTest - 1) / 2)];
  const sentAt = new Map(); // invocation id → when it was sent
  let intervals = [];
  let hold;
  let held = false;
  const opened = Date.now();
  // The token in a header, not in the URL as a browser sends it: k6 tags every metric with the URL.
  const ws = new WebSocket(`${__ENV.GATEWAY_URL.replace(/^http/, "ws")}/chat/hub`, null, {
    headers: { Authorization: `Bearer ${me.token}` },
    tags: { name: "ws /chat/hub" },
  });

  const send = () => {
    const invocationId = String(sentAt.size);
    sentAt.set(invocationId, Date.now());
    const text = `k6 says hi at ${Date.now()}`; // the partner times its trip from this
    ws.send(frame({ type: TYPE.invocation, invocationId, target: "Send", arguments: [conversationId, text] }));
  };

  const start = () => {
    intervals = [
      setInterval(send, SEND_EVERY_MS),
      setInterval(() => ws.send(frame({ type: TYPE.ping })), PING_EVERY_MS),
    ];
    hold = setTimeout(() => {
      held = true;
      ws.close();
    }, HOLD_MS);
  };

  // The hub's messages: the handshake's answer ({} or {"error": ...}), a send's completion, and the "message" event,
  // which comes for both people's messages.
  const handle = (message) => {
    if (message.type === undefined) {
      connecting.add(Date.now() - opened);
      if (check(message, { "the hub accepts the connection": (m) => !m.error })) {
        start();
      } else {
        ws.close();
      }
    } else if (message.type === TYPE.completion) {
      answering.add(Date.now() - sentAt.get(message.invocationId));
      check(message, { "the hub takes each message": (m) => !m.error });
    } else if (message.target === "message" && message.arguments[0].senderId !== me.id) {
      delivering.add(Date.now() - Number(message.arguments[0].text.split(" ").pop()));
    }
  };

  ws.onopen = () => ws.send(frame({ protocol: "json", version: 1 }));
  ws.onmessage = ({ data }) =>
    String(data)
      .split(SEPARATOR)
      .filter(Boolean)
      .forEach((text) => handle(JSON.parse(text)));
  ws.onerror = (event) => {
    errors.add(1);
    console.error(`${me.name}'s socket: ${event.error}`);
  };
  // Closed before its time (by the hub, or a failed handshake) counts as an error.
  ws.onclose = () => {
    intervals.forEach(clearInterval);
    clearTimeout(hold);
    if (!held) errors.add(1);
  };
}

export const handleSummary = summary("chat", "Chat test");
