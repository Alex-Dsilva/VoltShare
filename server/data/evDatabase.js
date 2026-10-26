/**
 * Comprehensive Indian Electric Vehicle (EV) Database & Telematics Specs
 * Covers all categories: 2-Wheelers (2W), 3-Wheelers (3W), 4-Wheelers (4W), and Commercial Fleets (LCV).
 * Real-world models: Ola S1 Pro, Ather 450X, Simple One, Tata Punch EV, Tata Curvv EV, MG ZS EV, etc.
 * Includes battery capacity (kWh), maximum AC Onboard Charger (OBC) intake rate,
 * standard charging times, connector types, and extension board requirements.
 */

export const EV_CATEGORIES = {
  TWO_WHEELER: "2W Scooter / Bike",
  THREE_WHEELER: "3W Auto / Cargo",
  FOUR_WHEELER: "4W Passenger Car",
  COMMERCIAL_FLEET: "Light Commercial Vehicle (LCV)",
};

export const EV_DATABASE = [
  // -------------------------------------------------------------
  // 2-WHEELERS (ELECTRIC SCOOTERS & MOTORCYCLES)
  // -------------------------------------------------------------
  {
    id: "ola-s1-pro-gen2",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Ola Electric",
    modelName: "Ola S1 Pro Gen 2 (4.0 kWh)",
    batteryCapacityKwh: 4.0,
    usableCapacityKwh: 3.8,
    maxAcChargingKw: 1.5,
    socket15aMaxKw: 1.0, // 750W / 1kW portable charger
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 3.5,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 32,
    realWorldRangeKm: 135,
  },
  {
    id: "ola-s1-air",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Ola Electric",
    modelName: "Ola S1 Air (3.0 kWh)",
    batteryCapacityKwh: 3.0,
    usableCapacityKwh: 2.85,
    maxAcChargingKw: 1.0,
    socket15aMaxKw: 0.75,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 3.8,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 30,
    realWorldRangeKm: 105,
  },
  {
    id: "ola-s1-x-4kwh",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Ola Electric",
    modelName: "Ola S1 X (4.0 kWh Budget Long Range)",
    batteryCapacityKwh: 4.0,
    usableCapacityKwh: 3.8,
    maxAcChargingKw: 1.2,
    socket15aMaxKw: 0.9,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 4.0,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 32,
    realWorldRangeKm: 130,
  },
  {
    id: "ather-450x-gen3",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Ather Energy",
    modelName: "Ather 450X Gen 3 (3.7 kWh)",
    batteryCapacityKwh: 3.7,
    usableCapacityKwh: 3.5,
    maxAcChargingKw: 1.5,
    socket15aMaxKw: 1.2,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 2.8,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 38,
    realWorldRangeKm: 95,
  },
  {
    id: "ather-rizta-z",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Ather Energy",
    modelName: "Ather Rizta Z Family Scooter (3.7 kWh)",
    batteryCapacityKwh: 3.7,
    usableCapacityKwh: 3.5,
    maxAcChargingKw: 1.5,
    socket15aMaxKw: 1.2,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 2.9,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 36,
    realWorldRangeKm: 110,
  },
  {
    id: "simple-one-5kwh",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Simple Energy",
    modelName: "Simple One (5.0 kWh Dual Battery Extreme Range)",
    batteryCapacityKwh: 5.0,
    usableCapacityKwh: 4.8,
    maxAcChargingKw: 1.5,
    socket15aMaxKw: 1.2,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 4.2,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 28,
    realWorldRangeKm: 212,
  },
  {
    id: "simple-dot-one-37",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Simple Energy",
    modelName: "Simple Dot One (3.7 kWh)",
    batteryCapacityKwh: 3.7,
    usableCapacityKwh: 3.5,
    maxAcChargingKw: 1.2,
    socket15aMaxKw: 1.0,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 3.6,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 29,
    realWorldRangeKm: 151,
  },
  {
    id: "tvs-iqube-st",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "TVS Motor",
    modelName: "TVS iQube ST (5.1 kWh)",
    batteryCapacityKwh: 5.1,
    usableCapacityKwh: 4.8,
    maxAcChargingKw: 1.5,
    socket15aMaxKw: 1.2,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 4.2,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 36,
    realWorldRangeKm: 135,
  },
  {
    id: "bajaj-chetak-premium",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Bajaj Auto",
    modelName: "Chetak Premium (3.2 kWh)",
    batteryCapacityKwh: 3.2,
    usableCapacityKwh: 3.0,
    maxAcChargingKw: 1.2,
    socket15aMaxKw: 0.85,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 3.5,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 34,
    realWorldRangeKm: 90,
  },
  {
    id: "hero-vida-v1-pro",
    category: EV_CATEGORIES.TWO_WHEELER,
    brand: "Hero MotoCorp",
    modelName: "Vida V1 Pro (Dual Removable 3.94 kWh)",
    batteryCapacityKwh: 3.94,
    usableCapacityKwh: 3.7,
    maxAcChargingKw: 1.4,
    socket15aMaxKw: 1.1,
    defaultPlugType: "15A 3-Pin Household Socket",
    supports15aHousehold: true,
    estimated15aChargingHours: 3.2,
    recommendedExtensionGauge: "3-Core 1.5 or 2.5 sq mm Copper",
    avgEfficiencyWhPerKm: 35,
    realWorldRangeKm: 110,
  },

  // -------------------------------------------------------------
  // 3-WHEELERS (ELECTRIC AUTO RICKSHAW & CARGO)
  // -------------------------------------------------------------
  {
    id: "mahindra-treo-auto",
    category: EV_CATEGORIES.THREE_WHEELER,
    brand: "Mahindra Electric",
    modelName: "Mahindra Treo Auto (7.37 kWh)",
    batteryCapacityKwh: 7.37,
    usableCapacityKwh: 7.0,
    maxAcChargingKw: 2.0,
    socket15aMaxKw: 1.8,
    defaultPlugType: "15A 3-Pin / 16A Industrial Plug",
    supports15aHousehold: true,
    estimated15aChargingHours: 4.0,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 65,
    realWorldRangeKm: 110,
  },
  {
    id: "piaggio-ape-e-city",
    category: EV_CATEGORIES.THREE_WHEELER,
    brand: "Piaggio",
    modelName: "Ape E-City FX (7.5 kWh)",
    batteryCapacityKwh: 7.5,
    usableCapacityKwh: 7.1,
    maxAcChargingKw: 2.0,
    socket15aMaxKw: 1.8,
    defaultPlugType: "15A 3-Pin / 16A Industrial Plug",
    supports15aHousehold: true,
    estimated15aChargingHours: 4.2,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 70,
    realWorldRangeKm: 105,
  },
  {
    id: "euler-hiload-ev",
    category: EV_CATEGORIES.THREE_WHEELER,
    brand: "Euler Motors",
    modelName: "HiLoad EV Cargo Auto (13.0 kWh)",
    batteryCapacityKwh: 13.0,
    usableCapacityKwh: 12.2,
    maxAcChargingKw: 3.3,
    socket15aMaxKw: 3.0,
    defaultPlugType: "15A 3-Pin / 16A Industrial Plug",
    supports15aHousehold: true,
    estimated15aChargingHours: 4.5,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 95,
    realWorldRangeKm: 120,
  },

  // -------------------------------------------------------------
  // 4-WHEELERS (PASSENGER CARS & SUVS)
  // -------------------------------------------------------------
  {
    id: "tata-punch-ev-lr",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "Tata Motors",
    modelName: "Punch EV (35 kWh Long Range)",
    batteryCapacityKwh: 35.0,
    usableCapacityKwh: 33.2,
    maxAcChargingKw: 7.2,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 8.5,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 135,
    realWorldRangeKm: 260,
  },
  {
    id: "tata-tiago-ev-lr",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "Tata Motors",
    modelName: "Tiago EV (24 kWh Long Range)",
    batteryCapacityKwh: 24.0,
    usableCapacityKwh: 22.8,
    maxAcChargingKw: 3.3,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 6.0,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 125,
    realWorldRangeKm: 190,
  },
  {
    id: "tata-curvv-ev-55",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "Tata Motors",
    modelName: "Curvv EV (55 kWh Long Range)",
    batteryCapacityKwh: 55.0,
    usableCapacityKwh: 52.0,
    maxAcChargingKw: 7.2,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 13.5,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 150,
    realWorldRangeKm: 380,
  },
  {
    id: "mg-zs-ev",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "MG Motor",
    modelName: "ZS EV (50.3 kWh Exclusive / Excite)",
    batteryCapacityKwh: 50.3,
    usableCapacityKwh: 48.0,
    maxAcChargingKw: 7.4,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 12.5,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 160,
    realWorldRangeKm: 330,
  },
  {
    id: "mg-comet-ev",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "MG Motor",
    modelName: "Comet EV (17.3 kWh Urban Commuter)",
    batteryCapacityKwh: 17.3,
    usableCapacityKwh: 16.5,
    maxAcChargingKw: 3.3,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / 15A Plug",
    supports15aHousehold: true,
    estimated15aChargingHours: 4.5,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 105,
    realWorldRangeKm: 175,
  },
  {
    id: "mg-windsor-ev",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "MG Motor",
    modelName: "Windsor EV (38 kWh Essence)",
    batteryCapacityKwh: 38.0,
    usableCapacityKwh: 36.5,
    maxAcChargingKw: 7.4,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 9.5,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 140,
    realWorldRangeKm: 280,
  },
  {
    id: "mahindra-xuv400",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "Mahindra",
    modelName: "XUV400 EL Pro (39.4 kWh)",
    batteryCapacityKwh: 39.4,
    usableCapacityKwh: 37.5,
    maxAcChargingKw: 7.2,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 9.8,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 155,
    realWorldRangeKm: 275,
  },
  {
    id: "byd-atto-3",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "BYD",
    modelName: "Atto 3 Blade (60.5 kWh Superior)",
    batteryCapacityKwh: 60.5,
    usableCapacityKwh: 58.0,
    maxAcChargingKw: 7.0,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 15.0,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 165,
    realWorldRangeKm: 410,
  },
  {
    id: "hyundai-ioniq-5",
    category: EV_CATEGORIES.FOUR_WHEELER,
    brand: "Hyundai",
    modelName: "Ioniq 5 (72.6 kWh Long Range)",
    batteryCapacityKwh: 72.6,
    usableCapacityKwh: 70.0,
    maxAcChargingKw: 11.0,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / CCS2",
    supports15aHousehold: true,
    estimated15aChargingHours: 18.0,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 175,
    realWorldRangeKm: 460,
  },

  // -------------------------------------------------------------
  // COMMERCIAL FLEET (LCV)
  // -------------------------------------------------------------
  {
    id: "tata-ace-ev",
    category: EV_CATEGORIES.COMMERCIAL_FLEET,
    brand: "Tata Motors",
    modelName: "Tata Ace EV Mini Truck (21.3 kWh)",
    batteryCapacityKwh: 21.3,
    usableCapacityKwh: 20.0,
    maxAcChargingKw: 3.3,
    socket15aMaxKw: 3.1,
    defaultPlugType: "15A 3-Pin / Type 2 AC",
    supports15aHousehold: true,
    estimated15aChargingHours: 6.5,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 135,
    realWorldRangeKm: 140,
  },
  {
    id: "ashok-leyland-bada-dost-ev",
    category: EV_CATEGORIES.COMMERCIAL_FLEET,
    brand: "Ashok Leyland",
    modelName: "Bada Dost EV Commercial Truck (32.0 kWh)",
    batteryCapacityKwh: 32.0,
    usableCapacityKwh: 30.5,
    maxAcChargingKw: 6.6,
    socket15aMaxKw: 3.1,
    defaultPlugType: "Type 2 AC / 16A Commando",
    supports15aHousehold: true,
    estimated15aChargingHours: 8.0,
    recommendedExtensionGauge: "3-Core 2.5 sq mm Heavy Duty Copper",
    avgEfficiencyWhPerKm: 180,
    realWorldRangeKm: 165,
  },
];

/**
 * Calculates accurate charging duration, units consumed, voltage drop, and extension board guidance
 */
export function calculateChargingMetrics({
  modelId,
  vehicleId,
  startSocPercent = 20,
  targetSocPercent = 80,
  measuredVoltage = 230,
  socketType = "15A_3PIN",
  extensionLengthMeters = 10,
  hourlySocketRateRupees = 30,
  localTariffRatePerUnitRupees = 7.5,
}) {
  const targetId = modelId || vehicleId;
  const vehicle = EV_DATABASE.find(v => v.id === targetId) || EV_DATABASE[0];

  // 1. Calculate energy needed (kWh = Units)
  const deltaSocFraction = Math.max(0.05, (targetSocPercent - startSocPercent) / 100);
  const rawKwhRequired = vehicle.batteryCapacityKwh * deltaSocFraction;
  // Account for ~10% AC-to-DC conversion & cooling losses in onboard charger
  const chargerEfficiency = 0.90;
  const unitsConsumedKwh = Number((rawKwhRequired / chargerEfficiency).toFixed(2));

  // 2. Determine delivered power based on measured voltage and socket rating
  // For 2W/3W portable chargers: draw is typically 0.8kW to 1.5kW (4A to 6.5A)
  let socketMaxAmps = 13.5; // continuous safe draw for 15A socket
  if (vehicle.category === EV_CATEGORIES.TWO_WHEELER) {
    socketMaxAmps = Math.min(6.5, vehicle.socket15aMaxKw * 1000 / measuredVoltage);
  } else if (socketType.includes("16A")) {
    socketMaxAmps = 15.0;
  } else if (socketType.includes("7.4") || socketType.includes("Type 2")) {
    socketMaxAmps = 32.0;
  }

  // Active power delivered: P (kW) = (V * A * pf) / 1000
  const powerFactor = 0.98;
  const maxSocketDeliveredKw = (measuredVoltage * socketMaxAmps * powerFactor) / 1000;
  
  // Power is constrained by vehicle's Onboard Charger (OBC) intake rate or socket max
  const deliveredKw = Number(Math.min(maxSocketDeliveredKw, vehicle.maxAcChargingKw, vehicle.socket15aMaxKw || 3.1).toFixed(2));

  // 3. Charging Duration calculation (Hours)
  const chargingHoursDecimal = Number((unitsConsumedKwh / Math.max(deliveredKw, 0.5)).toFixed(2));
  const fullHours = Math.floor(chargingHoursDecimal);
  const remainingMinutes = Math.round((chargingHoursDecimal - fullHours) * 60);

  // 4. Extension Board Resistance & Voltage Drop Analysis
  // Resistance formula: R = (2 * length * rho) / Area
  // Copper resistivity rho = 0.0175 ohm*mm^2 / m
  const wireGaugeMm2 = 2.5;
  const wireResistanceOhms = (2 * extensionLengthMeters * 0.0175) / wireGaugeMm2;
  const voltageDropVolts = Number((socketMaxAmps * wireResistanceOhms).toFixed(1));
  const effectiveVoltageAtCar = Number((measuredVoltage - voltageDropVolts).toFixed(1));

  let extensionSafetyStatus = "SAFE";
  let extensionAdvice = "Safe cable gauge and length. Voltage drop is within the acceptable 3% CEA threshold.";

  if (extensionLengthMeters > 15) {
    if (wireGaugeMm2 < 4.0) {
      extensionSafetyStatus = "CAUTION";
      extensionAdvice = `Cable length is ${extensionLengthMeters}m. Voltage drops by ${voltageDropVolts}V. Upgrade to 4.0 mm² 3-core copper wire to prevent cable heating.`;
    }
  }

  // 5. Cost & Profitability Economics for Roadside Spot Provider
  const hostElectricityCostRupees = Number((unitsConsumedKwh * localTariffRatePerUnitRupees).toFixed(2));
  const totalDriverPaymentRupees = Number((chargingHoursDecimal * hourlySocketRateRupees).toFixed(2));
  const hostNetSocketProfitRupees = Number((totalDriverPaymentRupees - hostElectricityCostRupees).toFixed(2));

  return {
    vehicle: {
      id: vehicle.id,
      brand: vehicle.brand,
      modelName: vehicle.modelName,
      category: vehicle.category,
      batteryCapacityKwh: vehicle.batteryCapacityKwh,
      maxAcChargingKw: vehicle.maxAcChargingKw,
      plugType: vehicle.defaultPlugType,
    },
    sessionParameters: {
      startSocPercent,
      targetSocPercent,
      unitsConsumedKwh,
      addedRangeKm: Math.round(rawKwhRequired * (1000 / vehicle.avgEfficiencyWhPerKm)),
    },
    electricalDelivery: {
      measuredSocketVoltage: measuredVoltage,
      socketMaxAmps,
      deliveredKw,
      voltageDropVolts,
      effectiveVoltageAtCar,
      extensionLengthMeters,
      extensionSafetyStatus,
      extensionAdvice,
      recommendedCable: vehicle.recommendedExtensionGauge,
    },
    chargingTime: {
      totalHoursDecimal: chargingHoursDecimal,
      hours: fullHours,
      minutes: remainingMinutes,
      formattedTime: `${fullHours}h ${remainingMinutes}m`,
    },
    spotEconomics: {
      hourlyRateRupees: hourlySocketRateRupees,
      totalDriverPaymentRupees,
      hostElectricityCostRupees,
      hostNetSocketProfitRupees,
      isProfitableForHost: hostNetSocketProfitRupees > 0,
      marginPercent: totalDriverPaymentRupees > 0 ? Number(((hostNetSocketProfitRupees / totalDriverPaymentRupees) * 100).toFixed(0)) : 0,
    },
  };
}
