/**
 * Legal, Compliance & Taxation Engine
 * 
 * Implements the Dual-Service Utility Marketplace:
 * - Service 1: PARKING_SPACE_RENTAL (Short-term real estate license)
 * - Service 2: ELECTRICAL_SOCKET_ACCESS (Facility usage fee, NOT electricity resale)
 * Under Ministry of Power guidelines, EV charging is de-licensed. The invoice is for
 * Facility Usage & Time rather than per-unit kWh resale.
 * 
 * Tax Structure:
 * - Platform Convenience Fee: 18% GST (SAC Code 9983 / ECO under Section 9(5) CGST Act)
 * - Charging Facility Service: 18% GST (SAC Code 998714) for commercial registered hosts.
 *   For small unregistered hosts (< ₹20L/yr), platform acts as facilitator/commission agent.
 * - Platform Commission: 12% to 15%
 * - Gateway Fee: 2% (Razorpay / UPI interchange)
 * - Platform Floor Commission: ₹10.00 (1000 paise) minimum
 */

export const SAC_CODES = {
  ECO_CONVENIENCE_FEE: {
    code: "9983",
    description: "Other information technology and telecommunication services / ECO Facilitation (CGST Sec 9(5))",
    gstRate: 0.18,
  },
  EV_CHARGING_FACILITY: {
    code: "998714",
    description: "Maintenance and repair services of motor vehicles / EV charging facility usage fee",
    gstRate: 0.18,
  },
  PARKING_SPACE_LICENSE: {
    code: "997212",
    description: "Rental or leasing services involving own or leased non-residential property (Parking space)",
    gstRate: 0.18,
  },
};

/**
 * Calculates itemized quote, GST breakdown, and platform profitability margins
 * @param {Object} params
 * @param {string} params.serviceType - "CHARGING_ONLY", "PARKING_ONLY", "PARKING_AND_CHARGING"
 * @param {number} params.chargingPricePerHourPaise - Hourly charging facility rate in paise
 * @param {number} params.parkingPricePerHourPaise - Hourly parking license rate in paise
 * @param {number} params.durationHours - Duration of booking in hours
 * @param {boolean} params.isCommercialHost - Whether host is GST registered (SAC 998714 applicable)
 * @param {number} params.commissionRate - Platform commission rate (default 0.12 = 12%)
 */
export function calculateTaxAndMargin({
  serviceType = "PARKING_AND_CHARGING",
  chargingPricePerHourPaise = 3000,
  parkingPricePerHourPaise = 2000,
  durationHours = 2,
  isCommercialHost = false,
  commissionRate = 0.12,
}) {
  // 1. Calculate Base Service Subtotals (in Paise)
  let baseChargingPaise = 0;
  let baseParkingPaise = 0;

  if (serviceType === "CHARGING_ONLY" || serviceType === "PARKING_AND_CHARGING") {
    baseChargingPaise = Math.round(chargingPricePerHourPaise * durationHours);
  }

  if (serviceType === "PARKING_ONLY" || serviceType === "PARKING_AND_CHARGING") {
    baseParkingPaise = Math.round(parkingPricePerHourPaise * durationHours);
  }

  const bookingSubtotalPaise = baseChargingPaise + baseParkingPaise;

  // 2. Profitability & Commission Calculation
  let calculatedCommissionPaise = Math.round(bookingSubtotalPaise * commissionRate);
  const floorCommissionPaise = 1000; // ₹10.00 Floor Commission
  let isFloorCommissionApplied = false;

  if (calculatedCommissionPaise < floorCommissionPaise) {
    calculatedCommissionPaise = floorCommissionPaise;
    isFloorCommissionApplied = true;
  }

  const platformFeePaise = calculatedCommissionPaise;

  // 3. Gateway Fee Recovery (2% interchange on gross before tax)
  const gatewayFeeRecoveryPaise = Math.round((bookingSubtotalPaise + platformFeePaise) * 0.02);

  // 4. GST Computation
  // A. Platform Convenience Fee GST (SAC 9983, 18% CGST 9% + SGST 9%)
  const gstOnPlatformFeePaise = Math.round(platformFeePaise * SAC_CODES.ECO_CONVENIENCE_FEE.gstRate);

  // B. Facility Service GST (SAC 998714 / 997212)
  // For Commercial Hosts: 18% GST billed on charging/parking service
  // For Unregistered Micro-Hosts: exempt/unregistered under ₹20L threshold (facilitator model)
  let gstOnChargingFacilityPaise = 0;
  let gstOnParkingFacilityPaise = 0;

  if (isCommercialHost) {
    gstOnChargingFacilityPaise = Math.round(baseChargingPaise * SAC_CODES.EV_CHARGING_FACILITY.gstRate);
    gstOnParkingFacilityPaise = Math.round(baseParkingPaise * SAC_CODES.PARKING_SPACE_LICENSE.gstRate);
  }

  const totalGstPaise = gstOnPlatformFeePaise + gstOnChargingFacilityPaise + gstOnParkingFacilityPaise;

  // 5. Total Driver Amount Payable (Paise)
  const totalAmountPaise = bookingSubtotalPaise + platformFeePaise + gatewayFeeRecoveryPaise + totalGstPaise;

  // 6. Host Payout Computation
  // Host receives their base rate plus any facility GST they must remit if registered
  const hostPayoutPaise = bookingSubtotalPaise + (isCommercialHost ? (gstOnChargingFacilityPaise + gstOnParkingFacilityPaise) : 0);

  // 7. Net Platform Profit Margin
  const serverCostPerTxnPaise = 200; // ₹2.00
  const netPlatformMarginPaise = platformFeePaise - gatewayFeeRecoveryPaise - serverCostPerTxnPaise;

  return {
    serviceType,
    durationHours,
    isCommercialHost,
    pricingBreakdown: {
      baseChargingPaise,
      baseChargingRupees: (baseChargingPaise / 100).toFixed(2),
      baseParkingPaise,
      baseParkingRupees: (baseParkingPaise / 100).toFixed(2),
      bookingSubtotalPaise,
      bookingSubtotalRupees: (bookingSubtotalPaise / 100).toFixed(2),
    },
    feesAndCommission: {
      platformCommissionRate: commissionRate,
      platformFeePaise,
      platformFeeRupees: (platformFeePaise / 100).toFixed(2),
      isFloorCommissionApplied,
      gatewayFeeRecoveryPaise,
      gatewayFeeRecoveryRupees: (gatewayFeeRecoveryPaise / 100).toFixed(2),
      serverCostPerTxnPaise,
    },
    gstBreakdown: {
      sacPlatform: SAC_CODES.ECO_CONVENIENCE_FEE.code,
      gstOnPlatformFeePaise,
      gstOnPlatformFeeRupees: (gstOnPlatformFeePaise / 100).toFixed(2),
      sacCharging: SAC_CODES.EV_CHARGING_FACILITY.code,
      gstOnChargingFacilityPaise,
      gstOnChargingFacilityRupees: (gstOnChargingFacilityPaise / 100).toFixed(2),
      sacParking: SAC_CODES.PARKING_SPACE_LICENSE.code,
      gstOnParkingFacilityPaise,
      gstOnParkingFacilityRupees: (gstOnParkingFacilityPaise / 100).toFixed(2),
      totalGstPaise,
      totalGstRupees: (totalGstPaise / 100).toFixed(2),
      gstExplanation: isCommercialHost
        ? "GST 18% charged on both Platform Convenience Fee (SAC 9983) and Facility Usage (SAC 998714 / 997212) for registered commercial host."
        : "GST 18% charged strictly on Platform Convenience Fee (SAC 9983, Sec 9(5) CGST Act). Micro-host service billed under facilitator model (< ₹20L/yr threshold).",
    },
    totals: {
      totalAmountPaise,
      totalAmountRupees: (totalAmountPaise / 100).toFixed(2),
      hostPayoutPaise,
      hostPayoutRupees: (hostPayoutPaise / 100).toFixed(2),
      netPlatformMarginPaise,
      netPlatformMarginRupees: (netPlatformMarginPaise / 100).toFixed(2),
    },
    legalFramework: {
      deLicensedNotice: "In accordance with Ministry of Power (MoP) Notification, charging of EV batteries is a de-licensed utility activity. Billed strictly as socket facility & time access.",
      hostAgreementRequired: true,
      driverWaiverRequired: true,
    },
  };
}
