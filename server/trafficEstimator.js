/**
 * Highway Corridor EV Traffic Volume & Host Earnings Estimator
 * 
 * Specifically calibrated for the ~280 km Bengaluru to Ooty corridor
 * (NH-275 / Mysuru Expressway / NH-766 / Gundlupet / Bandipur / Masinagudi / Ooty Ghats).
 * 
 * Ingests corridor traffic metrics:
 * - Weekly EV transit volume: ~4,500 - 6,500 active EV journeys
 * - Peak weekend surges (Friday afternoon - Sunday night)
 * - Critical choke points (Bidadi, Ramanagara, Channapatna, Mandya, Srirangapatna,
 *   Mysuru ORR, Nanjangud, Gundlupet, Bandipur forest checkpost, Kalhatty hairpins, Ooty town)
 */

export const CORRIDOR_WAYPOINTS = [
  { name: "Bengaluru (NICE Road Junction)", km: 0, lat: 12.8711, lng: 77.4660, evDensity: 1.0 },
  { name: "Bidadi (Industrial Pitstop)", km: 32, lat: 12.7972, lng: 77.3876, evDensity: 0.95 },
  { name: "Ramanagara (Highway Food Hub)", km: 48, lat: 12.7214, lng: 77.2799, evDensity: 0.92 },
  { name: "Channapatna (Transit Hub)", km: 60, lat: 12.6518, lng: 77.2089, evDensity: 0.88 },
  { name: "Maddur (Bypass Rest Node)", km: 82, lat: 12.5841, lng: 77.0456, evDensity: 0.85 },
  { name: "Mandya (Expressway Midpoint)", km: 99, lat: 12.5244, lng: 76.8958, evDensity: 0.84 },
  { name: "Srirangapatna (Heritage Transit)", km: 124, lat: 12.4238, lng: 76.6953, evDensity: 0.89 },
  { name: "Mysuru Outer Ring Road / Highway Exit", km: 143, lat: 12.3051, lng: 76.6552, evDensity: 0.94 },
  { name: "Nanjangud (NH-766 Pilgrimage Node)", km: 168, lat: 12.1192, lng: 76.6811, evDensity: 0.80 },
  { name: "Gundlupet (Last Hub before Forest)", km: 205, lat: 11.8083, lng: 76.6896, evDensity: 0.91 },
  { name: "Bandipur National Park Border", km: 228, lat: 11.6663, lng: 76.6331, evDensity: 0.86 },
  { name: "Mudumalai / Masinagudi Foothills", km: 247, lat: 11.5724, lng: 76.6433, evDensity: 0.82 },
  { name: "Kalhatty 36 Hairpin Base", km: 262, lat: 11.4722, lng: 76.6833, evDensity: 0.78 },
  { name: "Ooty (Udhagamandalam Town & Lake)", km: 278, lat: 11.4102, lng: 76.6950, evDensity: 0.92 },
];

/**
 * Estimate monthly driver impressions, bookings, and host net income
 * @param {Object} params
 * @param {number} params.latitude - Host geo latitude
 * @param {number} params.longitude - Host geo longitude
 * @param {string} params.socketType - "15A_3PIN", "16A_COMMANDO", "TYPE_2_7KW", "SMART_3KW"
 * @param {number} params.hourlyRateRupees - Proposed hourly charging rate
 * @param {number} params.parkingSpots - Number of parking/charging slots
 * @param {boolean} params.offersParking - Whether parking is monetized
 */
export function estimateCorridorTrafficAndRevenue({
  latitude = 12.5244,
  longitude = 76.8958,
  socketType = "15A_3PIN",
  hourlyRateRupees = 40,
  parkingSpots = 1,
  offersParking = true,
}) {
  // 1. Find nearest corridor waypoint
  let nearestWaypoint = CORRIDOR_WAYPOINTS[0];
  let minDistanceKm = 999999;

  for (const wp of CORRIDOR_WAYPOINTS) {
    const dLat = (wp.lat - latitude) * 111;
    const dLng = (wp.lng - longitude) * 111 * Math.cos(latitude * (Math.PI / 180));
    const dist = Math.sqrt(dLat * dLat + dLng * dLng);
    if (dist < minDistanceKm) {
      minDistanceKm = dist;
      nearestWaypoint = wp;
    }
  }

  // 2. Highway corridor base monthly transit metrics
  // ~5,200 EV trips weekly on Bengaluru-Ooty corridor => ~22,500 monthly EV trips
  const baseMonthlyEvCorridorTrips = 22500;

  // Proximity drop-off: if host is right on the highway (<= 1 km), capture rate is 100% of waypoint flow
  // If host is 5 km off highway, visibility drops exponentially
  const proximityVisibilityFactor = Math.max(0.15, Math.exp(-0.35 * minDistanceKm));

  // Monthly Driver Impressions on the platform map for this coordinate
  const monthlyDriverImpressions = Math.round(
    baseMonthlyEvCorridorTrips * nearestWaypoint.evDensity * proximityVisibilityFactor
  );

  // Conversion rate to actual bookings (typically 2.8% to 5.2% based on hardware desirability)
  let hardwareConversionBoost = 1.0;
  if (socketType === "TYPE_2_7KW") hardwareConversionBoost = 1.45;
  if (socketType === "16A_COMMANDO") hardwareConversionBoost = 1.25;
  if (socketType === "SMART_3KW") hardwareConversionBoost = 1.15;

  const baselineConversionRate = 0.038 * hardwareConversionBoost;
  const projectedMonthlyBookings = Math.max(
    8,
    Math.round(monthlyDriverImpressions * baselineConversionRate * Math.min(parkingSpots, 3) * 0.25)
  );

  // Average charging/parking duration per booking (hours)
  // Highway pitstops usually average 2.5 hours on 15A/16A (giving ~30-40% top-up) or 4 hours overnight homestays
  const avgSessionHours = nearestWaypoint.km > 200 ? 3.5 : 2.5;

  // Revenue projections
  const grossMonthlyRevenueRupees = projectedMonthlyBookings * avgSessionHours * hourlyRateRupees;
  
  // Platform Commission (12%)
  const platformFeeRupees = grossMonthlyRevenueRupees * 0.12;
  
  // Net Host Monthly Take-Home
  const netHostMonthlyEarningsRupees = grossMonthlyRevenueRupees - platformFeeRupees;

  // Annualized Host Earnings
  const annualizedHostEarningsRupees = netHostMonthlyEarningsRupees * 12;

  // Strategic Highway Insights
  let strategicAdvice = "Strategic highway corridor location with strong weekend EV flow.";
  if (nearestWaypoint.km >= 168 && nearestWaypoint.km <= 228) {
    strategicAdvice = "CRITICAL HIGH-VALUE ZONE: Gundlupet / Bandipur junction is the final charging opportunity before the night-traffic forest curfew and nilgiri mountain climb. Extremely high demand!";
  } else if (nearestWaypoint.km > 250) {
    strategicAdvice = "HIGH MOUNTAIN NODE: Masinagudi & Ooty Ghats. EV drivers need charging after steep battery drain during the 36-hairpin climb.";
  } else if (nearestWaypoint.km <= 60) {
    strategicAdvice = "FAST HIGHWAY CORRIDOR: High volume of morning breakfast pitstops from Bengaluru tech professionals.";
  }

  return {
    coordinates: { latitude, longitude },
    nearestCorridorSegment: {
      name: nearestWaypoint.name,
      corridorMilestoneKm: nearestWaypoint.km,
      distanceFromCorridorCenterKm: Number(minDistanceKm.toFixed(1)),
    },
    monthlyTrafficMetrics: {
      totalCorridorEvTrips: baseMonthlyEvCorridorTrips,
      monthlyDriverImpressions,
      conversionRatePercent: Number((baselineConversionRate * 100).toFixed(1)),
      projectedMonthlyBookings,
      avgSessionHours,
    },
    projectedFinancials: {
      hourlyRateRupees,
      grossMonthlyRevenueRupees: Math.round(grossMonthlyRevenueRupees),
      platformFeeRupees: Math.round(platformFeeRupees),
      netHostMonthlyEarningsRupees: Math.round(netHostMonthlyEarningsRupees),
      annualizedHostEarningsRupees: Math.round(annualizedHostEarningsRupees),
    },
    strategicAdvice,
  };
}
