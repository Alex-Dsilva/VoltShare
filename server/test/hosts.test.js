import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset, sql } from "./helpers.js";

beforeEach(reset);

const body = (o = {}) => ({
  title: "Sri Ganesh Dhaba",
  address: "NH-275, Maddur",
  landmark: "Opp. KMF dairy",
  latitude: 12.58,
  longitude: 77.05,
  services_offered: "PARKING_AND_CHARGING",
  charging_price_per_hr: 4000,
  parking_price_per_hr: 2000,
  socket_type: "16A Heavy Duty",
  photo_url: "https://cdn.example.com/uploads/u/a.jpg",
  upi_id: "ganesh@okaxis",
  phone: "9876543210",
  attest_connection: true,
  attest_safety: true,
  ...o,
});

const onboard = async (user = "host1", o) => (await api("POST", "/api/hosts/onboard", { user, body: body(o) })).body.listing;
const listedIds = async (q = "") => (await api("GET", `/api/listings${q}`)).body.listings.map((l) => l.id);

test("onboarding creates a visible HOST_ACTIVE listing and stores the payout details on the user", async () => {
  const res = await api("POST", "/api/hosts/onboard", { user: "host1", body: body() });
  assert.equal(res.status, 201);
  const { listing } = res.body;
  assert.equal(listing.verification_badge, "HOST_ACTIVE");
  assert.equal(listing.available, true);
  assert.ok((await listedIds()).includes(listing.id));
  const [host] = await sql("select upi_id, phone from users where id = $1", [listing.host.id]);
  assert.deepEqual(host, { upi_id: "ganesh@okaxis", phone: "9876543210" });
});

test("onboarding needs a login", async () => {
  assert.equal((await api("POST", "/api/hosts/onboard", { body: body() })).status, 401);
});

test("onboarding rejects bad input with invalid_input and a message", async () => {
  for (const o of [{ charging_price_per_hr: 1999 }, { charging_price_per_hr: 12100 }, { parking_price_per_hr: 8100 }, { upi_id: "nope" }, { attest_safety: false }, { attest_connection: false }]) {
    const res = await api("POST", "/api/hosts/onboard", { user: "host1", body: body(o) });
    assert.equal(res.status, 400, JSON.stringify(o));
    assert.equal(res.body.error, "invalid_input");
    assert.ok(res.body.message);
  }
  assert.deepEqual(await listedIds(), []);
});

test("price boundaries are accepted", async () => {
  assert.equal((await api("POST", "/api/hosts/onboard", { user: "h1", body: body({ charging_price_per_hr: 2000, parking_price_per_hr: 1000 }) })).status, 201);
  assert.equal((await api("POST", "/api/hosts/onboard", { user: "h2", body: body({ charging_price_per_hr: 12000, parking_price_per_hr: 8000 }) })).status, 201);
});

test("UPI id and phone never appear in public responses", async () => {
  const listing = await onboard();
  const json = JSON.stringify([(await api("GET", "/api/listings")).body, (await api("GET", `/api/listings/${listing.id}`)).body, listing]);
  assert.ok(!json.includes("ganesh@okaxis"));
  assert.ok(!json.includes("9876543210"));
});

test("only the owner can edit a listing", async () => {
  const { id } = await onboard("host1");
  assert.equal((await api("PATCH", `/api/hosts/listings/${id}`, { user: "other", body: { available: false } })).status, 404);
  assert.equal((await api("PATCH", `/api/hosts/listings/${id}`, { body: { available: false } })).status, 401);
});

test("going offline removes the listing from discovery", async () => {
  const { id } = await onboard("host1");
  const res = await api("PATCH", `/api/hosts/listings/${id}`, { user: "host1", body: { available: false } });
  assert.equal(res.status, 200);
  assert.equal(res.body.listing.available, false);
  assert.ok(!(await listedIds()).includes(id));
});

test("price edits are validated against the limits", async () => {
  const { id } = await onboard("host1");
  const patch = (b) => api("PATCH", `/api/hosts/listings/${id}`, { user: "host1", body: b });
  assert.equal((await patch({ charging_price_per_hr: 2000 })).body.listing.charging_price_per_hr, 2000);
  assert.equal((await patch({ charging_price_per_hr: 1999 })).status, 400);
  assert.equal((await patch({ parking_price_per_hr: 8001 })).status, 400);
  assert.equal((await patch({})).status, 400);
  assert.equal((await patch({ available: "yes" })).status, 400);
});

test("a service the listing does not offer cannot be priced", async () => {
  const { id } = await onboard("host1", { services_offered: "PARKING_ONLY" });
  const res = await api("PATCH", `/api/hosts/listings/${id}`, { user: "host1", body: { charging_price_per_hr: 4000 } });
  assert.equal(res.status, 400);
});

test("my listings include offline ones and only mine", async () => {
  const { id } = await onboard("host1");
  await api("PATCH", `/api/hosts/listings/${id}`, { user: "host1", body: { available: false } });
  assert.deepEqual((await api("GET", "/api/hosts/listings", { user: "host1" })).body.listings.map((l) => l.id), [id]);
  assert.deepEqual((await api("GET", "/api/hosts/listings", { user: "other" })).body.listings, []);
});

test("a host ping revives a flagged station", async () => {
  const { id } = await onboard("host1");
  await sql("update listings set reliability_score = 0, status = 'POWER_OUTAGE' where id = $1", [id]);
  assert.ok(!(await listedIds()).includes(id));
  const res = await api("POST", "/api/hosts/ping", { user: "host1", body: { listingId: id } });
  assert.equal(res.status, 200);
  assert.ok((await listedIds()).includes(id));
  const [row] = await sql("select reliability_score, status from listings where id = $1", [id]);
  assert.deepEqual(row, { reliability_score: 0.5, status: "UNVERIFIED" });
});

test("a ping never lowers a healthy reliability score", async () => {
  const { id } = await onboard("host1");
  await api("POST", "/api/hosts/ping", { user: "host1", body: { listingId: id } });
  assert.equal((await sql("select reliability_score from listings where id = $1", [id]))[0].reliability_score, 1);
});

test("only the owner can ping", async () => {
  const { id } = await onboard("host1");
  assert.equal((await api("POST", "/api/hosts/ping", { user: "other", body: { listingId: id } })).status, 404);
});

test("a ping reporting a dead socket takes the listing offline", async () => {
  const { id } = await onboard("host1");
  await api("POST", "/api/hosts/ping", { user: "host1", body: { listingId: id, socketActive: false } });
  assert.ok(!(await listedIds()).includes(id));
});

test("a host-created listing does not break compatibility search", async () => {
  await onboard("host1", { latitude: 12.9716, longitude: 77.5946 });
  const res = await api("GET", "/api/listings/compatible");
  assert.equal(res.status, 200);
  assert.ok(res.body.compatibleStations.length >= 1);
});

test("a host cannot create more than 10 listings", async () => {
  for (let i = 0; i < 10; i++) {
    assert.equal((await api("POST", "/api/hosts/onboard", { user: "host1", body: body({ title: `Place ${i}` }) })).status, 201);
  }
  const res = await api("POST", "/api/hosts/onboard", { user: "host1", body: body() });
  assert.equal(res.status, 409);
  assert.equal(res.body.error, "too_many_listings");
  assert.equal((await api("POST", "/api/hosts/onboard", { user: "host2", body: body() })).status, 201);
});

test("a place offering both services can list an overnight pass", async () => {
  const listing = await onboard("host1", { overnight_price_per_night: 25000 });
  assert.equal(listing.overnight_price_per_night, 25000);
  const plain = await onboard("host2");
  assert.equal(plain.overnight_price_per_night, 0);
});

test("the overnight pass is refused outside its limits and for places that do not offer both", async () => {
  for (const o of [{ overnight_price_per_night: 14999 }, { overnight_price_per_night: 30001 }, { services_offered: "PARKING_ONLY", overnight_price_per_night: 25000 }]) {
    const res = await api("POST", "/api/hosts/onboard", { user: "host1", body: body(o) });
    assert.equal(res.status, 400, JSON.stringify(o));
    assert.equal(res.body.error, "invalid_input");
  }
});

test("a host can set, change and switch off the overnight pass", async () => {
  const { id } = await onboard("host1");
  const patch = (b) => api("PATCH", `/api/hosts/listings/${id}`, { user: "host1", body: b });
  assert.equal((await patch({ overnight_price_per_night: 20000 })).body.listing.overnight_price_per_night, 20000);
  assert.equal((await patch({ overnight_price_per_night: 14999 })).status, 400);
  assert.equal((await patch({ overnight_price_per_night: 30001 })).status, 400);
  assert.equal((await patch({ overnight_price_per_night: 0 })).body.listing.overnight_price_per_night, 0);
});

test("a charging-only or parking-only place cannot set an overnight pass", async () => {
  const { id } = await onboard("host1", { services_offered: "PARKING_ONLY" });
  const res = await api("PATCH", `/api/hosts/listings/${id}`, { user: "host1", body: { overnight_price_per_night: 25000 } });
  assert.equal(res.status, 400);
});

test("a parking-only place can list without the electricity-connection attestation", async () => {
  const { attest_connection, ...rest } = body({ services_offered: "PARKING_ONLY" });
  const res = await api("POST", "/api/hosts/onboard", { user: "host1", body: rest });
  assert.equal(res.status, 201);
  assert.equal(attest_connection, true);
});
