import assert from "node:assert";

async function runBddTests() {
  console.log("=================================================================");
  console.log("   P2P EV CHARGING & PARKING MARKETPLACE - BDD GHERKIN TESTS     ");
  console.log("=================================================================\n");

  const BASE_URL = "http://localhost:5000";

  // =========================================================================
  // 1. PROVIDER ONBOARDING (CHARGING SOCKET, PARKING SPACE, OR DUAL-SERVICE)
  // =========================================================================
  console.log("Scenario 1: Provider registers facility with specific utility service types");

  const onboardingScenarios = [
    {
      phone: "9876543210",
      facility_type: "CHARGING_ONLY",
      address: "Highway Dhaba NH-275",
      latitude: 12.5211,
      longitude: 76.8954,
      plug_type: "16A_HEAVY_DUTY",
      power_kw: 3.3,
      charging_price: 40,
      parking_price: 0,
    },
    {
      phone: "9876543211",
      facility_type: "PARKING_ONLY",
      address: "Indiranagar 10th Main",
      latitude: 12.9784,
      longitude: 77.6408,
      plug_type: "NONE",
      power_kw: 0.0,
      charging_price: 0,
      parking_price: 30,
    },
    {
      phone: "9876543212",
      facility_type: "PARKING_AND_CHARGING",
      address: "Mysore Road Homestay",
      latitude: 12.2958,
      longitude: 76.6394,
      plug_type: "15A_STANDARD",
      power_kw: 2.3,
      charging_price: 35,
      parking_price: 20,
    },
  ];

  for (const sc of onboardingScenarios) {
    const res = await fetch(`${BASE_URL}/api/hosts/onboard`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sc),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 201, `Expected status 201 for ${sc.address}`);
    assert.strictEqual(data.listing.status, "HOST_ACTIVE", "Listing status must be HOST_ACTIVE");
    assert.ok(data.listing.razorpay_route_account_id.startsWith("acc_route_"), "Must create Razorpay Route linked account starting with acc_route_");
    assert.strictEqual(data.razorpayRouteAccount.splitPercentage.hostSharePercent, 88, "Host share must be 88%");
    assert.strictEqual(data.razorpayRouteAccount.splitPercentage.platformFeePercent, 12, "Platform fee must be 12%");

    console.log(`  ✓ Registered [${sc.facility_type}]: ${sc.address}`);
    console.log(`    - Status: ${data.listing.status}`);
    console.log(`    - Razorpay Route Account: ${data.listing.razorpay_route_account_id} (88% host / 12% platform split)`);
  }

  // Test floor/ceiling price validation enforcement
  const invalidPriceRes = await fetch(`${BASE_URL}/api/hosts/onboard`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      phone: "9876543299",
      facility_type: "CHARGING_ONLY",
      address: "Out of Bounds Test",
      latitude: 12.5,
      longitude: 76.8,
      charging_price: 150, // exceeds ceiling cap of ₹120/hr
      parking_price: 0,
    }),
  });
  assert.strictEqual(invalidPriceRes.status, 400, "Price exceeding ceiling cap must be rejected");
  console.log("  ✓ Pricing cap enforcement validated: ₹150/hr correctly rejected (> ₹120 ceiling cap)");

  // =========================================================================
  // 2. USER ONBOARDING & EV VEHICLE PROFILE ALIGNMENT (VAHAN API)
  // =========================================================================
  console.log("\nScenario 2: Driver registers vehicle and fetches factory specs via VAHAN API");

  const vahanDrivers = [
    { phone: "9123456789", reg_no: "KA01EV1234", expectedModel: "Ola S1 Pro", expectedBattery: 4.0, expectedMaxAc: 1.2 },
    { phone: "9123456788", reg_no: "KA05EV5678", expectedModel: "Ather 450X", expectedBattery: 3.7, expectedMaxAc: 1.1 },
    { phone: "9123456787", reg_no: "KA03EV9012", expectedModel: "Tata Nexon EV", expectedBattery: 30.2, expectedMaxAc: 3.3 },
    { phone: "9123456786", reg_no: "KA02MA9999", expectedModel: "Hyundai i20 Petrol", expectedBattery: 0.0, expectedMaxAc: 0.0 },
  ];

  for (const drv of vahanDrivers) {
    const res = await fetch(`${BASE_URL}/api/vahan/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: drv.phone, reg_no: drv.reg_no }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200, `Expected status 200 for VAHAN lookup of ${drv.reg_no}`);
    assert.strictEqual(data.vehicleProfile.model, drv.expectedModel, `Expected model ${drv.expectedModel}`);
    assert.strictEqual(data.vehicleProfile.batteryCapacityKwh, drv.expectedBattery, `Expected battery ${drv.expectedBattery} kWh`);
    assert.strictEqual(data.vehicleProfile.maxAcInputKw, drv.expectedMaxAc, `Expected max AC ${drv.expectedMaxAc} kW`);

    console.log(`  ✓ VAHAN Verified [${drv.reg_no}]: ${data.vehicleProfile.model}`);
    console.log(`    - Battery: ${data.vehicleProfile.batteryCapacityKwh} kWh, Max AC Intake: ${data.vehicleProfile.maxAcInputKw} kW`);
  }

  // Socket Compatibility Filtering for Ola S1 Pro (exclude DC 60kW, keep 1.2-3.3 kW AC)
  console.log("  Testing Socket Compatibility Filtering (Radius: 10km, Model: Ola S1 Pro)...");
  const compatRes = await fetch(`${BASE_URL}/api/listings/compatible?vehicleModel=Ola+S1+Pro&vehicleReg=KA01EV1234&lat=12.9716&lng=77.5946&radiusKm=10`);
  const compatData = await compatRes.json();

  assert.strictEqual(compatData.compatibilityFilter.model, "Ola S1 Pro");
  assert.strictEqual(compatData.compatibilityFilter.excludedPlugs.includes("DC_FAST_CCS2"), true, "Must exclude DC fast CCS2");
  assert.strictEqual(compatData.compatibilityFilter.estimatedChargeDeliveryRateKwhPerHr, 1.2, "Must show estimated charge delivery ~1.2 kWh/hr");
  
  // Verify excluded stations contains the 60kW DC charger
  const excludedDc = compatData.excludedIncompatibleStations.find(s => s.socket_type.toLowerCase().includes("dc"));
  assert.ok(excludedDc, "60 kW DC charger must be in excluded stations list");
  console.log(`  ✓ Socket Filtering: Excluded ${compatData.excludedIncompatibleStations.length} DC fast chargers (e.g. ${excludedDc.title})`);
  console.log(`  ✓ Displaying ${compatData.compatibleStations.length} compatible AC sockets (1.2 kW - 3.3 kW)`);
  console.log(`  ✓ Estimated Charge Delivery Rate for Ola S1 Pro: ${compatData.compatibilityFilter.estimatedChargeDeliveryRateKwhPerHr} kWh/hr`);

  // =========================================================================
  // 3. SMART NAVIGATION, ROUTE PLANNING & RANGE ANXIETY MITIGATION
  // =========================================================================
  console.log("\nScenario 3: Safe Trip Route from Bengaluru to Ooty (270 km, starting SoC 80% / 110 km range)");

  const safeTripRes = await fetch(`${BASE_URL}/api/route/safe-trip`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      origin: "Bengaluru",
      destination: "Ooty",
      originLat: 12.9719,
      originLng: 77.6412,
      destLat: 11.4102,
      destLng: 76.6950,
      startingSocPercent: 80,
      currentRangeKm: 110,
      totalDistanceKm: 270,
      evModelKey: "OLA_S1_PRO",
    }),
  });
  const tripPlan = await safeTripRes.json();

  assert.strictEqual(tripPlan.startingConditions.anxietyStatus, "RANGE_ANXIETY_DETECTED", "Range deficit must trigger range anxiety");
  assert.ok(tripPlan.suggestedChargingStop.stationTitle.includes("Highway Dhaba NH-275"), "Must insert Highway Dhaba NH-275 charging stop");
  assert.strictEqual(tripPlan.suggestedChargingStop.highwayMilestoneKm, 85, "Stop must be at milestone 85 km");
  assert.strictEqual(tripPlan.suggestedChargingStop.requiredChargingDuration, "1.5 hours", "Must calculate 1.5 hours charging duration");
  assert.strictEqual(tripPlan.suggestedChargingStop.targetSocPercent, 95, "Must charge to 95% SoC");
  assert.strictEqual(tripPlan.suggestedChargingStop.status, "COMMUNITY_VERIFIED", "Station status must be COMMUNITY_VERIFIED");
  assert.strictEqual(tripPlan.suggestedChargingStop.hasActivePowerSupply, true, "Must have active power supply");
  assert.ok(tripPlan.destinationArrivalProjection.safetyBufferSoCPercent >= 15, "Safety buffer SoC at Ooty must be >= 15%");
  assert.ok(tripPlan.tripTimeBreakdown.formattedTotalJourneyTime.includes("including 1.5 hours charging time"), "Journey time must display total time including charging");

  // Check Phantom / Outage Protection for Station ID_990
  const excludedStation990 = tripPlan.phantomProtection.excludedUnreliableStations.find(s => s.stationId === "ID_990");
  assert.ok(excludedStation990, "Station ID_990 must be excluded due to outage/phantom reports");
  assert.ok(excludedStation990.operationalBackupWithin5Km, "Must find operational backup within 5km for Station ID_990");
  assert.ok(excludedStation990.operationalBackupWithin5Km.distanceKm <= 5.0, "Backup must be within 5km radius");

  console.log(`  ✓ Range Anxiety Detected: 110 km range vs 270 km journey`);
  console.log(`  ✓ Verified Charging Stop Inserted: ${tripPlan.suggestedChargingStop.stationTitle} at Milestone ${tripPlan.suggestedChargingStop.highwayMilestoneKm} km`);
  console.log(`  ✓ Station Status: ${tripPlan.suggestedChargingStop.status} (Active Power Supply: ${tripPlan.suggestedChargingStop.hasActivePowerSupply})`);
  console.log(`  ✓ Charging Duration to 95% SoC: ${tripPlan.suggestedChargingStop.requiredChargingDuration}`);
  console.log(`  ✓ Total Journey Time: ${tripPlan.tripTimeBreakdown.formattedTotalJourneyTime}`);
  console.log(`  ✓ Destination Arrival Safety Buffer: ${tripPlan.destinationArrivalProjection.safetyBufferSoCPercent}% SoC (>= 15% guaranteed)`);
  console.log(`  ✓ Phantom Protection: Station ID_990 excluded (${excludedStation990.exclusionReason})`);
  console.log(`  ✓ Rerouted to operational backup: ${excludedStation990.operationalBackupWithin5Km.title} (${excludedStation990.operationalBackupWithin5Km.distanceKm} km away)`);

  // =========================================================================
  // 4. PARKING SPACE BOOKING FOR ANY VEHICLE TYPE
  // =========================================================================
  console.log("\nScenario 4: Parking Space Booking for Any Vehicle Type (EV Scooter, Petrol Car, EV Car)");

  const bookingScenarios = [
    {
      vehicleType: "EV_SCOOTER",
      vehicleReg: "KA01EV1234",
      listingAddress: "Indiranagar 10th Main",
      durationHours: 3.0,
      startTime: "10:00 AM",
      endTime: "01:00 PM",
    },
    {
      vehicleType: "PETROL_CAR",
      vehicleReg: "KA02MA9999",
      listingAddress: "Commercial Street Yard",
      durationHours: 2.0,
      startTime: "02:00 PM",
      endTime: "04:00 PM",
    },
    {
      vehicleType: "EV_CAR",
      vehicleReg: "KA03EV9012",
      listingAddress: "MG Road Courtyard",
      durationHours: 4.0,
      startTime: "11:00 AM",
      endTime: "03:00 PM",
    },
  ];

  for (const b of bookingScenarios) {
    const res = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: b.listingAddress,
        driverId: `usr-driver-${b.vehicleReg.toLowerCase()}`,
        serviceSelected: "PARKING_ONLY",
        durationHours: b.durationHours,
        startTime: b.startTime,
        endTime: b.endTime,
        vehicleType: b.vehicleType,
        vehicleReg: b.vehicleReg,
        paymentMethod: "RAZORPAY_UPI",
        hostAgreementAccepted: true,
        driverWaiverAccepted: true,
      }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 201, `Expected status 201 for booking at ${b.listingAddress}`);
    assert.strictEqual(data.booking.booking_status, "CONFIRMED", "Booking status must be CONFIRMED");
    assert.ok(data.digitalEntryPass.passId.startsWith("PASS-QR-"), "Digital pass must contain PASS-QR ID");
    assert.ok(data.digitalEntryPass.entryPin, "Digital pass must issue entry PIN");
    assert.strictEqual(data.calendarSlotReserved.slotStatus, "UNAVAILABLE", "Host calendar slot must be marked UNAVAILABLE");

    console.log(`  ✓ Confirmed Booking [${b.vehicleType} ${b.vehicleReg}] at ${b.listingAddress}:`);
    console.log(`    - Status: ${data.booking.booking_status}`);
    console.log(`    - Subtotal: ₹${data.booking.pricing_breakdown.subtotalRupees} + 18% GST: ₹${data.booking.pricing_breakdown.gstOnPlatformFeeRupees}`);
    console.log(`    - Total Amount: ₹${data.booking.pricing_breakdown.totalAmountPayableRupees}`);
    console.log(`    - Digital Entry Pass: ${data.digitalEntryPass.passId} (PIN: ${data.digitalEntryPass.entryPin})`);
    console.log(`    - Host Calendar Slot: Marked ${data.calendarSlotReserved.slotStatus} (${b.startTime} - ${b.endTime})`);
  }

  console.log("\n=================================================================");
  console.log("   ALL 4 BDD GHERKIN FEATURE SCENARIOS VERIFIED WITH 100% SUCCESS");
  console.log("=================================================================");
}

runBddTests().catch(err => {
  console.error("\n❌ BDD Test Suite Failed:", err);
  process.exit(1);
});
