import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.NODE_ENV = "test";
delete process.env.DATABASE_URL;

const { init, query, tx, resetForTests } = await import("../db.js");
const { seed } = await import("../seed.js");
const { INITIAL_LISTINGS } = await import("../data/seedListings.js");

beforeEach(async () => {
  await init();
  await resetForTests();
});

const count = async (table) => (await query(`select count(*)::int n from ${table}`))[0].n;

test("init() is idempotent", async () => {
  await init();
  await init();
  assert.deepEqual(await query("select count(*)::int n from users"), [{ n: 0 }]);
});

test("tx rolls back when the callback throws", async () => {
  await assert.rejects(
    tx(async (q) => {
      await q("insert into users(firebase_uid) values ('rollback-me')");
      throw new Error("boom");
    }),
    /boom/,
  );
  assert.equal(await count("users"), 0);
});

test("tx commits when the callback returns", async () => {
  await tx(async (q) => {
    await q("insert into users(firebase_uid) values ('keep-me')");
  });
  assert.equal(await count("users"), 1);
});

test("production without DATABASE_URL refuses to start", async () => {
  process.env.NODE_ENV = "production";
  try {
    await assert.rejects(init(), /DATABASE_URL/);
  } finally {
    process.env.NODE_ENV = "test";
  }
});

test("seed loads every INITIAL_LISTINGS entry once", async () => {
  assert.equal(await seed(), INITIAL_LISTINGS.length);
  await seed();
  assert.equal(await count("listings"), INITIAL_LISTINGS.length);
  const orphans = await query(
    "select count(*)::int n from listings l left join users u on u.id = l.host_id where u.id is null",
  );
  assert.equal(orphans[0].n, 0);
});

test("resetForTests refuses outside test", async () => {
  process.env.NODE_ENV = "production";
  try {
    await assert.rejects(resetForTests());
  } finally {
    process.env.NODE_ENV = "test";
  }
});

test("outside tests the in-memory database needs DEV_AUTH=1", async () => {
  process.env.NODE_ENV = "staging";
  delete process.env.DEV_AUTH;
  try {
    await assert.rejects(init(), /DATABASE_URL/);
    process.env.DEV_AUTH = "1";
    await init(); // an explicit local dev run is still allowed
  } finally {
    process.env.NODE_ENV = "test";
    delete process.env.DEV_AUTH;
  }
});
