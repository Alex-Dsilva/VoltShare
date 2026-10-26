import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { SignJWT, generateKeyPair, exportJWK, createLocalJWKSet } from "jose";

process.env.NODE_ENV = "test";
process.env.DEV_AUTH = "1";
delete process.env.DATABASE_URL;
delete process.env.FIREBASE_PROJECT_ID;

const { init, query, resetForTests } = await import("../db.js");
const { makeVerifier, setVerifier, assertAuthConfig, requireUser } = await import("../auth.js");

const ISS = "https://securetoken.google.com/p";
const { publicKey, privateKey } = await generateKeyPair("RS256");
const jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: "RS256", kid: "k1" }] });
const verify = makeVerifier({ projectId: "p", jwks });

const token = ({ aud = "p", sub = "uid1", exp = "1h", alg = "RS256", key = privateKey, email } = {}) =>
  new SignJWT(email ? { email, name: "Asha" } : {})
    .setProtectedHeader({ alg, kid: "k1" })
    .setIssuer(ISS)
    .setAudience(aud)
    .setSubject(sub)
    .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
    .setExpirationTime(exp)
    .sign(key);

let server;
let base;
before(async () => {
  await init();
  const app = express();
  app.get("/me", requireUser, (req, res) => res.json({ id: req.user.id, email: req.user.email, full_name: req.user.full_name }));
  server = app.listen(0);
  server.unref();
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(async () => {
  await resetForTests();
  setVerifier(verify);
});

const get = (headers = {}) => fetch(`${base}/me`, { headers });

test("accepts a valid Firebase-shaped token", async () => {
  assert.deepEqual(await verify(await token()), { uid: "uid1", email: undefined, name: undefined });
});

test("rejects wrong audience", async () => {
  await assert.rejects(verify(await token({ aud: "other" })));
});

test("rejects expired token", async () => {
  await assert.rejects(verify(await token({ exp: Math.floor(Date.now() / 1000) - 60 })));
});

test("rejects an HS256 token signed with a shared secret", async () => {
  await assert.rejects(verify(await token({ alg: "HS256", key: new TextEncoder().encode("secret") })));
});

test("requireUser: no Authorization header -> 401", async () => {
  const res = await get();
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: "unauthorized" });
});

test("requireUser: garbage bearer token -> 401", async () => {
  assert.equal((await get({ authorization: "Bearer not-a-jwt" })).status, 401);
});

test("requireUser: valid token upserts exactly one user per uid", async () => {
  const headers = { authorization: `Bearer ${await token({ email: "asha@example.com" })}` };
  const first = await (await get(headers)).json();
  const second = await (await get(headers)).json();
  assert.equal(first.id, second.id);
  assert.equal(first.email, "asha@example.com");
  assert.equal(first.full_name, "Asha");
  assert.deepEqual(await query("select count(*)::int n from users"), [{ n: 1 }]);
});

test("dev bypass: x-dev-user works under test env", async () => {
  const res = await get({ "x-dev-user": "alice" });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).email, "alice@dev.local");
});

test("dev bypass: x-dev-user is ignored in production", async () => {
  process.env.NODE_ENV = "production";
  try {
    assert.equal((await get({ "x-dev-user": "alice" })).status, 401);
  } finally {
    process.env.NODE_ENV = "test";
  }
});

test("dev bypass: x-dev-user is ignored unless DEV_AUTH=1", async () => {
  delete process.env.DEV_AUTH;
  try {
    assert.equal((await get({ "x-dev-user": "alice" })).status, 401);
  } finally {
    process.env.DEV_AUTH = "1";
  }
});

test("assertAuthConfig throws in production without FIREBASE_PROJECT_ID only", () => {
  assert.doesNotThrow(assertAuthConfig);
  process.env.NODE_ENV = "production";
  try {
    assert.throws(assertAuthConfig, /FIREBASE_PROJECT_ID/);
    delete process.env.DEV_AUTH; // a Firebase project and DEV_AUTH may not be combined
    process.env.FIREBASE_PROJECT_ID = "p";
    assert.doesNotThrow(assertAuthConfig);
  } finally {
    process.env.NODE_ENV = "test";
    process.env.DEV_AUTH = "1";
    delete process.env.FIREBASE_PROJECT_ID;
  }
});

test("assertAuthConfig refuses DEV_AUTH together with a Firebase project", () => {
  process.env.FIREBASE_PROJECT_ID = "p";
  try {
    assert.throws(assertAuthConfig, /DEV_AUTH/);
  } finally {
    delete process.env.FIREBASE_PROJECT_ID;
  }
});
