import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset } from "./helpers.js";

beforeEach(reset);

const trip = (user, o = {}) =>
  api("POST", "/api/range/trips", {
    user,
    body: { consent: true, ev_model: "Ather 450X", drive_mode: "ECO", distance_km: 15, soc_used_percent: 24, ...o },
  });

test("a trip needs a login and consent", async () => {
  assert.equal((await api("POST", "/api/range/trips", { body: {} })).status, 401);
  assert.equal((await trip("d1", { consent: false })).body.error, "consent_required");
});

test("bad trips are rejected", async () => {
  for (const o of [{ drive_mode: "TURBO" }, { distance_km: 0.2 }, { soc_used_percent: 0 }, { ev_model: "" }, { distance_km: 900, soc_used_percent: 2 }]) {
    assert.equal((await trip("d1", o)).status, 400, JSON.stringify(o));
  }
});

test("the crowd figure is total km over total battery used, per model and mode", async () => {
  assert.equal((await trip("d1")).status, 201); // 15 km for 24%
  await trip("d2", { distance_km: 45, soc_used_percent: 56 }); // 45 km for 56%
  await trip("d2", { drive_mode: "SPORT", distance_km: 10, soc_used_percent: 20 });
  await trip("d3", { ev_model: "Tata Nexon EV", distance_km: 100, soc_used_percent: 30 });

  const { status, body } = await api("GET", "/api/range/crowd?ev_model=Ather%20450X", { user: "d4" });
  assert.equal(status, 200);
  const eco = body.modes.find((m) => m.drive_mode === "ECO");
  assert.equal(eco.trips, 2);
  assert.ok(Math.abs(eco.km_per_percent - 60 / 80) < 1e-9);
  assert.equal(body.modes.find((m) => m.drive_mode === "SPORT").km_per_percent, 0.5);
  assert.equal(body.modes.length, 2);
});
