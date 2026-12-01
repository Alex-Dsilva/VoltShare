export type ServiceType = 'CHARGING_ONLY' | 'PARKING_ONLY' | 'PARKING_AND_CHARGING';

export type StationStatus = 'VERIFIED_WORKING' | 'UNVERIFIED' | 'POWER_OUTAGE' | 'PHANTOM_FLAGGED';

export type VerificationBadge = 'COMMUNITY_VERIFIED' | 'HOST_ACTIVE' | 'UNVERIFIED_PUBLIC';

export interface HostInfo {
  id: string;
  full_name: string;
  phone: string;
  is_commercial_host: boolean;
  gstin?: string;
  vahan_verified: boolean;
  ev_model?: string;
}

export interface Listing {
  id: string;
  title: string;
  address: string;
  latitude: number;
  longitude: number;
  corridor_name: string;
  highway_milestone_km?: number;
  services_offered: ServiceType;
  charging_price_per_hr: number; // in paise
  parking_price_per_hr: number;  // in paise
  min_price_cap: number;
  max_price_cap: number;
  status: StationStatus;
  verification_badge: VerificationBadge;
  reliability_score: number;
  socket_type: string;
  has_grounding: boolean;
  voltage_stabilizer: boolean;
  is_covered_parking: boolean;
  amenities: string[];
  host?: HostInfo;
  created_at: string;
  last_pinged_at?: string | null;
  hasRecentReports?: boolean;
  recentReportCount?: number;
  host_category?: string;
  host_category_label?: string;
  operating_timing?: {
    is_24_7: boolean;
    opening_time: string;
    closing_time: string;
    active_days: string[];
    timing_note?: string;
  };
  extension_cord?: {
    cord_provided_by: string;
    cord_length_meters: number;
    wire_gauge_sqmm: number;
    has_industrial_plug: boolean;
    max_reach_meters: number;
    safety_gauge_status: string;
  };
  smart_meter?: {
    is_equipped: boolean;
    model: string;
    accuracy_class?: string;
    monitored_parameters?: string[];
  };
  reservation_status?: 'AVAILABLE' | 'RESERVED';
  next_available_at?: string | null;
  measured_power_kw?: number;
  measured_voltage_v?: number;
}

export interface BackupStation {
  id: string;
  title: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  socketType: string;
  chargingPricePerHrPaise: number;
  chargingPricePerHrRupees: number;
  status: StationStatus;
  reliabilityScore: number;
  verificationBadge: VerificationBadge;
  hostName: string;
  amenities: string[];
  autoSwitchReady: boolean;
}

export interface BackupsResponse {
  targetStationId: string;
  targetStationTitle: string;
  targetCoordinates: {
    latitude: number;
    longitude: number;
  };
  requestedRadiusKm: number;
  effectiveRadiusKm: number;
  hasGuaranteedPair: boolean;
  backupCount: number;
  backupStations: BackupStation[];
}

export interface TaxQuote {
  serviceType: ServiceType;
  durationHours: number;
  isCommercialHost: boolean;
  pricingBreakdown: {
    baseChargingPaise: number;
    baseChargingRupees: string;
    baseParkingPaise: number;
    baseParkingRupees: string;
    bookingSubtotalPaise: number;
    bookingSubtotalRupees: string;
  };
  feesAndCommission: {
    platformCommissionRate: number;
    platformFeePaise: number;
    platformFeeRupees: string;
    isFloorCommissionApplied: boolean;
    gatewayFeeRecoveryPaise: number;
    gatewayFeeRecoveryRupees: string;
    serverCostPerTxnPaise: number;
  };
  gstBreakdown: {
    sacPlatform: string;
    gstOnPlatformFeePaise: number;
    gstOnPlatformFeeRupees: string;
    sacCharging: string;
    gstOnChargingFacilityPaise: number;
    gstOnChargingFacilityRupees: string;
    sacParking: string;
    gstOnParkingFacilityPaise: number;
    gstOnParkingFacilityRupees: string;
    totalGstPaise: number;
    totalGstRupees: string;
    gstExplanation: string;
  };
  totals: {
    totalAmountPaise: number;
    totalAmountRupees: string;
    hostPayoutPaise: number;
    hostPayoutRupees: string;
    netPlatformMarginPaise: number;
    netPlatformMarginRupees: string;
  };
  legalFramework: {
    deLicensedNotice: string;
    hostAgreementRequired: boolean;
    driverWaiverRequired: boolean;
  };
}

export interface DynamicPricingResult {
  baseRatePaise: number;
  surgeFactor: number;
  scarcityMultiplier: number;
  scarcityReason: string;
  rawCalculatedPrice: number;
  finalRecommendedPricePaise: number;
  finalPriceInRupees: number;
  floorPricePaise: number;
  ceilingPricePaise: number;
  capEnforced: 'NONE' | 'FLOOR_APPLIED' | 'CEILING_APPLIED';
}

export interface TrafficProjection {
  coordinates: {
    latitude: number;
    longitude: number;
  };
  nearestCorridorSegment: {
    name: string;
    corridorMilestoneKm: number;
    distanceFromCorridorCenterKm: number;
  };
  monthlyTrafficMetrics: {
    totalCorridorEvTrips: number;
    monthlyDriverImpressions: number;
    conversionRatePercent: number;
    projectedMonthlyBookings: number;
    avgSessionHours: number;
  };
  projectedFinancials: {
    hourlyRateRupees: number;
    grossMonthlyRevenueRupees: number;
    platformFeeRupees: number;
    netHostMonthlyEarningsRupees: number;
    annualizedHostEarningsRupees: number;
  };
  strategicAdvice: string;
}

export interface CrowdsourceReportPayload {
  listingId: string;
  userId?: string;
  reportType: 'WORKING' | 'OCCUPIED' | 'POWER_CUT' | 'BROKEN_SOCKET' | 'PHANTOM_STATION';
  comment?: string;
  gpsLatitude?: number;
  gpsLongitude?: number;
}

export interface RoutePlan {
  routingEngine: string;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  metrics: {
    roadDistanceKm: number;
    haversineDistKm: number;
    durationMinutes: number;
    highwayPavedKm: number;
    ruralVillageRoadKm: number;
    elevationClimbMeters: number;
  };
  batteryAnalysis: {
    evModel: string;
    batteryCapacityKwh: number;
    currentBatteryPercent: number;
    estimatedArrivalBatteryPercent: number;
    batteryPercentConsumed: number;
    totalEnergySpentKwh: number;
    isReachable: boolean;
    criticalWarning?: string | null;
  };
  routeCoordinates: [number, number][];
  instructions?: { instruction: string; distanceMeters: number }[];
}

export interface OnboardHostPayload {
  title: string;
  latitude: number;
  longitude: number;
  villageName: string;
  landmarkDescription: string;
  district?: string;
  hostCategory?: string;
  socketType: string;
  chargingPricePerHrPaise: number;
  parkingPricePerHrPaise: number;
  hasGrounding: boolean;
  hasSolarBackup: boolean;
  isCoveredParking: boolean;
  is24_7?: boolean;
  openingTime?: string;
  closingTime?: string;
  activeDays?: string[];
  timingNote?: string;
  cordProvidedBy?: string;
  cordLengthMeters?: number;
  wireGaugeMm2?: number;
  hasIndustrialPlug?: boolean;
  hostName: string;
  phone: string;
  vahanModel?: string;
}

export interface EvModelItem {
  id: string;
  category: string;
  brand: string;
  modelName: string;
  batteryCapacityKwh: number;
  usableCapacityKwh: number;
  maxAcChargingKw: number;
  socket15aMaxKw: number;
  defaultPlugType: string;
  supports15aHousehold: boolean;
  estimated15aChargingHours: number;
  recommendedExtensionGauge: string;
  avgEfficiencyWhPerKm: number;
  realWorldRangeKm: number;
}

export interface EvCalculationResult {
  vehicle: {
    id: string;
    brand: string;
    modelName: string;
    category: string;
    batteryCapacityKwh: number;
    maxAcChargingKw: number;
    plugType: string;
  };
  sessionParameters: {
    startSocPercent: number;
    targetSocPercent: number;
    unitsConsumedKwh: number;
    addedRangeKm: number;
  };
  electricalDelivery: {
    measuredSocketVoltage: number;
    socketMaxAmps: number;
    deliveredKw: number;
    voltageDropVolts: number;
    effectiveVoltageAtCar: number;
    extensionLengthMeters: number;
    extensionSafetyStatus: 'SAFE' | 'CAUTION' | 'DANGER';
    extensionAdvice: string;
    recommendedCable: string;
  };
  chargingTime: {
    totalHoursDecimal: number;
    hours: number;
    minutes: number;
    formattedTime: string;
  };
  spotEconomics: {
    hourlyRateRupees: number;
    totalDriverPaymentRupees: number;
    hostElectricityCostRupees: number;
    hostNetSocketProfitRupees: number;
    isProfitableForHost: boolean;
    marginPercent: number;
  };
}

export interface IotSocketTelemetry {
  listingId: string;
  timestamp: string;
  hardware: {
    model: string;
    firmware: string;
    relayState: string;
    wifiRssiDbm: number;
  };
  electricalReadings: {
    voltageV: number;
    currentA: number;
    activePowerKw: number;
    powerFactor: number;
    gridFrequencyHz: number;
    pinTemperatureC: number;
    earthResistanceOhms: number;
    isEarthContinuityValid: boolean;
  };
  sessionTelemetry: {
    isVehiclePluggedIn: boolean;
    isRelayEnergized: boolean;
    cumulativeUnitsKwh: number;
    sessionDurationMinutes: number;
    estimatedSessionHostCostRupees: number;
  };
  safetyDiagnostics: {
    voltageStatus: 'OPTIMAL' | 'LOW_VOLTAGE' | 'HIGH_SURGE';
    isThermalSafe: boolean;
    isGroundingCompliant: boolean;
    warningMessage: string | null;
    autoCutoffArmed: boolean;
  };
}
