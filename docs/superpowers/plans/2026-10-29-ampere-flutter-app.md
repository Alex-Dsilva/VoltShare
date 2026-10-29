# AmpPark Flutter App v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Android app where one Google account can find and book EV charging and parking (driver) and list and manage its own place (host), talking to the existing API in `server/`.

**Architecture:** A Flutter app in `app/` with no state-management package: a typed `ApiClient` (hand-written models), an `AuthService` interface (dev stub for local work, Firebase Google Sign-In for release), a small `Session` `ChangeNotifier`, and plain `StatefulWidget` screens. Every screen takes its dependencies through constructors so `flutter test` can drive it with fakes; no device is needed for tests.

**Tech Stack:** Flutter 3.47.2 / Dart 3.13 (installed), `http`, `firebase_core`, `firebase_auth`, `google_sign_in`, `flutter_map` + `latlong2` (OpenStreetMap tiles, no API key), `geolocator`, `url_launcher`, `image_picker`, `intl`, `flutter_lints`.

**Spec:** `docs/superpowers/specs/2026-10-26-ampere-market-ready-plan.md` (§4 decisions, §6 payments, §7 scope). **API contract:** the appendix below, backed by `docs/superpowers/plans/2026-10-26-ampere-backend.md` and the "Running the API" section of the root `README.md`. Read the spec §5 rows 11-14 before Task 10 and Task 15.

## Global Constraints

- Android only. Google Sign-In only (no phone OTP). English only, every user-visible string in `app/lib/strings.dart`.
- Free services only: map tiles from OpenStreetMap via `flutter_map` (no Google Maps key); Firebase Spark plan; photos go straight to R2 with the presigned URL.
- Money is integer paise in code and on the wire; display as `₹` with two decimals. Never recompute an amount the server returned.
- Price limits shown to hosts: charging ₹20-₹120/hr (2000-12000 paise), parking ₹10-₹80/hr (1000-8000 paise), inclusive. The overnight pass (parking + charging, 8-12 h) is a flat ₹150-₹300 per night (15000-30000 paise), offered only by places that offer both services.
- Built for people who read little: services, vehicles and statuses are shown with icons first (large tappable tiles, 72 dp or more; meaning never carried by colour alone), key screens have a "Listen" button that reads them aloud with the phone's own voice (free, `flutter_tts`), and screens avoid long text blocks. Local-language strings are a later addition (all text stays in `strings.dart`).
- Wording: what a driver pays is a "Facility usage & short-term parking licence fee", never a charge for electricity. Before booking the driver sees the founder's waiver banner (Task 14) and ticks the Terms.
- Host safety checklist: the socket/earthing, MCB and parking boxes (Task 13) plus the connection box; a host cannot list until every box that applies to what they offer is ticked.
- Booking: the duration slider runs 1-6 h in 0.5 h steps (server accepts 0.5-24); `start_at` is always sent as UTC with `Z`; a booking not checked in 15 minutes after its start is released by the server; check-in opens 30 minutes before the start.
- Payment is direct UPI. The app shows payee and amount only for the driver's own live booking, and the host taps "received". No gateway code.
- Hosts see a driver's vehicle registration only. The app never shows another user's email or phone.
- Account deletion must be reachable inside the app (Google Play requirement).
- Touch targets at least 48 dp; every icon-only button has a semantic label; layouts must survive 1.3x text scale.
- The legal text in Task 10 is a **placeholder**; the release task blocks until it is lawyer-reviewed.
- Never commit secrets: `*.jks`, `key.properties`, `.env`. Commit steps run only if the founder wants commits (the backend work used branch `feat/backend-v1`; continue there or branch from it) and use `git add <explicit paths>`.

## Review Focus

1. **Dev auth or plain HTTP in a release build:** a release build must refuse `AUTH=dev` and must not allow cleartext traffic. Tested in Task 1.
2. **Double submit:** a double-tap on "Confirm booking", "Mark received", "Check in" or "Delete account" must send one request. Tested in Tasks 5, 6, 9, 10.
3. **Time zones:** a booking made on a phone set to any time zone must display the chosen local time and send the matching UTC instant. Tested in Task 5.
4. **Expired session and bad networks:** a 401 signs the user out with a message; timeouts, 429 and 5xx show a retry, never a blank screen or a crash. Tested in Tasks 2 and 4.
5. **Permissions denied:** with location or camera denied the app stays usable (default map centre, clear message). Tested in Tasks 4 and 8.

## API contract (what the app calls)

All JSON. Auth header `Authorization: Bearer <Firebase ID token>`; local dev servers also accept `x-dev-user: <name>` when run with `DEV_AUTH=1`. Errors are `{ "error": "<code>", "message"?: "..." }`. Codes the UI must map: `unauthorized` 401, `invalid_input` 400, `not_found` 404, `rate_limited` 429, `slot_taken`, `too_many_active`, `listing_unavailable`, `own_listing`, `service_not_offered`, `cannot_check_in`, `cannot_cancel`, `not_payable`, `already_reported`, `too_many_listings`, `uploads_not_configured` 503.

| Call | Request | Response |
|------|---------|----------|
| `GET /api/listings` | query `lat,lng,radiusKm,serviceType,includeFlagged` | `{ count, listings: [Listing] }` |
| `GET /api/listings/:id` | | `Listing` + `reports: [{report_type, comment, created_at}]` |
| `POST /api/hosts/onboard` | `{title, address?, landmark?, latitude, longitude, services_offered, charging_price_per_hr, parking_price_per_hr, socket_type?, photo_url, upi_id, phone?, attest_connection: true, attest_safety: true}` | `201 { listing }` |
| `GET /api/hosts/listings` | | `{ listings: [Listing] }` (includes offline) |
| `PATCH /api/hosts/listings/:id` | any of `available, charging_price_per_hr, parking_price_per_hr, photo_url` | `{ listing }` |
| `POST /api/hosts/ping` | `{listingId, socketActive?}` | `{ listing }` |
| `GET /api/hosts/bookings` | | `{ bookings: [HostBooking] }` |
| `POST /api/bookings` | `{listingId, service_selected, start_at (ISO with offset), duration_hours, vehicle_reg?}` | `201 { booking: Booking }` |
| `GET /api/bookings/mine` | | `{ bookings: [Booking] }` |
| `POST /api/bookings/:id/check-in` | | `{ booking }` |
| `POST /api/bookings/:id/cancel` | | driver: `{ booking }`; host: `{ booking: {id, status} }` |
| `POST /api/bookings/:id/paid` | host only | `{ booking: HostBooking }` |
| `POST /api/reports` | `{listingId, reportType, comment?}` | `201 { report, listing:{id,status,reliability_score}, backupRouting }` |
| `GET/PUT/DELETE /api/me` | PUT: any of `full_name, phone, ev_model, vehicle_reg, upi_id` | profile `{id,email,full_name,phone,ev_model,vehicle_reg,upi_id}`; DELETE `204` |
| `POST /api/uploads/presign` | `{content_type: image/jpeg\|png\|webp, size ≤ 5000000}` | `{upload_url, public_url, key, expires_in}` then `PUT upload_url` with the same `Content-Type` and `Content-Length` |
| `GET /api/ev/database` | | `{ vehicles: [{id, brand, modelName, batteryCapacityKwh, usableCapacityKwh, socket15aMaxKw, avgEfficiencyWhPerKm, realWorldRangeKm, category}] }` |
| `POST /api/pricing/dynamic-quote` | `{baseRatePaise, dayOfWeek, hourOfDay, distanceToNextFunctionalKm?, isHolidaySeason?}` | `{ finalRecommendedPricePaise, surgeFactor, scarcityMultiplier, scarcityReason }` |

`Listing`: `id, title, address, latitude, longitude, services_offered (CHARGING_ONLY\|PARKING_ONLY\|PARKING_AND_CHARGING), charging_price_per_hr, parking_price_per_hr` (paise), `socket_type, status, verification_badge (COMMUNITY_VERIFIED\|HOST_ACTIVE\|UNVERIFIED_PUBLIC), reliability_score, photo_url?, available, last_pinged_at?, created_at, host: {id}, landmark?, distance_km?`. `Booking`: `id, listing_id, listing_title, listing_address, latitude, longitude, service_selected, start_at, end_at, duration_hours, vehicle_reg?, amount_paise, status (CONFIRMED\|CHECKED_IN\|COMPLETED\|NO_SHOW\|CANCELLED), paid_confirmed_at?, payment?: {method:'UPI_DIRECT', payee_vpa, payee_name, amount_paise, note}, host_phone?`. `HostBooking`: `id, listing_id, listing_title, start_at, end_at, service_selected, vehicle_reg?, amount_paise, status, paid_confirmed_at?`. Report types: `WORKING, OCCUPIED, POWER_CUT, BROKEN_SOCKET, PHANTOM_STATION`.

---

## File Structure

| Path | Responsibility |
|------|----------------|
| `app/pubspec.yaml`, `app/analysis_options.yaml` | dependencies, lints |
| `app/lib/main.dart` | real wiring, `runApp` |
| `app/lib/app.dart` | `MaterialApp`, sign-in gate, bottom navigation shell |
| `app/lib/config.dart` | `AppConfig` from `--dart-define` |
| `app/lib/strings.dart` | all UI text |
| `app/lib/api/models.dart`, `api/api_client.dart` | models, typed HTTP client, `ApiException` |
| `app/lib/auth/` | `auth_service.dart` (interface), `dev_auth_service.dart`, `firebase_auth_service.dart`, `session.dart` |
| `app/lib/util/` | `money.dart`, `estimate.dart`, `upi.dart`, `validators.dart`, `errors.dart` (error code to text) |
| `app/lib/screens/` | `sign_in`, `explore`, `station`, `booking_sheet`, `bookings`, `report_sheet`, `host_onboarding`, `host_home`, `profile`, `legal` |
| `app/test/` | mirrors `lib/` |

---

### Task 1: Scaffold, config and strings

**Files:**
- Create: `app/` (via `flutter create`), `app/lib/config.dart`, `app/lib/strings.dart`, `app/lib/app.dart`, `app/lib/main.dart`, `app/test/config_test.dart`, `app/android/app/src/debug/AndroidManifest.xml` (cleartext)
- Modify: `app/pubspec.yaml`, `app/.gitignore`, `app/android/app/src/main/AndroidManifest.xml` (internet permission)

**Interfaces:**
- Produces: `AppConfig({required String apiBase, required bool devAuth, required bool isRelease})` with `AppConfig.fromEnvironment()` reading `--dart-define=API_BASE=<url>` and `--dart-define=AUTH=dev|firebase` (default `firebase`); the constructor throws `StateError` when `isRelease && devAuth` and `ArgumentError` when `isRelease` and `apiBase` is not `https://`. `Strings` class of `static const String` texts, grown by later tasks.

- [ ] **Step 1: Create the project.** From the repo root: `flutter create --org com.example --project-name amppark --platforms android app` (the `com.example` application id is a **placeholder**; Task 11 changes it). Add dependencies with `flutter pub add http firebase_core firebase_auth google_sign_in flutter_map latlong2 geolocator url_launcher image_picker intl` and `flutter pub add --dev flutter_lints`. Add `*.jks`, `key.properties`, `.env` to `app/.gitignore`.
- [ ] **Step 2: Write the failing tests** in `app/test/config_test.dart`: `release build refuses dev auth` (`AppConfig(apiBase:'https://x.example', devAuth:true, isRelease:true)` throws `StateError`); `release build refuses a plain http API` (throws `ArgumentError`); `debug build accepts dev auth over http` (`apiBase:'http://10.0.2.2:5000', devAuth:true, isRelease:false` constructs); `defaults to firebase auth` (`fromEnvironment` with no defines gives `devAuth == false`).
- [ ] **Step 3: Run** `cd app && flutter test test/config_test.dart` and expect FAIL (`config.dart` missing).
- [ ] **Step 4: Implement `AppConfig`** in `app/lib/config.dart` (`bool.fromEnvironment`/`String.fromEnvironment` for the defines, `kReleaseMode` for `isRelease`). Create `Strings` with `appName = 'AmpPark'` and the sign-in texts used in Task 3 as they are needed. `app.dart` returns a `MaterialApp` (Material 3, light and dark from the system) whose home is a placeholder `Scaffold`; `main.dart` builds it from `AppConfig.fromEnvironment()`.
- [ ] **Step 5: Cleartext only in debug.** Put `android:usesCleartextTraffic="true"` in `app/android/app/src/debug/AndroidManifest.xml` only (so `http://10.0.2.2:5000` works in debug), add `<uses-permission android:name="android.permission.INTERNET"/>` to the main manifest, and leave `usesCleartextTraffic` unset there.
- [ ] **Step 6: Run** `flutter analyze` (expect no issues) and `flutter test` (expect PASS). Environment check, not blocking until Task 11: `flutter doctor -v` currently reports the Android toolchain missing `cmdline-tools` and unaccepted licences; the founder installs Android Studio's "Android SDK Command-line Tools", sets `ANDROID_HOME=C:\Users\Alex\AppData\Local\Android\sdk`, then runs `flutter doctor --android-licenses`.
- [ ] **Step 7: Commit** `app/` (excluding build output), message `feat(app): flutter scaffold and config`.

---

### Task 2: Models and API client

**Files:**
- Create: `app/lib/api/models.dart`, `app/lib/api/api_client.dart`, `app/lib/util/money.dart`, `app/lib/util/errors.dart`, `app/test/api/models_test.dart`, `app/test/api/api_client_test.dart`, `app/test/util/money_test.dart`
- Modify: `app/lib/strings.dart`

**Interfaces:**
- Consumes: `AuthService` (Task 3 defines it; for this task use the two-method abstract class `abstract class TokenSource { Future<Map<String,String>> authHeaders(); void Function()? onUnauthorized; }` declared in `api_client.dart` and implemented by `AuthService` in Task 3).
- Produces:
  - `enum ServiceType { charging, parking, both }` with `apiValue` (`CHARGING_ONLY`, `PARKING_ONLY`, `PARKING_AND_CHARGING`) and `fromApi`; `enum ReportType { working, busy, noElectricity, brokenSocket, phantom }` with `apiValue` (`WORKING, OCCUPIED, POWER_CUT, BROKEN_SOCKET, PHANTOM_STATION`).
  - Models with `fromJson`: `Listing`, `ListingDetail` (a `Listing` plus `reports`), `Booking`, `Payment`, `HostBooking`, `Profile`, `Vehicle`, `Upload`, `PriceQuote`, `ReportResult`; `ListingDraft` with `toJson()` for onboarding.
  - `class ApiException implements Exception { final int status; final String code; final String? message; }`.
  - `String rupees(int paise)` -> `'₹40.00'` (Indian digit grouping for lakhs is not needed below ₹1,00,000; use `intl` `NumberFormat.currency(locale:'en_IN', symbol:'₹')`).
  - `String errorText(Object error)` mapping every code in the contract to a `Strings` message, with a generic fallback and a "check your connection" message for socket/timeout errors.
  - `ApiClient({required String baseUrl, required TokenSource auth, http.Client? client, Duration timeout = const Duration(seconds: 15)})` with methods: `listings({double? lat, double? lng, double radiusKm = 25, ServiceType? service, bool includeFlagged = false}) -> Future<List<Listing>>`, `listing(String id) -> Future<ListingDetail>`, `onboard(ListingDraft) -> Future<Listing>`, `myListings() -> Future<List<Listing>>`, `updateListing(String id, {bool? available, int? chargingPaise, int? parkingPaise, String? photoUrl}) -> Future<Listing>`, `ping(String listingId, {bool socketActive = true}) -> Future<Listing>`, `book({required String listingId, required ServiceType service, required DateTime startAt, required double hours, String? vehicleReg}) -> Future<Booking>`, `myBookings() -> Future<List<Booking>>`, `checkIn(String id) -> Future<Booking>`, `cancel(String id) -> Future<void>`, `markPaid(String id) -> Future<HostBooking>`, `hostBookings() -> Future<List<HostBooking>>`, `report(String listingId, ReportType type, {String? comment}) -> Future<ReportResult>`, `me() -> Future<Profile>`, `updateMe({String? fullName, String? phone, String? evModel, String? vehicleReg, String? upiId}) -> Future<Profile>`, `deleteMe() -> Future<void>`, `presign({required String contentType, required int size}) -> Future<Upload>`, `putPhoto(Upload, Uint8List bytes, String contentType) -> Future<void>` (plain PUT, no auth header, headers `Content-Type` and `Content-Length`), `vehicles() -> Future<List<Vehicle>>`, `priceQuote({required int baseRatePaise, required DateTime when}) -> Future<PriceQuote>` (sends `dayOfWeek` as the upper-case English weekday of `when.toLocal()`, e.g. `SATURDAY`, and `hourOfDay` as its local hour).

- [ ] **Step 1: Write the failing tests.** `money_test.dart`: `rupees(4000) == '₹40.00'`, `rupees(1667) == '₹16.67'`, `rupees(0) == '₹0.00'`. `models_test.dart`: parse a verbatim Listing JSON (with `photo_url: null`, no `distance_km`) and one with `distance_km: 4.2`; a Booking with `payment: null` and one with a payment; unknown extra keys are ignored. `api_client_test.dart` with `MockClient`: `sends the bearer header and base URL` (assert `request.url.path`, `authorization`); `listings builds the query` (`lat=12.97&lng=77.59&radiusKm=25&serviceType=CHARGING_ONLY&includeFlagged=true`); `book sends start_at as UTC with Z and the API service value` (pass a local `DateTime(2026,10,27,10,0)` and assert the body's `start_at` ends with `Z` and equals `startAt.toUtc().toIso8601String()`); `a 409 body maps to ApiException(status 409, code slot_taken)`; `a 401 calls onUnauthorized once and throws`; `a timeout throws TimeoutException`; `putPhoto sends Content-Type and Content-Length and no Authorization`; `cancel by a host parses the short response without throwing`. `errorText` test: every code in the contract returns a non-empty text different from the generic one.
- [ ] **Step 2: Run** `flutter test test/api test/util` and expect FAIL.
- [ ] **Step 3: Implement** `models.dart`, `money.dart`, `errors.dart`, `api_client.dart` to the interfaces above. `ApiClient` throws `ApiException` for any non-2xx (parsing `{error, message}`; non-JSON bodies become code `unknown`), calls `auth.onUnauthorized` on 401, applies `timeout`, and retries a GET once on a connection error.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS.
- [ ] **Step 5: Commit** the new files, message `feat(app): api client and models`.

---

### Task 3: Authentication and session

**Files:**
- Create: `app/lib/auth/auth_service.dart`, `app/lib/auth/dev_auth_service.dart`, `app/lib/auth/firebase_auth_service.dart`, `app/lib/auth/session.dart`, `app/lib/screens/sign_in.dart`, `app/test/auth/session_test.dart`, `app/test/screens/sign_in_test.dart`
- Modify: `app/lib/app.dart`, `app/lib/main.dart`, `app/lib/strings.dart`

**Interfaces:**
- Consumes: `TokenSource`, `ApiClient.me()`, `ApiException` (Task 2); `AppConfig` (Task 1).
- Produces:
  - `abstract class AuthService implements TokenSource { Stream<bool> get signedIn; bool get isSignedIn; Future<void> signInWithGoogle(); Future<void> signOut(); Future<void> deleteAccount(); }`. `DevAuthService(String name)` sends `x-dev-user: <name>`, signs in without UI, and exists only for debug. `FirebaseAuthService` wraps `GoogleSignIn` + `FirebaseAuth` and returns `{'Authorization': 'Bearer <idToken>'}` from `getIdToken()` (refreshing as needed); `deleteAccount()` deletes the Firebase user.
  - `class Session extends ChangeNotifier { Session(this.auth, this.api); Profile? profile; bool get signedIn; String? notice; Future<void> start(); Future<void> signOut(); }` — `start()` listens to `auth.signedIn`, loads `api.me()` when signed in, and clears state when not. On `onUnauthorized` it signs out and sets `notice` to the "session expired" text.
  - `SignInScreen({required AuthService auth, required bool showDevSignIn})`.

- [ ] **Step 1: Write the failing tests** with a `FakeAuthService` (controllable stream) and a fake `ApiClient`: `session loads the profile after sign-in`; `session clears the profile on sign-out`; `a 401 signs the user out and sets the session-expired notice` (**Review Focus 4**); `sign-in screen shows the Google button and calls signInWithGoogle once even when tapped twice` (**Review Focus 2**); `dev sign-in field is shown only when showDevSignIn`; `the app shows the sign-in screen when signed out and the shell when signed in` (widget test pumping `AmpParkApp`).
- [ ] **Step 2: Run** `flutter test test/auth test/screens/sign_in_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** the interface, `DevAuthService`, `Session`, `SignInScreen` and the gate in `app.dart`. `FirebaseAuthService` is thin and is not unit tested (it needs the founder's Firebase project); `main.dart` picks `DevAuthService('dev-user')` only when `config.devAuth`, otherwise initialises Firebase and uses `FirebaseAuthService`. Do **not** add the Firebase Gradle plugin or `google-services.json` here: debug builds with `AUTH=dev` must build without a Firebase project. Task 15 wires Firebase.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS.
- [ ] **Step 5: Commit** message `feat(app): auth service and session`.

---

### Task 4: Explore (map and list)

**Files:**
- Create: `app/lib/screens/explore.dart`, `app/lib/screens/station_card.dart`, `app/lib/util/badge_style.dart`, `app/lib/util/location.dart`, `app/test/screens/explore_test.dart`, `app/test/util/badge_style_test.dart`
- Modify: `app/lib/app.dart` (bottom navigation shell with Explore, Bookings, Host, Profile; the last three are placeholders until their tasks), `app/lib/strings.dart`

**Interfaces:**
- Consumes: `ApiClient.listings`, `Listing`, `rupees`, `errorText` (Task 2).
- Produces: `abstract class LocationService { Future<LatLng?> current(); }` (`null` when permission is denied or unavailable) with `GeolocatorLocationService`; `BadgeStyle badgeStyle(String verificationBadge)` returning label and colour (green COMMUNITY_VERIFIED "Community verified", amber HOST_ACTIVE "Host active", grey UNVERIFIED_PUBLIC "Unverified"); `ExploreScreen({required ApiClient api, required LocationService location, required void Function(Listing) onOpen})`; `StationCard(Listing)`.
- Behaviour: filter chips Both / Charging / Parking map to `service` `null` / `charging` / `parking` (Both shows everything); each card shows title, badge, distance (`distance_km` or hidden), `₹35.00/hr charging + ₹25.00/hr parking` (omit a service that is 0), and reliability as a percent; map and list share one fetch; pull to refresh; map centre is the user's position or Bengaluru (12.9716, 77.5946) when `current()` returns null.

- [ ] **Step 1: Write the failing tests** (fake `ApiClient`, fake `LocationService`): `badgeStyle maps each badge`; `cards show rates from paise and omit a zero service`; `choosing the Charging chip refetches with service charging`; `the list is sorted as the server returned it` (no client re-sort); `location denied still loads using the default centre and shows the permission hint` (**Review Focus 5**); `a failed load shows a retry button that refetches` and `a 429 shows the rate-limit text` (**Review Focus 4**); `an empty result shows the empty state`.
- [ ] **Step 2: Run** `flutter test test/screens/explore_test.dart test/util/badge_style_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** the screen with `FlutterMap` + `TileLayer(urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', userAgentPackageName: <application id>)`, one marker per listing coloured by badge, and a list/map toggle. Map widgets are not asserted in tests (tile loading); the list and chips are. Add a code comment: `shortcut: OpenStreetMap's public tile server is for light use; switch to a free-tier tile provider (MapTiler, Stadia) before real traffic.` Add `ACCESS_FINE_LOCATION`/`ACCESS_COARSE_LOCATION` permissions to the main manifest.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS. Manual (needs the SDK from Task 1 step 6): run on an emulator against `DEV_AUTH=1 npm start` using `--dart-define=API_BASE=http://10.0.2.2:5000 --dart-define=AUTH=dev` and confirm pins appear.
- [ ] **Step 5: Commit** message `feat(app): explore screen`.

---

### Task 5: Station detail and booking

**Files:**
- Create: `app/lib/screens/station.dart`, `app/lib/screens/booking_sheet.dart`, `app/lib/util/estimate.dart`, `app/lib/util/validators.dart`, `app/test/util/validators_test.dart`, `app/test/util/estimate_test.dart`, `app/test/screens/booking_sheet_test.dart`, `app/test/screens/station_test.dart`
- Modify: `app/lib/app.dart` (open station from Explore), `app/lib/strings.dart`

**Interfaces:**
- Consumes: `ApiClient.listing/book/vehicles/updateMe`, `Vehicle`, `Booking`, `ServiceType`, `rupees`, `errorText`, `Session.profile` (Tasks 2-3).
- Produces:
  - `validators.dart`: `String normalizeVehicleReg(String)` (upper-case, spaces and dashes removed) and `bool isVehicleReg(String)` (after normalising: `^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$` or the BH series `^\d{2}BH\d{4}[A-Z]{1,2}$`). Task 8 adds the price, UPI and phone checks to this file.
  - `ChargeEstimate chargeEstimate(Vehicle v, double hours)` with `kwh = min(v.socket15aMaxKw * hours, v.usableCapacityKwh)`, `rangeKm = kwh * 1000 / v.avgEfficiencyWhPerKm`, `batteryPercent = kwh / v.usableCapacityKwh * 100`.
  - `int bookingAmountPaise(Listing l, ServiceType s, double hours)` = `((hours * (charging + parking)).round())` where charging counts unless `s == parking` and parking counts unless `s == charging` (matches the server's rounding).
  - `StationScreen({required ApiClient api, required Listing listing, required Session session})`: photo, address, landmark, badge, rates, a "Host confirmed: earthed socket, MCB/RCCB protection, weatherproof" line, recent reports, buttons "Book" and "Report".
  - `BookingSheet({required ApiClient api, required Listing listing, required Session session, required void Function(Booking) onBooked})`: service choice limited to what the listing offers, start date/time picker (default: next full hour), duration slider 1-6 h (0.5 steps), vehicle dropdown from `vehicles()` (preselect the profile's `ev_model`), vehicle registration field (validated with `isVehicleReg`; saved to the profile via `updateMe` on success), a "I agree to the Terms" checkbox linking to the Terms screen (Task 10), the estimate box `+38 km · +32% · ₹120.00`, and a Confirm button.

- [ ] **Step 1: Write the failing tests.** `estimate_test.dart`: for the Ola S1 Pro Gen 2 JSON from the contract (`socket15aMaxKw 1.0`, `usableCapacityKwh 3.8`, `avgEfficiencyWhPerKm 32`) 2 h gives `kwh 2.0`, `rangeKm 62.5`, `batteryPercent` about 52.6; 6 h is capped at `kwh 3.8`, `batteryPercent 100`; `validators_test.dart`: `ka 01-ev1234` normalises to `KA01EV1234` and is valid, `22BH1234AA` is valid, `HELLO` is not; `bookingAmountPaise` for 4000/2000 is `6000` for 1 h both, `9000` for 1.5 h both, `4000` charging only, and `1667` for 0.5 h of a 3333 charging price. `booking_sheet_test.dart` (fake `ApiClient`): `a parking-only listing offers only parking`; `confirm is disabled until the Terms box is ticked and the registration is valid`; `confirm sends one book call with start_at in UTC and the chosen service` (**Review Focus 3**: run the test under a non-UTC `DateTime` and assert `startAt.toUtc()` equals what the fake received); `double tapping confirm sends one request` (**Review Focus 2**); `a slot_taken error shows its message and keeps the sheet open`; `the amount shown after booking is the server's amount_paise, not a recomputed value`.
- [ ] **Step 2: Run** `flutter test test/util/estimate_test.dart test/screens` and expect FAIL.
- [ ] **Step 3: Implement** the two functions, `StationScreen` and `BookingSheet`. Send `startAt` as `DateTime` and let `ApiClient.book` convert with `toUtc()`. Disable Confirm while the request is in flight.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS.
- [ ] **Step 5: Commit** message `feat(app): station detail and booking`.

---

### Task 6: My bookings and UPI payment

**Files:**
- Create: `app/lib/screens/bookings.dart`, `app/lib/util/upi.dart`, `app/test/util/upi_test.dart`, `app/test/screens/bookings_test.dart`
- Modify: `app/lib/app.dart` (Bookings tab), `app/lib/strings.dart`

**Interfaces:**
- Consumes: `ApiClient.myBookings/checkIn/cancel`, `Booking`, `Payment`, `rupees`, `errorText`.
- Produces: `String upiUri({required String vpa, required String name, required int amountPaise, required String note})` -> `upi://pay?pa=<vpa>&pn=<url-encoded name>&am=<rupees with 2 decimals>&cu=INR&tn=<url-encoded note>` (the VPA is not percent-encoded; no `mc` or `tr` parameters); `BookingsScreen({required ApiClient api, required Future<bool> Function(Uri) launch, required Future<void> Function(String) copy, DateTime Function()? now})`.
- Behaviour: bookings grouped Upcoming / Past, newest start first as returned; each shows status chip, time in the phone's local zone, amount; a live booking shows "Pay host", "Copy UPI ID", host phone (tap to call is out of scope; show the number), "I'm here" (check-in), "Cancel"; "Pay host" tries `launch(upiUri(...))` and, if it returns false, copies the UPI ID and tells the user; a booking with `paid_confirmed_at` shows "Host confirmed payment" and hides Cancel; "I'm here" is enabled only from 30 minutes before start to 15 minutes after (client hint; the server decides).

- [ ] **Step 1: Write the failing tests.** `upi_test.dart`: `upiUri(vpa:'ganesh@okaxis', name:'Sri Ganesh Dhaba', amountPaise:6000, note:'AMPPARK-abc123')` equals `upi://pay?pa=ganesh@okaxis&pn=Sri%20Ganesh%20Dhaba&am=60.00&cu=INR&tn=AMPPARK-abc123`; `1667` paise gives `am=16.67`; the string contains neither `mc=` nor `tr=`. `bookings_test.dart`: `Pay host launches the UPI link once even when double tapped` (**Review Focus 2**); `if the link cannot be launched the UPI id is copied`; `check-in is enabled only inside its window` (inject `now`); `a cancelled or no-show booking shows no payment actions`; `a driver cancelling a paid booking shows the cannot_cancel text`; `times are shown in local time` (compare against `start.toLocal()`); `a load failure shows retry`.
- [ ] **Step 2: Run** `flutter test test/util/upi_test.dart test/screens/bookings_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** both. `main.dart` supplies `launchUrl(uri, mode: LaunchMode.externalApplication)` and `Clipboard.setData`. Add `<queries><intent><action android:name="android.intent.action.VIEW"/><data android:scheme="upi"/></intent></queries>` to the main manifest so UPI apps are visible to `canLaunchUrl`.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS. Manual on three real phones (spec §6 known limit): test the amount-locked link, then the same link without `am`, and confirm the "copy UPI ID" fallback works; record results in the PR notes. If amount-locked links are refused on common apps, change `upiUri` to omit `am` and show the amount prominently.
- [ ] **Step 5: Commit** message `feat(app): bookings and UPI payment`.

---

### Task 7: Report a station

**Files:**
- Create: `app/lib/screens/report_sheet.dart`, `app/test/screens/report_sheet_test.dart`
- Modify: `app/lib/screens/station.dart` (Report button), `app/lib/strings.dart`

**Interfaces:**
- Consumes: `ApiClient.report`, `ReportType`, `errorText`.
- Produces: `ReportSheet({required ApiClient api, required Listing listing})` with four large buttons: Working (`working`), Busy (`busy`), No electricity (`noElectricity`), Phantom location (`phantom`); one tap sends the report, shows "Thanks", and closes. The Report button is hidden when `listing.host.id == session.profile.id`.

- [ ] **Step 1: Write the failing tests:** `each button sends its report type` (WORKING, OCCUPIED, POWER_CUT, PHANTOM_STATION); `a double tap sends one report` (**Review Focus 2**); `already_reported shows the friendly text and leaves the sheet usable`; `rate_limited shows its text`; `the report button is not shown on the user's own station`.
- [ ] **Step 2: Run** `flutter test test/screens/report_sheet_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** the sheet and wire it into `StationScreen`.
- [ ] **Step 4: Run** `flutter test` and expect PASS.
- [ ] **Step 5: Commit** message `feat(app): station reports`.

---

### Task 8: Host onboarding

**Files:**
- Create: `app/lib/screens/host_onboarding.dart`, `app/lib/util/photo_upload.dart`, `app/test/screens/host_onboarding_test.dart`, `app/test/util/photo_upload_test.dart`
- Modify: `app/lib/util/validators.dart`, `app/test/util/validators_test.dart`
- Modify: `app/lib/strings.dart`

**Interfaces:**
- Consumes: `ApiClient.onboard/presign/putPhoto/priceQuote`, `ListingDraft`, `LocationService`, `rupees`, `errorText`.
- Produces:
  - added to `validators.dart` (created in Task 5, which already has the plate checks): `String? chargingPriceError(int paise)`, `String? parkingPriceError(int paise)`, `bool isUpiId(String)`, `bool isPhone(String)` — the same rules as the server (`PRICE_LIMITS`; UPI `^[a-zA-Z0-9..\-_]{2,256}@[a-zA-Z]{2,64}$`; phone `^\d{10}$`).
  - `Future<String> uploadPhoto(ApiClient api, Uint8List bytes, String contentType)` -> presign then PUT, returns `public_url`; throws `ApiException` (incl. `uploads_not_configured`).
  - `HostOnboardingScreen({required ApiClient api, required LocationService location, required Future<PickedPhoto?> Function() pickPhoto, required void Function(Listing) onDone})`: five steps — Where (title, landmark, address, a map pin starting at the GPS fix, tap to move it), What (service choice, per-hour prices in rupees with the limit hint and a "Suggest a price" button using `priceQuote`), Photo (camera), Get paid (UPI id, optional phone), Confirm (the two attestations, exact wording in `Strings.attestConnection` / `Strings.attestSafety`, matching the server's meaning) — then Submit. Prices are entered in rupees and converted to paise integers exactly (`(rupees * 100).round()`).

- [ ] **Step 1: Write the failing tests.** `validators_test.dart`: charging 1999 and 12001 rejected, 2000 and 12000 accepted; parking 999 and 8001 rejected, 1000 and 8000 accepted; the UPI and phone cases from the server's tests (`shop@okaxis` ok; `shop`, `a@b`, `sp ace@upi` not; `12345` not a phone). `photo_upload_test.dart`: `presigns then PUTs the bytes with the same content type and length and returns public_url`; `a 503 from presign surfaces uploads_not_configured`. `host_onboarding_test.dart`: `cannot submit until both attestations are ticked`; `submit sends exact paise integers and the chosen service` (₹40.00 charging, ₹20.00 parking -> 4000/2000); `a parking-only listing sends no charging price`; `denied location still lets the host place the pin by tapping` (**Review Focus 5**); `a camera that returns null keeps the Photo step blocked with a message` (**Review Focus 5**); `Suggest a price fills the field from priceQuote and clamps to the limits`; `a double tap on Submit sends one request` (**Review Focus 2**); `too_many_listings shows its text`.
- [ ] **Step 2: Run** `flutter test test/util test/screens/host_onboarding_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** all three. `main.dart` supplies `pickPhoto` from `ImagePicker` (camera, `imageQuality: 80`, `maxWidth: 1600`), returning bytes and a MIME type of `image/jpeg`. Do not add the `CAMERA` permission: `image_picker` uses the system camera app and does not need it.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS. Manual: with the dev server and R2 unconfigured, Photo shows the `uploads_not_configured` message (expected); the full flow needs the founder's R2 bucket (Task 11).
- [ ] **Step 5: Commit** message `feat(app): host onboarding`.

---

### Task 9: Host home

**Files:**
- Create: `app/lib/screens/host_home.dart`, `app/lib/util/earnings.dart`, `app/test/util/earnings_test.dart`, `app/test/screens/host_home_test.dart`
- Modify: `app/lib/app.dart` (Host tab: onboarding when the user has no listings, otherwise host home), `app/lib/strings.dart`

**Interfaces:**
- Consumes: `ApiClient.myListings/updateListing/ping/hostBookings/markPaid/cancel`, validators (Task 8), `rupees`, `errorText`.
- Produces: `({int confirmedToday, int awaiting}) earnings(List<HostBooking> bookings, DateTime now)` — `confirmedToday` sums `amount_paise` where `paid_confirmed_at` falls on `now`'s local date, `awaiting` sums live (`CONFIRMED`/`CHECKED_IN`/`COMPLETED`) bookings with no `paid_confirmed_at`; `HostHomeScreen({required ApiClient api, required LocationService location, ...})` showing the earnings summary, each listing with an Available switch, last-pinged time and a "Ping now" button, price edit with the limit banner, and the booking list with "Mark received" and "Cancel" per booking; "List another place" opens Task 8's screen.

- [ ] **Step 1: Write the failing tests.** `earnings_test.dart`: only bookings confirmed on the local date count toward `confirmedToday`; cancelled and no-show bookings count toward neither; amounts add as integers. `host_home_test.dart`: `the Available switch calls updateListing once and shows the new state`; `a price outside the limits shows the banner and sends nothing` (₹19 charging and ₹121 charging, ₹9 and ₹81 parking), `₹20 and ₹120 are sent` (**spec limits**); `Mark received calls the API once even when double tapped` (**Review Focus 2**) and then shows "Received"; `Ping now calls ping and refreshes last pinged`; `a host with no listings is sent to onboarding`; `a bookings failure shows retry`.
- [ ] **Step 2: Run** `flutter test test/util/earnings_test.dart test/screens/host_home_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** both.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS.
- [ ] **Step 5: Commit** message `feat(app): host home`.

---

### Task 10: Profile, legal screens and account deletion

**Files:**
- Create: `app/lib/screens/profile.dart`, `app/lib/screens/legal.dart`, `app/test/screens/profile_test.dart`, `app/test/screens/legal_test.dart`
- Modify: `app/lib/app.dart` (Profile tab), `app/lib/strings.dart`

**Interfaces:**
- Consumes: `Session`, `ApiClient.updateMe/deleteMe`, `AuthService.deleteAccount/signOut`, validators.
- Produces: `ProfileScreen({required Session session, required ApiClient api, required AuthService auth})`: edit name, phone, EV model, vehicle registration, UPI id (validated), Sign out, Terms, Privacy, Help and grievance, Delete account. `LegalScreen(String title, String body)` with three bodies in `Strings` (`termsBody`, `privacyBody`, `grievanceBody`), each beginning with the line `PLACEHOLDER - NOT LEGAL ADVICE - REPLACE BEFORE LAUNCH`. Deletion: a confirm dialog that requires typing `DELETE`, then `api.deleteMe()`, then `auth.deleteAccount()` (if Firebase says re-authentication is required, sign in again and retry once), then sign out.

- [ ] **Step 1: Write the failing tests.** `profile saves valid changes and rejects a bad UPI id, phone and plate`; `delete needs the typed word DELETE`; `delete calls deleteMe then deleteAccount then signOut, once, even when the button is tapped twice` (**Review Focus 2**); `if deleteMe fails the user stays signed in and sees the error`; `if Firebase deletion needs re-authentication the screen asks again and retries once`; `every legal body starts with the placeholder line` (this test is what Task 11's gate removes once real text is in).
- [ ] **Step 2: Run** `flutter test test/screens/profile_test.dart test/screens/legal_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** both.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS.
- [ ] **Step 5: Commit** message `feat(app): profile, legal and account deletion`.

---

### Task 11: Overnight bundle and attestation rule on the server

Added after the founder asked for three listing modes (charging only, parking only, overnight bundle). This changes `server/`, not `app/`.

**Files:**
- Modify: `server/schema.sql`, `server/validate.js`, `server/hosts.js`, `server/bookings.js`, `server/test/validate.test.js`, `server/test/hosts.test.js`, `server/test/bookings.test.js`

**Interfaces:**
- Produces: `PRICE_LIMITS.overnight = { minPaise: 15000, maxPaise: 30000 }` (₹150-₹300 flat per night). A listing has `overnight_price_per_night` (integer paise, `0` = not offered), only allowed when `services_offered` is `PARKING_AND_CHARGING`; `POST /api/hosts/onboard` accepts it and `PATCH /api/hosts/listings/:id` can set it (`0` switches the pass off); it is part of the public `Listing` JSON. A booking may have `service_selected: 'OVERNIGHT'`: it needs `overnight_price_per_night > 0` (else 400 `service_not_offered`), `duration_hours` from 8 to 12 inclusive (else 400 `invalid_input`), and `amount_paise` is the flat price, not hours times a rate. `attest_connection` is required only when the listing offers charging (`attest_safety` stays required for every listing).

- [ ] **Step 1: Write the failing tests.** `validate.test.js`: overnight 14999 and 30001 rejected, 15000 and 30000 accepted; overnight with `PARKING_ONLY` or `CHARGING_ONLY` rejected; omitted or `0` is fine; a parking-only listing no longer needs `attest_connection` while a charging listing still does and every listing needs `attest_safety`. `hosts.test.js`: onboarding with `overnight_price_per_night: 25000` returns it in the listing; PATCH sets it within limits, rejects 14999, `0` switches it off, and a non-both listing cannot set it. `bookings.test.js`: an `OVERNIGHT` booking of 10 h costs exactly the flat 25000 (not 10 times anything); 8 h and 12 h are accepted, 7.5 h and 12.5 h are rejected with `invalid_input`; a listing without the pass answers `service_not_offered`; the flat price is unchanged for 8 h and 12 h; an overnight booking blocks the slot like any other (overlap rule).
- [ ] **Step 2: Run** `npm test` and expect FAIL.
- [ ] **Step 3: Implement.** `schema.sql`: `alter table listings add column if not exists overnight_price_per_night int not null default 0;` (idempotent, after the create). `validate.js`: `PRICE_LIMITS.overnight`, validation in `validateListingInput` and for PATCH. `hosts.js`: insert and patch the column. `bookings.js`: add `'OVERNIGHT'` to the accepted services, the 8-12 h rule and the flat amount.
- [ ] **Step 4: Run** `npm test` and expect PASS; also run it through the pg wire check described in the README if a Postgres is available (the `alter table` must be accepted by real Postgres).
- [ ] **Step 5: Commit** message `feat(server): overnight bundle`.

---

### Task 12: Overnight bundle in the app

**Files:**
- Modify: `app/lib/api/models.dart`, `app/lib/util/estimate.dart`, `app/lib/screens/station_card.dart`, `app/lib/screens/booking_sheet.dart`, `app/lib/screens/bookings.dart`, `app/lib/screens/host_home.dart`, `app/lib/strings.dart` and their tests

**Interfaces:**
- Consumes: Task 11's API.
- Produces: `ServiceType.overnight` (`OVERNIGHT`; `offersCharging` and `offersParking` are both true); `Listing.overnightPaise` (from `overnight_price_per_night`, `0` when absent); `ListingDraft.overnightPaise` (sent only when positive and the service is `both`); `ApiClient.updateListing(..., int? overnightPaise)`; `bookingAmountPaise(listing, ServiceType.overnight, hours)` returns the flat price whatever the hours; `ratesText` adds `₹250.00/night overnight` when offered.

- [ ] **Step 1: Write the failing tests.** `models_test`: `Listing` reads `overnight_price_per_night`, defaults to 0; `ServiceType.overnight` maps to `OVERNIGHT`. `estimate_test`: overnight amount is the flat price for 8 and 12 hours. `station_card`/explore: the rates line shows the night price. `booking_sheet_test`: the Overnight choice appears only when the listing has the pass; choosing it sets the slider to 8-12 h (default 10) and the start to the next 8 pm; the total shown is the flat price; the booking request sends `service_selected: OVERNIGHT` and the chosen hours; the estimate for an EV uses the booked hours capped at the battery. `bookings_test`/`host_home_test`: an overnight booking is labelled "Overnight pass"; the host's price editor shows the overnight field only for a both-services listing, enforces ₹150-₹300, sends only what changed, and `0`/empty switches it off with a clear label.
- [ ] **Step 2: Run** `cd app && flutter test` and expect FAIL.
- [ ] **Step 3: Implement** to the interfaces. The slider range comes from the selected service: 1-6 h in half-hour steps, or 8-12 h in half-hour steps for the pass.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS.
- [ ] **Step 5: Commit** message `feat(app): overnight pass`.

---

### Task 13: One-page host form with the safety checklist

**Files:**
- Modify: `app/lib/screens/host_onboarding.dart`, `app/lib/strings.dart`, `app/test/screens/host_onboarding_test.dart`

**Interfaces:**
- Produces: `HostOnboardingScreen` keeps its constructor but is one scrolling page (no steps, Back or Next) with sections Where, What, Photo, Get paid and Safety, and one "List my place" button enabled only when everything is valid. The service choice is three large icon tiles (charging socket, parking, and the overnight pass as an optional extra price field for places offering both). The safety section has three checkboxes with the founder's exact wording — "I have a heavy-duty 15A/16A socket with proper grounding/earthing.", "My socket is connected to a dedicated MCB fuse breaker.", "I have a safe outdoor or porch area for parking." — plus "My electricity connection allows me to charge other people's vehicles." The socket and MCB boxes (and the connection box) are required only when the place offers charging; the parking box only when it offers parking. `attest_safety` is sent true only when every box that applies is ticked; `attest_connection` is sent true when the connection box is ticked (the server requires it only for charging).

- [ ] **Step 1: Rewrite the tests** for the single page: every earlier behaviour keeps a test (title and pin required, denied location still lets the host place the pin, price limits, UPI and phone checks, photo flow incl. null camera, too-large and failed upload with retry, Suggest a price clamp, exact paise integers, a parking-only listing sends no charging price, the pass price in paise and only for both services, double-tap submit sends one request, `too_many_listings` shows its text) and add: the submit button stays disabled until each applicable checkbox is ticked (charging place: 4 boxes; parking-only: only the parking box), and the payload's attestation flags are true only then.
- [ ] **Step 2: Run** `flutter test test/screens/host_onboarding_test.dart` and expect FAIL.
- [ ] **Step 3: Implement** the single page; reuse the existing field logic and helpers.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS (`host_home_test` still drives the screen through "no places" and "List another place").
- [ ] **Step 5: Commit** message `feat(app): one-page host form and safety checklist`.

---

### Task 14: Icon-first screens, audio help, waiver banner and fee wording

**Files:**
- Create: `app/lib/widgets/service_tile.dart`, `app/lib/util/service_icons.dart`, `app/lib/audio/speaker.dart`, `app/lib/util/speech.dart`, `app/lib/widgets/listen_button.dart`, `app/test/widgets/...`, `app/test/util/speech_test.dart`
- Modify: `app/pubspec.yaml` (`flutter_tts`), `app/lib/app.dart`, the booking, station, sign-in, explore and host screens, `app/lib/strings.dart`, their tests

**Interfaces:**
- Produces: `IconData serviceIcon(ServiceType)` (socket/plug for charging, parking sign, charging station for both, moon for the overnight pass) and `IconData vehicleIcon(String category)` (scooter for 2W, rickshaw for 3W, car for 4W, truck for LCV); `ServiceTile({required ServiceType service, required String label, required bool selected, required VoidCallback onTap})`, a large tappable tile of icon over label (at least 72 dp high, a semantic label, selected state also shown by a check, not by colour alone), used wherever a service is chosen. `abstract class Speaker { Future<void> speak(String text); Future<void> stop(); }` with `TtsSpeaker` (the `flutter_tts` package, Android's on-device voice, free) and `SpeakerScope` (an `InheritedWidget`; a missing scope means a silent no-op so tests need none). `ListenButton({required String text})`, a speaker icon button that reads `text` aloud and a second tap stops it, with a "Listen" semantic label. `String spoken(String text)` turns screen text into speakable text (`₹35.00` -> "35 rupees", `/hr` -> "per hour"). `Strings.waiverBanner` is exactly: "This is a peer-to-peer community listing. Hosts provide socket access “as-is”. The platform and host assume no liability for grid voltage drops or slow charging speeds." Prices a driver pays are labelled "Facility usage & short-term parking licence fee" (never "electricity").

- [ ] **Step 1: Write the failing tests.** `speech_test`: the conversions above, whole and part rupees (`₹35.50` -> "35 rupees 50 paise"), no change to text without money. `service_tile_test`: shows icon and label, is at least 72 dp high, calls back once, exposes selected state in semantics and shows the check. `listen_button_test`: with a fake speaker, tap speaks the given text once, a second tap stops, no scope means no crash. `booking_sheet_test`: the waiver banner text is shown above the Terms checkbox and is not a checkbox itself; the total line uses the facility-fee wording; the service choice uses tiles; the vehicle choice shows the right vehicle icon per category; a listen button reads the title, the price and the total. `station_test`/`sign_in_test`/`explore_test`/host onboarding: listen buttons exist and speak sensible sentences; the explore filter chips carry icons.
- [ ] **Step 2: Run** `flutter test` and expect FAIL.
- [ ] **Step 3: Implement.** Add `flutter_tts`; `main.dart` provides `TtsSpeaker` (language `en-IN`, slower speech rate 0.45); tests never touch the platform channel. Replace the service chips in the booking sheet, host onboarding and Explore filters with `ServiceTile`/icon chips.
- [ ] **Step 4: Run** `flutter test` and `flutter analyze` and expect PASS. Manual (needs the Android SDK): confirm the phone's text-to-speech reads the sentences and note which voices are installed; English-India voice quality is the only language covered here.
- [ ] **Step 5: Commit** message `feat(app): icon-first screens, audio help, waiver and fee wording`.

---

### Task 15: Release readiness (needs the founder)

**Files:**
- Modify: `app/android/app/build.gradle.kts` (signing, application id), `app/android/app/src/main/AndroidManifest.xml` (label), `app/pubspec.yaml` (version), `app/lib/strings.dart` (real legal text), `app/test/screens/legal_test.dart`
- Create: `app/android/key.properties` (**not committed**), launcher icon assets, `docs/release-checklist.md`

- [ ] **Step 1 (founder decision, permanent once published):** choose the Android application id (for example `in.<yourdomain>.amppark`) and app name. Change `--org`/`applicationId`, `namespace` and the label, and replace `userAgentPackageName` in Task 4.
- [ ] **Step 2 (founder accounts):** create the Firebase project, add the Android app with that id, enable Google sign-in, download `google-services.json` into `app/android/app/`, add the Google Services Gradle plugin, run `flutterfire configure` (or hand-write `firebase_options.dart`), note the Firebase **web client id** (the `client_type: 3` entry in `google-services.json`; pass it as `GOOGLE_SERVER_CLIENT_ID`, Android returns no ID token without it), and register the SHA-1 and SHA-256 of the debug key, the upload key and (after the first upload) Play's app-signing key. Set `FIREBASE_PROJECT_ID` on the server to the same project.
- [ ] **Step 3: Signing.** Create an upload keystore, store it and its passwords in a password manager **and** a second backup, point `key.properties` at it, and configure `signingConfigs.release`.
- [ ] **Step 4: Legal.** Replace the three placeholder bodies with lawyer-reviewed text (intermediary clause, host responsibility for electrical safety, no exclusion of death/injury/fraud, retention notice for bookings and reports kept after deletion, grievance officer name and contact), remove the placeholder-line assertion from `legal_test.dart`, and publish the same privacy policy and a web account-deletion page on the Cloudflare subdomain.
- [ ] **Step 5: Build.** `cd app && flutter build appbundle --release --dart-define=API_BASE=https://<api subdomain> --dart-define=AUTH=firebase --dart-define=GOOGLE_SERVER_CLIENT_ID=<web client id>`. Expected: an `.aab` in `build/app/outputs/bundle/release/`. Confirm the merged release manifest has no `usesCleartextTraffic="true"` and install a release APK on a real phone to sign in with Google against the deployed API.
- [ ] **Step 6: Play Console.** Complete App content: privacy policy URL, Data safety (location, photos, Google account, vehicle registration, UPI id, phone), account-deletion URL and in-app path, content rating, target audience. Upload the `.aab` to a closed testing track and, if the account is personal and was created after 13 November 2023, run **at least 12 opted-in testers for 14 continuous days** before applying for production.
- [ ] **Step 7: Verify** `flutter test` and `flutter analyze` pass; write `docs/release-checklist.md` listing the above with the final application id, keystore location (not its password), and the Firebase project id.
- [ ] **Step 8: Commit** (never `key.properties`, `*.jks`) message `chore(app): release configuration`.

---

## Self-review

- **Spec coverage:** driver discovery with filters, badge, rates, distance (T4); station card and trust signals (T5); duration slider and estimator (T5); booking and direct-UPI payment (T5-T6); check-in, release window, cancel rules (T6); two-tap reports (T7); host onboarding with pin, photo, price limits, UPI, attestations (T8); host availability, price edit with limits, ping, earnings, mark received (T9); profile, legal, in-app deletion (T10); Google Sign-In only, English-only strings, free map tiles, no phone OTP (T1-T3); Play release gates and 12-tester rule (T11). **Not in this plan:** Razorpay Route (later plan, spec §6) and the platform-fee billing that starts after about 500 users and hosts; push notifications (FCM); Hindi/Kannada strings (audio help is English-India only until then); server-side recording of Terms acceptance (the checkbox is client-side only); station backups routing UI. **Waiting on a founder decision, not built:** host ID-document KYC (PAN/Aadhaar upload with OCR: needs a private document store, and Aadhaar/DPDP rules and the cost of real verification must be weighed), WhatsApp OTP sign-in and the WhatsApp onboarding bot (both need a paid WhatsApp Business provider, against the free-services rule), and a countdown timer that starts when the host confirms payment (the app books fixed slots instead).
- **Type consistency:** `TokenSource` (T2) is implemented by `AuthService` (T3); `LocationService` (T4) is reused in T8 and T9; `validators.dart` is created in T5 (plate checks), extended in T8 (price, UPI, phone) and reused by T10's profile; `Session.profile` (T3) is read by T5, T7 and T10.
- **Known risks:** UPI amount-locked links may be refused by some apps (T6 manual test and fallback); OpenStreetMap's public tile server is for light use (T4 shortcut note); the legal text is a placeholder until a lawyer replaces it (T10, T11); Firebase Google Sign-In cannot be tested without the founder's project (T11); `flutter doctor` reports the Android SDK incomplete on this machine (T1 step 6).
