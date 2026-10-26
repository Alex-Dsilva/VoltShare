import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { INITIAL_LISTINGS } from "./data/seedListings.js";
import { calculateDynamicPrice, PRICING_LIMITS } from "./pricingEngine.js";
import { calculateTaxAndMargin, SAC_CODES } from "./taxEngine.js";
import { computeVerificationBadge, processCrowdsourceReport, BADGES, STATION_STATUS, REPORT_TYPES } from "./verificationEngine.js";
import { findOperationalBackups } from "./backupRouter.js";
import { estimateCorridorTrafficAndRevenue, CORRIDOR_WAYPOINTS } from "./trafficEstimator.js";
import { calculateP2PRoute, calculateSafeTripRoute, EV_PROFILES } from "./routingEngine.js";
import { EV_CATEGORIES, EV_DATABASE, calculateChargingMetrics } from "./data/evDatabase.js";
import { getLiveSocketTelemetry, startSocketSession, stopSocketSession, IOT_HARDWARE_SPECS } from "./iotModuleEngine.js";
import { queryVahanDatabase, filterStationsBySocketCompatibility, VAHAN_REGISTRY } from "./vahanEngine.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.join(__dirname, "..", "dist");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.static(distPath));

// In-Memory Database State initialized from seeds
let listingsState = JSON.parse(JSON.stringify(INITIAL_LISTINGS));
let reportsState = [];
let bookingsState = [];
let hostPingsState = [];
let driverVehiclesState = {};
let hostCalendarSlotsState = [];
let userRewardsState = {
  "usr-driver-active": {
    userId: "usr-driver-active",
    name: "Alex (EV Driver)",
    points: 150,
    walletRupees: 75,
  },
};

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

// Health Check
app.get("/api/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "P2P EV Marketplace API",
    time: new Date().toISOString(),
    listingsCount: listingsState.length,
    activeBookings: bookingsState.length,
  });
});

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

// Listings: Query & Filter
app.get("/api/listings", (req, res) => {
  const { corridor, serviceType, socketType, status, verifiedOnly } = req.query;

  let results = [...listingsState];

  if (corridor && corridor !== "ALL") {
    results = results.filter(l => l.corridor_name.toLowerCase().includes(corridor.toLowerCase()));
  }

  if (serviceType && serviceType !== "ALL") {
    results = results.filter(l => l.services_offered === serviceType || l.services_offered === "PARKING_AND_CHARGING");
  }

  if (socketType && socketType !== "ALL") {
    results = results.filter(l => l.socket_type.toLowerCase().includes(socketType.toLowerCase()));
  }

  if (status && status !== "ALL") {
    results = results.filter(l => l.status === status);
  }

  if (verifiedOnly === "true") {
    results = results.filter(l => l.status === "VERIFIED_WORKING");
  }

  // Refresh dynamic verification badge computation for each listing
  const enriched = results.map(listing => {
    const listingReports = reportsState.filter(r => r.listing_id === listing.id);
    const listingPings = hostPingsState.filter(p => p.listing_id === listing.id);
    const computedBadge = computeVerificationBadge(listing, listingReports, listingPings);

    return {
      ...listing,
      verification_badge: computedBadge,
      hasRecentReports: listingReports.length > 0,
      recentReportCount: listingReports.length,
    };
  });

  res.json({
    count: enriched.length,
    listings: enriched,
  });
});

// Filter available charging stations by vehicle socket compatibility
// BDD Scenario 2: Filters out incompatible high-voltage DC-only plugs,
// displays sockets delivering between 1.2 kW and 3.3 kW AC power,
// and shows estimated charge delivery rate ~1.2 kWh per hour for Ola S1 Pro.
app.get("/api/listings/compatible", (req, res) => {
  const {
    vehicleModel = "Ola S1 Pro",
    vehicleReg = "KA01EV1234",
    lat = 12.9716,
    lng = 77.5946,
    radiusKm = 10.0,
  } = req.query;

  const result = filterStationsBySocketCompatibility(listingsState, {
    vehicleModel,
    vehicleReg,
    centerLat: Number(lat),
    centerLng: Number(lng),
    radiusKm: Number(radiusKm),
  });

  res.json(result);
});

app.post("/api/listings/compatible", (req, res) => {
  const {
    vehicleModel = "Ola S1 Pro",
    vehicleReg = "KA01EV1234",
    centerLat = 12.9716,
    centerLng = 77.5946,
    radiusKm = 10.0,
  } = req.body;

  const result = filterStationsBySocketCompatibility(listingsState, {
    vehicleModel,
    vehicleReg,
    centerLat: Number(centerLat),
    centerLng: Number(centerLng),
    radiusKm: Number(radiusKm),
  });

  res.json(result);
});

// Single Listing
app.get("/api/listings/:id", (req, res) => {
  const listing = listingsState.find(l => l.id === req.params.id);
  if (!listing) {
    return res.status(404).json({ error: "Listing not found" });
  }

  const listingReports = reportsState.filter(r => r.listing_id === listing.id);
  const listingPings = hostPingsState.filter(p => p.listing_id === listing.id);
  const computedBadge = computeVerificationBadge(listing, listingReports, listingPings);

  res.json({
    ...listing,
    verification_badge: computedBadge,
    reports: listingReports.slice(0, 10),
  });
});

// Nearest Functional Backup Routing
// Auto-verifies at least 2 alternate operational backup sockets within a 5 km radius
app.get("/api/listings/:id/backups", (req, res) => {
  const listing = listingsState.find(l => l.id === req.params.id);
  if (!listing) {
    return res.status(404).json({ error: "Listing not found" });
  }

  const radiusKm = parseFloat(req.query.radiusKm) || 5.0;
  const backupsResult = findOperationalBackups(listing, listingsState, radiusKm);

  res.json(backupsResult);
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

// Create Booking with Digital Waiver Acceptance, Universal Vehicle Parking & Razorpay Order Generation
app.post("/api/bookings", (req, res) => {
  const {
    listingId,
    location,
    driverId = "usr-driver-active",
    serviceSelected,
    service_selected,
    durationHours,
    duration_hrs,
    startTime,
    start_time,
    endTime,
    end_time,
    vehicleType,
    vehicle_type,
    vehicleReg,
    vehicle_reg,
    paymentMethod,
    payment_method,
    hostAgreementAccepted = true,
    driverWaiverAccepted = true,
    digitalSignature,
  } = req.body;

  const effectiveService = service_selected || serviceSelected || "PARKING_AND_CHARGING";
  const effectiveDuration = Number(duration_hrs || durationHours || 2.0);
  const effectiveStartTime = start_time || startTime || "10:00 AM";
  const effectiveEndTime = end_time || endTime || "02:00 PM";
  const effectiveVehType = vehicle_type || vehicleType || "UNIVERSAL_VEHICLE";
  const effectiveVehReg = vehicle_reg || vehicleReg || "KA01EV1234";
  const effectivePaymentMethod = payment_method || paymentMethod || "RAZORPAY_UPI";

  // Find listing by ID or by address/title matching
  let listing = null;
  if (listingId) {
    listing = listingsState.find(l => l.id === listingId);
  }
  if (!listing && location) {
    const locLower = location.toLowerCase();
    listing = listingsState.find(l => 
      l.address.toLowerCase().includes(locLower) ||
      l.title.toLowerCase().includes(locLower)
    );
  }
  if (!listing) {
    listing = listingsState[0];
  }

  // Calculate official tax & pricing using taxEngine
  const quote = calculateTaxAndMargin({
    serviceType: effectiveService,
    chargingPricePerHourPaise: listing.charging_price_per_hr,
    parkingPricePerHourPaise: listing.parking_price_per_hr,
    durationHours: effectiveDuration,
    isCommercialHost: listing.host?.is_commercial_host || false,
    commissionRate: 0.12,
  });

  const bookingId = `bk-${Date.now().toString(36)}-${Math.random().toString(36).substr(2, 4)}`;
  const razorpayOrderId = `order_rcptid_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`;

  // Generate Digital Entry Pass with QR code
  const passId = `PASS-QR-${Math.floor(100000 + Math.random() * 900000)}`;
  const qrSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" fill="#ffffff" rx="12"/><path d="M20 20h35v35H20zM105 20h35v35h-35zM20 105h35v35H20z" fill="#0f172a"/><rect x="28" y="28" width="19" height="19" fill="#00e599"/><rect x="113" y="28" width="19" height="19" fill="#00e599"/><rect x="28" y="113" width="19" height="19" fill="#00e599"/><text x="80" y="86" font-family="monospace" font-size="10" font-weight="bold" text-anchor="middle" fill="#0f172a">${passId}</text><text x="80" y="102" font-family="sans-serif" font-size="8" font-weight="bold" text-anchor="middle" fill="#059669">${effectiveVehReg}</text></svg>`;
  const qrCodeDataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`;

  const digitalEntryPass = {
    passId,
    qrCodeData: `voltshare://pass/${bookingId}?reg=${effectiveVehReg}&loc=${encodeURIComponent(listing.address)}&time=${encodeURIComponent(effectiveStartTime)}-${encodeURIComponent(effectiveEndTime)}`,
    qrCodeDataUrl,
    entryPin: String(Math.floor(1000 + Math.random() * 9000)),
    vehicleReg: effectiveVehReg,
    vehicleType: effectiveVehType,
    facilityLocation: listing.address,
    validFrom: effectiveStartTime,
    validTill: effectiveEndTime,
    durationHours: effectiveDuration,
    issuedAt: new Date().toISOString(),
    status: "VALID_PERMIT",
  };

  // Mark host's calendar as UNAVAILABLE for those duration hours
  const calendarSlotReservation = {
    id: `slot-${Date.now().toString(36)}`,
    listingId: listing.id,
    listingTitle: listing.title,
    date: new Date().toISOString().split("T")[0],
    startTime: effectiveStartTime,
    endTime: effectiveEndTime,
    durationHours: effectiveDuration,
    vehicleReg: effectiveVehReg,
    vehicleType: effectiveVehType,
    bookingId,
    slotStatus: "UNAVAILABLE", // Marked unavailable on host's calendar
    reservedAt: new Date().toISOString(),
  };

  hostCalendarSlotsState.push(calendarSlotReservation);
  if (!listing.calendar_unavailable_slots) {
    listing.calendar_unavailable_slots = [];
  }
  listing.calendar_unavailable_slots.push(calendarSlotReservation);

  const newBooking = {
    id: bookingId,
    driver_id: driverId,
    listing_id: listing.id,
    listing_title: listing.title,
    listing_address: listing.address,
    service_selected: effectiveService,
    duration_hours: effectiveDuration,
    start_time: effectiveStartTime,
    end_time: effectiveEndTime,
    vehicle_type: effectiveVehType,
    vehicle_reg: effectiveVehReg,
    quote,
    pricing_breakdown: {
      subtotalRupees: quote.pricingBreakdown.bookingSubtotalRupees,
      platformFeeRupees: quote.feesAndCommission.platformFeeRupees,
      gstOnPlatformFeeRupees: quote.gstBreakdown.gstOnPlatformFeeRupees,
      gstOnFacilityRupees: quote.gstBreakdown.gstOnChargingFacilityRupees,
      totalAmountPayableRupees: quote.totals.totalAmountRupees,
    },
    payment_method: effectivePaymentMethod,
    payment_status: "CAPTURED",
    booking_status: "CONFIRMED", // Status changes to CONFIRMED
    status: "CONFIRMED",
    digital_entry_pass: digitalEntryPass,
    host_calendar_slot: calendarSlotReservation,
    host_agreement_signed: true,
    driver_waiver_signed: true,
    digital_signature: digitalSignature || "DIGITAL_CHECKBOX_HASH_VERIFIED",
    created_at: new Date().toISOString(),
    invoice_number: `INV-2026-${Date.now().toString().slice(-6)}`,
  };

  bookingsState.unshift(newBooking);

  res.status(201).json({
    message: "Booking successfully created and payment captured.",
    booking: newBooking,
    digitalEntryPass,
    calendarSlotReserved: calendarSlotReservation,
  });
});

// Crowdsourced Status & Check-in Protocol
// Drivers earn platform reward points for reporting.
// If 3 consecutive reports mark station as Non-Functional or Phantom, auto-drop reliability to 0% and route traffic away.
app.post("/api/reports", (req, res) => {
  const {
    listingId,
    userId = "usr-driver-active",
    reportType, // "WORKING", "OCCUPIED", "POWER_CUT", "BROKEN_SOCKET", "PHANTOM_STATION"
    comment = "",
    gpsLatitude,
    gpsLongitude,
  } = req.body;

  const listingIndex = listingsState.findIndex(l => l.id === listingId);
  if (listingIndex === -1) {
    return res.status(404).json({ error: "Listing not found" });
  }

  const isOperational = reportType === REPORT_TYPES.WORKING || reportType === REPORT_TYPES.OCCUPIED;
  const isPhantom = reportType === REPORT_TYPES.PHANTOM_STATION;

  const newReport = {
    id: `rpt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    listing_id: listingId,
    user_id: userId,
    report_type: reportType,
    is_operational: isOperational,
    is_phantom: isPhantom,
    comment,
    gps_latitude: gpsLatitude || listingsState[listingIndex].latitude,
    gps_longitude: gpsLongitude || listingsState[listingIndex].longitude,
    created_at: new Date().toISOString(),
  };

  // Process through verification engine
  const listingReports = reportsState.filter(r => r.listing_id === listingId);
  const evaluation = processCrowdsourceReport(listingsState[listingIndex], listingReports, newReport);

  // Update listing state
  listingsState[listingIndex].reliability_score = evaluation.updatedReliability;
  listingsState[listingIndex].status = evaluation.updatedStatus;

  // Save report
  reportsState.unshift(newReport);

  // Update user reward points (+50 points)
  if (!userRewardsState[userId]) {
    userRewardsState[userId] = { userId, name: "Driver", points: 0, walletRupees: 0 };
  }
  userRewardsState[userId].points += evaluation.rewardPointsAwarded;
  userRewardsState[userId].walletRupees += evaluation.walletCreditRupees;

  // If traffic routed away, get nearest backup options automatically
  let backupOptions = null;
  if (evaluation.routeTrafficAway) {
    backupOptions = findOperationalBackups(listingsState[listingIndex], listingsState, 5.0);
  }

  res.status(201).json({
    message: "Status report recorded successfully.",
    report: newReport,
    evaluation,
    driverReward: {
      pointsAwarded: evaluation.rewardPointsAwarded,
      totalPoints: userRewardsState[userId].points,
      walletCreditRupees: evaluation.walletCreditRupees,
    },
    updatedListing: {
      id: listingsState[listingIndex].id,
      status: listingsState[listingIndex].status,
      reliabilityScore: listingsState[listingIndex].reliability_score,
    },
    backupRouting: backupOptions,
  });
});

// Host In-App Ping Test (Heartbeat / Socket Power Verification)
// Completing ping keeps HOST_ACTIVE badge valid for 24 hours
app.post("/api/hosts/ping", (req, res) => {
  const { listingId, measuredVoltage = 230.0, socketActive = true } = req.body;

  const listingIndex = listingsState.findIndex(l => l.id === listingId);
  if (listingIndex === -1) {
    return res.status(404).json({ error: "Listing not found" });
  }

  const newPing = {
    id: `png-${Date.now()}`,
    listing_id: listingId,
    user_id: listingsState[listingIndex].host?.id || "usr-host-active",
    measured_voltage_volts: Number(measuredVoltage),
    socket_active: Boolean(socketActive),
    ping_timestamp: new Date().toISOString(),
  };

  hostPingsState.unshift(newPing);
  listingsState[listingIndex].last_pinged_at = newPing.ping_timestamp;
  listingsState[listingIndex].verification_badge = BADGES.HOST_ACTIVE;

  res.json({
    message: "Host ping test successful. Socket status refreshed for 24 hours.",
    ping: newPing,
    verificationBadge: BADGES.HOST_ACTIVE,
  });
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
      allStations: listingsState,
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

  driverVehiclesState[targetReg] = vehicleProfile;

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

// Provider Onboarding (Charging Socket, Parking Space, or Dual-Service)
// BDD Scenario 1: Host registers facility with specific utility service types, validates pricing floor/ceiling caps,
// sets status to "HOST_ACTIVE", and generates a Razorpay Route linked account for automated payout splits.
app.post("/api/hosts/onboard", (req, res) => {
  const {
    title,
    address,
    facility_type,
    facilityType,
    services_offered,
    latitude,
    longitude,
    villageName,
    landmarkDescription,
    district = "Mysuru",
    hostCategory = "ROADSIDE_DHABA",
    plug_type,
    plugType,
    socketType,
    power_kw,
    powerKw,
    charging_price,
    chargingPrice,
    chargingPricePerHrPaise,
    parking_price,
    parkingPrice,
    parkingPricePerHrPaise,
    hasGrounding = true,
    hasSolarBackup = false,
    isCoveredParking = true,
    is24_7 = false,
    openingTime = "06:00",
    closingTime = "23:00",
    activeDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    timingNote = "Open during business hours",
    cordProvidedBy = "HOST_PROVIDES",
    cordLengthMeters = 10,
    wireGaugeMm2 = 2.5,
    hasIndustrialPlug = true,
    hostName,
    phone = "9876543210",
    vahanModel = "Tata Punch EV",
  } = req.body;

  if (!latitude || !longitude) {
    return res.status(400).json({ error: "Coordinates (latitude and longitude) are required." });
  }

  // Determine effective facility type
  const effectiveFacility = facility_type || facilityType || services_offered || "PARKING_AND_CHARGING";
  
  // Extract and normalize hourly prices
  let effectiveChargingPriceInr = charging_price !== undefined ? Number(charging_price) : 
    (chargingPrice !== undefined ? Number(chargingPrice) : 
    (chargingPricePerHrPaise !== undefined ? Number(chargingPricePerHrPaise) / 100 : 35));

  let effectiveParkingPriceInr = parking_price !== undefined ? Number(parking_price) : 
    (parkingPrice !== undefined ? Number(parkingPrice) : 
    (parkingPricePerHrPaise !== undefined ? Number(parkingPricePerHrPaise) / 100 : 20));

  // Pricing Floor & Ceiling Cap Controls:
  // Charging: Floor ₹20/hr, Ceiling ₹120/hr
  // Parking: Floor ₹10/hr, Ceiling ₹100/hr
  const CHARGING_FLOOR = 20;
  const CHARGING_CEILING = 120;
  const PARKING_FLOOR = 10;
  const PARKING_CEILING = 100;

  if (effectiveFacility === "CHARGING_ONLY") {
    effectiveParkingPriceInr = 0;
    if (effectiveChargingPriceInr < CHARGING_FLOOR || effectiveChargingPriceInr > CHARGING_CEILING) {
      return res.status(400).json({
        error: "Pricing cap validation failed",
        message: `Charging price must fall between ₹${CHARGING_FLOOR} and ₹${CHARGING_CEILING} per hour. Received ₹${effectiveChargingPriceInr}.`,
      });
    }
  } else if (effectiveFacility === "PARKING_ONLY") {
    effectiveChargingPriceInr = 0;
    if (effectiveParkingPriceInr < PARKING_FLOOR || effectiveParkingPriceInr > PARKING_CEILING) {
      return res.status(400).json({
        error: "Pricing cap validation failed",
        message: `Parking price must fall between ₹${PARKING_FLOOR} and ₹${PARKING_CEILING} per hour. Received ₹${effectiveParkingPriceInr}.`,
      });
    }
  } else if (effectiveFacility === "PARKING_AND_CHARGING") {
    if (effectiveChargingPriceInr < CHARGING_FLOOR || effectiveChargingPriceInr > CHARGING_CEILING) {
      return res.status(400).json({
        error: "Pricing cap validation failed",
        message: `Charging price must fall between ₹${CHARGING_FLOOR} and ₹${CHARGING_CEILING} per hour.`,
      });
    }
    if (effectiveParkingPriceInr < PARKING_FLOOR || effectiveParkingPriceInr > PARKING_CEILING) {
      return res.status(400).json({
        error: "Pricing cap validation failed",
        message: `Parking price must fall between ₹${PARKING_FLOOR} and ₹${PARKING_CEILING} per hour.`,
      });
    }
  }

  // Automated Razorpay Route Linked Account for Split Payouts
  const razorpayRouteAccount = {
    accountId: `acc_route_${Math.random().toString(36).substring(2, 10)}`,
    status: "active",
    linkedPhone: phone,
    payoutSchedule: "daily_automated_split",
    splitPercentage: {
      hostSharePercent: 88,
      platformFeePercent: 12,
    },
    created_at: new Date().toISOString(),
  };

  const newId = `lst-host-${Date.now().toString(36)}`;
  const effectiveAddress = address || (landmarkDescription ? `${landmarkDescription}, ${villageName || 'Settlement'}, ${district}` : "Highway Facility NH-275");
  const effectiveTitle = title || (effectiveAddress ? `${effectiveAddress} (${effectiveFacility})` : "Verified P2P Facility");
  const effectivePlug = plug_type || plugType || socketType || (effectiveFacility === "PARKING_ONLY" ? "NONE" : "16A_HEAVY_DUTY");
  const effectivePowerKw = power_kw !== undefined ? Number(power_kw) : (powerKw !== undefined ? Number(powerKw) : (effectiveFacility === "PARKING_ONLY" ? 0.0 : 3.3));

  const hostCategoryLabels = {
    ROADSIDE_DHABA: "Roadside Dhaba & Highway Eatery",
    VILLAGE_KIRANA: "Village Kirana & General Store",
    HOMESTAY_FARM: "Highway Homestay & Farmstay",
    RESIDENTIAL_HOUSE: "Private House / Villa Driveway",
    HIGHWAY_PITSTOP: "Highway Pitstop & Service Point",
  };

  const newListing = {
    id: newId,
    title: effectiveTitle,
    address: effectiveAddress,
    latitude: Number(latitude),
    longitude: Number(longitude),
    corridor_name: `NH-275 / Rural ${district} PMGSY Network`,
    highway_milestone_km: 85,
    services_offered: effectiveFacility,
    facility_type: effectiveFacility,
    charging_price_per_hr: effectiveChargingPriceInr * 100,
    parking_price_per_hr: effectiveParkingPriceInr * 100,
    min_price_cap: 2000,
    max_price_cap: 12000,
    status: "HOST_ACTIVE", // Sets status to HOST_ACTIVE as per BDD requirement
    verification_badge: BADGES.HOST_ACTIVE,
    reliability_score: 1.0,
    socket_type: effectivePlug,
    plug_type: effectivePlug,
    power_kw: effectivePowerKw,
    has_grounding: Boolean(hasGrounding),
    voltage_stabilizer: Boolean(hasSolarBackup),
    is_covered_parking: Boolean(isCoveredParking),
    host_category: hostCategory,
    host_category_label: hostCategoryLabels[hostCategory] || "P2P Host Facility",
    razorpay_route_account_id: razorpayRouteAccount.accountId,
    operating_timing: {
      is_24_7: Boolean(is24_7),
      opening_time: openingTime,
      closing_time: closingTime,
      active_days: activeDays,
      timing_note: timingNote,
    },
    extension_cord: {
      cord_provided_by: cordProvidedBy,
      cord_length_meters: Number(cordLengthMeters),
      wire_gauge_sqmm: Number(wireGaugeMm2),
      has_industrial_plug: Boolean(hasIndustrialPlug),
      max_reach_meters: Number(cordLengthMeters) + 2,
      safety_gauge_status: Number(wireGaugeMm2) >= 2.5 ? "CEA_COMPLIANT_HEAVY_DUTY" : "STANDARD",
    },
    smart_meter: {
      is_equipped: effectiveFacility !== "PARKING_ONLY",
      model: "VoltPlug IoT-16A Sub-Meter v2.4",
      accuracy_class: "Class 1.0 (IEC 62053-21)",
      monitored_parameters: [
        "Delivered Line Voltage (V)",
        "Continuous Amperage (A)",
        "Active Power (kW)",
        "Sub-metered Units (kWh)",
        "Terminal Pin Temp (°C)",
        "Earth Resistance (Ω)",
      ],
    },
    amenities: [
      hasGrounding ? "Dedicated Copper Earth Pit" : "Standard Earthing",
      hasSolarBackup ? "Solar Inverter Backup" : "Direct Grid Single-Phase",
      effectiveFacility === "PARKING_ONLY" ? "Dedicated Paved Parking Bay" : "Paved Bay & Plug",
      "Drinking Water",
    ],
    host: {
      id: `usr-host-${Date.now()}`,
      full_name: hostName || "P2P Registered Host",
      phone: phone || "9876543210",
      is_commercial_host: hostCategory === "ROADSIDE_DHABA" || hostCategory === "VILLAGE_KIRANA",
      vahan_verified: true,
      ev_model: vahanModel,
      razorpay_route_account_id: razorpayRouteAccount.accountId,
    },
    created_at: new Date().toISOString(),
    last_pinged_at: new Date().toISOString(),
  };

  listingsState.unshift(newListing);

  res.status(201).json({
    success: true,
    message: "Listing successfully created with status HOST_ACTIVE and Razorpay Route account linked.",
    listing: newListing,
    status: "HOST_ACTIVE",
    razorpayRouteAccount,
  });
});

// Driver profile and rewards
app.get("/api/user/profile", (req, res) => {
  const userId = req.query.userId || "usr-driver-active";
  const user = userRewardsState[userId] || {
    userId,
    name: "Alex (EV Driver)",
    points: 150,
    walletRupees: 75,
  };
  res.json(user);
});

// Serve frontend for any unknown route
app.get("*", (req, res) => {
  res.sendFile(path.join(distPath, "index.html"));
});

// Start Server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`P2P EV Marketplace API Server running on http://localhost:${PORT}`);
});
