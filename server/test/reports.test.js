import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset, sql } from "./helpers.js";

beforeEach(reset);

const makeListing = async () =>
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
      attest_connection: true,
      attest_safety: true,
    },
  })).body.listing;

const report = (user, listingId, reportType = "POWER_CUT", o = {}) =>
  api("POST", "/api/reports", { user, body: { listingId, reportType, ...o } });
const state = async (id) => (await sql("select status, reliability_score from listings where id = $1", [id]))[0];
const listedIds = async () => (await api("GET", "/api/listings")).body.listings.map((l) => l.id);

test("three negative reports from three people flag the station and hide it", async () => {
  const l = await makeListing();
  await report("a", l.id);
  await report("b", l.id);
  const third = await report("c", l.id);
  assert.equal(third.status, 201);
  assert.deepEqual(await state(l.id), { status: "POWER_OUTAGE", reliability_score: 0 });
  assert.ok(!(await listedIds()).includes(l.id));
  assert.deepEqual(third.body.listing, { id: l.id, status: "POWER_OUTAGE", reliability_score: 0 });
  assert.ok(third.body.backupRouting, "traffic is routed to backups when the station is flagged");
});

test("a phantom report in the streak marks the station PHANTOM_FLAGGED", async () => {
  const l = await makeListing();
  await report("a", l.id, "BROKEN_SOCKET");
  await report("b", l.id, "PHANTOM_STATION");
  await report("c", l.id, "POWER_CUT");
  assert.equal((await state(l.id)).status, "PHANTOM_FLAGGED");
});

test("one account cannot flag a station on its own", async () => {
  const l = await makeListing();
  await report("a", l.id);
  await sql("update reports set created_at = now() - interval '13 hours'");
  assert.equal((await report("a", l.id)).status, 201);
  await report("b", l.id);
  assert.notEqual((await state(l.id)).status, "POWER_OUTAGE");
});

test("the same user cannot report the same station twice within 12 hours", async () => {
  const l = await makeListing();
  assert.equal((await report("a", l.id)).status, 201);
  const again = await report("a", l.id, "WORKING");
  assert.equal(again.status, 409);
  assert.equal(again.body.error, "already_reported");
  assert.equal((await sql("select count(*)::int n from reports"))[0].n, 1);
});

test("a host cannot report their own station", async () => {
  const l = await makeListing();
  const res = await report("host1", l.id, "WORKING");
  assert.equal(res.status, 403);
  assert.equal(res.body.error, "own_listing");
});

test("a working report raises reliability and verifies the station", async () => {
  const l = await makeListing();
  await sql("update listings set reliability_score = 0.5 where id = $1", [l.id]);
  const res = await report("a", l.id, "WORKING");
  assert.deepEqual(res.body.listing, { id: l.id, status: "VERIFIED_WORKING", reliability_score: 0.7 });
  assert.equal(res.body.backupRouting, null);
});

test("two positive check-ins earn the COMMUNITY_VERIFIED badge", async () => {
  const l = await makeListing();
  await report("a", l.id, "WORKING");
  await report("b", l.id, "OCCUPIED");
  assert.equal((await api("GET", `/api/listings/${l.id}`)).body.verification_badge, "COMMUNITY_VERIFIED");
});

test("bad reports are rejected", async () => {
  const l = await makeListing();
  assert.equal((await report("a", l.id, "TELEPORT")).status, 400);
  assert.equal((await report("a", l.id, "WORKING", { comment: "x".repeat(201) })).status, 400);
  assert.equal((await report("a", undefined)).status, 400);
  assert.equal((await report("a", "no-such-listing")).status, 404);
  assert.equal((await api("POST", "/api/reports", { body: { listingId: l.id, reportType: "WORKING" } })).status, 401);
  assert.equal((await sql("select count(*)::int n from reports"))[0].n, 0);
});

const backdate = (hours) => sql("update reports set created_at = created_at - make_interval(hours => $1::int)", [hours]);

test("one account's repeated reports do not keep lowering the score", async () => {
  const l = await makeListing();
  for (let i = 0; i < 3; i++) {
    assert.equal((await report("griefer", l.id)).status, 201);
    await backdate(13);
  }
  assert.deepEqual(await state(l.id), { status: "UNVERIFIED", reliability_score: 0.75 });
  assert.ok((await listedIds()).includes(l.id));
});

test("one account's repeated working reports do not keep raising the score", async () => {
  const l = await makeListing();
  await sql("update listings set reliability_score = 0.5 where id = $1", [l.id]);
  await report("friend", l.id, "WORKING");
  await backdate(13);
  assert.equal((await report("friend", l.id, "WORKING")).status, 201);
  assert.equal((await state(l.id)).reliability_score, 0.7);
});

test("an account's report counts for the score again after 7 days", async () => {
  const l = await makeListing();
  await report("a", l.id);
  await backdate(8 * 24);
  await report("a", l.id);
  assert.equal((await state(l.id)).reliability_score, 0.5);
});

test("one account's repeated check-ins do not earn the community badge", async () => {
  const l = await makeListing();
  await report("a", l.id, "WORKING");
  await backdate(13);
  await report("a", l.id, "WORKING");
  const badge = async () => (await api("GET", `/api/listings/${l.id}`)).body.verification_badge;
  assert.notEqual(await badge(), "COMMUNITY_VERIFIED");
  await report("b", l.id, "WORKING");
  assert.equal(await badge(), "COMMUNITY_VERIFIED");
});
