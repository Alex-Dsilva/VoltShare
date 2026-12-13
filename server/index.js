import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import { init, isEphemeral, query } from "./db.js";
import { seed } from "./seed.js";
import { assertAuthConfig } from "./auth.js";
import { errorHandler, h } from "./http.js";
import { listingsRouter, availableListings } from "./listings.js";
import { hostsRouter } from "./hosts.js";
import { bookingsRouter } from "./bookings.js";
import { reportsRouter } from "./reports.js";
import { meRouter } from "./me.js";
import { uploadsRouter } from "./uploads.js";
import { rangeRouter } from "./range.js";
import { calculateDynamicPrice, PRICING_LIMITS } from "./pricingEngine.js";
import { EV_CATEGORIES, EV_DATABASE, calculateChargingMetrics } from "./data/evDatabase.js";
import { EV_PROFILES } from "./routingEngine.js";
import { getLiveSocketTelemetry, startSocketSession, stopSocketSession, IOT_HARDWARE_SPECS } from "./iotModuleEngine.js";

export const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", h(async (req, res) => {
  const [{ n }] = await query("select count(*)::int n from listings");
  res.json({ status: "healthy", service: "P2P EV Marketplace API", time: new Date().toISOString(), db: "ok", listingsCount: n });
}));

app.use(listingsRouter);
app.use(hostsRouter);
app.use(bookingsRouter);
app.use(reportsRouter);
app.use(meRouter);
app.use(uploadsRouter);
app.use(rangeRouter);

// Legal Agreement Documents
const LEGAL_TEMPLATES = {
  hostAgreement: {
    title: "Host Property & Electrical Socket Access License Agreement",
    version: "2026.1",
    effectiveDate: "2026-10-24",
    clauses: [
      {
        heading: "1. Grant of Non-Exclusive Short-Term License",
        text: "The Host hereby grants to verified Drivers a temporary, revocable, non-exclusive license to enter the designated driveway/parking space strictly for the scheduled duration. This agreement constitutes a license to occupy and does not create any tenancy or leasehold rights.",
      },
      {
        heading: "2. Electrical Facility Usage (De-Licensed Activity)",
        text: "In strict accordance with Ministry of Power (MoP) Notification and guidelines, EV charging is a de-licensed utility activity. Sockets are provided on a facility and equipment time-access fee model. The Host is not engaging in commercial distribution or resale of electrical energy.",
      },
      {
        heading: "3. Grounding & Earthing Verification",
        text: "The Host warrants that the electrical installation includes a functional earth pin connected to a dedicated earth pit, meeting Indian Central Electricity Authority (CEA) safety guidelines.",
      },
      {
        heading: "4. Platform Agency & Taxation",
        text: "The platform operates as an Electronic Commerce Operator (ECO) under Section 9(5) of the CGST Act 2017. Platform fees are billed under SAC Code 9983 with 18% GST.",
      },
    ],
  },
  driverWaiver: {
    title: "Driver Peer-to-Peer Facility Access Waiver & Liability Release",
    version: "2026.1",
    effectiveDate: "2026-10-24",
    clauses: [
      {
        heading: "1. Peer-to-Peer Network Acknowledgment",
        text: "The Driver expressly acknowledges that the charging socket is hosted by an individual peer on private or commercial premises. Charging speeds depend on ambient grid voltage, local power conditions, and vehicle onboard charger (OBC) firmware.",
      },
      {
        heading: "2. Comprehensive Grid Surge & Battery Liability Waiver",
        text: "The Driver voluntarily waives all claims against the Host and the Platform for grid voltage fluctuations, unexpected phase drops, slow charging speeds, or incidental vehicle battery management system (BMS) lockouts.",
      },
      {
        heading: "3. Property Conduct & Safety Protocol",
        text: "The Driver agrees to remain with or monitor the vehicle, strictly respect Host property boundaries, disconnect the charging cable promptly upon session completion, and vacate the parking bay at the scheduled end time.",
      },
    ],
  },
};

// -------------------------------------------------------------
// ROUTES
// -------------------------------------------------------------


// Legal Templates
app.get("/api/legal/templates", (req, res) => {
  res.json(LEGAL_TEMPLATES);
});







// Dynamic Pricing Recommendation Endpoint
app.post("/api/pricing/dynamic-quote", (req, res) => {
  const {
    baseRatePaise,
    dayOfWeek,
    hourOfDay,
    distanceToNextFunctionalKm,
    isHolidaySeason,
    minPriceCapPaise,
    maxPriceCapPaise,
  } = req.body;

  const result = calculateDynamicPrice({
    baseRatePaise: baseRatePaise ? Number(baseRatePaise) : 3000,
    dayOfWeek: dayOfWeek || "SATURDAY",
    hourOfDay: hourOfDay !== undefined ? Number(hourOfDay) : 9,
    distanceToNextFunctionalKm: distanceToNextFunctionalKm ? Number(distanceToNextFunctionalKm) : 8.5,
    isHolidaySeason: Boolean(isHolidaySeason),
    minPriceCapPaise: minPriceCapPaise ? Number(minPriceCapPaise) : PRICING_LIMITS.DEFAULT_FLOOR_PAISE,
    maxPriceCapPaise: maxPriceCapPaise ? Number(maxPriceCapPaise) : PRICING_LIMITS.DEFAULT_CEILING_PAISE,
  });

  res.json(result);
});








// -------------------------------------------------------------
// VAHAN VEHICLE REGISTRY & SOCKET COMPATIBILITY
// -------------------------------------------------------------



// -------------------------------------------------------------
// UNIVERSAL EV DATABASE & CHARGING TELEMATICS
// -------------------------------------------------------------

// Get full EV database categories, brands, and models
app.get("/api/ev/database", (req, res) => {
  const { category, brand } = req.query;
  let vehicles = [...EV_DATABASE];

  if (category && category !== "ALL") {
    vehicles = vehicles.filter(v => v.category === category);
  }
  if (brand && brand !== "ALL") {
    vehicles = vehicles.filter(v => v.brand.toLowerCase() === brand.toLowerCase());
  }

  // Extract unique brands for dropdowns
  const brands = Array.from(new Set(EV_DATABASE.map(v => v.brand))).sort();

  res.json({
    categories: Object.values(EV_CATEGORIES),
    brands,
    totalVehicles: vehicles.length,
    vehicles,
  });
});

// Calculate vehicle charging metrics based on real battery pack, onboard AC intake,
// live voltage delivery, and extension cord resistance
app.post("/api/ev/calculate-charging", (req, res) => {
  const {
    modelId = "ola-s1-pro-gen2",
    startSocPercent = 20,
    targetSocPercent = 80,
    measuredVoltage = 225,
    extensionLengthMeters = 10,
    hourlySocketRateRupees = 35,
    localTariffRatePerUnitRupees = 7.50,
  } = req.body;

  try {
    const metrics = calculateChargingMetrics({
      modelId,
      startSocPercent: Number(startSocPercent),
      targetSocPercent: Number(targetSocPercent),
      measuredVoltage: Number(measuredVoltage),
      extensionLengthMeters: Number(extensionLengthMeters),
      hourlySocketRateRupees: Number(hourlySocketRateRupees),
      localTariffRatePerUnitRupees: Number(localTariffRatePerUnitRupees),
    });

    res.json(metrics);
  } catch (err) {
    res.status(400).json({ error: "EV calculation failed", details: err.message });
  }
});

// -------------------------------------------------------------
// IOT SMART SOCKET SUB-METER TELEMETRY ("VOLTPLUG")
// -------------------------------------------------------------

app.get("/api/iot/telemetry/:listingId", (req, res) => {
  res.json(getLiveSocketTelemetry(req.params.listingId));
});

app.post("/api/iot/session/start", (req, res) => {
  const { listingId, bookingId } = req.body ?? {};
  if (!listingId) return res.status(400).json({ error: "listingId is required" });
  res.json({ message: "Smart sub-meter session started.", telemetry: startSocketSession(listingId, bookingId) });
});

app.post("/api/iot/session/stop", (req, res) => {
  const { listingId } = req.body ?? {};
  if (!listingId) return res.status(400).json({ error: "listingId is required" });
  res.json({ message: "Smart sub-meter session stopped.", telemetry: stopSocketSession(listingId) });
});

app.get("/api/iot/hardware-specs", (req, res) => {
  res.json(IOT_HARDWARE_SPECS);
});




// -------------------------------------------------------------
// FIELD TEAM / FREELANCER VERIFICATION & POWER CALIBRATION
// -------------------------------------------------------------

// List pending 2-report delisted stations + public/external chargers needing verification
app.get("/api/freelancer/tasks", h(async (req, res) => {
  const audits = await query(
    `select fa.*, l.title as listing_title, l.address as listing_address, l.socket_type,
       l.charging_price_per_hr, l.status as listing_status, l.reliability_score
     from freelancer_audits fa
     join listings l on l.id = fa.listing_id
     order by case when fa.status = 'PENDING' then 0 else 1 end, fa.created_at desc
     limit 50`,
  );
  const flaggedListings = await query(
    `select id, title, address, socket_type, charging_price_per_hr, status, reliability_score, verification_badge
     from listings
     where status in ('POWER_OUTAGE', 'PHANTOM_FLAGGED') or verification_badge = 'UNVERIFIED_PUBLIC'
     order by reliability_score asc, created_at desc
     limit 30`,
  );
  res.json({ audits, flaggedListings });
}));

// Freelancer / Field Team physically inspects socket, measures actual output power, and calibrates charges
app.post("/api/freelancer/verify", h(async (req, res) => {
  const {
    listingId,
    isWorking = true,
    measuredVoltageV = 228,
    measuredPowerKw = 3.1,
    freelancerName = "Field Engineer",
    notes = "",
  } = req.body ?? {};

  if (!listingId) return res.status(400).json({ error: "invalid_input", message: "listingId is required" });

  const [listing] = await query("select * from listings where id = $1", [listingId]);
  if (!listing) return res.status(404).json({ error: "not_found" });

  const powerKw = Number(measuredPowerKw);
  const voltageV = Number(measuredVoltageV);
  // Calibrate fair hourly charge based on measured output power (~₹12 per kW/hr, clamped ₹20-₹120/hr)
  const calibratedRatePaise = isWorking
    ? Math.max(2000, Math.min(12000, Math.round(powerKw * 1200)))
    : listing.charging_price_per_hr;

  const newStatus = isWorking ? "VERIFIED_WORKING" : "POWER_OUTAGE";
  const newReliability = isWorking ? 0.95 : 0.0;
  const newBadge = isWorking ? "COMMUNITY_VERIFIED" : listing.verification_badge;

  const updatedDetails = {
    ...(listing.details || {}),
    measured_voltage_v: voltageV,
    measured_power_kw: powerKw,
    last_calibrated_by: freelancerName,
    last_calibrated_at: new Date().toISOString(),
  };

  await query(
    `update listings set status = $1, reliability_score = $2, verification_badge = $3,
       charging_price_per_hr = $4, details = $5
     where id = $6`,
    [newStatus, newReliability, newBadge, calibratedRatePaise, JSON.stringify(updatedDetails), listing.id],
  );

  const auditStatus = isWorking ? "VERIFIED_WORKING" : "CONFIRMED_DOWN";
  await query(
    `update freelancer_audits set status = $1, freelancer_name = $2, measured_voltage_v = $3,
       measured_power_kw = $4, calibrated_rate_paise = $5, notes = $6, resolved_at = now()
     where listing_id = $7 and status = 'PENDING'`,
    [auditStatus, freelancerName, voltageV, powerKw, calibratedRatePaise, notes, listing.id],
  );

  // Record a resolved audit entry if none was pending (periodic calibration visit)
  const [audit] = await query(
    `insert into freelancer_audits(listing_id, trigger_reason, status, freelancer_name, measured_voltage_v, measured_power_kw, calibrated_rate_paise, notes, resolved_at)
     values ($1, 'PERIODIC_POWER_CALIBRATION', $2, $3, $4, $5, $6, $7, now()) returning *`,
    [listing.id, auditStatus, freelancerName, voltageV, powerKw, calibratedRatePaise, notes || "On-site power measurement & rate calibration"],
  );

  res.json({
    success: true,
    listingId: listing.id,
    status: newStatus,
    reliabilityScore: newReliability,
    measuredVoltageV: voltageV,
    measuredPowerKw: powerKw,
    calibratedRateRupees: (calibratedRatePaise / 100).toFixed(2),
    audit,
  });
}));

// -------------------------------------------------------------
// REAL-WORLD EV RANGE TELEMETRY (WITH CUSTOMER CONSENT)
// & "GOOGLE MAPS FOR EV" RETURN-TO-CHARGE LIMIT CHECK
// -------------------------------------------------------------

app.post("/api/ev/telemetry-feedback", h(async (req, res) => {
  const {
    evModel = "Ola S1 Pro Gen 2",
    distanceDrivenKm,
    socUsedPercent,
    expectedTravelPercent,
    permissionGranted = false,
  } = req.body ?? {};

  if (!permissionGranted) {
    return res.status(400).json({ error: "consent_required", message: "Customer permission is required to record range telemetry." });
  }
  const dist = Number(distanceDrivenKm);
  const socUsed = Number(socUsedPercent);
  if (!(dist > 0 && socUsed > 0 && socUsed <= 100)) {
    return res.status(400).json({ error: "invalid_input", message: "Valid distanceDrivenKm and socUsedPercent (1-100) required." });
  }

  const observedFullRangeKm = Number(((dist / socUsed) * 100).toFixed(1));
  const [saved] = await query(
    `insert into ev_range_telemetry(ev_model, distance_driven_km, soc_used_percent, expected_travel_percent, observed_mileage_km_per_kwh, permission_granted)
     values ($1, $2, $3, $4, $5, true) returning *`,
    [evModel, dist, socUsed, expectedTravelPercent ?? null, observedFullRangeKm],
  );

  res.status(201).json({
    success: true,
    telemetry: saved,
    observedFullRangeKm,
    message: `Recorded real-world range (${observedFullRangeKm} km full charge equiv) for ${evModel}.`,
  });
}));

app.get("/api/ev/telemetry-feedback", h(async (req, res) => {
  const summary = await query(
    `select ev_model, count(*)::int as sample_count,
       round(avg(observed_mileage_km_per_kwh)::numeric, 1)::double precision as avg_real_range_km
     from ev_range_telemetry
     where permission_granted = true
     group by ev_model
     order by sample_count desc`,
  );
  res.json({ summary });
}));

// "Google Maps for EV": checks if Customer is going outside safe charge limit & can return
app.post("/api/route/range-boundary", h(async (req, res) => {
  const {
    evModelKey = "OLA_S1_PRO",
    currentSocPercent = 65,
    destinationDistanceKm = 55,
    expectedTravelPercent,
    originLat = 12.9716,
    originLng = 77.5946,
  } = req.body ?? {};

  const ev = EV_PROFILES[evModelKey] || EV_PROFILES.OLA_S1_PRO;
  const fullRangeKm = Math.round((ev.batteryCapacityKwh * 1000) / (ev.baseEfficiencyWhPerKm || 32));
  const currentRangeKm = Number(((fullRangeKm * Number(currentSocPercent)) / 100).toFixed(1));
  const roundTripDistanceKm = Number((Number(destinationDistanceKm) * 2).toFixed(1));
  const safetyReserveKm = Number((fullRangeKm * 0.12).toFixed(1));
  const usableRangeKm = Math.max(0, Number((currentRangeKm - safetyReserveKm).toFixed(1)));

  const canReachOneWay = usableRangeKm >= Number(destinationDistanceKm);
  const canReturnSafely = usableRangeKm >= roundTripDistanceKm;
  const outsideChargeLimit = !canReturnSafely;

  const socAfterOneWay = Math.max(0, Number((Number(currentSocPercent) - (Number(destinationDistanceKm) / fullRangeKm) * 100).toFixed(1)));
  const socAfterRoundTrip = Math.max(0, Number((Number(currentSocPercent) - (roundTripDistanceKm / fullRangeKm) * 100).toFixed(1)));

  let warningMessage = null;
  if (!canReachOneWay) {
    warningMessage = `OUTSIDE ONE-WAY CHARGE LIMIT: ${destinationDistanceKm} km exceeds your safe usable range (${usableRangeKm} km). Reserve a socket before departing!`;
  } else if (!canReturnSafely) {
    warningMessage = `RETURN LIMIT WARNING: You can reach your destination (${socAfterOneWay}% SoC left), but you do NOT have enough charge to return (${roundTripDistanceKm} km round trip). You must charge before returning.`;
  }

  const nearbyChargers = (await availableListings())
    .filter((l) => l.services_offered !== "PARKING_ONLY")
    .slice(0, 4)
    .map((l) => ({
      id: l.id,
      title: l.title,
      address: l.address,
      socket_type: l.socket_type,
      charging_price_per_hr: l.charging_price_per_hr,
      status: l.status,
    }));

  res.json({
    evModel: ev.name,
    fullRangeKm,
    currentSocPercent: Number(currentSocPercent),
    expectedTravelPercent: expectedTravelPercent ? Number(expectedTravelPercent) : null,
    currentRangeKm,
    usableRangeKm,
    destinationDistanceKm: Number(destinationDistanceKm),
    roundTripDistanceKm,
    canReachOneWay,
    canReturnSafely,
    outsideChargeLimit,
    socAfterOneWay,
    socAfterRoundTrip,
    warningMessage,
    recommendedChargers: nearbyChargers,
  });
}));

app.use((req, res) => res.status(404).json({ error: "not_found" }));
app.use(errorHandler);

// Only when run directly, so tests can import `app` without opening a port.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  assertAuthConfig();
  await init();
  if (isEphemeral()) await seed(); // demo stations only in the in-memory dev database
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`P2P EV Marketplace API Server running on http://localhost:${PORT}`);
  });
}
