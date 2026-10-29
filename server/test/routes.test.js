import { test } from "node:test";
import assert from "node:assert/strict";
import { api } from "./helpers.js";

// Prototype-only endpoints the Android app does not use. They were public, unauthenticated and unrelated to
// real listings (fake VAHAN lookups, simulated IoT sessions, route planning), so they are gone.
const REMOVED = [
  ["GET", "/api/corridor/waypoints"],
  ["POST", "/api/tax/quote"],
  ["POST", "/api/traffic/estimate"],
  ["POST", "/api/route/calculate"],
  ["POST", "/api/route/safe-trip"],
  ["POST", "/api/vahan/lookup"],
  ["GET", "/api/vahan/query/KA01EV1234"],
  ["GET", "/api/iot/telemetry/lst-blr-01"],
  ["POST", "/api/iot/session/start"],
  ["POST", "/api/iot/session/stop"],
  ["GET", "/api/iot/hardware-specs"],
];

test("prototype-only routes are gone", async () => {
  for (const [method, path] of REMOVED) {
    const res = await api(method, path, method === "POST" ? { body: {} } : {});
    assert.equal(res.status, 404, `${method} ${path}`);
    assert.deepEqual(res.body, { error: "not_found" }, `${method} ${path}`);
  }
});

test("the stateless routes the app uses still work", async () => {
  assert.equal((await api("GET", "/api/legal/templates")).status, 200);
  const evs = await api("GET", "/api/ev/database");
  assert.equal(evs.status, 200);
  assert.ok(Object.keys(evs.body).length > 0);
  assert.equal((await api("POST", "/api/pricing/dynamic-quote", { body: {} })).status, 200);
  const charge = await api("POST", "/api/ev/calculate-charging", { body: {} });
  assert.equal(charge.status, 200);
  assert.ok(charge.body);
});
