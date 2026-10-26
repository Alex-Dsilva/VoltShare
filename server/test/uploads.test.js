import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { api, reset } from "./helpers.js";

const ENV = {
  R2_ACCOUNT_ID: "acct123",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
  R2_BUCKET: "ampere-photos",
  R2_PUBLIC_BASE: "https://cdn.ampere.example",
};

beforeEach(async () => {
  await reset();
  Object.assign(process.env, ENV);
});
afterEach(() => {
  for (const k of Object.keys(ENV)) delete process.env[k];
});

const presign = (body, user = "asha") => api("POST", "/api/uploads/presign", { user, body });

test("returns a signed upload URL on the account's R2 endpoint", async () => {
  const res = await presign({ content_type: "image/jpeg", size: 123_456 });
  assert.equal(res.status, 200);
  const url = new URL(res.body.upload_url);
  assert.equal(url.host, "acct123.r2.cloudflarestorage.com");
  assert.ok(url.pathname.startsWith("/ampere-photos/uploads/"));
  assert.ok(url.searchParams.get("X-Amz-Signature"));
  assert.equal(url.searchParams.get("X-Amz-Expires"), "300");
  assert.equal(res.body.expires_in, 300);

  const me = (await api("GET", "/api/me", { user: "asha" })).body;
  assert.match(res.body.key, new RegExp(`^uploads/${me.id}/[0-9a-f-]{36}\\.jpg$`));
  assert.equal(res.body.public_url, `https://cdn.ampere.example/${res.body.key}`);
});

test("the content type and size are part of the signature", async () => {
  const url = new URL((await presign({ content_type: "image/png", size: 99 })).body.upload_url);
  const signed = url.searchParams.get("X-Amz-SignedHeaders").split(";");
  assert.ok(signed.includes("content-type"), "an attacker could upload HTML under an image URL");
  assert.ok(signed.includes("content-length"));
});

test("png and webp get their own extensions", async () => {
  assert.match((await presign({ content_type: "image/png", size: 1 })).body.key, /\.png$/);
  assert.match((await presign({ content_type: "image/webp", size: 1 })).body.key, /\.webp$/);
});

test("every request gets a fresh key", async () => {
  const a = (await presign({ content_type: "image/jpeg", size: 1 })).body.key;
  const b = (await presign({ content_type: "image/jpeg", size: 1 })).body.key;
  assert.notEqual(a, b);
});

test("rejects unsupported types and bad sizes", async () => {
  for (const body of [
    { content_type: "image/gif", size: 10 },
    { content_type: "text/html", size: 10 },
    { size: 10 },
    { content_type: "image/jpeg" },
    { content_type: "image/jpeg", size: 0 },
    { content_type: "image/jpeg", size: 5_000_001 },
    { content_type: "image/jpeg", size: 1.5 },
    { content_type: "image/jpeg", size: "100" },
  ]) {
    const res = await presign(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error, "invalid_input");
  }
  assert.equal((await presign({ content_type: "image/jpeg", size: 5_000_000 })).status, 200);
});

test("503 when R2 is not configured", async () => {
  delete process.env.R2_SECRET_ACCESS_KEY;
  const res = await presign({ content_type: "image/jpeg", size: 10 });
  assert.equal(res.status, 503);
  assert.equal(res.body.error, "uploads_not_configured");
});

test("needs a login", async () => {
  assert.equal((await api("POST", "/api/uploads/presign", { body: { content_type: "image/jpeg", size: 10 } })).status, 401);
});

test("an uploaded photo's public_url is accepted by onboarding, other hosts are not", async () => {
  const { public_url } = (await presign({ content_type: "image/jpeg", size: 10 }, "host1")).body;
  const listing = (photo_url) => ({
    title: "Dhaba", latitude: 12.58, longitude: 77.05, services_offered: "PARKING_ONLY", parking_price_per_hr: 2000,
    photo_url, upi_id: "host1@okaxis", attest_connection: true, attest_safety: true,
  });
  assert.equal((await api("POST", "/api/hosts/onboard", { user: "host1", body: listing(public_url) })).status, 201);
  assert.equal((await api("POST", "/api/hosts/onboard", { user: "host1", body: listing("https://evil.example.com/a.jpg") })).status, 400);
});

test("presign is rate limited per user", async () => {
  for (let i = 0; i < 30; i++) assert.equal((await presign({ content_type: "image/jpeg", size: 1 }, "spammer")).status, 200);
  const res = await presign({ content_type: "image/jpeg", size: 1 }, "spammer");
  assert.equal(res.status, 429);
  assert.equal(res.body.error, "rate_limited");
  assert.equal((await presign({ content_type: "image/jpeg", size: 1 }, "someone-else")).status, 200);
});
