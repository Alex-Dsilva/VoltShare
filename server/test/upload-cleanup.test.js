import { test, before, beforeEach, afterEach, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { S3Client } from "@aws-sdk/client-s3";
import { api, reset, sql } from "./helpers.js";
import { setR2Client } from "../uploads.js";

const ENV = {
  R2_ACCOUNT_ID: "acct123",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
  R2_BUCKET: "ampere-photos",
  R2_PUBLIC_BASE: "https://cdn.ampere.example",
};

// A tiny stand-in for R2's S3 API: list returns whatever is stored, delete empties it.
let stored = [];
let failing = false;
let calls = [];
const fake = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    calls.push({ method: req.method, url: decodeURIComponent(req.url), body });
    if (failing) {
      res.statusCode = 500;
      return res.end("boom");
    }
    res.setHeader("content-type", "application/xml");
    if (req.method === "GET") {
      const keys = stored.map((k) => `<Contents><Key>${k}</Key></Contents>`).join("");
      return res.end(`<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated><KeyCount>${stored.length}</KeyCount>${keys}</ListBucketResult>`);
    }
    const deleted = stored.map((k) => `<Deleted><Key>${k}</Key></Deleted>`).join("");
    stored = [];
    res.end(`<?xml version="1.0"?><DeleteResult>${deleted}</DeleteResult>`);
  });
});
let port;
before(async () => {
  await new Promise((resolve) => fake.listen(0, "127.0.0.1", resolve));
  port = fake.address().port;
});
after(() => fake.close());

beforeEach(async () => {
  await reset();
  Object.assign(process.env, ENV);
  stored = [];
  failing = false;
  calls = [];
  setR2Client(new S3Client({
    region: "auto",
    endpoint: `http://127.0.0.1:${port}`,
    forcePathStyle: true,
    maxAttempts: 1,
    credentials: { accessKeyId: "k", secretAccessKey: "s" },
  }));
});
afterEach(() => {
  setR2Client(null);
  for (const k of Object.keys(ENV)) delete process.env[k];
});

const myId = async () => (await api("GET", "/api/me", { user: "leaver" })).body.id;

test("deleting an account removes the user's uploaded photos from R2", async () => {
  const id = await myId();
  stored = [`uploads/${id}/a.jpg`, `uploads/${id}/b.png`];
  assert.equal((await api("DELETE", "/api/me", { user: "leaver" })).status, 204);
  const list = calls.find((c) => c.method === "GET");
  assert.ok(list.url.includes(`prefix=uploads/${id}/`), list.url);
  const del = calls.find((c) => c.method === "POST");
  assert.ok(del.url.includes("delete"), del.url);
  assert.ok(del.body.includes(`uploads/${id}/a.jpg`) && del.body.includes(`uploads/${id}/b.png`), del.body);
  assert.deepEqual(stored, []);
});

test("an R2 outage does not block account deletion", async () => {
  const id = await myId();
  failing = true;
  assert.equal((await api("DELETE", "/api/me", { user: "leaver" })).status, 204);
  const [row] = await sql("select email, firebase_uid from users where id = $1", [id]);
  assert.equal(row.email, null);
  assert.match(row.firebase_uid, /^deleted:/);
});

test("without R2 configured nothing is called", async () => {
  for (const k of Object.keys(ENV)) delete process.env[k];
  setR2Client(null);
  assert.equal((await api("DELETE", "/api/me", { user: "leaver" })).status, 204);
  assert.deepEqual(calls, []);
});
