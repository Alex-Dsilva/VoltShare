import React, { useState, useEffect } from 'react';
import { BarChart3, Navigation, Info } from 'lucide-react';
import { TrafficProjection } from '../types';

export const HostTrafficEstimator: React.FC = () => {
  const [selectedWaypointIndex, setSelectedWaypointIndex] = useState<number>(5); // Mandya Expressway
  const [socketType, setSocketType] = useState<string>('16A_COMMANDO');
  const [hourlyRate, setHourlyRate] = useState<number>(40);
  const [parkingSpots, setParkingSpots] = useState<number>(1);
  const [projection, setProjection] = useState<TrafficProjection | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const WAYPOINTS = [
    { name: "Bengaluru NICE Road Junction (Km 0)", lat: 12.8711, lng: 77.4660 },
    { name: "Bidadi Breakfast & Industrial Pitstop (Km 32)", lat: 12.7972, lng: 77.3876 },
    { name: "Ramanagara Highway Crafts (Km 48)", lat: 12.7214, lng: 77.2799 },
    { name: "Channapatna Heritage Transit (Km 60)", lat: 12.6518, lng: 77.2089 },
    { name: "Maddur Bypass Rest Area (Km 82)", lat: 12.5841, lng: 77.0456 },
    { name: "Mandya Expressway Midpoint (Km 99)", lat: 12.5244, lng: 76.8958 },
    { name: "Srirangapatna Heritage Node (Km 124)", lat: 12.4238, lng: 76.6953 },
    { name: "Mysuru Outer Ring Road Exit (Km 143)", lat: 12.3051, lng: 76.6552 },
    { name: "Nanjangud NH-766 Junction (Km 168)", lat: 12.1192, lng: 76.6811 },
    { name: "Gundlupet Forest Gateway (Km 205)", lat: 11.8083, lng: 76.6896 },
    { name: "Bandipur National Park Buffer (Km 228)", lat: 11.6663, lng: 76.6331 },
    { name: "Masinagudi / Mudumalai Foothills (Km 247)", lat: 11.5724, lng: 76.6433 },
    { name: "Kalhatty 36-Hairpin Base (Km 262)", lat: 11.4722, lng: 76.6833 },
    { name: "Ooty Fern Hill & Town (Km 278)", lat: 11.4102, lng: 76.6950 },
  ];

  const fetchEstimates = async () => {
    setLoading(true);
    const wp = WAYPOINTS[selectedWaypointIndex];
    try {
      const response = await fetch('/api/traffic/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: wp.lat,
          longitude: wp.lng,
          socketType,
          hourlyRateRupees: hourlyRate,
          parkingSpots,
          offersParking: true,
        }),
      });
      const data = await response.json();
      setProjection(data);
    } catch (err) {
      console.error('Failed to fetch traffic projection:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEstimates();
  }, [selectedWaypointIndex, socketType, hourlyRate, parkingSpots]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8 animate-in fade-in duration-300">
      {/* Title */}
      <div>
        <div className="flex items-center gap-2 mb-1.5 text-emerald-700 text-xs font-bold uppercase tracking-wider">
          <Navigation className="w-4 h-4 text-emerald-600" />
          <span>Corridor Monetization & Traffic Volume Engine</span>
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">
          Host Revenue & Highway EV Volume Estimator
        </h1>
        <p className="text-slate-600 text-sm mt-1 max-w-2xl font-medium">
          Monetize your residential driveway, homestay, farmstay, or roadside restaurant along the ~280 km Bengaluru to Ooty corridor (NH-275 / SH-17 / NH-766).
        </p>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Controls Column */}
        <div className="lg:col-span-7 clean-card p-6 space-y-6">
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            <span>Host Location & Hardware Configuration</span>
          </h3>

          {/* Waypoint Select */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-900 block">
              Corridor Location / Nearest Highway Milestone
            </label>
            <select
              value={selectedWaypointIndex}
              onChange={(e) => setSelectedWaypointIndex(Number(e.target.value))}
              className="w-full bg-slate-50 border border-slate-300 rounded-2xl p-3 text-xs text-slate-900 font-bold focus:outline-none focus:border-emerald-500 shadow-sm"
            >
              {WAYPOINTS.map((wp, idx) => (
                <option key={wp.name} value={idx}>
                  {wp.name}
                </option>
              ))}
            </select>
          </div>

          {/* Socket Hardware Type */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-900 block">
              Installed Electrical Socket Hardware
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: '15A_3PIN', name: '15A 3-Pin AC', desc: 'Standard household socket, dedicated earthing' },
                { id: '16A_COMMANDO', name: '16A Commando Plug', desc: 'Industrial heavy duty socket with MCB' },
                { id: 'TYPE_2_7KW', name: 'Type 2 AC (7.4 kW)', desc: 'Fast AC wallbox with dedicated meter' },
              ].map((hw) => (
                <button
                  key={hw.id}
                  type="button"
                  onClick={() => setSocketType(hw.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    socketType === hw.id
                      ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-black text-slate-900">{hw.name}</div>
                  <div className="text-[10px] text-slate-500 mt-1 font-medium">{hw.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Hourly Rate Slider */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-700 font-bold">Proposed Hourly Socket Usage Rate:</span>
              <span className="text-emerald-700 font-black font-mono text-sm">₹{hourlyRate}/hr</span>
            </div>
            <input
              type="range"
              min="20"
              max="90"
              step="5"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-medium font-mono">
              <span>₹20 (Floor)</span>
              <span>₹40 (Median)</span>
              <span>₹90 (Premium Fast AC)</span>
            </div>
          </div>

          {/* Parking Spots */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-700 font-bold">Available Parking Bays:</span>
              <span className="text-sky-700 font-black font-mono text-sm">{parkingSpots} Slot{parkingSpots > 1 ? 's' : ''}</span>
            </div>
            <input
              type="range"
              min="1"
              max="4"
              step="1"
              value={parkingSpots}
              onChange={(e) => setParkingSpots(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
            />
          </div>
        </div>

        {/* Projection Results Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="clean-card p-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Monthly Net Earnings Projection
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                12% PLATFORM FEE DEDUCTED
              </span>
            </div>

            {/* Big Projected Earnings */}
            <div>
              <div className="text-4xl font-black text-slate-900 tracking-tight">
                ₹{projection?.projectedFinancials?.netHostMonthlyEarningsRupees?.toLocaleString('en-IN') || '0'}
                <span className="text-sm text-slate-500 font-normal"> / month</span>
              </div>
              <div className="text-xs text-slate-600 mt-1 font-medium">
                Projected Annual Host Income:{' '}
                <strong className="text-slate-900 font-mono font-bold">
                  ₹{projection?.projectedFinancials?.annualizedHostEarningsRupees?.toLocaleString('en-IN') || '0'}
                </strong>
              </div>
            </div>

            {/* Corridor Traffic Metrics */}
            <div className="clean-card-subtle p-4 space-y-2.5 text-xs font-mono">
              <div className="flex justify-between text-slate-700">
                <span>Corridor Monthly EV Volume:</span>
                <span className="text-slate-900 font-bold">~22,500 Trips</span>
              </div>

              <div className="flex justify-between text-slate-700">
                <span>Monthly Driver Map Impressions:</span>
                <span className="text-sky-700 font-bold">
                  {projection?.monthlyTrafficMetrics?.monthlyDriverImpressions?.toLocaleString('en-IN') || 0}
                </span>
              </div>

              <div className="flex justify-between text-slate-700">
                <span>Projected Monthly Bookings:</span>
                <span className="text-emerald-700 font-bold">
                  {projection?.monthlyTrafficMetrics?.projectedMonthlyBookings || 0} Sessions
                </span>
              </div>

              <div className="flex justify-between text-slate-700">
                <span>Avg Session Duration:</span>
                <span className="text-amber-700 font-bold">
                  {projection?.monthlyTrafficMetrics?.avgSessionHours} Hours
                </span>
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-between text-slate-500 text-[11px]">
                <span>Gross Monthly Revenue:</span>
                <span className="text-slate-900 font-bold">
                  ₹{projection?.projectedFinancials?.grossMonthlyRevenueRupees?.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>Platform Commission (12%):</span>
                <span className="text-slate-700">
                  - ₹{projection?.projectedFinancials?.platformFeeRupees?.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Strategic Advice */}
            <div className="clean-card-subtle p-4 text-xs space-y-1">
              <div className="text-emerald-800 font-bold flex items-center gap-1.5">
                <Info className="w-4 h-4 text-emerald-600" />
                <span>Corridor Position Intelligence:</span>
              </div>
              <p className="text-slate-700 leading-relaxed text-[11px] font-medium">
                {projection?.strategicAdvice}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
