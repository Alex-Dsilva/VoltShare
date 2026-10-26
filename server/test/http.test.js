import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { rateLimit, resetRateLimits } from "../http.js";

beforeEach(resetRateLimits);

async function start(limiter) {
  const app = express();
  app.get("/x", (req, res, next) => {
    req.user = { id: req.get("x-user") };
    next();
  }, limiter, (req, res) => res.json({ ok: true }));
  const server = app.listen(0, "127.0.0.1");
  server.unref();
  if (!server.listening) await once(server, "listening");
  return (user) => fetch(`http://127.0.0.1:${server.address().port}/x`, { headers: { "x-user": user } });
}

test("allows up to max requests per user, then answers 429 with Retry-After", async () => {
  const hit = await start(rateLimit("t", 2, 60_000));
  assert.equal((await hit("a")).status, 200);
  assert.equal((await hit("a")).status, 200);
  const blocked = await hit("a");
  assert.equal(blocked.status, 429);
  assert.deepEqual(await blocked.json(), { error: "rate_limited" });
  assert.ok(Number(blocked.headers.get("retry-after")) >= 1);
});

test("users are counted separately", async () => {
  const hit = await start(rateLimit("t", 1, 60_000));
  assert.equal((await hit("a")).status, 200);
  assert.equal((await hit("a")).status, 429);
  assert.equal((await hit("b")).status, 200);
});

test("requests are allowed again once the window has passed", async () => {
  const hit = await start(rateLimit("t", 1, 100));
  assert.equal((await hit("a")).status, 200);
  assert.equal((await hit("a")).status, 429);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal((await hit("a")).status, 200);
});
