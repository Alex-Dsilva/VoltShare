import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const freePort = () =>
  new Promise((resolve) => {
    const probe = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

// Neon suspends after ~5 idle minutes and drops its connections; pg then emits 'error' on idle pool
// clients, which crashes the process unless the pool has an error listener.
test("the process survives the database dropping idle connections", async () => {
  const port = await freePort();
  const server = new PGLiteSocketServer({ db: new PGlite(), port, host: "127.0.0.1", maxConnections: 5 });
  await server.start();
  const child = spawn(process.execPath, [fileURLToPath(new URL("./pool-child.mjs", import.meta.url))], {
    env: { ...process.env, DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${port}/postgres` },
  });
  let out = "";
  let err = "";
  let stopped = false;
  child.stdout.on("data", (d) => {
    out += d;
    if (out.includes("ready") && !stopped) {
      stopped = true;
      server.stop();
    }
  });
  child.stderr.on("data", (d) => (err += d));
  const code = await new Promise((resolve) => child.on("exit", resolve));
  await server.stop().catch(() => {});
  assert.equal(code, 0, err.split("\n").slice(0, 6).join("\n"));
  assert.match(out, /alive/);
});
