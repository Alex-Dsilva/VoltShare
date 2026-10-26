import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset, sql, seedForTest } from "./helpers.js";

const ID = "lst-blr-01"; // seeded: Indiranagar, PARKING_AND_CHARGING, reliability 0.98

beforeEach(async () => {
  await reset();
  await seedForTest();
});

const ids = (res) => res.body.listings.map((l) => l.id);

test("nearby search is sorted and bounded", async () => {
  const res = await api("GET", "/api/listings?lat=12.9716&lng=77.5946&radiusKm=10");
  assert.equal(res.status, 200);
  assert.ok(res.body.listings.length > 0);
  const d = res.body.listings.map((l) => l.distance_km);
  assert.ok(d.every((x) => x <= 10));
  assert.deepEqual(d, [...d].sort((a, b) => a - b));
});

test("hides unreliable stations unless includeFlagged", async () => {
  await sql("update listings set reliability_score = 0.2 where id = $1", [ID]);
  assert.ok(!ids(await api("GET", "/api/listings")).includes(ID));
  assert.ok(ids(await api("GET", "/api/listings?includeFlagged=true")).includes(ID));
  await sql("update listings set reliability_score = 0.35 where id = $1", [ID]);
  assert.ok(ids(await api("GET", "/api/listings")).includes(ID));
});

test("hides offline stations but still serves them by id", async () => {
  await sql("update listings set available = false where id = $1", [ID]);
  assert.ok(!ids(await api("GET", "/api/listings")).includes(ID));
  assert.equal((await api("GET", `/api/listings/${ID}`)).body.id, ID);
});

test("serviceType=CHARGING_ONLY includes PARKING_AND_CHARGING and excludes PARKING_ONLY", async () => {
  await sql("update listings set services_offered = 'PARKING_ONLY' where id = $1", [ID]);
  const charging = await api("GET", "/api/listings?serviceType=CHARGING_ONLY");
  const parking = await api("GET", "/api/listings?serviceType=PARKING_ONLY");
  assert.ok(!ids(charging).includes(ID));
  assert.ok(ids(parking).includes(ID));
  assert.ok(charging.body.listings.some((l) => l.services_offered === "PARKING_AND_CHARGING"));
  assert.ok(charging.body.listings.every((l) => l.services_offered !== "PARKING_ONLY"));
});

test("empty production-like database serves nothing", async () => {
  await reset();
  assert.deepEqual((await api("GET", "/api/listings")).body, { count: 0, listings: [] });
});

test("public responses leak no private fields", async () => {
  const json = JSON.stringify([(await api("GET", "/api/listings")).body, (await api("GET", `/api/listings/${ID}`)).body]);
  assert.doesNotMatch(json, /"(upi_id|firebase_uid|email|phone)"\s*:/);
  assert.ok(!json.includes("98450 12345"), "seed host phone number leaked");
});

test("invalid query -> 400 invalid_query", async () => {
  for (const q of ["lat=abc&lng=77", "lat=91&lng=77", "lat=12&lng=181", "lat=12", "lat=12&lng=77&radiusKm=501", "lat=12&lng=77&radiusKm=0"]) {
    const res = await api("GET", `/api/listings?${q}`);
    assert.equal(res.status, 400, q);
    assert.equal(res.body.error, "invalid_query", q);
  }
});

test("verification badge is computed from recent reports, not just the stored value", async () => {
  await sql("update listings set verification_badge = 'UNVERIFIED_PUBLIC', last_pinged_at = null where id = $1", [ID]);
  const [a, b] = await sql("insert into users(firebase_uid) values ('r1'), ('r2') returning id");
  for (const u of [a, b]) {
    await sql("insert into reports(listing_id, user_id, report_type, is_operational) values ($1, $2, 'WORKING', true)", [ID, u.id]);
  }
  assert.equal((await api("GET", `/api/listings/${ID}`)).body.verification_badge, "COMMUNITY_VERIFIED");
  const listed = (await api("GET", "/api/listings")).body.listings.find((l) => l.id === ID);
  assert.equal(listed.verification_badge, "COMMUNITY_VERIFIED");
});

test("a recent host ping gives HOST_ACTIVE", async () => {
  await sql("update listings set verification_badge = 'UNVERIFIED_PUBLIC', last_pinged_at = now() where id = $1", [ID]);
  assert.equal((await api("GET", `/api/listings/${ID}`)).body.verification_badge, "HOST_ACTIVE");
});

test("listing detail shows recent reports without user ids", async () => {
  const [u] = await sql("insert into users(firebase_uid) values ('r1') returning id");
  await sql("insert into reports(listing_id, user_id, report_type, is_operational, comment) values ($1, $2, 'WORKING', true, 'all good')", [ID, u.id]);
  const { reports } = (await api("GET", `/api/listings/${ID}`)).body;
  assert.equal(reports.length, 1);
  assert.deepEqual(Object.keys(reports[0]).sort(), ["comment", "created_at", "report_type"]);
});

test("unknown id -> 404", async () => {
  const res = await api("GET", "/api/listings/nope");
  assert.equal(res.status, 404);
  assert.equal(res.body.error, "not_found");
});

test("health reports the database", async () => {
  const res = await api("GET", "/api/health");
  assert.equal(res.status, 200);
  assert.equal(res.body.db, "ok");
  assert.ok(res.body.listingsCount > 0);
});

test("compatible search still works", async () => {
  assert.equal((await api("GET", "/api/listings/compatible")).status, 200);
  assert.equal((await api("POST", "/api/listings/compatible", { body: {} })).status, 200);
});

test("compatibility search skips hidden and flagged stations", async () => {
  const stationIds = async () => (await api("GET", "/api/listings/compatible")).body.compatibleStations.map((s) => s.id);
  assert.ok((await stationIds()).includes(ID), "control: offered while healthy");
  await sql("update listings set reliability_score = 0.2 where id = $1", [ID]);
  assert.ok(!(await stationIds()).includes(ID), "hidden by reliability");
  await sql("update listings set reliability_score = 0.98, status = 'PHANTOM_FLAGGED' where id = $1", [ID]);
  assert.ok(!(await stationIds()).includes(ID), "phantom flagged");
  await sql("update listings set status = 'POWER_OUTAGE' where id = $1", [ID]);
  assert.ok(!(await stationIds()).includes(ID), "power outage");
});

test("public listings do not expose the host's name", async () => {
  const detail = (await api("GET", `/api/listings/${ID}`)).body;
  assert.deepEqual(Object.keys(detail.host), ["id"]);
  const json = JSON.stringify([(await api("GET", "/api/listings")).body, detail]);
  assert.ok(!json.includes("Arvind"), "seed host name leaked");
  assert.doesNotMatch(json, /"full_name"\s*:/);
});
