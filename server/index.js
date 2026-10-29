import express from "express";
import cors from "cors";
import { fileURLToPath } from "url";
import { init, isEphemeral, query } from "./db.js";
import { seed } from "./seed.js";
import { assertAuthConfig } from "./auth.js";
import { errorHandler, h } from "./http.js";
import { listingsRouter } from "./listings.js";
import { hostsRouter } from "./hosts.js";
import { bookingsRouter } from "./bookings.js";
import { reportsRouter } from "./reports.js";
import { meRouter } from "./me.js";
import { uploadsRouter } from "./uploads.js";
import { calculateDynamicPrice, PRICING_LIMITS } from "./pricingEngine.js";
import { EV_CATEGORIES, EV_DATABASE, calculateChargingMetrics } from "./data/evDatabase.js";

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
