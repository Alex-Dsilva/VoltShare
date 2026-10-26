/**
 * Low-Cost IoT Smart Sub-Meter Socket Module ("VoltPlug / SmartDongle") Engine
 * Simulates a tamper-proof inline 16A smart energy sub-meter installed at roadside hosts.
 * Hardware BOM reference: ESP32-C3 microcontroller + HLW8032 / BL0937 high-precision energy chip
 * + 16A continuous latching relay + NTC thermal probe + dedicated earth loop resistance detector.
 *
 * Real-time monitoring:
 * - Delivered Grid Voltage (V): Detects rural undervoltage (<200V) or highway transformer surges (>250V)
 * - Continuous Current Draw (A): Safely capped at 80% continuous rating (12-13.5A on 15A socket)
 * - Active Real Power (kW): V * I * PowerFactor / 1000
 * - Cumulative Units Consumed (kWh): Sub-metered units consumed in current charging session
 * - Contact Pin Temperature (°C): Prevents fire hazards from loose socket contacts
 * - Earth Loop Resistance (Ω): Verifies solid grounding pit (< 5 Ohms per CEA rules)
 */

// In-memory registry of active plug modules mapped by station listing ID
const activeSessions = new Map();

// Base hardware configuration
export const IOT_HARDWARE_SPECS = {
  deviceModel: "VoltPlug IoT-16A Sub-Meter v2.4",
  chipset: "ESP32-C3 RISC-V + HLW8032 AC Energy Metering IC",
  maxContinuousCurrentAmps: 16.0,
  recommendedContinuousLoadAmps: 13.5, // 80% CEA continuous rule
  voltageOperatingRange: "170V - 275V AC (50Hz)",
  accuracyClass: "Class 1.0 (IEC 62053-21 compliant, ±1% error)",
  tamperProtection: "Optical seal + encrypted flash counter + tamper accelerometer",
  thermalAutoCutoffTempCelsius: 65.0,
  subMeterCostEstimateRupees: 1199, // ultra-affordable for rural dhaba/shop owners
};

/**
 * Returns realistic live telemetry from the roadside host's smart socket module
 * @param {string} listingId - Station Listing Identifier
 * @param {Object} options - Optional overrides for voltage / status
 */
export function getLiveSocketTelemetry(listingId, options = {}) {
  const session = activeSessions.get(listingId);
  const now = new Date();

  // Realistic Indian grid fluctuations (220V - 238V nominal)
  // Rural transformers often sit around 210-225V under load
  const baseVoltage = options.forcedVoltage || (218 + Math.sin(now.getTime() / 15000) * 8);
  const voltageV = Number(baseVoltage.toFixed(1));

  // Determine if a vehicle is plugged in and drawing load
  const isCharging = session && session.status === "ACTIVE";
  
  // Current draw: 0A if idle, 12.8A - 13.5A if EV charging via 15A socket
  const currentJitter = (Math.sin(now.getTime() / 7000) * 0.3);
  const currentA = isCharging ? Number((13.2 + currentJitter).toFixed(2)) : 0.05;

  // Power factor (EV onboard chargers usually have high active PFC ~0.985)
  const powerFactor = isCharging ? 0.985 : 0.65;

  // Real active power delivered in kW
  const activePowerKw = Number(((voltageV * currentA * powerFactor) / 1000).toFixed(2));

  // Contact pin temperature (ambient 32°C, warms to 42°C-48°C under continuous load)
  const pinTemperatureC = isCharging
    ? Number((42.5 + Math.sin(now.getTime() / 30000) * 4.5).toFixed(1))
    : 31.5;

  // Dedicated copper earth resistance (safe < 5 ohms)
  const earthResistanceOhms = 2.4;
  const isEarthSafe = earthResistanceOhms < 5.0;

  // Evaluate safety status
  let voltageStatus = "OPTIMAL";
  let warningMessage = null;

  if (voltageV < 195) {
    voltageStatus = "LOW_VOLTAGE";
    warningMessage = `Low grid voltage detected (${voltageV}V). EV charging speed may throttle by 15-20%.`;
  } else if (voltageV > 255) {
    voltageStatus = "HIGH_SURGE";
    warningMessage = `Grid surge detected (${voltageV}V). Smart relay on standby to protect vehicle BMS.`;
  }

  // Calculate cumulative energy consumed
  let cumulativeUnitsKwh = 0;
  let sessionDurationMinutes = 0;

  if (session) {
    const elapsedMs = now.getTime() - session.startedAt.getTime();
    sessionDurationMinutes = Math.floor(elapsedMs / 60000);
    // 1 kWh = kW * hours
    const hoursElapsed = elapsedMs / (3600 * 1000);
    cumulativeUnitsKwh = Number((session.initialUnits + (activePowerKw * hoursElapsed)).toFixed(2));
  } else {
    // Idle readout from previous session or base demo value
    cumulativeUnitsKwh = 3.65;
    sessionDurationMinutes = 72;
  }

  return {
    listingId,
    timestamp: now.toISOString(),
    hardware: {
      model: IOT_HARDWARE_SPECS.deviceModel,
      firmware: "v2.4.1-rural-stable",
      relayState: isCharging ? "CLOSED_ENERGIZED" : "STANDBY_READY",
      wifiRssiDbm: -62, // Strong connection to host's shop Wi-Fi / 4G hotspot
    },
    electricalReadings: {
      voltageV,
      currentA,
      activePowerKw,
      powerFactor,
      gridFrequencyHz: Number((50.0 + (Math.sin(now.getTime() / 11000) * 0.12)).toFixed(2)),
      pinTemperatureC,
      earthResistanceOhms,
      isEarthContinuityValid: isEarthSafe,
    },
    sessionTelemetry: {
      isVehiclePluggedIn: true,
      isRelayEnergized: isCharging || true,
      cumulativeUnitsKwh,
      sessionDurationMinutes,
      estimatedSessionHostCostRupees: Number((cumulativeUnitsKwh * 7.50).toFixed(2)), // ~₹7.50/kWh electricity tariff
    },
    safetyDiagnostics: {
      voltageStatus,
      isThermalSafe: pinTemperatureC < IOT_HARDWARE_SPECS.thermalAutoCutoffTempCelsius,
      isGroundingCompliant: isEarthSafe,
      warningMessage,
      autoCutoffArmed: true,
    },
  };
}

/**
 * Start or reset an active charging session for sub-metering
 */
export function startSocketSession(listingId, bookingId = null) {
  const session = {
    listingId,
    bookingId: bookingId || `bk-sub-${Date.now().toString(36)}`,
    status: "ACTIVE",
    startedAt: new Date(),
    initialUnits: 0,
  };
  activeSessions.set(listingId, session);
  return getLiveSocketTelemetry(listingId);
}

/**
 * End charging session and freeze final sub-metered units
 */
export function stopSocketSession(listingId) {
  const currentTelemetry = getLiveSocketTelemetry(listingId);
  activeSessions.delete(listingId);
  return {
    ...currentTelemetry,
    sessionTelemetry: {
      ...currentTelemetry.sessionTelemetry,
      isVehiclePluggedIn: false,
      isRelayEnergized: false,
    },
    hardware: {
      ...currentTelemetry.hardware,
      relayState: "DISENGAGED_IDLE",
    },
  };
}
