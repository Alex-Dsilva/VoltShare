import { once } from "node:events";

process.env.NODE_ENV = "test";
process.env.DEV_AUTH = "1";
// In-memory database unless a real one is named explicitly (see README: running the suite on Postgres).
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
else delete process.env.DATABASE_URL;
delete process.env.FIREBASE_PROJECT_ID;

const { app } = await import("../index.js");
const db = await import("../db.js");
const { seed } = await import("../seed.js");

await db.init();

const server = app.listen(0);
server.unref();
if (!server.listening) await once(server, "listening");
const base = `http://127.0.0.1:${server.address().port}`;

// user = dev-auth name sent as x-dev-user; omit for an anonymous call.
export async function api(method, path, { user, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(user && { "x-dev-user": user }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // leave non-JSON bodies as text
  }
  return { status: res.status, body: parsed };
}

const { resetRateLimits } = await import("../http.js");
export const reset = async () => {
  resetRateLimits();
  await db.resetForTests();
};
export const sql = db.query;
export const seedForTest = seed;
