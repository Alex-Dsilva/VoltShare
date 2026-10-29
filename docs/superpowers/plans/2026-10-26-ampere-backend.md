# Ampere Backend v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the in-memory Express prototype in `server/` into a real, authenticated, database-backed API that the Flutter app can call, runnable on free tiers.

**Architecture:** Keep the existing Express 4 server and its stateless engines (pricing, verification, backups, EV database). Replace the in-memory arrays with Postgres through `pg` (Neon in production, PGlite in-memory for dev and tests), verify Firebase ID tokens with `jose`, and mount the new stateful routes in a router that `server/index.js` composes. Payment in v1 is direct UPI: the API returns the host's UPI details to the booking driver and the host confirms receipt.

**Tech Stack:** Node 24 ESM, Express 4, `pg`, `jose`, `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (R2 presigned uploads), `@electric-sql/pglite` (dev/test only), `node:test`.

**Spec:** `docs/superpowers/specs/2026-10-26-ampere-market-ready-plan.md` (§4 decisions, §5 legal, §6 payments, §7 scope). This plan covers its M0 server side and M1. The Flutter app (M2-M3) and Play release (M4-M5) get their own plans once this API exists.

**Deviation from the spec:** the spec says "Prisma". This plan uses plain `pg` + one SQL file instead: about six tables, no generate step, no engine binary on the free host, and PGlite runs the same SQL in tests with nothing to install. Task 9 updates the spec.

## Global Constraints

- Free services only: Neon Postgres free plan, Cloudflare R2 free tier, a free Node host (Render), Firebase Auth on the Spark plan with **Google Sign-In only (no phone OTP, no SMS)**.
- Money is integer paise everywhere. Price limits: charging 2000-12000 paise (₹20-₹120/hr), parking 1000-8000 paise (₹10-₹80/hr), both inclusive.
- A booking has a start and end time. Overlapping bookings on the same listing are rejected; back-to-back (end == start) is allowed. A `CONFIRMED` booking with no check-in 15 minutes after its start no longer blocks the slot.
- Hosts see a driver's vehicle registration number only: never the driver's name, email or phone. Public listing responses never contain a host's UPI ID, phone, email or Firebase uid.
- Map discovery hides stations with `reliability_score < 0.35` unless `includeFlagged=true`, and hides `available = false` stations.
- Payment is direct UPI. No Razorpay or gateway code, no Platform Points, and `server/taxEngine.js` is not called from any booking path.
- Production must refuse to start without `DATABASE_URL` and `FIREBASE_PROJECT_ID`. Fake seed stations must never be written to a production database.
- Do not modify `src/` (the React prototype) or the root scripts `test-suite.js` / `bdd-test-suite.js`.
- Errors are JSON `{ "error": "<snake_case_code>", "message": "<optional human text>" }`.
- Never commit secrets. Use `git add <explicit paths>`, never `git add -A` (the repo has untracked `node_modules/` and `dist/`). Commit steps run only if the founder has said commits are wanted: ask once before Task 1, and work on branch `feat/backend-v1`.

## Review Focus

1. **Fake seed stations in production** (phantom chargers, the exact problem the product exists to solve): an empty production DB must serve `count: 0`, and seeding happens only in the in-memory dev DB. Tested in Task 3.
2. **A flagged station can never recover:** a station below 0.35 is hidden, so no driver reports it working again. A host "ping" must make it visible again. Tested in Task 4.
3. **One account kills a station, or a host boosts their own:** repeated reports by one user count once, and a host cannot report their own station. Tested in Task 6.
4. **Slot edges:** two simultaneous bookings for one slot give exactly one winner; adjacent slots are allowed; a no-show frees the slot; check-in only inside its window; a driver cannot hoard slots (max 3 active). Tested in Task 5.
5. **Personal data in public or host-facing responses** (host UPI/phone/email, driver identity). Tested in Tasks 3 and 5.

---

## File Structure

| Path | Responsibility |
|------|----------------|
| `server/db.js` | `query`, `tx`, `init`, `resetForTests`; picks `pg` or PGlite |
| `server/schema.sql` | idempotent `create table if not exists` for all tables |
| `server/seed.js` | loads `INITIAL_LISTINGS` into the DB (dev only) |
| `server/auth.js` | Firebase token verifier, `requireUser`, dev bypass |
| `server/http.js` | async handler wrapper `h`, `errorHandler` |
| `server/validate.js` | pure input validators and `PRICE_LIMITS` |
| `server/listings.js` | listing queries, `rowToListing`, `listingsRouter` |
| `server/hosts.js` | host onboarding, edit, ping, `hostsRouter` |
| `server/bookings.js` | booking logic and `bookingsRouter` (also `GET /api/hosts/bookings`) |
| `server/reports.js` | crowd reports, `reportsRouter` |
| `server/me.js` | profile and account deletion, `meRouter` |
| `server/uploads.js` | R2 presigned upload URLs, `uploadsRouter` |
| `server/index.js` | modify: remove in-memory state and old handlers, mount routers, export `app` |
| `server/test/*.test.js` | `node:test` files; `server/test/helpers.js` shared harness |
| `prisma/` | delete (stale, unused) |

---

### Task 1: Database foundation

**Files:**
- Create: `.gitignore`, `server/db.js`, `server/schema.sql`, `server/seed.js`, `server/test/db.test.js`
- Modify: `package.json`
- Delete: `prisma/`

**Interfaces:**
- Produces: `query(sql, params?) -> Promise<any[]>` (rows); `tx(fn: (q: typeof query) => Promise<T>) -> Promise<T>` (commit, or roll back if `fn` throws); `init() -> Promise<void>`; `isEphemeral() -> boolean`; `resetForTests() -> Promise<void>` (throws unless `NODE_ENV === 'test'`); `seed() -> Promise<number>` (rows inserted, idempotent).
- Tables (all `id text primary key default gen_random_uuid()::text`, so seed ids like `lst-blr-01` fit):
  - `users(firebase_uid text unique not null, email, full_name, phone, ev_model, vehicle_reg, upi_id, is_commercial_host boolean default false, created_at timestamptz default now())`
  - `listings(host_id refs users, title not null, address default '', latitude/longitude double precision not null, services_offered text check in CHARGING_ONLY|PARKING_ONLY|PARKING_AND_CHARGING, charging_price_per_hr int default 0, parking_price_per_hr int default 0, socket_type default '16A Heavy Duty', status default 'UNVERIFIED', verification_badge default 'UNVERIFIED_PUBLIC', reliability_score double precision default 1.0, photo_url, available boolean default true, last_pinged_at timestamptz, details jsonb default '{}', created_at)`, index on `(latitude, longitude)`
  - `bookings(driver_id refs users, listing_id refs listings, service_selected, start_at/end_at timestamptz with check end_at > start_at, duration_hours double precision, vehicle_reg, amount_paise int, status text default 'CONFIRMED' check in CONFIRMED|CHECKED_IN|CANCELLED, paid_confirmed_at timestamptz, created_at)`, index on `(listing_id, start_at)`
  - `reports(listing_id refs, user_id refs, report_type not null, is_operational boolean, is_phantom boolean default false, comment, created_at)`, index on `(listing_id, created_at)`

- [ ] **Step 1: Write the failing tests** in `server/test/db.test.js` (set `process.env.NODE_ENV = 'test'` and delete `DATABASE_URL` at the top):
  - `init() is idempotent`: call `init()` twice, then `query('select count(*)::int n from users')` returns `[{ n: 0 }]`.
  - `tx rolls back when the callback throws`: inside `tx`, insert a user then throw; afterwards the user count is 0.
  - `production without DATABASE_URL refuses to start`: set `NODE_ENV='production'`, `assert.rejects(init(), /DATABASE_URL/)`; restore the env in `finally`. (`init` must read env on every call, not at import.)
  - `seed loads every INITIAL_LISTINGS entry once`: `seed()` returns `INITIAL_LISTINGS.length`; a second `seed()` leaves the listing count unchanged; each seeded listing's host exists in `users`.
  - `resetForTests refuses outside test`: with `NODE_ENV='production'`, `assert.rejects(resetForTests())`.
- [ ] **Step 2: Run** `node --test server/test/db.test.js` and expect FAIL (modules missing).
- [ ] **Step 3: Install and scaffold.** `npm i pg jose @aws-sdk/client-s3 @aws-sdk/s3-request-presigner` and `npm i -D @electric-sql/pglite`; add script `"test": "node --test \"server/test/*.test.js\""` (a quoted glob; Node 22+ does not take a bare directory); create `.gitignore` containing `node_modules/`, `dist/`, `.env`, `.env.*`; `git rm -r` or delete `prisma/`.
- [ ] **Step 4: Implement `server/schema.sql` and `server/db.js`.** With `DATABASE_URL` use a `pg.Pool` (`max: 5`, `connectionTimeoutMillis: 15000` because Neon wakes from autosuspend); otherwise, outside production, `await import('@electric-sql/pglite')` and run in memory. `tx` on `pg` checks out a client (`BEGIN`/`COMMIT`/`ROLLBACK`); on PGlite use `db.transaction`. Add a code comment: `shortcut: no migration tool, schema.sql is idempotent; add guarded ALTERs for changes, adopt a migration tool at the first destructive change.`
- [ ] **Step 5: Implement `seed()` in `server/seed.js`.** For each `INITIAL_LISTINGS` entry, upsert its `host` into `users` (`firebase_uid = 'seed:' + host.id`, `ON CONFLICT DO NOTHING`), then insert the listing with the seed's `id`; typed columns come from the matching seed fields and every other seed field goes into `details`. No CLI entry point, on purpose (see Global Constraints).
- [ ] **Step 6: Run** `npm test` and expect PASS.
- [ ] **Step 7: Commit** `git add .gitignore package.json package-lock.json server/db.js server/schema.sql server/seed.js server/test/db.test.js` plus the `prisma/` deletion. Message: `feat(server): postgres layer with PGlite fallback`.

---

### Task 2: Firebase authentication

**Files:**
- Create: `server/auth.js`, `server/test/auth.test.js`

**Interfaces:**
- Consumes: `query` from `server/db.js`.
- Produces: `makeVerifier({ projectId: string, jwks }) -> (token: string) => Promise<{ uid: string, email?: string, name?: string }>` (jwks is a `jose` key-set function); `setVerifier(fn)` (test hook); `assertAuthConfig()` (throws if `NODE_ENV==='production'` and `FIREBASE_PROJECT_ID` is unset); `requireUser` (Express middleware that sets `req.user` to the `users` row: `{ id, firebase_uid, email, full_name, phone, ev_model, vehicle_reg, upi_id }`).

- [ ] **Step 1: Write the failing tests** in `server/test/auth.test.js` using a locally generated RS256 key (`jose`: `generateKeyPair`, `exportJWK`, `createLocalJWKSet`, `SignJWT`):
  - `accepts a valid Firebase-shaped token`: issuer `https://securetoken.google.com/p`, audience `p`, sub `uid1` -> `{ uid: 'uid1' }`.
  - `rejects wrong audience`, `rejects expired token`, `rejects an HS256 token signed with a shared secret` (algorithm confusion) -> each `assert.rejects`.
  - `requireUser: no Authorization header -> 401 { error: 'unauthorized' }` (mount on a bare Express app).
  - `requireUser: valid token upserts exactly one user per uid`: two requests with the same uid -> `select count(*) from users` is 1, and `req.user.id` is identical.
  - `dev bypass: x-dev-user works only when DEV_AUTH=1 and NODE_ENV is not production`: header `x-dev-user: alice` -> 200 under test env; with `NODE_ENV='production'` -> 401.
- [ ] **Step 2: Run** `node --test server/test/auth.test.js` and expect FAIL.
- [ ] **Step 3: Implement `server/auth.js`.** `makeVerifier` calls `jwtVerify(token, jwks, { issuer: 'https://securetoken.google.com/' + projectId, audience: projectId, algorithms: ['RS256'] })` and returns `{ uid: payload.sub, email: payload.email, name: payload.name }`. The default verifier lazily builds `createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'))` from `FIREBASE_PROJECT_ID`. `requireUser` upserts with `INSERT ... ON CONFLICT (firebase_uid) DO UPDATE SET email = COALESCE(EXCLUDED.email, users.email) RETURNING *`. The dev-bypass condition is evaluated per request.
- [ ] **Step 4: Run** `npm test` and expect PASS.
- [ ] **Step 5: Commit** `server/auth.js`, `server/test/auth.test.js`. Message: `feat(server): firebase token auth`.

---

### Task 3: Read API and cutover from in-memory state

**Files:**
- Create: `server/http.js`, `server/listings.js`, `server/test/helpers.js`, `server/test/listings.test.js`
- Modify: `server/index.js`

**Interfaces:**
- Consumes: `query`, `init`, `isEphemeral`, `seed` (Task 1); `requireUser` (Task 2); `computeVerificationBadge` (`verificationEngine.js`); `calculateHaversineDistanceKm`, `findOperationalBackups` (`backupRouter.js`).
- Produces:
  - `h(fn)` async-handler wrapper and `errorHandler(err, req, res, next)` (500 -> `{ error: 'internal' }`, malformed JSON -> 400 `{ error: 'invalid_json' }`).
  - `Listing` JSON = `{ ...details, id, title, address, latitude, longitude, services_offered, charging_price_per_hr, parking_price_per_hr, socket_type, status, reliability_score, photo_url, available, last_pinged_at, created_at, verification_badge (computed), host: { id, full_name }, distance_km? }`.
  - `listListings({ lat?, lng?, radiusKm = 25, serviceType?, includeFlagged = false, limit = 200 }) -> Promise<Listing[]>`; `getListing(id) -> Promise<Listing | null>`; `allListings() -> Promise<Listing[]>` (no filters; feeds the stateless engines); `listingsRouter`.
  - Test harness `server/test/helpers.js`: sets `NODE_ENV='test'`, `DEV_AUTH='1'`, deletes `DATABASE_URL`, dynamically imports `../index.js`, awaits `init()`, and starts `app.listen(0)` with `server.unref()` so the test process can exit; exports `api(method, path, { user?, body? }) -> { status, body }` (adds `x-dev-user`), `reset()` (calls `resetForTests`), `sql` (= `query`), `seedForTest()`.
- Routes: `GET /api/listings?lat&lng&radiusKm&serviceType&includeFlagged` (a `serviceType` of `CHARGING_ONLY` or `PARKING_ONLY` also matches `PARKING_AND_CHARGING` listings; with `lat`/`lng` results are sorted by `distance_km` ascending, otherwise newest first; out-of-range `lat`/`lng`, or `radiusKm` outside 0-500, give 400 `invalid_query`); `GET /api/listings/compatible` and `POST /api/listings/compatible` (declared before `/:id`, behaviour unchanged, now fed by `allListings()`); `GET /api/listings/:id` (adds `reports`: last 10 as `{ report_type, comment, created_at }`, no user ids; 404 `not_found`); `GET /api/listings/:id/backups`; `GET /api/health` -> `{ status: 'healthy', db: 'ok', listingsCount }`.

- [ ] **Step 1: Write the failing tests** in `server/test/listings.test.js` (each test calls `reset()` and `seedForTest()` unless stated):
  - `nearby search is sorted and bounded`: `GET /api/listings?lat=12.9716&lng=77.5946&radiusKm=10` -> 200, every `distance_km <= 10`, ascending.
  - `hides unreliable stations unless includeFlagged`: set one listing's `reliability_score = 0.2` via `sql`; default list omits it; `includeFlagged=true` includes it. `reliability_score = 0.35` is still listed.
  - `hides offline stations`: `available = false` is omitted from the list but `GET /api/listings/:id` still returns it.
  - `serviceType=CHARGING_ONLY includes PARKING_AND_CHARGING listings and excludes PARKING_ONLY`.
  - `empty production-like database serves nothing` (**Review Focus 1**): `reset()` without seeding -> `GET /api/listings` returns `{ count: 0, listings: [] }`.
  - `public responses leak no private fields` (**Review Focus 5**): after seeding, `JSON.stringify` of the list and of `/api/listings/:id` contains none of `upi_id`, `firebase_uid`, `email`, `phone`.
  - `invalid query -> 400`: `lat=abc`, `radiusKm=501`.
  - `unknown id -> 404`; `GET /api/health` -> 200 with `db: 'ok'`; `GET /api/listings/compatible` still 200 (regression); `POST /api/listings/compatible` with `{}` still 200.
- [ ] **Step 2: Run** `node --test server/test/listings.test.js` and expect FAIL.
- [ ] **Step 3: Implement `server/http.js` and `server/listings.js`.** `rowToListing` spreads `details` first so typed columns win. Compute `verification_badge` per listing with `computeVerificationBadge(listing, reports, pings)` where `reports` come from one query over the last 7 days for the returned listing ids (`listing_id = any($1)`) and `pings` is `[{ listing_id, ping_timestamp: last_pinged_at }]` when `last_pinged_at` is set. Use a SQL bounding box (`radiusKm / 111` degrees of latitude, longitude scaled by `cos(lat)`), then filter and sort with `calculateHaversineDistanceKm`.
- [ ] **Step 4: Cut over `server/index.js`.** Delete the in-memory arrays (`listingsState`, `reportsState`, `bookingsState`, `hostPingsState`, `driverVehiclesState`, `hostCalendarSlotsState`, `userRewardsState`) and these handlers: listings (all), `/api/bookings`, `/api/reports`, `/api/hosts/ping`, `/api/hosts/onboard`, `/api/user/profile`, `/api/health`; delete the `express.static(distPath)` line, the `app.get("*")` catch-all and the `distPath` variable. In `/api/route/safe-trip` replace `allStations: listingsState` with `await allListings()`; delete the `driverVehiclesState[targetReg] = ...` write in `/api/vahan/lookup`. Use `express.json({ limit: '100kb' })`, `app.use(listingsRouter)` before the stateless routes, a JSON 404 fallback, then `app.use(errorHandler)`. `export const app`; only when run directly (`process.argv[1] === fileURLToPath(import.meta.url)`): `assertAuthConfig()`, `await init()`, `if (isEphemeral()) await seed()`, then `app.listen(PORT, '0.0.0.0')`.
- [ ] **Step 5: Run** `npm test` and expect PASS. Then run `node server/index.js` (no `DATABASE_URL`), `curl http://localhost:5000/api/listings` returns seeded data; stop it.
- [ ] **Step 6: Commit** `server/http.js server/listings.js server/index.js server/test/helpers.js server/test/listings.test.js`. Message: `feat(server): database-backed listings, remove in-memory state`.

---

### Task 4: Host API

**Files:**
- Create: `server/validate.js`, `server/hosts.js`, `server/test/hosts.test.js`, `server/test/validate.test.js`
- Modify: `server/index.js` (mount `hostsRouter`)

**Interfaces:**
- Consumes: `requireUser`, `query`/`tx`, `h`, `Listing` shape and `getListing` (Task 3).
- Produces:
  - `PRICE_LIMITS = { charging: { minPaise: 2000, maxPaise: 12000 }, parking: { minPaise: 1000, maxPaise: 8000 } }`.
  - `isUpiId(s: unknown) -> boolean` (`/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/`).
  - `normalizeVehicleReg(s: string) -> string` (uppercase, spaces and dashes removed) and `isVehicleReg(s: string) -> boolean` (after normalising, `/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/` or the BH series `/^\d{2}BH\d{4}[A-Z]{1,2}$/`).
  - `validateListingInput(body: unknown) -> { ok: true, value } | { ok: false, error: string }`. Fields: `title` (1-80 chars), `address` (optional, <=200), `landmark` (optional, <=120), `latitude` (6-38), `longitude` (68-98), `services_offered` (enum), `charging_price_per_hr` and `parking_price_per_hr` (paise ints, required and in range only for the services offered, stored as 0 otherwise), `socket_type` (<=40, default `'16A Heavy Duty'`), `photo_url` (https URL; must start with `R2_PUBLIC_BASE` when that env is set), `upi_id` (`isUpiId`), `phone` (optional, 10 digits), `attest_connection === true`, `attest_safety === true`.
  - Routes: `POST /api/hosts/onboard` -> 201 `{ listing }` (updates the user's `upi_id` and `phone`; sets `last_pinged_at = now()`, `verification_badge = 'HOST_ACTIVE'`, `status = 'UNVERIFIED'`, `details = { landmark, attest_connection: true, attest_safety: true, attested_at }`); `GET /api/hosts/listings` (the caller's, including offline); `PATCH /api/hosts/listings/:id` with any of `{ available, charging_price_per_hr, parking_price_per_hr, photo_url }` (price and URL rules as above; non-owner -> 404 `not_found`); `POST /api/hosts/ping { listingId, socketActive? = true }` (owner only; sets `last_pinged_at = now()`; if `socketActive`, `reliability_score = greatest(reliability_score, 0.5)` and `status` becomes `'UNVERIFIED'` when it was `POWER_OUTAGE` or `PHANTOM_FLAGGED`; if not, `available = false`).

- [ ] **Step 1: Write the failing tests.** `validate.test.js`: `isUpiId('shop@okaxis')` is true while `'shop'`, `'a@b'` and `'sp ace@upi'` are false; `normalizeVehicleReg('ka 01-ev1234')` is `'KA01EV1234'` and `isVehicleReg` accepts it and `'22BH1234AA'` but rejects `'HELLO'`; charging 1999 and 12001 rejected, 2000 and 12000 accepted; parking 999 and 8001 rejected, 1000 and 8000 accepted; `PARKING_ONLY` ignores any supplied charging price; `latitude: 0` rejected; `attest_safety: false` rejected. `hosts.test.js` (each calls `reset()`):
  - `onboard happy path`: valid body, user `host1` -> 201; the listing appears in `GET /api/listings` and has `verification_badge 'HOST_ACTIVE'`.
  - `onboard needs auth` -> 401; `bad UPI`, `missing attestation`, `price ₹121` -> 400 with `error: 'invalid_input'` and a `message`.
  - `UPI id and phone never appear in public responses` (**Review Focus 5**): after onboarding, `GET /api/listings` and `GET /api/listings/:id` contain neither the host's `upi_id` nor `phone`.
  - `PATCH by a non-owner -> 404`; `PATCH available=false` removes it from the default list; `PATCH charging_price_per_hr=2000` ok, `1999` -> 400.
  - `ping revives a flagged station` (**Review Focus 2**): set `reliability_score = 0`, `status = 'POWER_OUTAGE'` via `sql`; not in the default list; owner `POST /api/hosts/ping` -> it is in the default list with `reliability_score 0.5`; a non-owner ping -> 404.
  - `host-created listing does not break compatibility search`: after onboarding, `GET /api/listings/compatible` is 200 (if the engine needs `power_kw`/`plug_type`, store defaults in `details` at onboarding).
- [ ] **Step 2: Run** `node --test server/test/validate.test.js server/test/hosts.test.js` and expect FAIL.
- [ ] **Step 3: Implement `server/validate.js` and `server/hosts.js`;** mount `hostsRouter` in `server/index.js` after `listingsRouter`.
- [ ] **Step 4: Run** `npm test` and expect PASS.
- [ ] **Step 5: Commit** `server/validate.js server/hosts.js server/index.js server/test/validate.test.js server/test/hosts.test.js`. Message: `feat(server): host onboarding, edit and ping`.

---

### Task 5: Bookings

**Files:**
- Create: `server/bookings.js`, `server/test/bookings.test.js`
- Modify: `server/index.js` (mount `bookingsRouter`)

**Interfaces:**
- Consumes: `requireUser`, `tx`/`query`, `h`, hosts/listings from earlier tasks.
- Produces:
  - `EFFECTIVE_STATUS_SQL(alias)`: `CASE WHEN status='CANCELLED' THEN 'CANCELLED' WHEN status='CHECKED_IN' AND now() > end_at THEN 'COMPLETED' WHEN status='CONFIRMED' AND now() > start_at + interval '15 minutes' THEN 'NO_SHOW' ELSE status END`. A booking blocks its slot only while its effective status is `CONFIRMED` or `CHECKED_IN`.
  - `BookingView = { id, listing_id, listing_title, listing_address, latitude, longitude, service_selected, start_at, end_at, duration_hours, vehicle_reg, amount_paise, status (effective), paid_confirmed_at, payment: { method: 'UPI_DIRECT', payee_vpa, payee_name, amount_paise, note } | null, host_phone: string | null }`. `payment` and `host_phone` are filled only for the booking's own driver while the effective status is `CONFIRMED`, `CHECKED_IN` or `COMPLETED`; `note` is `AMPPARK-` plus the last 6 characters of the booking id.
  - `HostBookingView = { id, listing_id, start_at, end_at, service_selected, vehicle_reg, amount_paise, status, paid_confirmed_at }` (no driver identity).
  - Routes (all authenticated): `POST /api/bookings { listingId, service_selected, start_at (ISO string), duration_hours, vehicle_reg? }` -> 201 `{ booking }`; `GET /api/bookings/mine` (newest `start_at` first); `POST /api/bookings/:id/check-in` (driver; effective `CONFIRMED` and `start_at - 30 min <= now <= start_at + 15 min`); `POST /api/bookings/:id/cancel` (the driver or the listing's host; effective `CONFIRMED` only); `POST /api/bookings/:id/paid` (the listing's host; not cancelled and not `NO_SHOW`; idempotent; sets `paid_confirmed_at`); `GET /api/hosts/bookings` (bookings on the caller's listings, newest first). A booking that is not the caller's, or on someone else's listing, is 404.
  - Create rules, in order: 400 `invalid_input` for a bad body, `duration_hours` outside 0.5-24, or `start_at` more than 5 minutes in the past or more than 14 days ahead; 404 if the listing is missing; 409 `listing_unavailable` if offline or its status is `POWER_OUTAGE`/`PHANTOM_FLAGGED`; 409 `own_listing`; 400 `service_not_offered` (including a service whose price is 0); 409 `too_many_active` at 3 active bookings for the driver; then inside one `tx`: lock the listing row (`select id from listings where id=$1 for update`), reject overlaps (`start_at < $end AND end_at > $start` among blocking bookings) with 409 `slot_taken`, insert. `amount_paise = Math.round(duration_hours * (charging price if charging is selected + parking price if parking is selected))`. `vehicle_reg`, when supplied, must pass `isVehicleReg` (else 400) and is stored normalised; it defaults to the driver's profile value.

- [ ] **Step 1: Write the failing tests** (`reset()` per test; a helper creates a host with a listing priced 4000 charging / 2000 parking and a driver user):
  - `amount for 1h CHARGING+PARKING is 6000, for 1.5h is 9000, and 0.5h of a 3333 paise price rounds to 1667`.
  - `overlap rejected, adjacent allowed`: booking 10:00-11:00 exists; 10:30-11:30 -> 409 `slot_taken`; 11:00-12:00 -> 201 (use times a few hours in the future).
  - `two simultaneous identical requests give one winner` (**Review Focus 4**): `Promise.all` of two POSTs by different drivers -> statuses sorted equal `[201, 409]`.
  - `no-show frees the slot` (**Review Focus 4**): insert a `CONFIRMED` booking via `sql` with `start_at = now() - 20 min`, `end_at = now() + 40 min`; a new overlapping booking starting now -> 201; check-in on the old one -> 409.
  - `check-in window`: booking starting in 2 h -> check-in 409; booking starting in 10 min -> 200 and status `CHECKED_IN`.
  - `cancel frees the slot`: driver cancels, then the same slot books again -> 201; a stranger cancelling -> 404; the host cancelling -> 200.
  - `hoarding cap`: a driver's 4th future booking -> 409 `too_many_active`.
  - `host confirms payment`: `paid` by host sets `paid_confirmed_at`; calling it twice leaves it unchanged; the driver calling it -> 404.
  - `privacy` (**Review Focus 5**): `payment.payee_vpa` and `host_phone` appear in the driver's `mine` view and in no other response; after cancelling, `payment` is `null`; `GET /api/hosts/bookings` JSON contains the vehicle registration but not the driver's email, name or phone.
  - Rejections: start 10 min in the past, `duration_hours: 0`, 25, `CHARGING_ONLY` on a `PARKING_ONLY` listing -> 400; booking one's own listing -> 409; an offline listing -> 409; a `PHANTOM_FLAGGED` listing -> 409.
- [ ] **Step 2: Run** `node --test server/test/bookings.test.js` and expect FAIL.
- [ ] **Step 3: Implement `server/bookings.js`;** mount `bookingsRouter` in `server/index.js`. Comment the known limit: `shortcut: a listing is one unit (one socket and one bay), opening hours are ignored; add per-resource slots and hours if hosts ask for them.`
- [ ] **Step 4: Run** `npm test` and expect PASS.
- [ ] **Step 5: Commit** `server/bookings.js server/index.js server/test/bookings.test.js`. Message: `feat(server): slotted bookings with direct-UPI payment details`.

---

### Task 6: Crowd reports

**Files:**
- Create: `server/reports.js`, `server/test/reports.test.js`
- Modify: `server/index.js` (mount `reportsRouter`)

**Interfaces:**
- Consumes: `processCrowdsourceReport`, `REPORT_TYPES` (`verificationEngine.js`), `findOperationalBackups`, `allListings` (Task 3), `requireUser`.
- Produces: `POST /api/reports { listingId, reportType, comment? (<=200 chars) }` -> 201 `{ report: { id, report_type, created_at }, listing: { id, status, reliability_score }, backupRouting: <findOperationalBackups result> | null }` (`backupRouting` only when the engine returns `routeTrafficAway`). `report_type` is one of `REPORT_TYPES`; `is_operational` is true for `WORKING`/`OCCUPIED`, `is_phantom` for `PHANTOM_STATION`.
- Rules: 404 for an unknown listing; 400 `invalid_input` for a bad type; 403 `own_listing` when the reporter is the host; 409 `already_reported` if the same user reported the same listing in the last 12 hours. The history passed to the engine is the **latest report of each other user** (`DISTINCT ON (user_id)` over reports where `user_id <> reporter`, newest 20), so the engine's "3 consecutive" always means 3 different people. The engine result updates `listings.reliability_score` and `status`. No points or wallet credit.

- [ ] **Step 1: Write the failing tests** (`reset()` per test; seed a host listing and drivers `a`, `b`, `c`):
  - `three negatives from three users flag the station` (**Review Focus 3**): `POWER_CUT` from `a`, `b`, `c` -> after the third, listing `status` is `POWER_OUTAGE`, `reliability_score` is 0, and it is absent from the default `GET /api/listings`.
  - `one user cannot flag alone`: `a` reports `POWER_CUT`, the test backdates that report 13 h with `sql`, `a` reports again, then `b` reports -> `status` is not `POWER_OUTAGE`.
  - `repeat within 12 h -> 409 already_reported`.
  - `host reporting their own station -> 403`.
  - `working report raises reliability`: from 0.5 a `WORKING` report gives 0.7 and status `VERIFIED_WORKING`.
  - `bad report type, unknown listing, no auth` -> 400, 404, 401.
- [ ] **Step 2: Run** `node --test server/test/reports.test.js` and expect FAIL.
- [ ] **Step 3: Implement `server/reports.js`;** mount `reportsRouter`.
- [ ] **Step 4: Run** `npm test` and expect PASS.
- [ ] **Step 5: Commit** `server/reports.js server/index.js server/test/reports.test.js`. Message: `feat(server): crowd reports with abuse guards`.

---

### Task 7: Profile and account deletion

**Files:**
- Create: `server/me.js`, `server/test/me.test.js`
- Modify: `server/index.js` (mount `meRouter`)

**Interfaces:**
- Consumes: `requireUser`, `tx`, `isUpiId`, `normalizeVehicleReg`, `isVehicleReg` (Task 4).
- Produces: routes: `GET /api/me` -> `{ id, email, full_name, phone, ev_model, vehicle_reg, upi_id }`; `PUT /api/me` with any of `{ full_name (<=80), phone (10 digits), ev_model (<=60), vehicle_reg, upi_id }` -> the updated profile (invalid -> 400 `invalid_input`); `DELETE /api/me` -> 204.
- Deletion, in one `tx`: set the caller's bookings as driver, and bookings on their listings, to `CANCELLED` when `status = 'CONFIRMED' and end_at > now()`; null `vehicle_reg` on all their bookings and `comment` on their reports; set their listings `available = false`; anonymise the user (`full_name = 'Deleted user'`; `email`, `phone`, `ev_model`, `vehicle_reg`, `upi_id` null; `firebase_uid = 'deleted:' || id`). Bookings and reports stay, without personal data.

- [ ] **Step 1: Write the failing tests:** `PUT with vehicle_reg 'ka 01-ev1234' then GET returns 'KA01EV1234'`; `PUT then GET round-trips`; `PUT with a bad UPI id -> 400`; and `deleting an account` (**spec: Play account deletion**): a host with a listing and an upcoming booking by driver `d`, and `d`'s own upcoming booking elsewhere -> `DELETE /api/me` by the host returns 204; afterwards the host's row has null email/phone/upi_id, `firebase_uid` starts with `deleted:`, the listing is absent from the default list, `d`'s booking on it is `CANCELLED`, and the slot books again; the same dev uid signing in again gets a different user id.
- [ ] **Step 2: Run** `node --test server/test/me.test.js` and expect FAIL.
- [ ] **Step 3: Implement `server/me.js`;** mount `meRouter`.
- [ ] **Step 4: Run** `npm test` and expect PASS.
- [ ] **Step 5: Commit** `server/me.js server/index.js server/test/me.test.js`. Message: `feat(server): profile and account deletion`.

---

### Task 8: Photo uploads to R2

**Files:**
- Create: `server/uploads.js`, `server/test/uploads.test.js`
- Modify: `server/index.js` (mount `uploadsRouter`)

**Interfaces:**
- Consumes: `requireUser`; env `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE` (read per request).
- Produces: `POST /api/uploads/presign { content_type: 'image/jpeg' | 'image/png' | 'image/webp', size: integer <= 5000000 }` -> 200 `{ upload_url, public_url, key, expires_in: 300 }`. `key = 'uploads/' + user.id + '/' + crypto.randomUUID() + ext`; `public_url = R2_PUBLIC_BASE + '/' + key`. The URL is a SigV4 presigned `PutObject` (`S3Client` with `region: 'auto'` and `endpoint: https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`), with `ContentType` and `ContentLength` included in the command so the app must send exactly that type and size. 503 `uploads_not_configured` when any R2 env is missing; 400 for a bad type or size.

- [ ] **Step 1: Write the failing tests** (set fake `R2_*` env values in the test): `returns a signed URL for the account endpoint` (`upload_url` contains `.r2.cloudflarestorage.com` and `X-Amz-Signature`; `key` starts with `uploads/<user id>/`; `public_url` starts with `R2_PUBLIC_BASE`); `rejects image/gif and size 5000001 with 400`; `503 when R2 env is missing`; `401 without auth`. Presigning is offline computation, so no network is needed.
- [ ] **Step 2: Run** `node --test server/test/uploads.test.js` and expect FAIL.
- [ ] **Step 3: Implement `server/uploads.js`;** mount `uploadsRouter`.
- [ ] **Step 4: Run** `npm test` and expect PASS.
- [ ] **Step 5: Commit** `server/uploads.js server/index.js server/test/uploads.test.js`. Message: `feat(server): r2 presigned photo uploads`.

---

### Task 9: Deploy notes, spec update, final verification

**Files:**
- Modify: `README.md` (add a "Running the API" section above the prototype's text), `docs/superpowers/specs/2026-10-26-ampere-market-ready-plan.md`

- [ ] **Step 1: Write the README section:** env var table (`DATABASE_URL` Neon connection string, `FIREBASE_PROJECT_ID`, `NODE_ENV=production`, `PORT`, the five `R2_*` vars); local run (`npm start`, no env needed, in-memory seeded DB, `DEV_AUTH=1` with header `x-dev-user: <name>` for authenticated calls); tests (`npm test`); free-host settings (build `npm ci`, start `node server/index.js`, health path `/api/health`); Cloudflare: a `CNAME` for the chosen subdomain to the host's URL, then add it as a custom domain on the host; R2: make the bucket publicly readable via an `r2.dev` or custom domain and set `R2_PUBLIC_BASE`. State that the root scripts `test-suite.js` and `bdd-test-suite.js` target the old unauthenticated prototype endpoints and are expected to fail for bookings, onboarding and reports.
- [ ] **Step 2: Update the spec:** in §4 and §7 replace "Prisma" with "`pg` + `server/schema.sql` (PGlite for tests)" and add one line linking this plan.
- [ ] **Step 3: Verify.** Run `npm test` -> all pass. Run `NODE_ENV=production node server/index.js` with no `DATABASE_URL` -> exits non-zero with a message naming `DATABASE_URL`. Run `NODE_ENV=production DATABASE_URL=x node server/index.js` with no `FIREBASE_PROJECT_ID` -> exits non-zero naming `FIREBASE_PROJECT_ID`.
- [ ] **Step 4 (needs the founder; cannot be automated):** create the Firebase project and enable Google sign-in; create the Neon project; create the Render web service with the env vars; add the Cloudflare CNAME; create the R2 bucket. Then `curl https://<subdomain>/api/health` returns `db: 'ok'` and `curl https://<subdomain>/api/listings` returns `count: 0` (Review Focus 1 in production).
- [ ] **Step 5: Commit** `README.md docs/superpowers/specs/2026-10-26-ampere-market-ready-plan.md`. Message: `docs: api run and deploy notes`.

---

## Self-review

- **Spec coverage:** database-backed listings/bookings/reports (T1, T3, T5, T6); Firebase auth (T2); price guardrails and host onboarding attestations (T4); start/end bookings with overlap and 15-minute release (T5); hide below 0.35 and offline (T3); host ping and badges (T3, T4); masked driver identity and no UPI/phone leaks (T3, T5); direct-UPI payment details and `paid` confirmation (T5); account deletion for Play (T7); R2 photos (T8); free-tier deploy (T9). **Deliberately not in this plan:** Razorpay Route and host KYC (spec §6, a later plan), FCM push and the Flutter screens (app plans), Hindi/Kannada strings, admin tooling.
- **Type consistency:** `Listing`, `BookingView`, `HostBookingView`, `PRICE_LIMITS`, `isUpiId`, `requireUser`, `h`, `allListings`, `getListing` are each defined once and used with the same names later. Prices are `charging_price_per_hr` / `parking_price_per_hr` (paise) in requests and responses, matching the existing engines.
- **Known risks:** row-lock concurrency (T5) is exercised only on PGlite, which serialises everything, so run the race test's scenario once against a real Neon database before launch; Neon free plan wakes from autosuspend, so the first request after idle is slow.
