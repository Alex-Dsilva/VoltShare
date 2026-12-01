import React, { useState, useEffect } from 'react';
import { 
  Zap, 
  MapPin, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  RotateCcw, 
  Car, 
  ArrowRight, 
  Radio, 
  Navigation, 
  Compass, 
  Clock, 
  Heart, 
  ChevronLeft,
  Battery,
  Cable,
  Store,
  Utensils,
  Home,
  Gauge,
  Calculator
} from 'lucide-react';
import { Listing, BackupStation, IotSocketTelemetry } from '../types';

interface StationDetailDrawerProps {
  listing: Listing | null;
  onClose: () => void;
  onBook: (listing: Listing) => void;
  onReport: (listing: Listing) => void;
  onSelectBackup: (backup: BackupStation) => void;
  backupStations: BackupStation[];
  isLoadingBackups: boolean;
  onCalculateRoute: (listing: Listing, evModel: string) => void;
  isCalculatingRoute?: boolean;
  onOpenEvCalculator?: () => void;
}

export const StationDetailDrawer: React.FC<StationDetailDrawerProps> = ({
  listing,
  onClose,
  onBook,
  onReport,
  onSelectBackup,
  backupStations,
  isLoadingBackups,
  onCalculateRoute,
  isCalculatingRoute = false,
  onOpenEvCalculator,
}) => {
  const [selectedEvModel, setSelectedEvModel] = useState<string>('OLA_S1_PRO');
  const [isFavorited, setIsFavorited] = useState<boolean>(false);
  const [iotTelemetry, setIotTelemetry] = useState<IotSocketTelemetry | null>(null);

  // Poll IoT Smart Sub-Meter telemetry
  useEffect(() => {
    if (!listing) return;
    const controller = new AbortController();

    const fetchTelemetry = async () => {
      try {
        const res = await fetch(`/api/iot/telemetry/${listing.id}`, { signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();
        if (data?.hardware) setIotTelemetry(data);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Failed to fetch IoT telemetry:', err);
        }
      }
    };

    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 6000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [listing?.id]);

  if (!listing) return null;

  const isPhantomOrOutage = listing.status === 'PHANTOM_FLAGGED' || listing.status === 'POWER_OUTAGE';
  const isUnverifiedPublic = listing.verification_badge === 'UNVERIFIED_PUBLIC';

  // Format operating timing
  const is24_7 = listing.operating_timing?.is_24_7;
  const timingText = is24_7 
    ? "24/7 Gated Access" 
    : `${listing.operating_timing?.opening_time || '06:00'} - ${listing.operating_timing?.closing_time || '23:00'}`;
  
  // Format host category label
  const hostCategoryLabel = listing.host_category_label || (
    listing.host_category === 'ROADSIDE_DHABA' ? 'Roadside Dhaba & Highway Eatery' :
    listing.host_category === 'VILLAGE_KIRANA' ? 'Village Kirana & General Store' :
    listing.host_category === 'HOMESTAY_FARM' ? 'Highway Homestay & Farmstay' : 'Private House / Driveway'
  );

  // Extension cord text
  const cord = listing.extension_cord;
  const cordText = cord && cord.cord_length_meters > 0
    ? `${cord.cord_length_meters}m Heavy-Duty (${cord.wire_gauge_sqmm}mm² copper) Provided`
    : 'Driver Must Carry Extension Cord';

  return (
    <div className="p-4 pb-6 space-y-5 bg-white">
      
      {/* Top Bar matching Screen 3 Header */}
      <div className="flex items-center justify-between">
        <button
          onClick={onClose}
          className="w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-all shadow-sm"
          title="Back to Map"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h3 className="font-extrabold text-base text-slate-900 tracking-tight">Station Details</h3>

        <button
          onClick={() => setIsFavorited(!isFavorited)}
          className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all shadow-sm ${
            isFavorited ? 'bg-red-50 text-red-500' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
          title="Save Station"
        >
          <Heart className={`w-4 h-4 ${isFavorited ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Hero Title & Segmented Battery Graphics (Screen 3 style) */}
      <div className="flex items-start justify-between gap-4 pt-1">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            {listing.verification_badge === 'COMMUNITY_VERIFIED' && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Community Verified
              </span>
            )}
            {listing.verification_badge === 'HOST_ACTIVE' && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-200 flex items-center gap-1">
                <Radio className="w-3 h-3 text-cyan-600 animate-pulse" />
                Host Active &lt;24h
              </span>
            )}
            {isUnverifiedPublic && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-600" />
                Unverified Public CPO
              </span>
            )}
            {listing.status === 'PHANTOM_FLAGGED' && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-200 flex items-center gap-1">
                Phantom Flagged (0%)
              </span>
            )}
          </div>

          <h2 className="text-2xl font-black text-slate-900 tracking-tight leading-snug">
            {listing.title}
          </h2>
        </div>

        {/* Segmented Battery Indicator matching reference design */}
        <div className="flex flex-col items-end flex-shrink-0 bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center gap-1.5">
            <div className="flex gap-1 items-center">
              <span className="w-1.5 h-5 rounded-full bg-[#00e599]"></span>
              <span className="w-1.5 h-5 rounded-full bg-[#00e599]"></span>
              <span className="w-1.5 h-5 rounded-full bg-[#00e599]"></span>
              <span className="w-1.5 h-5 rounded-full bg-[#00e599]"></span>
            </div>
            <span className="font-black text-sm text-slate-900">
              {Math.round(listing.reliability_score * 100)}%
            </span>
          </div>
          <span className="text-[10px] text-slate-600 font-medium mt-0.5">Reliability Score</span>
        </div>
      </div>

      {/* Warnings if Outage or Phantom */}
      {isPhantomOrOutage && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-800 flex items-start gap-3 shadow-sm">
          <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-red-900">Safety Rerouting Active</span>
            <p className="text-red-700 mt-0.5">
              Flagged as non-functional or phantom by 3 consecutive drivers. Reliability dropped to 0%. Please use verified operational backup sockets below.
            </p>
          </div>
        </div>
      )}

      {/* Roadside Host Category & Operational Timing Banner */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
            {listing.host_category === 'ROADSIDE_DHABA' ? <Utensils className="w-4 h-4" /> :
             listing.host_category === 'VILLAGE_KIRANA' ? <Store className="w-4 h-4" /> :
             listing.host_category === 'HOMESTAY_FARM' ? <Home className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
          </div>
          <div>
            <div className="text-xs font-black text-slate-900">{hostCategoryLabel}</div>
            <div className="text-[10px] text-slate-500 font-medium">{timingText}</div>
          </div>
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00e599] animate-pulse"></span>
          OPEN NOW
        </span>
      </div>

      {/* Metrics Row (Screen 3 style): Distance & Extension Board Reach */}
      <div className="grid grid-cols-2 gap-3">
        <div className="clean-card-subtle p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-slate-800 shadow-sm border border-slate-200/80">
            <Navigation className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <div className="text-sm font-black text-slate-900">
              {listing.highway_milestone_km ? `${listing.highway_milestone_km} km` : 'Corridor Node'}
            </div>
            <div className="text-[11px] text-slate-700 font-medium">Distance from Blr</div>
          </div>
        </div>

        <div className="clean-card-subtle p-3.5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-slate-800 shadow-sm border border-slate-200/80">
            <Cable className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <div className="text-xs font-black text-slate-900">
              {cord?.cord_length_meters ? `${cord.cord_length_meters}m Extension` : 'Driver Cords'}
            </div>
            <div className="text-[10px] text-slate-700 font-medium truncate max-w-[110px]">
              {cord?.cord_provided_by === 'HOST_PROVIDES' ? 'Host Provided' : 'Carry Own'}
            </div>
          </div>
        </div>
      </div>

      {/* Address & Landmark Card (Screen 3 style) */}
      <div className="clean-card-subtle p-3.5 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-slate-800 shadow-sm border border-slate-200/80 flex-shrink-0 mt-0.5">
          <MapPin className="w-4 h-4 text-emerald-600" />
        </div>
        <div className="text-xs">
          <div className="font-bold text-slate-900">{listing.address}</div>
          <div className="text-[11px] text-slate-700 mt-0.5">{listing.corridor_name}</div>
        </div>
      </div>

      {/* Live IoT Smart Sub-Meter ("VoltPlug") Telemetry Widget */}
      {iotTelemetry && (
        <div className="clean-card p-4 space-y-3 bg-gradient-to-br from-slate-900 to-slate-950 text-white border-0 shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#00e599] animate-ping"></span>
              <span className="text-[11px] font-black tracking-wider text-slate-200 uppercase">
                VoltPlug™ IoT Sub-Meter Telemetry
              </span>
            </div>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-[#00e599] border border-emerald-500/30">
              {iotTelemetry.hardware.relayState}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="p-2 rounded-xl bg-slate-800/80 border border-slate-700">
              <div className="text-[9px] text-slate-400 uppercase font-bold">Line Volts</div>
              <div className="text-sm font-black font-mono text-[#00e599] mt-0.5">
                {iotTelemetry.electricalReadings.voltageV}V
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-800/80 border border-slate-700">
              <div className="text-[9px] text-slate-400 uppercase font-bold">Current</div>
              <div className="text-sm font-black font-mono text-cyan-400 mt-0.5">
                {iotTelemetry.electricalReadings.currentA}A
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-800/80 border border-slate-700">
              <div className="text-[9px] text-slate-400 uppercase font-bold">Power kW</div>
              <div className="text-sm font-black font-mono text-amber-400 mt-0.5">
                {iotTelemetry.electricalReadings.activePowerKw}kW
              </div>
            </div>
            <div className="p-2 rounded-xl bg-slate-800/80 border border-slate-700">
              <div className="text-[9px] text-slate-400 uppercase font-bold">Units (kWh)</div>
              <div className="text-sm font-black font-mono text-emerald-400 mt-0.5">
                {iotTelemetry.sessionTelemetry.cumulativeUnitsKwh}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800 font-medium">
            <span>Earth Pit: <strong className="text-emerald-400">{iotTelemetry.electricalReadings.earthResistanceOhms}Ω Safe</strong></span>
            <span>Pin Temp: <strong className="text-emerald-400">{iotTelemetry.electricalReadings.pinTemperatureC}°C Safe</strong></span>
          </div>
        </div>
      )}

      {/* EV Calculator Launch CTA Banner */}
      {onOpenEvCalculator && (
        <button
          onClick={onOpenEvCalculator}
          className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/90 text-left hover:border-emerald-300 transition-all flex items-center justify-between group shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-xs">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-black text-slate-900 group-hover:text-emerald-700 transition-colors">
                Calculate Exact Charge For My EV
              </div>
              <div className="text-[10px] text-slate-500 font-medium">
                Hours, kWh units & cable voltage drop analyzer
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-emerald-600 transform group-hover:translate-x-0.5 transition-transform" />
        </button>
      )}

      {/* Hardware Specs Row (Screen 3 style) */}
      <div className="grid grid-cols-2 gap-3">
        <div className="clean-card-subtle p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center text-slate-800 shadow-sm border border-slate-200/80">
            <Zap className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xs">
            <div className="font-bold text-slate-900 truncate max-w-[120px]">{listing.socket_type}</div>
            <div className="text-[10px] text-slate-700">Hardware Spec</div>
          </div>
        </div>

        <div className="clean-card-subtle p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center text-slate-800 shadow-sm border border-slate-200/80">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xs">
            <div className="font-bold text-slate-900">
              {listing.has_grounding ? 'Dedicated Earth Pit' : 'Standard Earthing'}
            </div>
            <div className="text-[10px] text-slate-700">Safety Grounding</div>
          </div>
        </div>
      </div>

      {/* Decoupled OSRM Route & SoC Battery Drain Predictor */}
      <div className="clean-card-subtle p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-900 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-emerald-600" />
            <span>OSRM Rural Route & Battery SoC</span>
          </span>
          <span className="text-[10px] font-mono text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full font-bold">
            PMGSY Terrain
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedEvModel}
            onChange={(e) => setSelectedEvModel(e.target.value)}
            className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none shadow-sm"
          >
            <option value="OLA_S1_PRO">Ola S1 Pro Gen 2 (4.0 kWh 2W)</option>
            <option value="SIMPLE_ONE">Simple One Extreme (5.0 kWh 2W)</option>
            <option value="ATHER_450X">Ather 450X Gen 3 (3.7 kWh 2W)</option>
            <option value="TATA_PUNCH_EV">Tata Punch EV (35 kWh 4W)</option>
            <option value="MG_COMET_EV">MG Comet EV (17.3 kWh 4W)</option>
            <option value="MG_ZS_EV">MG ZS EV (50.3 kWh 4W)</option>
            <option value="MAHINDRA_XUV400">Mahindra XUV400 EL Pro (39.4 kWh)</option>
          </select>

          <button
            onClick={() => onCalculateRoute(listing, selectedEvModel)}
            disabled={isCalculatingRoute}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{isCalculatingRoute ? 'Planning...' : 'Plan Route'}</span>
          </button>
        </div>
      </div>

      {/* Nearest Operational Backups (<= 5 km radius) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
            <span>Nearest Operational Backups (&le; 5 km)</span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            Auto-Verified
          </span>
        </div>

        {isLoadingBackups ? (
          <div className="text-xs text-slate-700 p-3 text-center animate-pulse clean-card-subtle">
            Verifying nearby operational backups along corridor...
          </div>
        ) : backupStations.length > 0 ? (
          <div className="space-y-2">
            {backupStations.slice(0, 2).map((backup) => (
              <div
                key={backup.id}
                className="p-3 rounded-2xl border border-slate-200/80 bg-white flex items-center justify-between hover:border-emerald-300 transition-all shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#00e599]"></span>
                    <h5 className="font-bold text-xs text-slate-900">{backup.title}</h5>
                  </div>
                  <div className="text-[11px] text-slate-700 mt-0.5">
                    {backup.distanceKm} km away • ₹{backup.chargingPricePerHrRupees}/hr • {Math.round(backup.reliabilityScore * 100)}%
                  </div>
                </div>

                <button
                  onClick={() => onSelectBackup(backup)}
                  className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold flex items-center gap-1 transition-all"
                >
                  <span>Switch</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-slate-700 clean-card-subtle p-3 text-center">
            No secondary socket within 5 km. Next nearest hub is &gt; 15 km away.
          </div>
        )}
      </div>

      {/* Bottom Pricing & Action Bar (Screen 3 style) */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
        {/* Price Pill */}
        <div className="px-4 py-2.5 rounded-2xl bg-slate-100 border border-slate-200/80 flex flex-col justify-center">
          <div className="text-[10px] text-slate-600 font-bold uppercase">Socket Rate</div>
          <div className="text-lg font-black text-slate-900">
            ₹{(listing.charging_price_per_hr / 100).toFixed(0)}
            <span className="text-xs text-slate-600 font-normal"> /hr</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-1">
          <button
            onClick={() => onReport(listing)}
            className="w-11 h-11 rounded-2xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-all shadow-sm flex-shrink-0"
            title="Report Live Status (+50 pts)"
          >
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </button>

          <button
            onClick={() => onBook(listing)}
            disabled={listing.status === 'PHANTOM_FLAGGED' || listing.status === 'POWER_OUTAGE'}
            className={`flex-1 py-3 px-5 rounded-full mint-cta-btn text-xs font-black flex items-center justify-center gap-2 shadow-lg transition-all ${
              listing.status === 'PHANTOM_FLAGGED' || listing.status === 'POWER_OUTAGE'
                ? 'opacity-40 cursor-not-allowed bg-slate-200 text-slate-500'
                : ''
            }`}
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>Book Socket & Bay</span>
          </button>
        </div>
      </div>
    </div>
  );
};
