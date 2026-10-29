# AmpPark (working title: Project Ampere): Market-Ready Plan (Android v1)

Status: draft for the founder's approval, 2026-10-26.
**Not legal or tax advice.** Findings come from web research (mostly law-firm and tax-site explainers, not primary texts). Every row marked ◐ or ✖ must be confirmed by a lawyer or chartered accountant (CA) before launch.

Confidence key: ✔ consistent across sources · ◐ secondary source only, or sources conflict · ✖ not found; my own knowledge or judgment.

---

## 1. Intent

A Flutter Android app where anyone can rent out an EV-charging socket and/or a parking space (city, highway, village), and drivers can find, book and pay for it. Hosts are small businesses (dhabas, tea stalls, mechanics, homestays). Onboarding must take about a minute. The platform must cost the founder nothing to run until it passes ~500 users and hosts, after which a small service fee starts.

## 2. Goals, non-goals, anti-goals

**Goals**
- Live on Play Store with a real database, real login, real payments path.
- Host listing in ~1 minute; driver booking in under 1 minute.
- Zero recurring service cost (hosting, DB, auth, storage) at launch scale.
- Stations on the map can be trusted (anti-"phantom charger").

**Non-goals for v1**: iOS, live VAHAN lookups, phone-OTP verification, points redemption, IoT/smart-socket control, Hindi/Kannada/Tamil UI (strings are kept in one file so they can be added), admin web panel, PostGIS, Redis.

**Anti-goals (a failure even if it "works")**
- Holding other people's money in a way that breaches RBI rules.
- A host or driver injured or a building damaged by an unsafe 15A socket with no safety floor.
- A liability waiver so broad it is unenforceable and gives false comfort.

## 3. Constraints

- Free services only (the founder will not pay for OTP, email or hosting now). Server on a free host with a Cloudflare-managed subdomain pointing at it; a ~1 min cold start is acceptable.
- Existing Play Store developer account. **If it is a personal account created after 13 Nov 2023, Google requires a closed test with ≥12 testers for 14 continuous days before production** (✔ Google Play Console Help). Start recruiting testers in M0.
- Existing code: a React prototype (stays untouched, dev reference only) and an Express server in `server/` with in-memory state. The pricing, verification and EV-database engines are reused.
- Android toolchain on this machine is not ready (SDK licences unaccepted, `adb` not on PATH). M0 fixes this.

## 4. Decisions

Made with the founder:
- Flutter, Android only. One account is both driver and host.
- Login: **Google Sign-In via Firebase Auth** (free). Phone OTP dropped because Firebase SMS auth now needs the paid Blaze plan, billed per SMS (Firebase's own pricing page lists phone auth as not available on Spark; the ~$0.07 India rate is from vendor blogs). Google sign-in has no SMS cost.
- Keep the Node/Express server and move its in-memory arrays to Postgres (`pg` + `server/schema.sql`; PGlite for tests; see `docs/superpowers/plans/2026-10-26-ampere-backend.md`). Postgres on Neon's free plan (1 GB per project, permanent, no card, sleeps after 5 min idle) and photos in Cloudflare R2 (10 GB, 1M writes/month, free egress). Both read from the providers' own pricing pages on 2026-10-26.
- Dynamic price guardrails stay: charging ₹20–₹120/hr, parking ₹10–₹80/hr.
- Service fee is "minor" and starts after ~500 users and hosts.
- Hosts do KYC once, at onboarding or first withdrawal (see the Host KYC section in §6).

My calls (change any of them):
- Bookings carry a start and end time, and overlapping bookings on the same socket or bay are rejected. The PRD's `duration_hours`-only model allows double booking.
- English-only UI at launch.
- Platform Points ("₹10 off") dropped for v1.
- PostGIS, Redis and live VAHAN skipped; drivers pick their vehicle from the EV list already in `server/data/evDatabase.js`, and the registration number is stored unverified.
- Payments: see §6. **Decision D1 is open and is the most important one.**

## 5. Legal and compliance review

| # | Area | What I found | Conf. | What the app/business must do |
|---|------|--------------|-------|-------------------------------|
| 1 | Electricity licence | Ministry of Power/CEA clarified EV charging is not transmission or distribution, so it is de-licensed; the 2024 EV Charging Infrastructure Guidelines cover public, semi-public and private charging | ✔ | No licence needed to offer charging as a service. Keep the wording "facility access fee", never "selling electricity". |
| 2 | Host's power connection | The 2024 guidelines expect a separate meter per charging station. States set tariffs: Tamil Nadu puts a separate private charging station used by the public under its EV tariff (LT VII); Madhya Pradesh is acting against commercial EV charging on domestic meters. I found no national ban on charging others from a domestic socket. | ◐ | Host attests at listing: "my connection allows me to charge others' vehicles." Launch with commercial hosts (shops, dhabas, mechanics). Get the Karnataka and Tamil Nadu tariff position checked by a lawyer or CA. Show hosts a warning about domestic connections. |
| 3 | Payment collection (RBI) | RBI's consolidated Payment Aggregator Directions (15 Sep 2025) say a PA aggregates funds only for merchants it contracts with and may not itself run a marketplace; non-bank PAs hold merchant funds in a bank escrow. From the RBI text itself: para 4(i) defines a PA as an entity that aggregates customers' payments to merchants and "subsequently settles the collected funds to such merchants"; para 4(f) counts a business that "provides services" as a merchant; para 5(b) requires non-bank PAs to be authorised. I found no marketplace exemption, and a marketplace collecting for hosts and paying them later fits the definition. | ✔ text, ◐ my reading | **Treat collect-then-pay (option C) as not available.** Use direct UPI (platform outside the money flow) or an authorised PA's split product (Razorpay Route). A lawyer can confirm there is no exemption, but do not plan around one. |
| 4 | Razorpay Route | Route needs a written use-case declaration ("Payer-Payee Transparency"); linked accounts need KYC; live mode needs your business KYC (24–48h). Test mode lets you simulate transfers. | ◐ | Draft and submit the Route declaration in M0 so approval is running in the background. |
| 5 | GST on the service | Charger hardware is 5%. Industry reporting says the charging *service* is 18%, and the 2024 fitment committee kept the status quo; whether charging is "supply of electricity" (exempt) or a service is debated. A West Bengal appellate advance ruling taxed the right to use a parking space at 18% (parking lot services, HSN 996743); I could not confirm whether the Sept 2025 GST reforms changed that. | ◐ | CA to confirm rates for charging, parking and the platform fee (expected 18%). Hosts handle their own GST; the app shows only the host's price in v1. |
| 6 | E-commerce operator GST | Operators of notified services bear GST under s.9(5); I found restaurants, housekeeping, accommodation and cabs, not parking or charging. TCS under s.52 is 0.5% since 10 Jul 2024 on suppliers' net taxable sales the operator collects. Sources say operators must register regardless of turnover. | ◐ | If the platform collects money, TCS and registration apply. Under direct UPI, TCS likely does not (CA to confirm). Register for GST anyway before charging a service fee. |
| 7 | TDS on payouts (s.194-O) | Operators paying sellers must deduct TDS, except resident individuals/HUFs under ₹5 lakh/yr who give PAN or Aadhaar; no PAN means 5%. The rate is 0.1% since 1 Oct 2024, down from 1% (several sources agree). | ✔ | Only triggers if the platform pays hosts. If it does, collect PAN/Aadhaar at payout setup. |
| 8 | Consumer E-Commerce Rules 2020 | Cover marketplaces for goods *and services*. Require a named grievance officer (acknowledge in 48h, resolve in a month) and display of legal name, address and contact. | ✔ | Operate under a real legal name. In-app "Help and grievance" screen with the officer's contact. |
| 9 | IT Act s.79 and IT Rules 2021 | Safe harbour for third-party content only if due-diligence conditions are met (published rules, privacy policy, user agreement, takedown handling). | ✔ | Publish ToS and privacy policy; add a "report this listing" action and act on reports. |
| 10 | Data protection (DPDP Act and Rules 2025) | Rules notified Nov 2025. Notice, consent, security, breach-reporting and erasure duties apply from ~13 May 2027. | ✔ | Not yet binding, but build it in now: itemised consent notice (location, photos, vehicle number), minimal data, working account deletion. |
| 11 | Liability waiver | No statute bans exclusion clauses, but courts may refuse unconscionable ones; a law-firm guide flags death, personal injury, fraud and gross negligence as likely unenforceable to exclude; the Consumer Protection Act 2019 has "unfair contract terms". The PRD's "zero liability" clause is therefore too broad. | ◐ | Replace with: platform is an intermediary, hosts are responsible for their premises and electrical safety, platform liability is capped at fees, with no attempt to exclude death, injury or fraud. Lawyer to draft. |
| 12 | Parking | Not researched. Private land is let under a short licence; apartment societies and municipalities may restrict commercial use. | ✖ | Host attests they have the right to let the space. Lawyer to confirm the licence text. |
| 13 | Vehicle data | Not researched. Avoided by not calling VAHAN. | ✖ | Revisit before adding VAHAN. |
| 14 | Play Store policy | Google's help page confirms apps with account creation must offer in-app account deletion plus a web deletion link (declared in the Data Safety form) and disclose retention practices; enforced since 31 May 2024. Also found: the 12-tester rule and that target-API deadlines exist (a blog cites API 36 by 31 Aug 2026, unconfirmed). From my own knowledge, to be checked: an exemption from Play Billing for payments for physical services. | ✔/✖ | Checklist in §9. |

**Socket safety is an engineering judgment, not a legal finding.** Continuous EV charging draws near the socket's rating for hours. The listing flow requires the host to confirm: a heavy-duty socket with proper earthing, a dedicated MCB/RCCB, weather protection, and no extension cords. Show the checklist to drivers on the station card.

## 6. Payment model (decision D1)

| Option | Money flow | KYC for hosts | Legal exposure | Build size |
|--------|-----------|---------------|----------------|------------|
| **A. Direct UPI (recommended for v1)** | Driver pays host's UPI ID via UPI deep link; host taps "received" | None by you (banks already KYC both) | Lowest: platform never holds funds. Platform fee billed to hosts later. | Smallest: no gateway, webhook or refunds |
| **B. Razorpay Route** | Driver pays via Razorpay; 85/15 split to host's linked account automatically | Yes, at payout setup | Low: authorised PA does the split | Medium; waits on Route approval |
| **C. Collect everything, pay hosts weekly or monthly** (the founder's first preference) | Driver pays founder's Razorpay account; founder pays hosts in batches | None by Razorpay, but PAN needed for TDS | **Matches RBI's definition of payment aggregation (row 3). Not available.** | n/a |

**Recommendation:** ship A to closed testing and the first 500 users. It matches the zero-cost goal, needs no approval, and skips the RBI question. Apply for Route in M0, build B behind the same payment interface, and switch when approved or when the platform fee starts. Route's cost, from Razorpay's own worked example: a 2% gateway fee on the full payment plus a 0.25% transfer fee, each plus 18% GST (about 2.65% in total; your plan may differ), so the service fee must clear that. Cashfree Easy Split also requires vendor KYC, and an unofficial FAQ suggests a turnover proof for production, so I would not plan on it.

**Known limits of A:** the app cannot verify a payment, so the host's "received" tap is the record; disputes sit between driver and host (the report flow flags bad stations); no authoritative rule blocks prefilled-amount UPI links to personal IDs, but one developer guide reports some apps decline amount-locked links while accepting the same payload as a QR. M2 therefore tests three variants on 3+ real phones (locked amount, open amount, host's QR image), URL-encodes the payee name, formats the amount to two decimals, and falls back to "copy UPI ID"; no automatic commission.

### Host KYC, once (applies when Route is on; direct UPI needs none)

The founder wants hosts to do KYC one time, at onboarding or at first withdrawal.
- **What Razorpay needs (Route integration guide):** a linked account, a stakeholder with PAN, and a bank account. GST and business PAN depend on business type; a micro-host will mostly be an individual or proprietor. When something is missing Razorpay returns a `requirements` list and the app fixes each item.
- **Recommended gate (my call):** a host lists in about a minute with no KYC, but the listing cannot take a *paid* booking until the one-time "Set up payouts" form (name, PAN, bank account, IFSC) is done. This never holds money for an unverified host.
- **Not recommended yet: KYC only at first withdrawal.** Razorpay's FAQ says you cannot transfer to a linked account in `verification_pending`, and its guide only allows transfers of captured payments, none after a refund has started. I found nothing on how long a captured payment can wait for a host to finish KYC, or what happens if they never do. Get Razorpay's answer in writing first.
- **Data:** the server passes PAN and bank details straight to Razorpay and stores only the linked-account id and status (my call; less sensitive data to protect under DPDP).
- **Ask Razorpay in the Route application (M0):** how long a captured payment can wait for a host's KYC; whether test-mode KYC is auto-approved; the exact fee plan.

## 7. Architecture and scope

**Stack:** Flutter (Android) → Express API (existing, extended) → Postgres (free, non-expiring tier) · Firebase Auth (Google) · FCM push (free) · Cloudflare R2 photos · Cloudflare DNS to the server.

**Server changes (`server/`)**: replace in-memory arrays with `pg` + `server/schema.sql`; verify the Firebase ID token on every write; bookings with start/end plus overlap check and auto-release 15 min after start if the driver has not checked in (my recommendation; confirm with the founder); keep the reliability-badge, report and ping logic; stop calling the tax engine in the booking path; mask driver phone numbers from hosts.

**Driver screens:** Google sign-in · map and list with Charging/Parking/Both filter · station card with badge, distance, rates and safety checklist · book a slot · pay by UPI · check-in report (Working / Busy / No electricity / Phantom).

**Host screens:** "List your place" (drop pin with GPS, photo, price within limits, UPI ID, safety and connection attestation, Available toggle) · incoming bookings with "received" · edit price · earnings list · one-time "Set up payouts" KYC form (only once Route is on).

**Both:** profile, delete account, Terms, Privacy, grievance contact.

**Admin:** none; use SQL or a script for bans and disputes in v1.

## 8. Plan and gates

| Milestone | What | Gate to move on |
|-----------|------|-----------------|
| **M0 Foundations** | Accept Android licences; Firebase project + Google sign-in config; Postgres + R2 + free server host + Cloudflare subdomain; decide legal entity and name; start 12-tester recruitment; draft Route declaration; engage a lawyer and CA on §5 rows marked ◐/✖ | Free stack deployed with `/api/health` reachable; tester list started |
| **M1 Backend** | SQL schema, auth, listings, slotted bookings, reports, host ping; self-check tests for pricing guardrails and overlap | API passes tests against the real database |
| **M2 Driver app** | Sign-in, discover, book, UPI pay, report | Pay flow works on 3+ real phones and UPI apps |
| **M3 Host app** | One-minute listing, bookings, "received", price edit | A new host lists a place in ≤2 min, timed with a real user |
| **M4 Closed test** | Upload to Play closed track; 12+ testers for 14 days; fix crashes | Crash-free; Data Safety, privacy policy, account deletion and ToS live |
| **M5 Production, one corridor** | Seed 20–30 hosts on one corridor first (e.g. Bengaluru–Mysuru–Ooty); no drivers until hosts exist | See metrics below |
| **M6 After 500 users and hosts** | Start the service fee: Route (B) or hosts billed separately; GST registration; TDS/TCS per CA | Lawyer and CA sign-off |

**Metrics to reach 500 (proposal):** ≥20 hosts with ≥1 booking per week; ≥50% of listings with a check-in in the last 7 days; reports of "phantom" below 10% of bookings.

## 9. Play Store launch checklist

Privacy-policy URL (free static page on Cloudflare) · Data Safety form (location, photos, Google account, vehicle number) · in-app account deletion plus a web deletion link · content rating · target the current Android API level · release signing key backed up (Play App Signing) · user-generated-content reporting and blocking · closed test requirement (§3) · store listing in English.

## 10. Risks and open items

1. **D1: payment model.** A or B (C is not available). Recommended: A now, B when the service fee starts.
2. **Founder's business setup.** Razorpay, GST and Play organisation accounts all need a legal identity; choosing individual versus company affects personal liability if a socket starts a fire. Needs lawyer advice.
3. **Cold starts and free-tier changes.** Free tiers change; re-verify Neon/Supabase, R2 and the chosen host before M0 closes.
4. **Phantom/no-show problem** is only mitigated by reports and auto-release, not enforced.
5. **Fire/injury risk** from unsafe host wiring cannot be removed by software; the safety checklist and a lawyer-drafted waiver only reduce it.
6. **Unverified phone numbers** make fake accounts easy; acceptable at pilot scale.

## 11. Sources

- [RBI Payment Aggregator Directions 2025 explainer (MediaNama)](https://www.medianama.com/2025/09/223-explained-rbi-master-direction-payment-aggregators/) · [Cyril Amarchand client alert](https://www.cyrilshroff.com/wp-content/uploads/2025/10/Client-Alert-RBI-Introduces-Consolidated-Framework-for-Payment-Aggregators-3.pdf) · [RBI text (FIDC copy)](https://www.fidcindia.org.in/wp-content/uploads/2025/09/RBI-PAYMENT-AGGREGATORS-DIRECTIONS-15-09-25.pdf)
- [Razorpay Route integration guide](https://razorpay.com/docs/payments/route/integration-guide) · [Route FAQs](https://razorpay.com/docs/payments/route/faqs)
- [Ministry of Power: no licence for EV charging (Mercom)](https://mercomindia.com/ministry-of-power-no-license-ev-charge-station) · [2024 EV charging guidelines (Powerline)](https://powerline.net.in/2024/09/27/ministry-of-power-releases-guidelines-for-installation-and-operation-of-electric-vehicle-charging-infrastructure-2024/) · [State tariff context (Mongabay)](https://india.mongabay.com/2022/06/madhya-pradesh-looks-to-streamline-the-struggling-ecosystem-for-electric-vehicles/)
- [GST on EV charging (Taxmann)](https://www.taxmann.com/post/blog/gst-applicability-on-ev-charging-stations/) · [GST panel on EV charging (BDO)](https://www.bdo.in/en-gb/news/2024/gst-panel-against-tax-relief-to-ev-charging-stations)
- [GST Council TCS FAQs](https://www.gstcouncil.gov.in/sites/default/files/2024-02/faqs_tcs.pdf) · [Section 9(5) (Taxguru)](https://taxguru.in/goods-and-service-tax/section-9-5-cgst-act-2017-ecommerce-operators.html) · [Section 194-O (Taxmann)](https://www.taxmann.com/post/blog/tds-on-payment-by-e-commerce-operator-to-participants/)
- [Consumer Protection (E-Commerce) Rules 2020 summary](https://www.indialaw.in/guides/civil/consumer-protection-e-commerce-rules/) · [Section 79 safe harbour](https://laex.in/?p=13903)
- [DPDP Rules 2025 (EY)](https://www.ey.com/en_in/insights/cybersecurity/transforming-data-privacy-digital-personal-data-protection-rules-2025)
- [Exclusion clauses in Indian law (Cyril Amarchand)](https://www.cyrilshroff.com/do-parties-have-an-unfettered-right-to-exclude-or-limit-their-liability-for-breach-of-contract-part-i/) · [NUJS Law Review](https://nujslawreview.org/2021/01/10/exclusion-clauses-under-the-indian-contract-law-a-need-to-account-for-unreasonableness)
- [Google Play: testing requirements for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Firebase pricing (official)](https://firebase.google.com/pricing) · [Firebase Auth pricing (Magora)](https://magora-systems.com/firebase-pricing/) · [Render free tier](https://temps.sh/blog/render-pricing-2026)
- [RBI Payment Aggregator Directions 2025 (official text)](https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=12896) · [Razorpay Route fee example](https://razorpay.com/docs/payments/route/transfer-fees-example) · [Cashfree vendor KYC](https://www.cashfree.com/docs/payments/split/vendor/kyc)
- [Neon pricing](https://neon.com/pricing) · [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Section 194-O rate cut (Taxguru)](https://taxguru.in/income-tax/section-194-o-amendment-lower-tds-rate-e-commerce-payments.html) · [Parking GST ruling (LiveLaw)](https://livelaw.in/news-updates/supply-of-services-for-right-use-car-parking-space-gst-aar-218208)
