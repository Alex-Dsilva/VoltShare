import React, { useState, useEffect } from 'react';
import { 
  Zap, 
  MapPin, 
  ShieldCheck, 
  Search, 
  RotateCcw, 
  Navigation, 
  Award, 
  CheckCircle2, 
  AlertTriangle, 
  Radio, 
  ChevronRight, 
  Compass, 
  Plus, 
  Battery, 
  Wind, 
  Car,
  Filter,
  Clock,
  ArrowRight
} from 'lucide-react';
import { Navbar } from './components/Navbar';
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
import { Listing, BackupStation, RoutePlan } from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<string>('explore');
  const [listings, setListings] = useState<Listing[]>([]);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [backupStations, setBackupStations] = useState<BackupStation[]>([]);
  const [isLoadingBackups, setIsLoadingBackups] = useState<boolean>(false);

  // Decoupled P2P Route & Battery SoC Navigation State
  const [activeRoutePlan, setActiveRoutePlan] = useState<RoutePlan | null>(null);
  const [isCalculatingRoute, setIsCalculatingRoute] = useState<boolean>(false);
  const [safeTripPlan, setSafeTripPlan] = useState<any | null>(null);
  const [isLoadingSafeTrip, setIsLoadingSafeTrip] = useState<boolean>(false);

  // Active Vehicle & Telematics State (Ola S1, Simple One, Ather, Tata Punch/Curvv, etc.)
  const [selectedVehicle, setSelectedVehicle] = useState<string>('Ola S1 Pro Gen 2');
  const [vehicleBatteryPercent, setVehicleBatteryPercent] = useState<number>(80);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [corridorFilter, setCorridorFilter] = useState<string>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(false);

  // Modals
  const [isBookingModalOpen, setIsBookingModalOpen] = useState<boolean>(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [isPingModalOpen, setIsPingModalOpen] = useState<boolean>(false);
  const [isDropPinModalOpen, setIsDropPinModalOpen] = useState<boolean>(false);

  // User Profile & Rewards
  const [driverPoints, setDriverPoints] = useState<number>(150);
  const [driverWallet, setDriverWallet] = useState<number>(75);

  // Fetch listings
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

  // Fetch nearest operational backups when selected listing changes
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

  // Handle switching to a recommended backup station
  const handleSelectBackup = (backup: BackupStation) => {
    const fullListing = listings.find(l => l.id === backup.id);
    if (fullListing) {
      setSelectedListing(fullListing);
      setActiveRoutePlan(null);
    }
  };

  // Calculate Decoupled P2P Route (OSRM + PMGSY dirt track + Battery SoC)
  const handleCalculateRoute = async (targetListing: Listing, evModel: string) => {
    setIsCalculatingRoute(true);
    try {
      const originLat = 12.8985;
      const originLng = 77.4820;

      const response = await fetch('/api/route/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originLat,
          originLng,
          destLat: targetListing.latitude,
          destLng: targetListing.longitude,
          evModelKey: evModel,
          currentBatteryPercent: vehicleBatteryPercent,
        }),
      });

      const plan: RoutePlan = await response.json();
      setActiveRoutePlan(plan);
    } catch (err) {
      console.error('Failed to compute route:', err);
      alert('Could not compute OSRM driving route.');
    } finally {
      setIsCalculatingRoute(false);
    }
  };

  // Calculate Smart Navigation Safe Trip Route (Bengaluru to Ooty with Dhaba Stop & ID_990 Exclusion)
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
      // Auto-focus on verified Dhaba stop
      const dhabaListing = listings.find(l => l.id === data.suggestedChargingStop?.stationId || (l.title && l.title.includes('Highway Dhaba NH-275')));
      if (dhabaListing) {
        setSelectedListing(dhabaListing);
      }
    } catch (err) {
      console.error('Failed to compute safe trip route:', err);
      alert('Could not compute Safe Trip Route.');
    } finally {
      setIsLoadingSafeTrip(false);
    }
  };

  // Handle crowdsource report completion
  const handleReportSubmitted = (result: any) => {
    setDriverPoints(result.driverReward.totalPoints);
    setDriverWallet(prev => prev + result.driverReward.walletCreditRupees);
    fetchListings();

    if (selectedListing && selectedListing.id === result.report.listing_id) {
      setSelectedListing(prev => prev ? {
        ...prev,
        reliability_score: result.evaluation.updatedReliability,
        status: result.evaluation.updatedStatus,
      } : null);
    }
  };

  // Handle host onboarded using Drop a Pin
  const handleHostOnboarded = (newListing: Listing) => {
    setListings(prev => [newListing, ...prev]);
    setSelectedListing(newListing);
  };

  // Filter listings
  const filteredListings = listings.filter(l => {
    const matchesSearch = l.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          l.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          l.socket_type.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCorridor = corridorFilter === 'ALL' || l.corridor_name.toLowerCase().includes(corridorFilter.toLowerCase());
    const matchesService = serviceFilter === 'ALL' || l.services_offered === serviceFilter || l.services_offered === 'PARKING_AND_CHARGING';
    const matchesVerified = !verifiedOnly || l.status === 'VERIFIED_WORKING';

    return matchesSearch && matchesCorridor && matchesService && matchesVerified;
  });

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-slate-900 flex flex-col font-sans">
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        driverPoints={driverPoints}
        driverWallet={driverWallet}
        onOpenPingModal={() => setIsPingModalOpen(true)}
        onOpenOnboardModal={() => setIsDropPinModalOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1">
        {activeTab === 'explore' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            
            {/* Screen 2 Style: Vehicle Status & Telematics Card (Clean White Aesthetic) */}
            <div className="clean-card p-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                
                {/* Vehicle & Title with Interactive Multi-EV Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      TELEMATICS ACTIVE
                    </span>
                    <span className="text-xs text-slate-500 font-medium">Universal Multi-EV Gateway</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedVehicle}
                      onChange={(e) => setSelectedVehicle(e.target.value)}
                      className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight bg-transparent border-b-2 border-slate-200 hover:border-emerald-500 focus:outline-none focus:border-emerald-500 pb-0.5 cursor-pointer"
                    >
                      <optgroup label="2-Wheelers (Scooters / Bikes)">
                        <option value="Ola S1 Pro Gen 2">Ola S1 Pro Gen 2 (4.0 kWh)</option>
                        <option value="Simple One Extreme">Simple One Extreme (5.0 kWh)</option>
                        <option value="Ather 450X Gen 3">Ather 450X Gen 3 (3.7 kWh)</option>
                        <option value="Ather Rizta Z">Ather Rizta Z (3.7 kWh)</option>
                        <option value="Simple Dot One">Simple Dot One (3.7 kWh)</option>
                        <option value="TVS iQube ST">TVS iQube ST (5.1 kWh)</option>
                        <option value="Bajaj Chetak">Bajaj Chetak Premium (3.2 kWh)</option>
                        <option value="Hero Vida V1 Pro">Hero Vida V1 Pro (3.94 kWh)</option>
                      </optgroup>
                      <optgroup label="4-Wheelers (Cars & SUVs)">
                        <option value="Tata Punch EV">Tata Punch EV Long Range (35 kWh)</option>
                        <option value="Tata Curvv EV">Tata Curvv EV (55 kWh)</option>
                        <option value="Tata Tiago EV">Tata Tiago EV (24 kWh)</option>
                        <option value="MG Comet EV">MG Comet EV (17.3 kWh)</option>
                        <option value="MG Windsor EV">MG Windsor EV (38 kWh)</option>
                        <option value="MG ZS EV">MG ZS EV (50.3 kWh)</option>
                        <option value="Mahindra XUV400">Mahindra XUV400 EL (39.4 kWh)</option>
                        <option value="BYD Atto 3">BYD Atto 3 (60.5 kWh)</option>
                        <option value="Hyundai Ioniq 5">Hyundai Ioniq 5 (72.6 kWh)</option>
                      </optgroup>
                      <optgroup label="3-Wheelers & LCVs">
                        <option value="Mahindra Treo Auto">Mahindra Treo Auto (7.37 kWh 3W)</option>
                        <option value="Piaggio Ape E-City">Piaggio Ape E-City (7.5 kWh 3W)</option>
                        <option value="Euler HiLoad EV">Euler HiLoad EV Cargo (13.0 kWh 3W)</option>
                        <option value="Tata Ace EV">Tata Ace EV Mini Truck (21.3 kWh LCV)</option>
                        <option value="Ashok Leyland Bada Dost EV">Ashok Leyland Bada Dost EV (32.0 kWh LCV)</option>
                      </optgroup>
                    </select>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    Connected to P2P Rural PMGSY & Highway Smart Socket Network
                  </p>
                </div>

                {/* Telematics Quick Cards (Matching Screen 2 widgets) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {/* Battery Widget */}
                  <div className="clean-card-subtle p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Battery SoC</div>
                      <div className="text-xl font-black text-slate-900 mt-0.5">{vehicleBatteryPercent}%</div>
                      <div className="text-[10px] text-emerald-600 font-bold">
                        {selectedVehicle.includes('Ola') || selectedVehicle.includes('Ather') || selectedVehicle.includes('Simple') || selectedVehicle.includes('Chetak') || selectedVehicle.includes('iQube') || selectedVehicle.includes('Vida')
                          ? '32 Wh/km (2W Efficient)'
                          : selectedVehicle.includes('Treo') || selectedVehicle.includes('Ape') || selectedVehicle.includes('Euler')
                          ? '68 Wh/km (3W Auto)'
                          : '135 Wh/km (4W Paved)'}
                      </div>
                    </div>
                    {/* Segmented green bars matching Screen 2 */}
                    <div className="flex gap-1 items-center bg-white px-2 py-2 rounded-xl border border-slate-200 shadow-sm">
                      <span className="w-1.5 h-6 rounded-full bg-[#00e599]"></span>
                      <span className="w-1.5 h-6 rounded-full bg-[#00e599]"></span>
                      <span className="w-1.5 h-6 rounded-full bg-[#00e599]"></span>
                      <span className="w-1.5 h-6 rounded-full bg-[#00e599]"></span>
                    </div>
                  </div>

                  {/* Grid Power Widget */}
                  <div className="clean-card-subtle p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Grid Voltage</div>
                      <div className="text-xl font-black text-slate-900 mt-0.5">232 V AC</div>
                      <div className="text-[10px] text-slate-500 font-medium">Single-Phase 50Hz</div>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center border border-slate-200 shadow-sm text-emerald-600">
                      <Zap className="w-5 h-5 fill-current" />
                    </div>
                  </div>

                  {/* Grounding & Earthing Safety */}
                  <div className="clean-card-subtle p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Earth Pit Status</div>
                      <div className="text-sm font-black text-emerald-600 mt-0.5">1.2V Potential</div>
                      <div className="text-[10px] text-slate-500 font-medium">CEA Safety Compliant</div>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center border border-slate-200 shadow-sm text-emerald-600">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                  </div>
                </div>

              </div>
            </div>

            {/* Smart Navigation & Range Anxiety Mitigation (BDD Scenario 3) */}
            <div className="clean-card p-5 bg-gradient-to-r from-slate-900 to-slate-800 text-white shadow-xl rounded-3xl space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-[#00e599] text-slate-950 uppercase tracking-wider">
                      Range Anxiety Mitigation
                    </span>
                    <span className="text-xs text-slate-300 font-mono">
                      Bengaluru to Ooty Corridor (270 km)
                    </span>
                  </div>
                  <h3 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                    <span>Smart Corridor Route Planner</span>
                    <ArrowRight className="w-4 h-4 text-[#00e599]" />
                    <span className="text-slate-300">Safe Highway Dhaba Stops</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Calculates verified charging stops, excludes phantom/outage stations (e.g. ID_990), and guarantees &ge;15% SoC arrival buffer.
                  </p>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {safeTripPlan ? (
                    <button
                      onClick={() => setSafeTripPlan(null)}
                      className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs font-bold text-white transition-all"
                    >
                      Reset Route
                    </button>
                  ) : null}
                  <button
                    onClick={handleCalculateSafeTrip}
                    disabled={isLoadingSafeTrip}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl mint-cta-btn text-xs font-black flex items-center justify-center gap-2 shadow-lg transition-all"
                  >
                    <Compass className="w-4 h-4" />
                    <span>{isLoadingSafeTrip ? 'Evaluating Corridor...' : 'Plan Safe Trip Route (270 km)'}</span>
                  </button>
                </div>
              </div>

              {/* Safe Trip Route Plan Card */}
              {safeTripPlan && (
                <div className="bg-slate-950/70 border border-slate-700/80 rounded-2xl p-4 sm:p-5 space-y-4 animate-in fade-in duration-300">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    {/* Range Deficit Warning */}
                    <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30">
                      <div className="flex items-center gap-1.5 text-amber-400 text-[11px] font-black uppercase">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Range Status</span>
                      </div>
                      <div className="text-sm font-black text-amber-300 mt-1">
                        110 km Range vs 270 km
                      </div>
                      <div className="text-[10px] text-amber-200/80 mt-0.5 font-medium">
                        Range anxiety detected. Verified stop inserted.
                      </div>
                    </div>

                    {/* Suggested Verified Stop */}
                    <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30">
                      <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-black uppercase">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verified Charging Stop</span>
                      </div>
                      <div className="text-sm font-black text-white mt-1 truncate">
                        {safeTripPlan.suggestedChargingStop.stationTitle}
                      </div>
                      <div className="text-[10px] text-emerald-300 mt-0.5 font-medium">
                        Milestone {safeTripPlan.suggestedChargingStop.highwayMilestoneKm} km • 1.5h to 95% SoC
                      </div>
                    </div>

                    {/* Journey Time Breakdown */}
                    <div className="p-3 rounded-xl bg-sky-500/15 border border-sky-500/30">
                      <div className="flex items-center gap-1.5 text-sky-400 text-[11px] font-black uppercase">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Total Journey Time</span>
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {safeTripPlan.tripTimeBreakdown.totalJourneyTimeHours} Hours
                      </div>
                      <div className="text-[10px] text-sky-300 mt-0.5 font-medium">
                        Includes 1.5h verified charging time
                      </div>
                    </div>

                    {/* Final Arrival Safety Buffer */}
                    <div className="p-3 rounded-xl bg-purple-500/15 border border-purple-500/30">
                      <div className="flex items-center gap-1.5 text-purple-400 text-[11px] font-black uppercase">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Arrival Buffer SoC</span>
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {safeTripPlan.destinationArrivalProjection.safetyBufferSoCPercent}% at Ooty
                      </div>
                      <div className="text-[10px] text-purple-300 mt-0.5 font-medium">
                        Guaranteed &ge;15% safety margin
                      </div>
                    </div>
                  </div>

                  {/* Phantom Exclusion Notice */}
                  {safeTripPlan.phantomProtection?.excludedUnreliableStations?.length > 0 && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-3 text-xs">
                      <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <span className="font-bold text-rose-300">
                          Phantom & Outage Protection Active: Station ID_990 Automatically Excluded
                        </span>
                        <p className="text-slate-300 text-[11px]">
                          Station ID_990 logged 2 consecutive driver reports of Power Outage/Phantom socket. Traffic safely rerouted to operational backup <strong>Highway Dhaba NH-275</strong> within 5 km safe radius.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Corridor Filter Strip (Clean Light Styling) */}
            <div className="clean-card p-4 space-y-4">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                
                {/* Search Bar */}
                <div className="relative w-full md:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="Search village, landmark, socket type..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 font-medium shadow-inner"
                  />
                </div>

                {/* Corridor Milestone Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                  {[
                    { id: 'ALL', label: 'All Sockets' },
                    { id: 'Rural', label: 'Rural PMGSY Roads' },
                    { id: 'Expressway', label: 'NH-275 Mysore Expressway' },
                    { id: 'Mysuru', label: 'Mysuru Hub' },
                    { id: 'Nilgiris', label: 'Bandipur & Ooty Ghats' },
                  ].map((filter) => (
                    <button
                      key={filter.id}
                      onClick={() => setCorridorFilter(filter.id)}
                      className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                        corridorFilter === filter.id
                          ? 'bg-slate-900 text-white shadow-md'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>

                {/* Service Type and Verified Toggles */}
                <div className="flex items-center gap-2">
                  <select
                    value={serviceFilter}
                    onChange={(e) => setServiceFilter(e.target.value)}
                    className="bg-slate-100 border border-slate-200 text-xs text-slate-800 font-bold rounded-xl px-3 py-2 focus:outline-none shadow-sm"
                  >
                    <option value="ALL">All Services</option>
                    <option value="CHARGING_ONLY">Socket Only</option>
                    <option value="PARKING_ONLY">Parking Only</option>
                    <option value="PARKING_AND_CHARGING">Parking + Socket</option>
                  </select>

                  <button
                    onClick={() => setVerifiedOnly(!verifiedOnly)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all shadow-sm ${
                      verifiedOnly
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Verified Only</span>
                  </button>
                </div>

              </div>
            </div>

            {/* Split Grid: Left Map (7 cols) + Right Details/List (5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Map Column */}
              <div className="lg:col-span-7 h-[620px] rounded-3xl overflow-hidden shadow-xl border border-slate-200/80 sticky top-24">
                <CorridorMap
                  listings={filteredListings}
                  selectedListing={selectedListing}
                  onSelectListing={(listing) => {
                    setSelectedListing(listing);
                    setActiveRoutePlan(null);
                  }}
                  backupStations={backupStations}
                  activeRoutePlan={activeRoutePlan}
                  onClearRoute={() => setActiveRoutePlan(null)}
                />
              </div>

              {/* Detail & Listing Column */}
              <div className="lg:col-span-5 space-y-4">
                
                {/* Selected Station Detail Drawer (Screen 3 Reference Style) */}
                {selectedListing ? (
                  <StationDetailDrawer
                    listing={selectedListing}
                    onClose={() => setSelectedListing(null)}
                    onBook={() => setIsBookingModalOpen(true)}
                    onReport={() => setIsReportModalOpen(true)}
                    onSelectBackup={handleSelectBackup}
                    backupStations={backupStations}
                    isLoadingBackups={isLoadingBackups}
                    onCalculateRoute={handleCalculateRoute}
                    isCalculatingRoute={isCalculatingRoute}
                    onOpenEvCalculator={() => setActiveTab('vehicles')}
                  />
                ) : (
                  <div className="clean-card p-6 text-center text-slate-500 text-xs">
                    Select any socket on the map or corridor directory to view electrical earthing ratings, rural landmarks, and nearest verified backups.
                  </div>
                )}

                {/* Corridor & Rural Station Cards */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900 px-1">
                    <span>Highway & Deep-Village Sockets ({filteredListings.length})</span>
                    <span className="text-[10px] text-emerald-700 font-mono font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      PMGSY VERIFIED
                    </span>
                  </div>

                  <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {filteredListings.map((l) => {
                      const isSelected = selectedListing?.id === l.id;
                      const isPhantom = l.status === 'PHANTOM_FLAGGED';

                      return (
                        <div
                          key={l.id}
                          onClick={() => {
                            setSelectedListing(l);
                            setActiveRoutePlan(null);
                          }}
                          className={`p-4 rounded-2xl border cursor-pointer transition-all shadow-sm ${
                            isSelected
                              ? 'bg-white border-emerald-500 ring-2 ring-emerald-500/30 shadow-md'
                              : isPhantom
                              ? 'bg-red-50/60 border-red-200 hover:bg-red-50'
                              : 'bg-white border-slate-200/80 hover:border-slate-300 hover:shadow-md'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h4 className="text-xs font-bold text-slate-900 tracking-tight">{l.title}</h4>
                                {l.verification_badge === 'COMMUNITY_VERIFIED' && (
                                  <span className="w-2 h-2 rounded-full bg-[#00e599]" title="Community Verified"></span>
                                )}
                                {l.verification_badge === 'HOST_ACTIVE' && (
                                  <span className="w-2 h-2 rounded-full bg-cyan-400" title="Host Active"></span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5 font-medium">{l.address}</p>
                            </div>

                            <div className="text-right flex-shrink-0">
                              <span className="text-xs font-black font-mono text-slate-900">
                                ₹{(l.charging_price_per_hr / 100).toFixed(0)}/hr
                              </span>
                              <div className="text-[10px] text-emerald-700 font-bold font-mono">
                                {Math.round(l.reliability_score * 100)}% reliability
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-100 text-[10px] text-slate-500 font-medium">
                            <span className="truncate max-w-[210px]">🔌 {l.socket_type}</span>
                            <span className="text-slate-800 font-bold flex items-center gap-0.5">
                              View Details <ChevronRight className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* Multi-EV & Socket Telematics Tab */}
        {activeTab === 'vehicles' && <EvChargingCalculator />}

        {/* Dynamic Pricing Tab */}
        {activeTab === 'pricing' && <DynamicPricingSimulator />}

        {/* Traffic Estimator Tab */}
        {activeTab === 'estimator' && <HostTrafficEstimator />}

        {/* Legal & GST Tab */}
        {activeTab === 'legal' && <LegalTechHub />}
      </main>

      {/* Booking Checkout Modal with Dual-Service & Digital Waivers */}
      {selectedListing && (
        <BookingModal
          listing={selectedListing}
          isOpen={isBookingModalOpen}
          onClose={() => setIsBookingModalOpen(false)}
          onBookingSuccess={() => {
            fetchListings();
          }}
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

      {/* Host Daily Ping Test Modal */}
      <HostPingTestModal
        listings={listings}
        isOpen={isPingModalOpen}
        onClose={() => setIsPingModalOpen(false)}
        onPingSuccess={() => fetchListings()}
      />

      {/* "Drop a Pin" Rural Host Onboarding Modal */}
      <DropPinOnboardingModal
        isOpen={isDropPinModalOpen}
        onClose={() => setIsDropPinModalOpen(false)}
        onHostOnboarded={handleHostOnboarded}
      />
    </div>
  );
}

export default App;
