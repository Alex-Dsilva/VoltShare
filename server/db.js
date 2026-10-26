import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

// shortcut: no migration tool, schema.sql is idempotent; add guarded ALTERs for changes, adopt a migration tool at the first destructive change.
const schema = readFileSync(fileURLToPath(new URL("./schema.sql", import.meta.url)), "utf8");

let backend;

async function open() {
  if (process.env.DATABASE_URL) {
    // Neon wakes from autosuspend, so the first connection can be slow.
    // idleTimeoutMillis sits below Neon's ~5 min suspend so idle clients are retired before the server drops them.
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 15000, idleTimeoutMillis: 30000 });
    // Neon closes idle connections; without a listener that 'error' event would crash the whole process.
    pool.on("error", (err) => console.error("idle database client error:", err.message));
    return {
      ephemeral: false,
      exec: (sql) => pool.query(sql),
      query: async (sql, params) => (await pool.query(sql, params)).rows,
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const out = await fn(async (sql, params) => (await client.query(sql, params)).rows);
          await client.query("COMMIT");
          return out;
        } catch (err) {
          await client.query("ROLLBACK").catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  return {
    ephemeral: true,
    exec: (sql) => db.exec(sql),
    query: async (sql, params) => (await db.query(sql, params)).rows,
    tx: (fn) => db.transaction((t) => fn(async (sql, params) => (await t.query(sql, params)).rows)),
  };
}

const need = () => {
  if (!backend) throw new Error("db not initialised: call init() first");
  return backend;
};

export async function init() {
  // The throwaway in-memory database is for tests and an explicit local run only, so a host that forgot
  // DATABASE_URL (or NODE_ENV) fails loudly instead of quietly serving demo stations that vanish on restart.
  const inMemoryAllowed = process.env.NODE_ENV === "test" || (process.env.DEV_AUTH === "1" && process.env.NODE_ENV !== "production");
  if (!process.env.DATABASE_URL && !inMemoryAllowed) {
    throw new Error("DATABASE_URL is required (DEV_AUTH=1 allows a throwaway in-memory database for local runs only)");
  }
  backend ??= await open();
  await backend.exec(schema);
}

export const isEphemeral = () => backend?.ephemeral === true;
export const query = (sql, params = []) => need().query(sql, params);
export const tx = (fn) => need().tx(fn);

export async function resetForTests() {
  // Never wipe a real database unless it was declared as the test database on purpose.
  const declaredTestDb = Boolean(process.env.TEST_DATABASE_URL) && process.env.TEST_DATABASE_URL === process.env.DATABASE_URL;
  if (process.env.NODE_ENV !== "test" || !(need().ephemeral || declaredTestDb)) {
    throw new Error("resetForTests only runs on the in-memory database or the one named in TEST_DATABASE_URL");
  }
  await backend.exec("truncate table reports, bookings, listings, users restart identity cascade");
}
