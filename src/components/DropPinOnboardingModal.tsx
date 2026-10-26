import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { 
  MapPin, 
  Crosshair, 
  ShieldCheck, 
  Sun, 
  Car, 
  CheckCircle2, 
  Navigation,
  Zap,
  X,
  Utensils,
  Store,
  Home,
  Cable,
  Coins,
  Clock,
  Info
} from 'lucide-react';
import { OnboardHostPayload } from '../types';

interface DropPinOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onHostOnboarded: (listing: any) => void;
}

export const DropPinOnboardingModal: React.FC<DropPinOnboardingModalProps> = ({
  isOpen,
  onClose,
  onHostOnboarded,
}) => {
  // Coordinates State (default centered on rural Mandya / Nanjangud PMGSY belt)
  const [latitude, setLatitude] = useState<number>(12.0284);
  const [longitude, setLongitude] = useState<number>(76.6120);
  const [isLocatingGps, setIsLocatingGps] = useState<boolean>(false);

  // Spot Provider Establishment Profile
  const [hostCategory, setHostCategory] = useState<string>('ROADSIDE_DHABA');

  // Deep Village Landmark Details
  const [title, setTitle] = useState<string>('Highway Thatte Idli & EV Socket Stop');
  const [villageName, setVillageName] = useState<string>('Bidadi Bypass / Ramanagara');
  const [landmarkDescription, setLandmarkDescription] = useState<string>('Opp. KMF Milk Dairy, Beside Sri Manjunatha Idli Corner');
  const [district, setDistrict] = useState<string>('Ramanagara');
  
  // Operating Timing Window
  const [is24_7, setIs24_7] = useState<boolean>(false);
  const [openingTime, setOpeningTime] = useState<string>('05:30');
  const [closingTime, setClosingTime] = useState<string>('23:00');
  const [timingNote, setTimingNote] = useState<string>('Open early for breakfast & dinner travelers');

  // Extension Board Configuration
  const [cordProvidedBy, setCordProvidedBy] = useState<string>('HOST_PROVIDES');
  const [cordLengthMeters, setCordLengthMeters] = useState<number>(10);
  const [wireGaugeMm2, setWireGaugeMm2] = useState<number>(2.5);

  // Electrical Hardware & Safety
  const [socketType, setSocketType] = useState<string>('15A 3-pin AC (Copper Earth Pit)');
  const [chargingRate, setChargingRate] = useState<number>(30); // ₹30/hr in the sweet spot
  const [parkingRate, setParkingRate] = useState<number>(10);
  const [hasGrounding, setHasGrounding] = useState<boolean>(true);
  const [hasSolarBackup, setHasSolarBackup] = useState<boolean>(true);
  const [isCoveredParking, setIsCoveredParking] = useState<boolean>(true);
  const [hostName, setHostName] = useState<string>('Suresh Gowda');
  const [phone, setPhone] = useState<string>('+91 94481 55667');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Leaflet Picker Map Refs
  const pickerContainerRef = useRef<HTMLDivElement>(null);
  const pickerMapRef = useRef<L.Map | null>(null);
  const pinMarkerRef = useRef<L.Marker | null>(null);

  // Initialize interactive pin picker map
  useEffect(() => {
    if (!isOpen || !pickerContainerRef.current) return;

    const timer = setTimeout(() => {
      if (!pickerMapRef.current && pickerContainerRef.current) {
        const map = L.map(pickerContainerRef.current, {
          center: [latitude, longitude],
          zoom: 13,
          minZoom: 6,
          maxZoom: 18,
        });

        // Use OpenStreetMap PMGSY rural road layer
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors (PMGSY Rural Roads)',
          maxZoom: 19,
        }).addTo(map);

        // Custom draggable GPS Pin icon
        const pinIcon = L.divIcon({
          className: 'draggable-pin',
          html: `
            <div style="
              width: 38px;
              height: 38px;
              background-color: #00e599;
              border: 3px solid #ffffff;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              box-shadow: 0 4px 12px rgba(0,0,0,0.3);
              color: #020617;
              font-weight: 900;
              font-size: 16px;
              cursor: grab;
            ">
              ⚡
            </div>
          `,
          iconSize: [38, 38],
          iconAnchor: [19, 19],
        });

        const marker = L.marker([latitude, longitude], {
          draggable: true,
          icon: pinIcon,
        }).addTo(map);

        marker.on('dragend', (e) => {
          const newPos = e.target.getLatLng();
          setLatitude(Number(newPos.lat.toFixed(6)));
          setLongitude(Number(newPos.lng.toFixed(6)));
        });

        // Allow clicking anywhere on map to drop pin
        map.on('click', (e: L.LeafletMouseEvent) => {
          marker.setLatLng(e.latlng);
          setLatitude(Number(e.latlng.lat.toFixed(6)));
          setLongitude(Number(e.latlng.lng.toFixed(6)));
        });

        pinMarkerRef.current = marker;
        pickerMapRef.current = map;
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      if (pickerMapRef.current) {
        pickerMapRef.current.remove();
        pickerMapRef.current = null;
        pinMarkerRef.current = null;
      }
    };
  }, [isOpen]);

  // Handle "Use My Live Phone GPS"
  const handleUseLiveGps = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);

        if (pickerMapRef.current && pinMarkerRef.current) {
          pinMarkerRef.current.setLatLng([lat, lng]);
          pickerMapRef.current.setView([lat, lng], 15);
        }
        setIsLocatingGps(false);
      },
      (err) => {
        console.warn('GPS location error:', err);
        setIsLocatingGps(false);
        alert('Could not retrieve GPS coordinates. You can still drag the pin on the map!');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const payload: OnboardHostPayload = {
        title,
        latitude,
        longitude,
        villageName,
        landmarkDescription,
        district,
        hostCategory,
        socketType,
        chargingPricePerHrPaise: chargingRate * 100,
        parkingPricePerHrPaise: parkingRate * 100,
        hasGrounding,
        hasSolarBackup,
        isCoveredParking,
        is24_7,
        openingTime,
        closingTime,
        timingNote,
        cordProvidedBy,
        cordLengthMeters,
        wireGaugeMm2,
        hasIndustrialPlug: true,
        hostName,
        phone,
      };

      const res = await fetch('/api/hosts/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      onHostOnboarded(data.listing);
      onClose();
    } catch (err) {
      console.error('Failed to onboard host socket:', err);
      alert('Failed to register socket.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white border border-slate-200/90 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6 my-8 max-h-[92vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-all shadow-sm"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
              RURAL P2P HOST ONBOARDING
            </span>
            <span className="text-xs text-slate-500 font-mono font-medium">
              PMGSY Geolocation Pin Anchor
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">
            Register Your Rural EV Socket & Parking Bay
          </h2>
          <p className="text-xs text-slate-600 mt-1 max-w-xl font-medium">
            Rural Indian addresses do not have house numbers. Drop an exact GPS pin on the OpenStreetMap PMGSY rural road layer to create an immutable coordinate anchor for drivers.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* STEP 1: Establishment Category */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Store className="w-4 h-4 text-emerald-600" />
              <span>1. Establishment Profile (Dhaba / Shop / Homestay / House)</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { id: 'ROADSIDE_DHABA', label: 'Highway Dhaba', icon: Utensils, desc: 'Diner, tea stall or eatery' },
                { id: 'VILLAGE_KIRANA', label: 'Village Kirana', icon: Store, desc: 'Local store or artisan shop' },
                { id: 'HOMESTAY_FARM', label: 'Homestay / Farm', icon: Home, desc: 'Gated courtyard or orchard' },
                { id: 'RESIDENTIAL_HOUSE', label: 'Private House', icon: Zap, desc: 'House driveway or porch' },
              ].map((cat) => {
                const IconComponent = cat.icon;
                const isSelected = hostCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setHostCategory(cat.id)}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      isSelected
                        ? 'bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-500/30 shadow-sm'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <IconComponent className={`w-4 h-4 mb-1.5 ${isSelected ? 'text-emerald-700' : 'text-slate-600'}`} />
                    <div className="text-xs font-black text-slate-900">{cat.label}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{cat.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* STEP 2: Interactive Leaflet Pin Drop Map */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-600" />
                <span>2. Drop Pin on Charger Location (OpenStreetMap Rural Layer)</span>
              </label>

              {/* GPS Button */}
              <button
                type="button"
                onClick={handleUseLiveGps}
                disabled={isLocatingGps}
                className="px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-900 flex items-center gap-1.5 transition-all self-start shadow-sm"
              >
                <Crosshair className={`w-3.5 h-3.5 ${isLocatingGps ? 'animate-spin' : ''}`} />
                <span>{isLocatingGps ? 'Fixing GPS...' : 'Use My Phone GPS'}</span>
              </button>
            </div>

            {/* Map Container */}
            <div className="h-56 w-full rounded-2xl overflow-hidden border border-slate-200 relative shadow-inner">
              <div ref={pickerContainerRef} className="w-full h-full" />
              <div className="absolute bottom-2.5 left-2.5 z-[400] bg-white/95 backdrop-blur-md px-3 py-1 rounded-xl border border-slate-200 text-[11px] font-mono font-bold text-slate-900 shadow-md">
                Lat: {latitude} • Lng: {longitude}
              </div>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              Drag the green pin or tap anywhere along the PMGSY dirt track to place your socket.
            </p>
          </div>

          {/* STEP 3: Solving the Deep Village Address Problem */}
          <div className="space-y-3.5 clean-card-subtle p-4">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-sky-600" />
              <span>3. Local Rural Landmark Anchor (Mappls / Panchayat Standard)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700">Listing Title:</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Ramanna Farm 15A Socket"
                  required
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:border-emerald-500 shadow-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700">Village / Gram Panchayat:</label>
                <input
                  type="text"
                  value={villageName}
                  onChange={(e) => setVillageName(e.target.value)}
                  placeholder="e.g. Hullahalli Village, Nanjangud"
                  required
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:border-emerald-500 shadow-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">
                Landmark Description (Navigational Cue for Drivers):
              </label>
              <input
                type="text"
                value={landmarkDescription}
                onChange={(e) => setLandmarkDescription(e.target.value)}
                placeholder="e.g. Opp. KMF Milk Dairy Cooperative, 100m past Primary Health Centre"
                required
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:border-emerald-500 shadow-sm"
              />
              <p className="text-[10px] text-slate-500">
                Guides drivers arriving via rural unpaved tracks when cell networks drop to 2G.
              </p>
            </div>
          </div>

          {/* STEP 4: Operating Hours Window & Extension Cord Specs */}
          <div className="space-y-4 clean-card-subtle p-4">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>4. Operating Timing Windows & Extension Board Reach</span>
            </h3>

            {/* Timing Window Controls */}
            <div className="space-y-3 p-3 bg-white rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={is24_7}
                    onChange={(e) => setIs24_7(e.target.checked)}
                    className="accent-[#00e599] rounded"
                  />
                  <span>Open 24/7 (Continuous Highway Access)</span>
                </label>
                {is24_7 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    24/7 Gated Access
                  </span>
                )}
              </div>

              {!is24_7 && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600">Opening Time:</label>
                    <input
                      type="time"
                      value={openingTime}
                      onChange={(e) => setOpeningTime(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600">Closing Time:</label>
                    <input
                      type="time"
                      value={closingTime}
                      onChange={(e) => setClosingTime(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Extension Cord Controls */}
            <div className="space-y-3 p-3 bg-white rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Cable className="w-4 h-4 text-emerald-600" />
                  <span>Extension Board Availability</span>
                </span>
                <select
                  value={cordProvidedBy}
                  onChange={(e) => setCordProvidedBy(e.target.value)}
                  className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 rounded-xl px-3 py-1.5 focus:outline-none"
                >
                  <option value="HOST_PROVIDES">Host Provides Extension Cord</option>
                  <option value="DRIVER_MUST_BRING">Driver Must Carry Own Cable</option>
                </select>
              </div>

              {cordProvidedBy === 'HOST_PROVIDES' && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-bold text-slate-700">
                      <span>Cable Length:</span>
                      <span className="font-mono text-emerald-700">{cordLengthMeters} meters</span>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="25"
                      step="5"
                      value={cordLengthMeters}
                      onChange={(e) => setCordLengthMeters(Number(e.target.value))}
                      className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700">Copper Wire Gauge:</label>
                    <select
                      value={wireGaugeMm2}
                      onChange={(e) => setWireGaugeMm2(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900"
                    >
                      <option value={2.5}>2.5 mm² Heavy Duty Copper (Safe &lt;15m)</option>
                      <option value={4.0}>4.0 mm² Heavy Industrial Copper (&gt;15m runs)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* STEP 5: Electrical Hardware & Fair Pricing Engine */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>5. Socket Hardware, Earthing & Fair Pricing Guidance</span>
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                FAIR PRICING ENGINE
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: '15A 3-pin AC (Copper Earth Pit)', label: '15A 3-Pin AC', desc: 'Household socket with dedicated grounding' },
                { id: '16A Heavy Duty Commando', label: '16A Commando Plug', desc: 'Industrial weatherproof socket with MCB' },
                { id: 'Type 2 AC (7.4 kW Wallbox)', label: '7.4 kW Wallbox', desc: 'Fast AC charger with smart meter' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSocketType(opt.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    socketType === opt.id
                      ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-black text-slate-900">{opt.label}</div>
                  <div className="text-[10px] text-slate-500 mt-1 font-medium">{opt.desc}</div>
                </button>
              ))}
            </div>

            {/* Rates with Fair Pricing Sweet Spot */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 clean-card-subtle p-3.5">
                <div className="flex justify-between text-xs text-slate-900 font-bold">
                  <span>Socket Usage Fee:</span>
                  <span className="font-mono text-emerald-700 font-black">₹{chargingRate}/hr</span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="75"
                  step="5"
                  value={chargingRate}
                  onChange={(e) => setChargingRate(Number(e.target.value))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                  <span>₹20 (Floor)</span>
                  <span className="text-emerald-700 font-bold">₹25-₹45 Sweet Spot</span>
                  <span>₹75/hr</span>
                </div>
              </div>

              <div className="space-y-1.5 clean-card-subtle p-3.5">
                <div className="flex justify-between text-xs text-slate-900 font-bold">
                  <span>Parking License Fee:</span>
                  <span className="font-mono text-sky-700 font-black">₹{parkingRate}/hr</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="40"
                  step="5"
                  value={parkingRate}
                  onChange={(e) => setParkingRate(Number(e.target.value))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                  <span>₹5/hr</span>
                  <span>₹10-₹20 Fair Real Estate</span>
                  <span>₹40/hr</span>
                </div>
              </div>
            </div>

            {/* Fair Pricing Economics Callout for Host */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                <Coins className="w-4 h-4 text-emerald-600" />
                <span>Host Profitability Projection at ₹{chargingRate}/hr:</span>
              </div>
              <p className="text-[11px] text-emerald-800 font-medium">
                15A socket consumes ~3.0 kWh/hr (costing you ~₹22.50 at state grid tariffs). 
                At <strong>₹{chargingRate}/hr</strong>, you earn <strong>~₹{Math.max(5, chargingRate - 22.50).toFixed(0)} pure net profit per charging hour</strong>, 
                plus footfall for your food, groceries, or farm stay!
              </p>
            </div>

            {/* Safety Checkboxes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={hasGrounding}
                  onChange={(e) => setHasGrounding(e.target.checked)}
                  className="accent-[#00e599] rounded"
                />
                <span>Dedicated Earth Pit</span>
              </label>

              <label className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={hasSolarBackup}
                  onChange={(e) => setHasSolarBackup(e.target.checked)}
                  className="accent-[#00e599] rounded"
                />
                <span>Solar Battery Backup</span>
              </label>

              <label className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={isCoveredParking}
                  onChange={(e) => setIsCoveredParking(e.target.checked)}
                  className="accent-[#00e599] rounded"
                />
                <span>Covered Parking Bay</span>
              </label>
            </div>
          </div>

          {/* Host Contact */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Host Full Name:</label>
              <input
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                required
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:border-emerald-500 shadow-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">Phone Number:</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:border-emerald-500 shadow-sm"
              />
            </div>
          </div>

          {/* Action CTA */}
          <div className="flex items-center gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3.5 rounded-full mint-cta-btn font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
            >
              {isSubmitting ? 'Registering GPS Pin...' : 'Register Socket on PMGSY Map'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
