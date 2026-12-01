/**
 * Phantom Charger Verification & Map Accuracy Engine
 * 
 * Multi-Layer Verification Badges:
 * - COMMUNITY_VERIFIED: >= 2 drivers checked in via QR/GPS in the last 7 days.
 * - HOST_ACTIVE: Host completed an in-app ping test within 24 hours.
 * - UNVERIFIED_PUBLIC: Scraped or third-party public CPO data (warning banner).
 * 
 * Crowdsourced Status & Auto-Flagging Protocol:
 * - Statuses: "Working", "Occupied", "Power Cut", "Broken Socket", "Phantom Station"
 * - Reward: Driver earns 50 Green Points (+ ₹25 platform charging credit).
 * - Auto-Flagging: If 3 consecutive reports mark "Non-Functional" or "Phantom",
 *   automatically drop reliability score to 0%, set status to PHANTOM_FLAGGED or POWER_OUTAGE,
 *   and route traffic to nearest functional backup sockets.
 */

export const BADGES = {
  COMMUNITY_VERIFIED: "COMMUNITY_VERIFIED",
  HOST_ACTIVE: "HOST_ACTIVE",
  UNVERIFIED_PUBLIC: "UNVERIFIED_PUBLIC",
};

export const STATION_STATUS = {
  VERIFIED_WORKING: "VERIFIED_WORKING",
  POWER_OUTAGE: "POWER_OUTAGE",
  PHANTOM_FLAGGED: "PHANTOM_FLAGGED",
  UNVERIFIED: "UNVERIFIED",
};

export const REPORT_TYPES = {
  WORKING: "WORKING",
  OCCUPIED: "OCCUPIED",
  POWER_CUT: "POWER_CUT",
  BROKEN_SOCKET: "BROKEN_SOCKET",
  PHANTOM_STATION: "PHANTOM_STATION",
};

/**
 * Evaluates station verification badge based on ping history and check-ins
 * @param {Object} listing
 * @param {Array} reports
 * @param {Array} pings
 */
export function computeVerificationBadge(listing, reports = [], pings = []) {
  const now = Date.now();
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

  // Check 1: Host Active (ping within 24 hours)
  const lastPing = pings.find(p => p.listing_id === listing.id);
  const isHostActive = lastPing && (now - new Date(lastPing.ping_timestamp).getTime()) <= TWENTY_FOUR_HOURS_MS;

  // Check 2: Community Verified (>= 2 positive check-ins in last 7 days)
  const recentValidCheckins = reports.filter(r => 
    r.listing_id === listing.id &&
    r.is_operational &&
    !r.is_phantom &&
    (now - new Date(r.created_at).getTime()) <= SEVEN_DAYS_MS
  );

  if (recentValidCheckins.length >= 2) {
    return BADGES.COMMUNITY_VERIFIED;
  }

  if (isHostActive) {
    return BADGES.HOST_ACTIVE;
  }

  return listing.verification_badge || BADGES.UNVERIFIED_PUBLIC;
}

/**
 * Process a crowdsourced station status report
 * @param {Object} listing - The target listing
 * @param {Array} allReportsForListing - History of reports for this listing
 * @param {Object} newReport - The newly submitted report
 */
export function processCrowdsourceReport(listing, allReportsForListing, newReport) {
  const updatedReports = [newReport, ...allReportsForListing];
  
  // Sort reports newest first
  const sortedReports = [...updatedReports].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  // Take the last 2 reports (2 Customer takedown rule)
  const last2Reports = sortedReports.slice(0, 2);

  // Check if 2 consecutive Customer (C) reports mark station as non-functional or phantom
  const isNonFunctional = (r) => 
    r.is_phantom || 
    !r.is_operational || 
    r.report_type === REPORT_TYPES.PHANTOM_STATION || 
    r.report_type === REPORT_TYPES.BROKEN_SOCKET || 
    r.report_type === REPORT_TYPES.POWER_CUT;

  const consecutiveFailures = last2Reports.length >= 2 && last2Reports.every(isNonFunctional);

  let updatedReliability = listing.reliability_score;
  let updatedStatus = listing.status;
  let alertMessage = null;
  let routeTrafficAway = false;
  let needsFieldVerification = false;

  if (consecutiveFailures) {
    // Drop reliability score to 0%, delist from active map, and dispatch freelancer/field team
    updatedReliability = 0.0;
    const hasPhantom = last2Reports.some(r => r.is_phantom || r.report_type === REPORT_TYPES.PHANTOM_STATION);
    updatedStatus = hasPhantom ? STATION_STATUS.PHANTOM_FLAGGED : STATION_STATUS.POWER_OUTAGE;
    routeTrafficAway = true;
    needsFieldVerification = true;
    alertMessage = hasPhantom 
      ? "DELISTED: 2 consecutive Customers flagged this station as PHANTOM. Listed down & queued for Field Team / Freelancer verification."
      : "DELISTED: 2 consecutive Customers reported not working. Listed down & queued for Field Team / Freelancer inspection.";
  } else if (!newReport.is_operational || newReport.is_phantom) {
    // Single negative report degrades reliability score proportionally
    updatedReliability = Math.max(0.25, Number((updatedReliability - 0.35).toFixed(2)));
    alertMessage = "1 Customer reported an issue. 1 more negative report will delist this station for field audit.";
  } else if (newReport.is_operational) {
    // Positive report restores reliability
    updatedReliability = Math.min(1.0, Number((updatedReliability + 0.20).toFixed(2)));
    if (updatedReliability >= 0.70 && updatedStatus !== STATION_STATUS.VERIFIED_WORKING) {
      updatedStatus = STATION_STATUS.VERIFIED_WORKING;
    }
    alertMessage = "Operational status confirmed by driver. Reliability updated.";
  }

  return {
    updatedReliability,
    updatedStatus,
    consecutiveFailures,
    routeTrafficAway,
    needsFieldVerification,
    alertMessage,
    rewardPointsAwarded: 50, // 50 Green Points credited to driver
    walletCreditRupees: 25,
  };
}
