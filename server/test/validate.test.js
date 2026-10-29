import { test } from "node:test";
import assert from "node:assert/strict";
import { PRICE_LIMITS, isUpiId, normalizeVehicleReg, isVehicleReg, validateListingInput } from "../validate.js";

const valid = (o = {}) => ({
  title: "Sri Ganesh Dhaba",
  latitude: 12.58,
  longitude: 77.05,
  services_offered: "PARKING_AND_CHARGING",
  charging_price_per_hr: 4000,
  parking_price_per_hr: 2000,
  photo_url: "https://cdn.example.com/a.jpg",
  upi_id: "ganesh@okaxis",
  attest_connection: true,
  attest_safety: true,
  ...o,
});
const error = (o) => {
  const r = validateListingInput(valid(o));
  assert.equal(r.ok, false);
  return r.error;
};

test("PRICE_LIMITS match the spec (paise)", () => {
  assert.deepEqual(PRICE_LIMITS, {
    charging: { minPaise: 2000, maxPaise: 12000 },
    parking: { minPaise: 1000, maxPaise: 8000 },
    overnight: { minPaise: 15000, maxPaise: 30000 },
  });
});

test("isUpiId", () => {
  assert.equal(isUpiId("shop@okaxis"), true);
  for (const bad of ["shop", "a@b", "sp ace@upi", "", undefined, 5]) assert.equal(isUpiId(bad), false, String(bad));
});

test("vehicle registration normalising and validation", () => {
  assert.equal(normalizeVehicleReg("ka 01-ev1234"), "KA01EV1234");
  assert.equal(isVehicleReg("ka 01-ev1234"), true);
  assert.equal(isVehicleReg("22BH1234AA"), true);
  assert.equal(isVehicleReg("HELLO"), false);
});

test("charging price boundaries are inclusive", () => {
  for (const p of [1999, 12001, 2000.5, "4000"]) assert.match(error({ charging_price_per_hr: p }), /charging/i, String(p));
  for (const p of [2000, 12000]) assert.equal(validateListingInput(valid({ charging_price_per_hr: p })).ok, true, String(p));
});

test("parking price boundaries are inclusive", () => {
  for (const p of [999, 8001]) assert.match(error({ parking_price_per_hr: p }), /parking/i, String(p));
  for (const p of [1000, 8000]) assert.equal(validateListingInput(valid({ parking_price_per_hr: p })).ok, true, String(p));
});

test("prices of services not offered are ignored and stored as 0", () => {
  const r = validateListingInput(valid({ services_offered: "PARKING_ONLY", charging_price_per_hr: 5 }));
  assert.equal(r.ok, true);
  assert.equal(r.value.charging_price_per_hr, 0);
  assert.equal(r.value.parking_price_per_hr, 2000);
});

test("coordinates are bounded to India", () => {
  for (const o of [{ latitude: 0 }, { latitude: 39 }, { longitude: 60 }, { longitude: 99 }, { latitude: "12" }]) {
    assert.match(error(o), /latitude|longitude/i, JSON.stringify(o));
  }
});

test("both attestations are required", () => {
  assert.match(error({ attest_safety: false }), /safety/i);
  assert.match(error({ attest_connection: undefined }), /connection/i);
});

test("rejects bad title, UPI id, phone, photo URL and service", () => {
  assert.match(error({ title: "" }), /title/i);
  assert.match(error({ title: "x".repeat(81) }), /title/i);
  assert.match(error({ upi_id: "nope" }), /upi/i);
  assert.match(error({ phone: "12345" }), /phone/i);
  assert.match(error({ photo_url: "http://insecure.example.com/a.jpg" }), /photo/i);
  assert.match(error({ services_offered: "TELEPORT" }), /services_offered/i);
});

test("photo must be the caller's own upload under R2_PUBLIC_BASE", () => {
  process.env.R2_PUBLIC_BASE = "https://cdn.ampere.example";
  const check = (photo_url) => validateListingInput(valid({ photo_url }), "u1");
  try {
    assert.equal(check("https://cdn.ampere.example/uploads/u1/a.jpg").ok, true);
    for (const bad of ["https://evil.example.com/a.jpg", "https://cdn.ampere.example/uploads/u2/a.jpg", "https://cdn.ampere.example/other/u1/a.jpg"]) {
      const r = check(bad);
      assert.equal(r.ok, false, bad);
      assert.match(r.error, /photo/i);
    }
  } finally {
    delete process.env.R2_PUBLIC_BASE;
  }
});

test("without R2_PUBLIC_BASE photos are refused in production", () => {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const r = validateListingInput(valid(), "u1");
    assert.equal(r.ok, false);
    assert.match(r.error, /photo/i);
  } finally {
    process.env.NODE_ENV = before;
  }
});

test("non-object body is rejected", () => {
  for (const b of [null, undefined, "x", 5]) assert.equal(validateListingInput(b).ok, false);
});

test("overnight pass boundaries are inclusive (₹150-₹300 a night)", () => {
  for (const p of [14999, 30001, 15000.5, "25000"]) {
    assert.equal(validateListingInput(valid({ overnight_price_per_night: p })).ok, false, String(p));
  }
  for (const p of [15000, 30000]) {
    const r = validateListingInput(valid({ overnight_price_per_night: p }));
    assert.equal(r.ok, true, String(p));
    assert.equal(r.value.overnight_price_per_night, p);
  }
  assert.match(error({ overnight_price_per_night: 14999 }), /overnight/i);
});

test("the overnight pass is optional and stored as 0 when left out", () => {
  assert.equal(validateListingInput(valid()).value.overnight_price_per_night, 0);
  assert.equal(validateListingInput(valid({ overnight_price_per_night: 0 })).value.overnight_price_per_night, 0);
});

test("the overnight pass needs a place that offers both charging and parking", () => {
  for (const services_offered of ["PARKING_ONLY", "CHARGING_ONLY"]) {
    assert.match(error({ services_offered, overnight_price_per_night: 25000 }), /overnight/i, services_offered);
  }
});

test("the connection attestation is only needed when the place offers charging", () => {
  const parking = validateListingInput(valid({ services_offered: "PARKING_ONLY", attest_connection: undefined }));
  assert.equal(parking.ok, true);
  assert.equal(parking.value.attest_connection, false);
  assert.match(error({ services_offered: "CHARGING_ONLY", attest_connection: undefined }), /connection/i);
  assert.match(error({ services_offered: "PARKING_ONLY", attest_safety: undefined }), /safety/i, "every place needs the safety attestation");
});
