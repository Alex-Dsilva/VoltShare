# VoltShare India: P2P EV Socket & Parking Marketplace

> Production-grade, decoupled cross-platform marketplace for Peer-to-Peer EV Socket Sharing and Real Estate Parking Space Monetization tailored specifically for Indian highways (NH-275 / SH-17 Bengaluru-Mysuru-Ooty corridor), rural transit nodes, and deep village PMGSY networks.

---

## Running the API

The Android app talks to `server/` (Express 4 + Postgres). Design: `docs/superpowers/specs/2026-10-26-ampere-market-ready-plan.md`; plan: `docs/superpowers/plans/2026-10-26-ampere-backend.md`.

**Local, no setup:** `DEV_AUTH=1 npm start` runs on port 5000 with an in-memory database seeded with demo stations (the only place demo stations ever exist). Authenticated calls take a header `x-dev-user: <any name>` instead of a Firebase token. `npm test` runs the suite on the same in-memory database. Without `DEV_AUTH=1` the server refuses to start unless `DATABASE_URL` is set (it never silently falls back to the demo database), and `DEV_AUTH=1` cannot be combined with `FIREBASE_PROJECT_ID`.

**Environment variables**

| Variable | Notes |
|----------|-------|
| `NODE_ENV` | `production` on the host. In production the server refuses to start without `DATABASE_URL` and `FIREBASE_PROJECT_ID`, and `DEV_AUTH` is ignored. |
| `DATABASE_URL` | Neon connection string. |
| `FIREBASE_PROJECT_ID` | Firebase project that issues the Google sign-in ID tokens the app sends. |
| `PORT` | Defaults to 5000. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE` | Photo uploads. Without them `POST /api/uploads/presign` returns 503. `R2_PUBLIC_BASE` is the bucket's public URL without a trailing slash. A listing's `photo_url` must be a photo that user uploaded (`R2_PUBLIC_BASE/uploads/<their user id>/...`), and in production onboarding is refused until R2 is configured. |
| `DEV_AUTH` | `1` enables the `x-dev-user` header. Local use only. |

**Free hosting.** Render web service: build `npm ci`, start `node server/index.js`, health check path `/api/health`, plus the variables above. The free plan sleeps after 15 minutes idle (about a minute to wake) and Neon's free plan also sleeps, so the first request after a quiet spell is slow. For your Cloudflare subdomain, add a `CNAME` to the Render service URL and add the same domain as a custom domain on Render; turn the Cloudflare proxy on only after Render shows the domain as verified. In R2, make the bucket publicly readable (an `r2.dev` or custom domain) and set `R2_PUBLIC_BASE` to it. Deleting an account also deletes that user's `uploads/<user id>/` photos from R2 (best effort: if the log shows an R2 cleanup error, delete that prefix by hand).

**Before launch, run the suite against a real Postgres** (the in-memory database serialises everything, so the simultaneous-booking test only proves real row locking on Postgres): create a throwaway Neon branch or database, then `TEST_DATABASE_URL=<its connection string> node --test --test-concurrency=1 "server/test/*.test.js"` (one test file at a time, since they share the database). This wipes that database, so never point it at production data.

The root scripts `test-suite.js` and `bdd-test-suite.js` belong to the old unauthenticated prototype; bookings, onboarding and reports now need a login, so they are expected to fail there.

---

## 1. Technical Stack for Rural P2P EV Charging

To maintain high reliability, cost-effectiveness, and low bandwidth usage on rural 2G/3G/4G networks, the mapping display is completely decoupled from the routing engine:

| Component Layer | Technology Choice | Cost | Crucial Advantage |
|---|---|---|---|
| **Front-End Map Client** | [Leaflet.js](https://leafletjs.com/) | 100% Free / Open-Source | Lightweight, fast loading on low-end smartphones. Zero licensing fees. |
| **Map Base Tiles** | [OpenStreetMap](https://www.openstreetmap.org/) (PMGSY Layer) / Carto / MapTiler | Free Tier | Merges Pradhan Mantri Gram Sadak Yojana (PMGSY) rural road geometry, rendering deep village paths. |
| **Routing Engine** | [OSRM (Open Source Routing Machine)](https://project-osrm.org/) / Geoapify API | Free / Self-hostable | Calculates accurate driving distance and terrain battery drain over dirt tracks and village roads. |
| **Host Onboarding Anchor** | "Drop a Pin" Geolocation + Landmark Tagging | 100% Cost-Free | Replaces non-standard rural postal addresses with exact 6-decimal GPS anchors ($<1\text{m}$ accuracy). |

---

## 2. Solving the "Deep Village Address" Problem

Rural Indian addresses do not follow house-number formats; they are anchored around village blocks, Gram Panchayats, or agricultural landmarks.

- **"Drop a Pin" Geolocation Workflow:**
  1. **Direct GPS Capture:** Host activates "Use My Phone GPS" or drags the crosshair pin on the Leaflet map directly onto their charging point.
  2. **Immutable Coordinate Anchor:** Latitude and longitude are saved with 6-decimal precision as the primary spatial anchor in the PostgreSQL/PostGIS database.
  3. **Local Landmark Classification:** Captures contextual cues ("Opp. KMF Milk Dairy Cooperative", "Near Gram Panchayat Bhawan", "Beside Primary Health Centre", "Transformer No. 4") to guide drivers when mobile connectivity degrades to 2G.
  4. **Access Road Rating:** Records whether the approach track accommodates 4-wheeler SUVs or tractors.

---

## 3. Decoupled Routing & EV Battery Consumption Engine

Calculates energy drain (% SoC) based on vehicle battery capacity, terrain elevation climb, and road surface resistance:

$$\text{Energy (kWh)} = \frac{\text{Paved km} \times \text{Base Wh/km} + \text{PMGSY dirt km} \times (\text{Base Wh/km} \times 1.25) + \text{Elevation climb (m)} \times 6.5}{1000}$$

- **Vehicle Profiles Supported:** Tata Nexon EV Max (40.5 kWh), MG ZS EV (50.3 kWh), Mahindra XUV400 (39.4 kWh), Ather 450X (3.7 kWh 2W).
- **Western Ghats Gradient Warning:** Highlights steep climb segments (e.g. Kalhatty 36 Hairpin climb where battery drain is ~2.4x baseline).

---

## 4. Legal, Compliance & Taxation Framework

- **Dual-Service Model:**
  - **Service 1:** `PARKING_SPACE_RENTAL` (Short-term real estate license).
  - **Service 2:** `ELECTRICAL_SOCKET_ACCESS` (Facility usage fee, **NOT** electricity resale under Ministry of Power guidelines).
- **GST Compliance:**
  - **Platform Convenience Fee:** 18% GST (**SAC Code 9983** under Section 9(5) CGST Act ECO model).
  - **Charging Facility Service:** 18% GST (**SAC Code 998714**) for commercial registered hosts. Micro-hosts operate under an agency/facilitator model.
  - **Profitability Floor:** Enforces a minimum **₹10.00** platform commission on micro-transactions.

---

## 5. Phantom Charger Verification & Map Accuracy

1. **Verification Badges:**
   - `COMMUNITY_VERIFIED`: $\ge 2$ drivers checked in via QR/GPS in the last 7 days.
   - `HOST_ACTIVE`: Host completed an in-app ping test within 24 hours.
   - `UNVERIFIED_PUBLIC`: Scraped third-party public CPO listing with warning banner.
2. **Anti-Phantom Rule:**
   - 3 consecutive negative reports drop station reliability to **0%**, mark status as `PHANTOM_FLAGGED`, and trigger automated rerouting.
3. **Nearest Functional Backup Routing:**
   - Auto-verifies at least 2 alternate operational backup sockets within a 5 km radius ($\ge 65\%$ reliability).

---

## 6. Quick Start & Test Suite

```bash
# Build production bundle
npm run build

# Start unified server
npm start

# Run end-to-end verification test suite
node test-suite.js
```

Platform URL: **`http://localhost:5000`**
