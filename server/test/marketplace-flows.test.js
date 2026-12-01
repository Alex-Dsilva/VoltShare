import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset, sql } from "./helpers.js";

beforeEach(reset);

const onboard = async (user = "host-p") =>
  (await api("POST", "/api/hosts/onboard", {
    user,
    body: {
      title: "Kaveri Highway Dhaba Socket",
      latitude: 12.5211,
      longitude: 76.8954,
      services_offered: "PARKING_AND_CHARGING",
      charging_price_per_hr: 4000,
      parking_price_per_hr: 2000,
      photo_url: "https://cdn.example.com/dhaba.jpg",
      upi_id: "kaveri@okaxis",
      attest_connection: true,
      attest_safety: true,
    },
  })).body.listing;

test("2-customer takedown creates a freelancer audit and field power calibration restores it", async () => {
  const l = await onboard();
  await api("POST", "/api/reports", { user: "cust-1", body: { listingId: l.id, reportType: "BROKEN_SOCKET" } });
  const second = await api("POST", "/api/reports", { user: "cust-2", body: { listingId: l.id, reportType: "POWER_CUT" } });

  assert.equal(second.status, 201);
  assert.equal(second.body.needsFieldVerification, true);
  assert.equal(second.body.auditTask.trigger_reason, "TWO_CUSTOMER_REPORTS");
  assert.equal(second.body.auditTask.status, "PENDING");

  const tasks = await api("GET", "/api/freelancer/tasks");
  assert.equal(tasks.status, 200);
  assert.ok(tasks.body.audits.some((a) => a.listing_id === l.id && a.status === "PENDING"));

  const verified = await api("POST", "/api/freelancer/verify", {
    body: {
      listingId: l.id,
      isWorking: true,
      measuredVoltageV: 228,
      measuredPowerKw: 3.1,
      freelancerName: "Arjun Field Tech",
      notes: "Replaced MCB and measured 3.1 kW steady draw.",
    },
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.body.status, "VERIFIED_WORKING");
  assert.equal(verified.body.reliabilityScore, 0.95);
  assert.equal(verified.body.calibratedRateRupees, "37.20");
});

test("provider (P) can allow/decline customer (C) charging request and live listing shows RESERVED + next_available_at", async () => {
  const l = await onboard("host-p");
  const start = new Date(Date.now() - 60_000).toISOString(); // active right now
  const bookingRes = await api("POST", "/api/bookings", {
    user: "cust-c",
    body: {
      listingId: l.id,
      service_selected: "CHARGING_ONLY",
      start_at: start,
      duration_hours: 2,
      vehicle_reg: "KA01EV1234",
      expected_travel_percent: 65,
      target_soc_percent: 95,
      range_data_consent: true,
      request_approval: true,
    },
  });

  assert.equal(bookingRes.status, 201);
  assert.equal(bookingRes.body.booking.status, "PENDING_APPROVAL");
  assert.equal(bookingRes.body.booking.convenience_fee_paise, 1000);
  assert.equal(bookingRes.body.booking.expected_travel_percent, 65);

  const reqs = await api("GET", "/api/provider/requests", { user: "host-p" });
  assert.equal(reqs.status, 200);
  assert.equal(reqs.body.bookings.length, 1);

  const allow = await api("POST", `/api/bookings/${bookingRes.body.booking.id}/respond`, {
    user: "host-p",
    body: { decision: "ALLOW" },
  });
  assert.equal(allow.status, 200);
  assert.equal(allow.body.booking.status, "CONFIRMED");

  const list = await api("GET", "/api/listings");
  const target = list.body.listings.find((x) => x.id === l.id);
  assert.equal(target.reservation_status, "RESERVED");
  assert.ok(target.next_available_at);

  const summary = await api("GET", "/api/hosts/summary", { user: "host-p" });
  assert.equal(summary.status, 200);
  assert.equal(summary.body.listings[0].total_hours_charged, 2);
});

test("consented real-world EV range telemetry and return-to-charge boundary check work", async () => {
  const denied = await api("POST", "/api/ev/telemetry-feedback", {
    body: { evModel: "Ola S1 Pro Gen 2", distanceDrivenKm: 40, socUsedPercent: 30, permissionGranted: false },
  });
  assert.equal(denied.status, 400);

  const saved = await api("POST", "/api/ev/telemetry-feedback", {
    body: { evModel: "Ola S1 Pro Gen 2", distanceDrivenKm: 45, socUsedPercent: 40, permissionGranted: true },
  });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.observedFullRangeKm, 112.5);

  const summary = await api("GET", "/api/ev/telemetry-feedback");
  assert.equal(summary.status, 200);
  assert.equal(summary.body.summary[0].ev_model, "Ola S1 Pro Gen 2");

  const boundary = await api("POST", "/api/route/range-boundary", {
    body: { evModelKey: "OLA_S1_PRO", currentSocPercent: 80, destinationDistanceKm: 55 },
  });
  assert.equal(boundary.status, 200);
  assert.equal(boundary.body.canReachOneWay, true);
  assert.equal(boundary.body.canReturnSafely, false);
  assert.equal(boundary.body.outsideChargeLimit, true);
  assert.ok(boundary.body.warningMessage.includes("RETURN LIMIT WARNING"));
});
