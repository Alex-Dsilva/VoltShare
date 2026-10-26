import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset, sql } from "./helpers.js";

beforeEach(reset);

const inMinutes = (m) => new Date(Date.now() + m * 60_000).toISOString();

const makeListing = async (user, o = {}) =>
  (await api("POST", "/api/hosts/onboard", {
    user,
    body: {
      title: `${user} dhaba`,
      address: "Maddur main road",
      landmark: "Opp. KMF dairy",
      latitude: 12.58,
      longitude: 77.05,
      services_offered: "PARKING_AND_CHARGING",
      charging_price_per_hr: 4000,
      parking_price_per_hr: 2000,
      photo_url: "https://cdn.example.com/a.jpg",
      upi_id: `${user}@okaxis`,
      phone: "9876543210",
      attest_connection: true,
      attest_safety: true,
      ...o,
    },
  })).body.listing;

const book = (user, listingId, start = 180) =>
  api("POST", "/api/bookings", {
    user,
    body: { listingId, service_selected: "PARKING_AND_CHARGING", start_at: inMinutes(start), duration_hours: 1, vehicle_reg: "KA01EV1234" },
  });

test("GET /api/me returns the signed-in profile and needs a login", async () => {
  const res = await api("GET", "/api/me", { user: "asha" });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ["email", "ev_model", "full_name", "id", "phone", "upi_id", "vehicle_reg"]);
  assert.equal(res.body.email, "asha@dev.local");
  assert.equal((await api("GET", "/api/me")).status, 401);
});

test("PUT /api/me round-trips and normalises the registration number", async () => {
  const put = await api("PUT", "/api/me", {
    user: "asha",
    body: { full_name: "Asha Rao", phone: "9876543210", ev_model: "Ola S1 Pro", vehicle_reg: "ka 01-ev1234", upi_id: "asha@okaxis" },
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.vehicle_reg, "KA01EV1234");
  const got = (await api("GET", "/api/me", { user: "asha" })).body;
  assert.deepEqual(got, put.body);
  assert.equal(got.full_name, "Asha Rao");
});

test("PUT /api/me rejects bad input and leaves the profile unchanged", async () => {
  const before = (await api("GET", "/api/me", { user: "asha" })).body;
  for (const body of [{ upi_id: "nope" }, { phone: "12345" }, { vehicle_reg: "HELLO" }, { full_name: "x".repeat(81) }, { full_name: 5 }, {}]) {
    const res = await api("PUT", "/api/me", { user: "asha", body });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error, "invalid_input");
  }
  assert.deepEqual((await api("GET", "/api/me", { user: "asha" })).body, before);
});

test("deleting an account removes personal data and frees the slots it held", async () => {
  const mine = await makeListing("leaver");
  const other = await makeListing("host2");
  const oldId = (await api("GET", "/api/me", { user: "leaver" })).body.id;
  await api("PUT", "/api/me", { user: "leaver", body: { full_name: "Leaving Person", vehicle_reg: "KA01EV1234" } });
  const guest = (await book("d1", mine.id)).body.booking; // someone booked the leaver's listing
  const own = (await book("leaver", other.id)).body.booking; // the leaver booked someone else's
  await api("POST", "/api/reports", { user: "leaver", body: { listingId: other.id, reportType: "WORKING", comment: "call me on 9876543210" } });

  assert.equal((await api("DELETE", "/api/me", { user: "leaver" })).status, 204);

  const [gone] = await sql("select full_name, email, phone, ev_model, vehicle_reg, upi_id, firebase_uid from users where id = $1", [oldId]);
  assert.equal(gone.full_name, "Deleted user");
  for (const col of ["email", "phone", "ev_model", "vehicle_reg", "upi_id"]) assert.equal(gone[col], null, col);
  assert.match(gone.firebase_uid, /^deleted:/);

  assert.deepEqual((await sql("select vehicle_reg from bookings where id = $1", [own.id]))[0], { vehicle_reg: null });
  assert.deepEqual((await sql("select comment from reports where listing_id = $1", [other.id]))[0], { comment: null });

  const ids = (await api("GET", "/api/listings")).body.listings.map((l) => l.id);
  assert.ok(!ids.includes(mine.id));
  const scrubbed = JSON.stringify((await api("GET", `/api/listings/${mine.id}`)).body);
  for (const secret of ["leaver dhaba", "Maddur", "KMF", "cdn.example.com", "12.58", "77.05"]) assert.ok(!scrubbed.includes(secret), secret);

  const statusOf = async (user, id) => (await api("GET", "/api/bookings/mine", { user })).body.bookings.find((b) => b.id === id).status;
  assert.equal(await statusOf("d1", guest.id), "CANCELLED");
  assert.equal((await sql("select status from bookings where id = $1", [own.id]))[0].status, "CANCELLED");
  assert.equal((await book("d1", other.id)).status, 201, "the slot the leaver held is free again");

  const fresh = (await api("GET", "/api/me", { user: "leaver" })).body;
  assert.notEqual(fresh.id, oldId);
  assert.equal(fresh.full_name, "leaver");
});

test("deleting needs a login and works for a brand-new account", async () => {
  assert.equal((await api("DELETE", "/api/me")).status, 401);
  assert.equal((await api("DELETE", "/api/me", { user: "newbie" })).status, 204);
});
