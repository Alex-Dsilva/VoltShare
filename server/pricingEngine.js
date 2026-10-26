/**
 * Dynamic Pricing & Traffic Estimation Engine
 * 
 * Formula:
 * Recommended Price = Base Rate * Surge Factor * Scarcity Multiplier
 * 
 * Enforces:
 * - Host Floor Price: ₹20.00/hr (2000 paise) to cover baseline electricity/socket wear
 * - Host Ceiling Price: ₹120.00/hr (12000 paise) to prevent predatory pricing
 * - Corridor Surge Factor: Peak weekend departure/return travel on NH-275 / SH-17
 * - Scarcity Multiplier: Multiplied when distance to next functional charger > 15 km
 */

export const PRICING_LIMITS = {
  DEFAULT_FLOOR_PAISE: 2000,    // ₹20.00 / hr
  DEFAULT_CEILING_PAISE: 12000, // ₹120.00 / hr
  COMMISSION_RATE: 0.12,        // 12% platform commission
  MIN_COMMISSION_PAISE: 1000,   // ₹10.00 floor commission on micro-transactions
  GATEWAY_FEE_RATE: 0.02,       // 2% payment gateway fee
  SERVER_COST_PAISE: 200,       // ₹2.00 server cost per txn
};

/**
 * Calculate dynamic pricing recommendation
 * @param {Object} params
 * @param {number} params.baseRatePaise - Base socket price per hour in paise
 * @param {string} params.dayOfWeek - e.g. "FRIDAY", "SATURDAY", "SUNDAY", "WEEKDAY"
 * @param {number} params.hourOfDay - 0 to 23
 * @param {number} params.distanceToNextFunctionalKm - Distance to next verified operational charger
 * @param {boolean} params.isHolidaySeason - Long weekend / festival spike
 * @param {number} params.minPriceCapPaise - Custom host/platform floor
 * @param {number} params.maxPriceCapPaise - Custom host/platform ceiling
 */
export function calculateDynamicPrice({
  baseRatePaise = 3000,
  dayOfWeek = "SATURDAY",
  hourOfDay = 9,
  distanceToNextFunctionalKm = 8.5,
  isHolidaySeason = false,
  minPriceCapPaise = PRICING_LIMITS.DEFAULT_FLOOR_PAISE,
  maxPriceCapPaise = PRICING_LIMITS.DEFAULT_CEILING_PAISE,
}) {
  // 1. Calculate Surge Factor based on corridor traffic patterns
  let surgeFactor = 1.0;
  const day = dayOfWeek.toUpperCase();

  if (isHolidaySeason) {
    surgeFactor = 1.60; // Peak festival exodus (e.g. Dasara, Diwali, New Year)
  } else if (day === "FRIDAY" && hourOfDay >= 15 && hourOfDay <= 23) {
    surgeFactor = 1.35; // Weekend getaway departure from Bengaluru
  } else if (day === "SATURDAY" && hourOfDay >= 6 && hourOfDay <= 14) {
    surgeFactor = 1.50; // Heavy morning highway transit towards Mysuru & Ooty
  } else if (day === "SUNDAY" && hourOfDay >= 14 && hourOfDay <= 22) {
    surgeFactor = 1.45; // Sunday evening return rush to Bengaluru
  } else if (hourOfDay >= 23 || hourOfDay < 5) {
    surgeFactor = 0.85; // Night off-peak discount
  } else {
    surgeFactor = 1.05; // Normal daytime corridor transit
  }

  // 2. Calculate Scarcity Multiplier based on verified charging density
  let scarcityMultiplier = 1.0;
  let scarcityReason = "Dense charging network nearby (<= 5 km)";

  if (distanceToNextFunctionalKm > 25) {
    scarcityMultiplier = 1.65; // Critical gap (e.g. Bandipur buffer / Kalhatty Ghats)
    scarcityReason = "High Scarcity: No other functional charger within 25 km";
  } else if (distanceToNextFunctionalKm > 15) {
    scarcityMultiplier = 1.40; // Moderate gap along rural transit highway
    scarcityReason = "Moderate Scarcity: Next functional charger > 15 km away";
  } else if (distanceToNextFunctionalKm > 8) {
    scarcityMultiplier = 1.15;
    scarcityReason = "Mild Scarcity: Standard highway spacing";
  }

  // 3. Raw Recommended Price
  const rawCalculatedPrice = Math.round(baseRatePaise * surgeFactor * scarcityMultiplier);

  // 4. Enforce Floor and Ceiling Caps
  let finalRecommendedPrice = rawCalculatedPrice;
  let capEnforced = "NONE";

  if (rawCalculatedPrice < minPriceCapPaise) {
    finalRecommendedPrice = minPriceCapPaise;
    capEnforced = "FLOOR_APPLIED";
  } else if (rawCalculatedPrice > maxPriceCapPaise) {
    finalRecommendedPrice = maxPriceCapPaise;
    capEnforced = "CEILING_APPLIED";
  }

  return {
    baseRatePaise,
    surgeFactor: Number(surgeFactor.toFixed(2)),
    scarcityMultiplier: Number(scarcityMultiplier.toFixed(2)),
    scarcityReason,
    rawCalculatedPrice,
    finalRecommendedPricePaise: finalRecommendedPrice,
    finalPriceInRupees: finalRecommendedPrice / 100,
    floorPricePaise: minPriceCapPaise,
    ceilingPricePaise: maxPriceCapPaise,
    capEnforced,
  };
}
