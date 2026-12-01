import React, { useState, useEffect } from 'react';
import {
  Zap,
  MapPin,
  Search,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Compass,
  Car,
  Clock,
  Plug,
  ShieldCheck,
  ArrowRight,
  Battery,
} from 'lucide-react';
import { Navbar, AndroidBottomNav } from './components/Navbar';
import { CorridorMap } from './components/CorridorMap';
import { StationDetailDrawer } from './components/StationDetailDrawer';
import { BookingModal } from './components/BookingModal';
import { CrowdsourceReportModal } from './components/CrowdsourceReportModal';
import { HostPingTestModal } from './components/HostPingTestModal';
import { DropPinOnboardingModal } from './components/DropPinOnboardingModal';
import { DynamicPricingSimulator } from './components/DynamicPricingSimulator';
import { HostTrafficEstimator } from './components/HostTrafficEstimator';
import { LegalTechHub } from './components/LegalTechHub';
import { EvChargingCalculator } from './components/EvChargingCalculator';
import { ProviderDashboard } from './components/ProviderDashboard';
import { FreelancerPortal } from './components/FreelancerPortal';
import { Listing, BackupStation, RoutePlan } from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<string>('explore');
  const [toolsSubTab, setToolsSubTab] = useState<'vehicles' | 'pricing' | 'estimator' | 'legal'>('vehicles');
  const [listings, setListings] = useState<Listing[]>([]);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [backupStations, setBackupStations] = useState<BackupStation[]>([]);
  const [isLoadingBackups, setIsLoadingBackups] = useState<boolean>(false);

  // Route & Range State
  const [activeRoutePlan, setActiveRoutePlan] = useState<RoutePlan | null>(null);
  const [isCalculatingRoute, setIsCalculatingRoute] = useState<boolean>(false);
  const [safeTripPlan, setSafeTripPlan] = useState<any | null>(null);
  const [isLoadingSafeTrip, setIsLoadingSafeTrip] = useState<boolean>(false);

  // Vehicle & Return Limit State
  const [selectedVehicle, setSelectedVehicle] = useState<string>('Ola S1 Pro Gen 2');
  const [vehicleBatteryPercent, setVehicleBatteryPercent] = useState<number>(80);
  const [destinationDistanceKm, setDestinationDistanceKm] = useState<number>(65);
  const [rangeBoundaryResult, setRangeBoundaryResult] = useState<any | null>(null);
  const [mileageKm, setMileageKm] = useState<number>(42);
  const [mileageSocUsed, setMileageSocUsed] = useState<number>(35);
  const [mileageSavedMsg, setMileageSavedMsg] = useState<string | null>(null);

  // Explore Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [corridorFilter, setCorridorFilter] = useState<string>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);

  // Modals
  const [isBookingModalOpen, setIsBookingModalOpen] = useState<boolean>(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [isPingModalOpen, setIsPingModalOpen] = useState<boolean>(false);
  const [isDropPinModalOpen, setIsDropPinModalOpen] = useState<boolean>(false);

  // Rewards
  const [driverPoints, setDriverPoints] = useState<number>(150);
  const [driverWallet, setDriverWallet] = useState<number>(75);

  const fetchListings = async () => {
    try {
      const response = await fetch('/api/listings');
      const data = await response.json();
      setListings(data.listings || []);
      if (!selectedListing && data.listings?.length > 0) {
        setSelectedListing(data.listings[0]);
      }
    } catch (err) {
      console.error('Failed to load listings:', err);
    }
  };

  useEffect(() => {
    fetchListings();
  }, []);

  useEffect(() => {
    if (!selectedListing) {
      setBackupStations([]);
      return;
    }
    const fetchBackups = async () => {
      setIsLoadingBackups(true);
      try {
        const response = await fetch(`/api/listings/${selectedListing.id}/backups?radiusKm=5.0`);
        const data = await response.json();
        setBackupStations(data.backupStations || []);
      } catch (err) {
        console.error('Failed to load backups:', err);
      } finally {
        setIsLoadingBackups(false);
      }
    };
    fetchBackups();
  }, [selectedListing]);

  const handleSelectStation = (listing: Listing) => {
    setSelectedListing(listing);
    setActiveRoutePlan(null);
    setIsDrawerOpen(true);
  };

  const handleSelectBackup = (backup: BackupStation) => {
    const fullListing = listings.find((l) => l.id === backup.id);
    if (fullListing) {
      setSelectedListing(fullListing);
      setActiveRoutePlan(null);
    }
  };

  const handleCalculateRoute = async (targetListing: Listing, evModel: string) => {
    setIsCalculatingRoute(true);
    try {
      const response = await fetch('/api/route/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originLat: 12.8985,
          originLng: 77.482,
          destLat: targetListing.latitude,
          destLng: targetListing.longitude,
          evModelKey: evModel,
          currentBatteryPercent: vehicleBatteryPercent,
        }),
      });
      const plan: RoutePlan = await response.json();
      setActiveRoutePlan(plan);
      setIsDrawerOpen(false);
    } catch (err) {
      console.error('Failed to compute route:', err);
    } finally {
      setIsCalculatingRoute(false);
    }
  };

  const handleCalculateSafeTrip = async () => {
    setIsLoadingSafeTrip(true);
    try {
      const response = await fetch('/api/route/safe-trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: 'Bengaluru',
          destination: 'Ooty',
          startingSocPercent: vehicleBatteryPercent,
          currentRangeKm: 110,
          totalDistanceKm: 270,
          evModelKey: 'OLA_S1_PRO',
        }),
      });
      const data = await response.json();
      setSafeTripPlan(data);
    } catch (err) {
      console.error('Failed to compute safe trip route:', err);
    } finally {
      setIsLoadingSafeTrip(false);
    }
  };

  const handleCheckRangeBoundary = async () => {
    try {
      const res = await fetch('/api/route/range-boundary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evModelKey: selectedVehicle.includes('Ather')
            ? 'ATHER_450X'
            : selectedVehicle.includes('Tata')
            ? 'TATA_PUNCH_EV'
            : 'OLA_S1_PRO',
          currentSocPercent: vehicleBatteryPercent,
          destinationDistanceKm,
        }),
      });
      const data = await res.json();
      setRangeBoundaryResult(data);
    } catch (err) {
      console.error('Range boundary check failed:', err);
    }
  };

  const handleLogRealMileage = async () => {
    setMileageSavedMsg(null);
    try {
      const res = await fetch('/api/ev/telemetry-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evModel: selectedVehicle,
          distanceDrivenKm: mileageKm,
          socUsedPercent: mileageSocUsed,
          permissionGranted: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMileageSavedMsg(data.message);
      }
    } catch (err) {
      console.error('Mileage feedback failed:', err);
    }
  };

  const handleReportSubmitted = (result: any) => {
    if (result?.driverReward) {
      setDriverPoints(result.driverReward.totalPoints);
      setDriverWallet((prev) => prev + result.driverReward.walletCreditRupees);
    }
    fetchListings();
  };

  const handleHostOnboarded = (newListing: Listing) => {
    setListings((prev) => [newListing, ...prev]);
    setSelectedListing(newListing);
  };

  const filteredListings = listings.filter((l) => {
    const matchesSearch =
      l.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.socket_type.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCorridor =
      corridorFilter === 'ALL' ||
      (l.corridor_name || '').toLowerCase().includes(corridorFilter.toLowerCase());
    const matchesService =
      serviceFilter === 'ALL' ||
      l.services_offered === serviceFilter ||
      l.services_offered === 'PARKING_AND_CHARGING';
    const matchesVerified = !verifiedOnly || l.status === 'VERIFIED_WORKING';
    return matchesSearch && matchesCorridor && matchesService && matchesVerified;
  });

  const handleTabChange = (tab: string) => {
    if (['vehicles', 'pricing', 'estimator', 'legal'].includes(tab)) {
      setToolsSubTab(tab as any);
      setActiveTab('tools');
    } else {
      setActiveTab(tab);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center font-sans text-slate-900">
      {/* Android Mobile App Viewport Shell */}
      <div className="w-full max-w-[440px] min-h-screen bg-[#f8fafc] flex flex-col relative md:border-x md:border-slate-200 md:shadow-xl">
        <Navbar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          driverPoints={driverPoints}
          driverWallet={driverWallet}
          onOpenPingModal={() => setIsPingModalOpen(true)}
          onOpenOnboardModal={() => setIsDropPinModalOpen(true)}
        />

        <main className="flex-1 pb-4">
          {/* 1. EXPLORE TAB: Map-First Android Experience */}
          {activeTab === 'explore' && (
            <div className="px-3.5 pt-3 space-y-3">
              {/* Customer (C) Primary Choice: Charging Plug vs Parking Space */}
              <div
                role="tablist"
                aria-label="Service selection"
                className="grid grid-cols-3 gap-1 p-1 bg-white rounded-xl border border-slate-200"
              >
                <button
                  onClick={() => setServiceFilter('CHARGING_ONLY')}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    serviceFilter === 'CHARGING_ONLY'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Charging</span>
                </button>
                <button
                  onClick={() => setServiceFilter('PARKING_ONLY')}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    serviceFilter === 'PARKING_ONLY'
                      ? 'bg-blue-700 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Car className="w-3.5 h-3.5" />
                  <span>Parking</span>
                </button>
                <button
                  onClick={() => setServiceFilter('ALL')}
                  className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    serviceFilter === 'ALL'
                      ? 'bg-blue-700 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Both</span>
                </button>
              </div>

              {/* Search Bar + Horizontal Filter Chips */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    placeholder="Search area, village, or socket..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-11 bg-white border border-slate-200 rounded-xl pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    onClick={() => setVerifiedOnly(!verifiedOnly)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap border transition-colors ${
                      verifiedOnly
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Verified Only</span>
                  </button>

                  {[
                    { id: 'ALL', label: 'All Areas' },
                    { id: 'Rural', label: 'Rural PMGSY' },
                    { id: 'Expressway', label: 'NH-275' },
                    { id: 'Mysuru', label: 'Mysuru' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      onClick={() => setCorridorFilter(chip.id)}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
                        corridorFilter === chip.id
                          ? 'bg-blue-50 border-blue-300 text-blue-800'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Interactive Map */}
              <div className="h-[280px] rounded-xl overflow-hidden border border-slate-200 relative z-0">
                <CorridorMap
                  listings={filteredListings}
                  selectedListing={selectedListing}
                  onSelectListing={handleSelectStation}
                  backupStations={backupStations}
                  activeRoutePlan={activeRoutePlan}
                  onClearRoute={() => setActiveRoutePlan(null)}
                />
              </div>

              {/* Nearby Available Sockets & Parking List */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-sm font-bold text-slate-900">
                    Nearby Outlets &amp; Parking ({filteredListings.length})
                  </h2>
                  <span className="text-xs font-semibold text-blue-700">
                    Tap to reserve
                  </span>
                </div>

                <div className="space-y-2">
                  {filteredListings.map((l) => {
                    const isSelected = selectedListing?.id === l.id;
                    const isReserved = l.reservation_status === 'RESERVED';
                    const isParkingOnly = l.services_offered === 'PARKING_ONLY';
                    const priceRupees = isParkingOnly
                      ? (l.parking_price_per_hr / 100).toFixed(0)
                      : (l.charging_price_per_hr / 100).toFixed(0);
                    const cordLabel = !isParkingOnly
                      ? l.extension_cord?.cord_provided_by === 'DRIVER_MUST_BRING'
                        ? `Ext ${l.extension_cord?.cord_length_meters || 10}m needed`
                        : l.extension_cord?.cord_length_meters
                        ? `${l.extension_cord.cord_length_meters}m cord`
                        : 'Wall socket'
                      : 'Parking bay';

                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => handleSelectStation(l)}
                        className={`w-full text-left p-3.5 rounded-xl border bg-white transition-all ${
                          isSelected
                            ? 'border-blue-600 ring-1 ring-blue-600/20'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-[14px] font-semibold text-slate-900 truncate">
                                {l.title}
                              </h3>
                              {l.verification_badge === 'COMMUNITY_VERIFIED' && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-slate-500 truncate mt-0.5">{l.address}</p>
                          </div>

                          <div className="text-right flex-shrink-0 tabular-nums">
                            <div className="text-sm font-bold text-slate-900">
                              ₹{priceRupees}
                              <span className="text-[11px] font-medium text-slate-500">/hr</span>
                            </div>
                            <div className="text-[11px] font-semibold text-emerald-700">
                              {Math.round(l.reliability_score * 100)}% verified
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-slate-100">
                          <div className="flex items-center gap-2 text-[11px] text-slate-600 truncate">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${
                                isReserved
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isReserved ? 'bg-blue-600' : 'bg-emerald-600'
                                }`}
                              />
                              {isReserved
                                ? `Reserved · ${
                                    l.next_available_at
                                      ? new Date(l.next_available_at).toLocaleTimeString([], {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                      : 'Soon'
                                  }`
                                : 'Available'}
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="truncate">
                              {l.operating_timing?.is_24_7
                                ? '24/7'
                                : `${l.operating_timing?.opening_time || '06:00'}–${
                                    l.operating_timing?.closing_time || '23:00'
                                  }`}
                            </span>
                            <span className="text-slate-400">•</span>
                            <span className="truncate">{cordLabel}</span>
                          </div>

                          <ChevronRight className="w-4 h-4 text-blue-700 flex-shrink-0" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 2. TRIP TAB: Google Maps for EV (Return Limit + Safe Corridor + Real Range) */}
          {activeTab === 'trip' && (
            <div className="px-3.5 pt-3 space-y-3.5">
              {/* Active EV & SoC */}
              <div className="clean-card p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Battery className="w-4 h-4 text-emerald-600" />
                  <span>Your EV &amp; Battery</span>
                </h2>
                <select
                  value={selectedVehicle}
                  onChange={(e) => setSelectedVehicle(e.target.value)}
                  className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 text-sm font-semibold text-slate-900"
                >
                  <option value="Ola S1 Pro Gen 2">Ola S1 Pro Gen 2 (4.0 kWh)</option>
                  <option value="Ather 450X Gen 3">Ather 450X Gen 3 (3.7 kWh)</option>
                  <option value="Simple One Extreme">Simple One (5.0 kWh)</option>
                  <option value="Tata Punch EV">Tata Punch EV (35 kWh)</option>
                  <option value="MG Comet EV">MG Comet EV (17.3 kWh)</option>
                </select>
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                    <span>Current Charge</span>
                    <span className="font-mono text-emerald-700 tabular-nums">{vehicleBatteryPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={vehicleBatteryPercent}
                    onChange={(e) => setVehicleBatteryPercent(Number(e.target.value))}
                    className="w-full h-2 bg-slate-200 rounded-lg accent-blue-700"
                  />
                </div>
              </div>

              {/* Return-to-Charge Limit Guard */}
              <div className="clean-card p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  <span>Return-to-Charge Limit Check</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Verify whether your current battery can complete the round trip safely.
                </p>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      One-Way Distance (km)
                    </label>
                    <input
                      type="number"
                      value={destinationDistanceKm}
                      onChange={(e) => setDestinationDistanceKm(Number(e.target.value))}
                      className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 font-mono font-semibold text-sm text-slate-900"
                    />
                  </div>
                  <button
                    onClick={handleCheckRangeBoundary}
                    className="h-11 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
                  >
                    Check Limit
                  </button>
                </div>
                {rangeBoundaryResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs ${
                      rangeBoundaryResult.outsideChargeLimit
                        ? 'bg-blue-50 border-blue-200 text-blue-950'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    <div className="font-bold">
                      {rangeBoundaryResult.outsideChargeLimit
                        ? 'Outside Safe Round-Trip Limit — Charge Before Returning'
                        : 'Safe Round-Trip Within Charge Limit'}
                    </div>
                    <p className="mt-1 text-slate-700">
                      {rangeBoundaryResult.warningMessage ||
                        `Usable range ${rangeBoundaryResult.usableRangeKm} km covers ${rangeBoundaryResult.roundTripDistanceKm} km round trip.`}
                    </p>
                  </div>
                )}
              </div>

              {/* Highway Safe Trip Planner */}
              <div className="rounded-xl border border-blue-800 bg-gradient-to-br from-blue-900 to-blue-800 text-white p-4 space-y-3 shadow-sm">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Compass className="w-4 h-4 text-emerald-400" />
                  <span>Bengaluru to Ooty Corridor (270 km)</span>
                </h2>
                <p className="text-xs text-blue-100">
                  Inserts verified roadside dhaba sockets, excludes outage stations (ID_990), and ensures 15%+ arrival buffer.
                </p>
                <button
                  onClick={handleCalculateSafeTrip}
                  disabled={isLoadingSafeTrip}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>{isLoadingSafeTrip ? 'Planning Safe Stops...' : 'Plan Safe Trip Route'}</span>
                </button>
                {safeTripPlan && (
                  <div className="p-3 rounded-xl bg-blue-950/60 border border-blue-700 text-xs space-y-1">
                    <div className="font-semibold text-emerald-300">
                      Stop: {safeTripPlan.suggestedChargingStop.stationTitle} (km{' '}
                      {safeTripPlan.suggestedChargingStop.highwayMilestoneKm})
                    </div>
                    <div className="text-blue-100">
                      Charge {safeTripPlan.suggestedChargingStop.requiredChargingDuration} to 95% SoC ·
                      Arrival buffer: {safeTripPlan.destinationArrivalProjection.safetyBufferSoCPercent}%
                    </div>
                  </div>
                )}
              </div>

              {/* Consented Real-World Mileage Logger */}
              <div className="clean-card p-4 space-y-3">
                <h2 className="text-sm font-bold text-slate-900">
                  Share Real-World Range (Optional)
                </h2>
                <p className="text-xs text-slate-500">
                  Help improve EV range accuracy by sharing km driven and % used.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">Km Driven</label>
                    <input
                      type="number"
                      value={mileageKm}
                      onChange={(e) => setMileageKm(Number(e.target.value))}
                      className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 font-mono font-semibold text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">Battery Used (%)</label>
                    <input
                      type="number"
                      value={mileageSocUsed}
                      onChange={(e) => setMileageSocUsed(Number(e.target.value))}
                      className="w-full h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 font-mono font-semibold text-sm"
                    />
                  </div>
                </div>
                <button
                  onClick={handleLogRealMileage}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  Save With Permission
                </button>
                {mileageSavedMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                    {mileageSavedMsg}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. HOST (P) TAB */}
          {activeTab === 'provider' && (
            <ProviderDashboard onOpenOnboardModal={() => setIsDropPinModalOpen(true)} />
          )}

          {/* 4. VERIFY (FIELD TEAM) TAB */}
          {activeTab === 'freelancer' && (
            <FreelancerPortal onListingsUpdated={fetchListings} />
          )}

          {/* 5. TOOLS TAB (Sub-tabs for Calculators & Legal) */}
          {activeTab === 'tools' && (
            <div className="space-y-3 pt-3">
              <div className="px-3.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'vehicles', label: 'EV & Socket' },
                  { id: 'pricing', label: 'Pricing' },
                  { id: 'estimator', label: 'Traffic' },
                  { id: 'legal', label: 'Legal & GST' },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setToolsSubTab(t.id as any)}
                    className={`h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
                      toolsSubTab === t.id
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {toolsSubTab === 'vehicles' && <EvChargingCalculator />}
              {toolsSubTab === 'pricing' && <DynamicPricingSimulator />}
              {toolsSubTab === 'estimator' && <HostTrafficEstimator />}
              {toolsSubTab === 'legal' && <LegalTechHub />}
            </div>
          )}
        </main>

        {/* Android Bottom Navigation */}
        <AndroidBottomNav activeTab={activeTab} setActiveTab={handleTabChange} />

        {/* Android Bottom Sheet for Selected Station */}
        {isDrawerOpen && selectedListing && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45"
            onClick={() => setIsDrawerOpen(false)}
          >
            <div
              className="w-full max-w-[440px] max-h-[88vh] overflow-y-auto bg-white rounded-t-3xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 z-10 bg-white pt-2.5 pb-1 flex justify-center">
                <span className="w-10 h-1 rounded-full bg-slate-300" />
              </div>
              <StationDetailDrawer
                listing={selectedListing}
                onClose={() => setIsDrawerOpen(false)}
                onBook={() => {
                  setIsDrawerOpen(false);
                  setIsBookingModalOpen(true);
                }}
                onReport={() => {
                  setIsDrawerOpen(false);
                  setIsReportModalOpen(true);
                }}
                onSelectBackup={handleSelectBackup}
                backupStations={backupStations}
                isLoadingBackups={isLoadingBackups}
                onCalculateRoute={handleCalculateRoute}
                isCalculatingRoute={isCalculatingRoute}
                onOpenEvCalculator={() => {
                  setIsDrawerOpen(false);
                  setToolsSubTab('vehicles');
                  setActiveTab('tools');
                }}
              />
            </div>
          </div>
        )}

        {/* Booking Checkout Modal */}
        {selectedListing && (
          <BookingModal
            listing={selectedListing}
            isOpen={isBookingModalOpen}
            onClose={() => setIsBookingModalOpen(false)}
            onBookingSuccess={() => fetchListings()}
          />
        )}

        {/* Crowdsource Report Modal */}
        {selectedListing && (
          <CrowdsourceReportModal
            listing={selectedListing}
            isOpen={isReportModalOpen}
            onClose={() => setIsReportModalOpen(false)}
            onReportSubmitted={handleReportSubmitted}
          />
        )}

        {/* Host Ping Test Modal */}
        <HostPingTestModal
          listings={listings}
          isOpen={isPingModalOpen}
          onClose={() => setIsPingModalOpen(false)}
          onPingSuccess={() => fetchListings()}
        />

        {/* Drop-a-Pin Host Onboarding Modal */}
        <DropPinOnboardingModal
          isOpen={isDropPinModalOpen}
          onClose={() => setIsDropPinModalOpen(false)}
          onHostOnboarded={handleHostOnboarded}
        />
      </div>
    </div>
  );
}

export default App;
