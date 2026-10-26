// Child process for pool.test.js: opens the real pg Pool, then sits idle while the parent kills the database.
process.env.NODE_ENV = "test";
const { init, query } = await import("../db.js");
await init();
await query("select 1");
console.log("ready");
await new Promise((resolve) => setTimeout(resolve, 1500));
console.log("alive");
process.exit(0);
