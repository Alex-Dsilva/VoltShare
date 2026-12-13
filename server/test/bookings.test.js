import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset, sql } from "./helpers.js";

beforeEach(reset);

const inMinutes = (m) => new Date(Date.now() + m * 60_000).toISOString();

const makeListing = async (o = {}) =>
  (await api("POST", "/api/hosts/onboard", {
    user: "host1",
    body: {
      title: "Sri Ganesh Dhaba",
      latitude: 12.58,
      longitude: 77.05,
      services_offered: "PARKING_AND_CHARGING",
      charging_price_per_hr: 4000,
      parking_price_per_hr: 2000,
      photo_url: "https://cdn.example.com/a.jpg",
      upi_id: "ganesh@okaxis",
      phone: "9876543210",
      attest_connection: true,
      attest_safety: true,
      ...o,
    },
  })).body.listing;

const book = (user, listingId, o = {}) =>
  api("POST", "/api/bookings", {
    user,
    body: { listingId, service_selected: "PARKING_AND_CHARGING", start_at: inMinutes(180), duration_hours: 1, vehicle_reg: "KA01EV1234", ...o },
  });

const userId = async (name) => (await sql("select id from users where firebase_uid = $1", [`dev:${name}`]))[0].id;
const statuses = (...rs) => rs.map((r) => r.status);

test("amount is the rounded hours times the selected prices", async () => {
  const both = await makeListing();
  assert.equal((await book("d1", both.id, { duration_hours: 1 })).body.booking.amount_paise, 6000);
  assert.equal((await book("d1", both.id, { duration_hours: 1.5, start_at: inMinutes(600) })).body.booking.amount_paise, 9000);
  assert.equal((await book("d1", both.id, { service_selected: "CHARGING_ONLY", start_at: inMinutes(1200) })).body.booking.amount_paise, 4000);
  const odd = await makeListing({ services_offered: "CHARGING_ONLY", charging_price_per_hr: 3333, title: "Odd price" });
  assert.equal((await book("d2", odd.id, { service_selected: "CHARGING_ONLY", duration_hours: 0.5 })).body.booking.amount_paise, 1667);
});

test("overlapping slots are rejected and adjacent slots are allowed", async () => {
  const l = await makeListing();
  const t0 = Date.now() + 180 * 60_000; // one clock reading, so "adjacent" really is end == start
  const at = (offsetMinutes) => new Date(t0 + offsetMinutes * 60_000).toISOString();
  assert.equal((await book("d1", l.id, { start_at: at(0) })).status, 201);
  const clash = await book("d2", l.id, { start_at: at(30) });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error, "slot_taken");
  assert.equal((await book("d2", l.id, { start_at: at(-30) })).status, 409, "ends inside the first booking");
  assert.equal((await book("d2", l.id, { start_at: at(60) })).status, 201, "starts exactly when the first ends");
  assert.equal((await book("d3", l.id, { start_at: at(-60) })).status, 201, "ends exactly when the first starts");
});

test("two simultaneous bookings for one slot give exactly one winner", async () => {
  const l = await makeListing();
  const results = await Promise.all([book("d1", l.id), book("d2", l.id)]);
  assert.deepEqual(statuses(...results).sort(), [201, 409]);
});

test("a no-show frees the slot and cannot check in afterwards", async () => {
  const l = await makeListing();
  await api("GET", "/api/bookings/mine", { user: "ghost" });
  const [old] = await sql(
    `insert into bookings(driver_id, listing_id, service_selected, start_at, end_at, duration_hours, amount_paise)
     values ($1, $2, 'PARKING_AND_CHARGING', now() - interval '20 minutes', now() + interval '40 minutes', 1, 6000) returning id`,
    [await userId("ghost"), l.id],
  );
  assert.equal((await book("d1", l.id, { start_at: inMinutes(0) })).status, 201);
  assert.equal((await api("POST", `/api/bookings/${old.id}/check-in`, { user: "ghost" })).status, 409);
  const mine = (await api("GET", "/api/bookings/mine", { user: "ghost" })).body.bookings;
  assert.equal(mine[0].status, "NO_SHOW");
  assert.equal(mine[0].payment, null);
});

test("check-in works only inside its window", async () => {
  const l = await makeListing();
  const early = (await book("d1", l.id, { start_at: inMinutes(120) })).body.booking;
  assert.equal((await api("POST", `/api/bookings/${early.id}/check-in`, { user: "d1" })).status, 409);
  const soon = (await book("d2", l.id, { start_at: inMinutes(10) })).body.booking;
  assert.equal((await api("POST", `/api/bookings/${soon.id}/check-in`, { user: "d1" })).status, 404);
  const ok = await api("POST", `/api/bookings/${soon.id}/check-in`, { user: "d2" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.booking.status, "CHECKED_IN");
});

test("cancelling frees the slot", async () => {
  const l = await makeListing();
  const first = (await book("d1", l.id)).body.booking;
  assert.equal((await api("POST", `/api/bookings/${first.id}/cancel`, { user: "stranger" })).status, 404);
  const cancelled = await api("POST", `/api/bookings/${first.id}/cancel`, { user: "d1" });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.booking.status, "CANCELLED");
  assert.equal((await api("POST", `/api/bookings/${first.id}/cancel`, { user: "d1" })).status, 409);
  const again = await book("d2", l.id);
  assert.equal(again.status, 201);
  assert.equal((await api("POST", `/api/bookings/${again.body.booking.id}/cancel`, { user: "host1" })).status, 200);
});

test("a driver cannot hold more than 3 active bookings", async () => {
  const l = await makeListing();
  for (const m of [180, 300, 420]) assert.equal((await book("d1", l.id, { start_at: inMinutes(m) })).status, 201);
  const fourth = await book("d1", l.id, { start_at: inMinutes(540) });
  assert.equal(fourth.status, 409);
  assert.equal(fourth.body.error, "too_many_active");
  assert.equal((await book("d2", l.id, { start_at: inMinutes(540) })).status, 201);
});

test("the host confirms payment once; nobody else can", async () => {
  const l = await makeListing();
  const b = (await book("d1", l.id)).body.booking;
  assert.equal((await api("POST", `/api/bookings/${b.id}/paid`, { user: "d1" })).status, 404);
  const first = await api("POST", `/api/bookings/${b.id}/paid`, { user: "host1" });
  assert.equal(first.status, 200);
  assert.ok(first.body.booking.paid_confirmed_at);
  const second = await api("POST", `/api/bookings/${b.id}/paid`, { user: "host1" });
  assert.equal(second.body.booking.paid_confirmed_at, first.body.booking.paid_confirmed_at);
  await api("POST", `/api/bookings/${b.id}/cancel`, { user: "host1" }); // only the host may cancel once paid
  assert.equal((await api("POST", `/api/bookings/${b.id}/paid`, { user: "host1" })).status, 409);
});

test("payment details and host phone go only to the booking driver", async () => {
  const l = await makeListing();
  const created = await book("d1", l.id);
  const { booking } = created.body;
  assert.deepEqual(booking.payment, {
    method: "UPI_DIRECT",
    payee_vpa: "ganesh@okaxis",
    payee_name: "host1",
    amount_paise: 6000,
    note: `AMPPARK-${booking.id.slice(-6)}`,
  });
  assert.equal(booking.host_phone, "9876543210");

  const hostView = JSON.stringify((await api("GET", "/api/hosts/bookings", { user: "host1" })).body);
  assert.ok(hostView.includes("KA01EV1234"));
  for (const secret of ["d1@dev.local", "d1\"", "ganesh@okaxis", "dev:d1"]) assert.ok(!hostView.includes(secret), secret);
  assert.deepEqual((await api("GET", "/api/bookings/mine", { user: "d2" })).body.bookings, []);
  assert.deepEqual((await api("GET", "/api/hosts/bookings", { user: "d1" })).body.bookings, []);

  await api("POST", `/api/bookings/${booking.id}/cancel`, { user: "d1" });
  const after = (await api("GET", "/api/bookings/mine", { user: "d1" })).body.bookings[0];
  assert.equal(after.payment, null);
  assert.equal(after.host_phone, null);
});

test("host bookings list shows the slot, vehicle and payment state", async () => {
  const l = await makeListing();
  const b = (await book("d1", l.id)).body.booking;
  const [row] = (await api("GET", "/api/hosts/bookings", { user: "host1" })).body.bookings;
  assert.deepEqual(Object.keys(row).sort(), ["amount_paise", "driver_paid_at", "end_at", "id", "listing_id", "listing_title", "paid_confirmed_at", "service_selected", "start_at", "status", "vehicle_reg"]);
  assert.equal(row.id, b.id);
  assert.equal(row.status, "CONFIRMED");
});

test("vehicle registration is validated, normalised and defaults to the profile", async () => {
  const l = await makeListing();
  assert.equal((await book("d1", l.id, { vehicle_reg: "HELLO" })).status, 400);
  assert.equal((await book("d1", l.id, { vehicle_reg: "ka 01-ev1234" })).body.booking.vehicle_reg, "KA01EV1234");
  await api("GET", "/api/bookings/mine", { user: "d2" }); // creates the user row
  await sql("update users set vehicle_reg = 'MH12AB1234' where firebase_uid = 'dev:d2'");
  const res = await api("POST", "/api/bookings", { user: "d2", body: { listingId: l.id, service_selected: "PARKING_ONLY", start_at: inMinutes(400), duration_hours: 1 } });
  assert.equal(res.body.booking.vehicle_reg, "MH12AB1234");
});

test("bad bookings are rejected", async () => {
  const l = await makeListing();
  const parkingOnly = await makeListing({ services_offered: "PARKING_ONLY", title: "Bay" });
  const bad = async (user, listingId, o, status, error) => {
    const res = await book(user, listingId, o);
    assert.equal(res.status, status, JSON.stringify(o));
    if (error) assert.equal(res.body.error, error);
  };
  await bad("d1", l.id, { start_at: inMinutes(-10) }, 400, "invalid_input");
  await bad("d1", l.id, { start_at: inMinutes(15 * 24 * 60) }, 400, "invalid_input");
  await bad("d1", l.id, { start_at: "not a date" }, 400, "invalid_input");
  await bad("d1", l.id, { duration_hours: 0 }, 400, "invalid_input");
  await bad("d1", l.id, { duration_hours: 25 }, 400, "invalid_input");
  await bad("d1", l.id, { service_selected: "TELEPORT" }, 400, "invalid_input");
  await bad("d1", parkingOnly.id, { service_selected: "CHARGING_ONLY" }, 400, "service_not_offered");
  await bad("d1", parkingOnly.id, { service_selected: "PARKING_AND_CHARGING" }, 400, "service_not_offered");
  await bad("host1", l.id, {}, 409, "own_listing");
  await bad("d1", "no-such-listing", {}, 404, "not_found");
  assert.equal((await api("POST", "/api/bookings", { body: {} })).status, 401);
});

test("offline and flagged stations cannot be booked", async () => {
  const l = await makeListing();
  await sql("update listings set available = false where id = $1", [l.id]);
  const offline = await book("d1", l.id);
  assert.equal(offline.status, 409);
  assert.equal(offline.body.error, "listing_unavailable");
  await sql("update listings set available = true, status = 'PHANTOM_FLAGGED' where id = $1", [l.id]);
  assert.equal((await book("d1", l.id)).status, 409);
});

test("start_at must carry a timezone offset", async () => {
  const l = await makeListing();
  const iso = inMinutes(3 * 24 * 60); // days ahead, so a timezone shift on the server cannot turn it into a past time
  assert.equal((await book("d1", l.id, { start_at: iso.slice(0, 19) })).status, 400, "a time with no offset would be read in the server's timezone");
  assert.equal((await book("d1", l.id, { start_at: iso.replace("Z", "+00:00") })).status, 201, "an explicit offset is fine");
});

test("a station hidden for low reliability cannot be booked by id", async () => {
  const l = await makeListing();
  await sql("update listings set reliability_score = 0.2 where id = $1", [l.id]);
  const res = await book("d1", l.id);
  assert.equal(res.status, 409);
  assert.equal(res.body.error, "listing_unavailable");
});

test("a driver cannot cancel after the host confirmed payment, but the host can", async () => {
  const l = await makeListing();
  const b = (await book("d1", l.id)).body.booking;
  await api("POST", `/api/bookings/${b.id}/paid`, { user: "host1" });
  const refused = await api("POST", `/api/bookings/${b.id}/cancel`, { user: "d1" });
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error, "cannot_cancel");
  assert.equal((await api("POST", `/api/bookings/${b.id}/cancel`, { user: "host1" })).status, 200);
});

const overnight = (user, listingId, o = {}) =>
  api("POST", "/api/bookings", {
    user,
    body: { listingId, service_selected: "OVERNIGHT", start_at: inMinutes(180), duration_hours: 10, vehicle_reg: "KA01EV1234", ...o },
  });

test("an overnight pass costs the flat price whatever the hours", async () => {
  const l = await makeListing({ overnight_price_per_night: 25000 });
  const ten = await overnight("d1", l.id);
  assert.equal(ten.status, 201);
  assert.equal(ten.body.booking.amount_paise, 25000);
  assert.equal(ten.body.booking.service_selected, "OVERNIGHT");
  assert.equal((await overnight("d2", l.id, { start_at: inMinutes(1200), duration_hours: 8 })).body.booking.amount_paise, 25000);
  assert.equal((await overnight("d3", l.id, { start_at: inMinutes(2400), duration_hours: 12 })).body.booking.amount_paise, 25000);
});

test("an overnight pass is 8 to 12 hours", async () => {
  const l = await makeListing({ overnight_price_per_night: 25000 });
  for (const duration_hours of [7.5, 12.5, 1, 24]) {
    const res = await overnight("d1", l.id, { duration_hours });
    assert.equal(res.status, 400, String(duration_hours));
    assert.equal(res.body.error, "invalid_input");
  }
});

test("a place without the pass answers service_not_offered", async () => {
  const l = await makeListing();
  const res = await overnight("d1", l.id);
  assert.equal(res.status, 400);
  assert.equal(res.body.error, "service_not_offered");
});

test("an overnight booking blocks the slot like any other", async () => {
  const l = await makeListing({ overnight_price_per_night: 25000 });
  const t0 = Date.now() + 180 * 60_000;
  const at = (minutes) => new Date(t0 + minutes * 60_000).toISOString();
  assert.equal((await overnight("d1", l.id, { start_at: at(0), duration_hours: 10 })).status, 201);
  const clash = await book("d2", l.id, { start_at: at(60) });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error, "slot_taken");
  assert.equal((await book("d2", l.id, { start_at: at(600) })).status, 201, "free again when the night ends");
});

test("a driver's overnight pass is shown with the pass price in their bookings", async () => {
  const l = await makeListing({ overnight_price_per_night: 25000 });
  await overnight("d1", l.id);
  const [mine] = (await api("GET", "/api/bookings/mine", { user: "d1" })).body.bookings;
  assert.equal(mine.service_selected, "OVERNIGHT");
  assert.equal(mine.payment.amount_paise, 25000);
});

test("the driver can say they paid; only they can, and the host still confirms", async () => {
  const l = await makeListing();
  const b = (await book("d1", l.id)).body.booking;
  assert.equal(b.driver_paid_at, null);
  assert.equal((await api("POST", `/api/bookings/${b.id}/driver-paid`, { user: "d2" })).status, 404);
  const r = await api("POST", `/api/bookings/${b.id}/driver-paid`, { user: "d1" });
  assert.equal(r.status, 200);
  assert.ok(r.body.booking.driver_paid_at);
  assert.equal(r.body.booking.paid_confirmed_at, null);
  const host = (await api("GET", "/api/hosts/bookings", { user: "host1" })).body.bookings[0];
  assert.ok(host.driver_paid_at);
  await api("POST", `/api/bookings/${b.id}/cancel`, { user: "d1" });
  const c = (await book("d1", l.id, { start_at: inMinutes(600) })).body.booking;
  await api("POST", `/api/bookings/${c.id}/cancel`, { user: "d1" });
  assert.equal((await api("POST", `/api/bookings/${c.id}/driver-paid`, { user: "d1" })).status, 409);
});
