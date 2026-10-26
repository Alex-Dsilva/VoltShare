import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import { init, isEphemeral, query } from "./db.js";
import { seed } from "./seed.js";
import { assertAuthConfig } from "./auth.js";
import { errorHandler, h } from "./http.js";
import { availableListings, listingsRouter } from "./listings.js";
import { hostsRouter } from "./hosts.js";
import { bookingsRouter } from "./bookings.js";
import { reportsRouter } from "./reports.js";
import { meRouter } from "./me.js";
import { uploadsRouter } from "./uploads.js";
import { calculateDynamicPrice, PRICING_LIMITS } from "./pricingEngine.js";
import { calculateTaxAndMargin, SAC_CODES } from "./taxEngine.js";
import { estimateCorridorTrafficAndRevenue, CORRIDOR_WAYPOINTS } from "./trafficEstimator.js";
import { calculateP2PRoute, calculateSafeTripRoute, EV_PROFILES } from "./routingEngine.js";
import { EV_CATEGORIES, EV_DATABASE, calculateChargingMetrics } from "./data/evDatabase.js";
import { getLiveSocketTelemetry, startSocketSession, stopSocketSession, IOT_HARDWARE_SPECS } from "./iotModuleEngine.js";
import { queryVahanDatabase, VAHAN_REGISTRY } from "./vahanEngine.js";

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

// Waypoints & Corridor metadata
app.get("/api/corridor/waypoints", (req, res) => {
  res.json({
    corridorName: "NH-275 / SH-17 Bengaluru-Mysuru-Ooty Corridor",
    lengthKm: 278,
    waypoints: CORRIDOR_WAYPOINTS,
  });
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

// Tax & Profit Margin Calculation Engine
app.post("/api/tax/quote", (req, res) => {
  const {
    serviceType,
    chargingPricePerHourPaise,
    parkingPricePerHourPaise,
    durationHours,
    isCommercialHost,
    commissionRate,
  } = req.body;

  const quote = calculateTaxAndMargin({
    serviceType: serviceType || "PARKING_AND_CHARGING",
    chargingPricePerHourPaise: Number(chargingPricePerHourPaise) || 3000,
    parkingPricePerHourPaise: Number(parkingPricePerHourPaise) || 2000,
    durationHours: Number(durationHours) || 2.0,
    isCommercialHost: Boolean(isCommercialHost),
    commissionRate: commissionRate ? Number(commissionRate) : 0.12,
  });

  res.json(quote);
});




// Corridor EV Traffic Volume & Host Earnings Estimator
app.post("/api/traffic/estimate", (req, res) => {
  const {
    latitude = 12.5244,
    longitude = 76.8958,
    socketType = "15A_3PIN",
    hourlyRateRupees = 40,
    parkingSpots = 1,
    offersParking = true,
  } = req.body;

  const projection = estimateCorridorTrafficAndRevenue({
    latitude: Number(latitude),
    longitude: Number(longitude),
    socketType,
    hourlyRateRupees: Number(hourlyRateRupees),
    parkingSpots: Number(parkingSpots),
    offersParking: Boolean(offersParking),
  });

  res.json(projection);
});

// Decoupled P2P Routing Engine (OSRM & PMGSY Terrain Battery Consumption)
app.post("/api/route/calculate", async (req, res) => {
  const {
    originLat = 12.9719,
    originLng = 77.6412,
    destLat = 12.0284,
    destLng = 76.6120,
    evModelKey = "OLA_S1_PRO",
    currentBatteryPercent = 85,
  } = req.body;

  try {
    const routePlan = await calculateP2PRoute({
      originLat: Number(originLat),
      originLng: Number(originLng),
      destLat: Number(destLat),
      destLng: Number(destLng),
      evModelKey,
      currentBatteryPercent: Number(currentBatteryPercent),
    });
    res.json(routePlan);
  } catch (err) {
    res.status(500).json({ error: "Routing calculation failed", details: err.message });
  }
});

// Smart Navigation, Route Planning & Range Anxiety Mitigation ("Safe Trip Route")
// BDD Scenario 3: Plan route with optimal verified charging stops, eliminating range anxiety,
// excluding phantom/outage stations (ID_990), and ensuring >=15% safety buffer SoC at destination.
app.post("/api/route/safe-trip", async (req, res) => {
  const {
    origin = "Bengaluru",
    destination = "Ooty",
    originLat = 12.9719,
    originLng = 77.6412,
    destLat = 11.4102,
    destLng = 76.6950,
    startingSocPercent = 80,
    currentRangeKm = 110,
    totalDistanceKm = 270,
    evModelKey = "OLA_S1_PRO",
  } = req.body;

  try {
    const safeTripPlan = await calculateSafeTripRoute({
      origin,
      destination,
      originLat: Number(originLat),
      originLng: Number(originLng),
      destLat: Number(destLat),
      destLng: Number(destLng),
      startingSocPercent: Number(startingSocPercent),
      currentRangeKm: Number(currentRangeKm),
      totalDistanceKm: Number(totalDistanceKm),
      evModelKey,
      allStations: await availableListings(),
    });
    res.json(safeTripPlan);
  } catch (err) {
    res.status(500).json({ error: "Safe trip route calculation failed", details: err.message });
  }
});

// -------------------------------------------------------------
// VAHAN VEHICLE REGISTRY & SOCKET COMPATIBILITY
// -------------------------------------------------------------

// Driver registers vehicle and fetches factory specs via VAHAN API
// BDD Scenario 2: Driver signs up with phone number & reg_no; queries VAHAN database
app.post("/api/vahan/lookup", (req, res) => {
  const { phone, reg_no, regNo } = req.body;
  const targetReg = reg_no || regNo;

  if (!targetReg) {
    return res.status(400).json({ error: "Vehicle registration number (reg_no) is required." });
  }

  const vahanResult = queryVahanDatabase(targetReg);
  if (!vahanResult.success) {
    return res.status(404).json({ error: "Vehicle not found in official VAHAN registry." });
  }

  const vehicleProfile = {
    phone: phone || "9123456789",
    regNo: vahanResult.vehicle.regNo,
    model: vahanResult.vehicle.model,
    batteryCapacityKwh: vahanResult.vehicle.batteryCapacityKwh,
    maxAcInputKw: vahanResult.vehicle.maxAcInputKw,
    fuelType: vahanResult.vehicle.fuelType,
    vehicleType: vahanResult.vehicle.vehicleType,
    compatiblePlugTypes: vahanResult.vehicle.compatiblePlugTypes,
    rto: vahanResult.vehicle.rto,
    vahanVerified: true,
    verifiedAt: new Date().toISOString(),
  };

  res.json({
    success: true,
    message: "Vehicle verified and factory specs aligned via official VAHAN database.",
    driver: vehicleProfile,
    vehicleProfile,
  });
});

// Quick query by registration number
app.get("/api/vahan/query/:regNo", (req, res) => {
  const { regNo } = req.params;
  const vahanResult = queryVahanDatabase(regNo);
  res.json(vahanResult);
});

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

// Live telemetry for a specific socket
app.get("/api/iot/telemetry/:listingId", (req, res) => {
  const { listingId } = req.params;
  const telemetry = getLiveSocketTelemetry(listingId);
  res.json(telemetry);
});

// Start an active charging session sub-metering run
app.post("/api/iot/session/start", (req, res) => {
  const { listingId, bookingId } = req.body;
  if (!listingId) {
    return res.status(400).json({ error: "listingId is required to start IoT monitoring" });
  }
  const telemetry = startSocketSession(listingId, bookingId);
  res.json({
    message: "Smart sub-meter session started. Telemetry active.",
    telemetry,
  });
});

// Stop an active charging session and freeze sub-metered units
app.post("/api/iot/session/stop", (req, res) => {
  const { listingId } = req.body;
  if (!listingId) {
    return res.status(400).json({ error: "listingId is required to stop IoT monitoring" });
  }
  const telemetry = stopSocketSession(listingId);
  res.json({
    message: "Smart sub-meter session finalized. Power relay disengaged.",
    telemetry,
  });
});

// IoT Module hardware specs and tamper safety certification
app.get("/api/iot/hardware-specs", (req, res) => {
  res.json(IOT_HARDWARE_SPECS);
});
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
