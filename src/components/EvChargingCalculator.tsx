import React, { useState, useEffect } from 'react';
import { 
  Zap, 
  Car, 
  Battery, 
  Clock, 
  ShieldCheck, 
  AlertTriangle, 
  TrendingUp, 
  Coins, 
  Cable, 
  Store, 
  Utensils, 
  Home, 
  Gauge, 
  CheckCircle2, 
  ChevronRight,
  Info
} from 'lucide-react';
import { EvModelItem, EvCalculationResult } from '../types';

export const EvChargingCalculator: React.FC = () => {
  const [categories, setCategories] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [vehicles, setVehicles] = useState<EvModelItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [selectedModelId, setSelectedModelId] = useState<string>('ola-s1-pro-gen2');

  // Interactive Sliders
  const [startSoc, setStartSoc] = useState<number>(20);
  const [targetSoc, setTargetSoc] = useState<number>(80);
  const [measuredVoltage, setMeasuredVoltage] = useState<number>(225);
  const [extensionLengthMeters, setExtensionLengthMeters] = useState<number>(10);
  const [hourlySocketRate, setHourlySocketRate] = useState<number>(35);
  const [localTariffRate, setLocalTariffRate] = useState<number>(7.50);

  // Calculation Result
  const [calculationResult, setCalculationResult] = useState<EvCalculationResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Load database
  useEffect(() => {
    const fetchDatabase = async () => {
      try {
        const res = await fetch('/api/ev/database');
        const data = await res.json();
        setCategories(data.categories || []);
        setBrands(data.brands || []);
        setVehicles(data.vehicles || []);
        if (data.vehicles?.length > 0 && !selectedModelId) {
          setSelectedModelId(data.vehicles[0].id);
        }
      } catch (err) {
        console.error('Failed to load EV database:', err);
      }
    };
    fetchDatabase();
  }, []);

  // Compute metrics whenever inputs change
  useEffect(() => {
    if (!selectedModelId) return;

    const computeMetrics = async () => {
      setIsLoading(true);
      try {
        const res = await fetch('/api/ev/calculate-charging', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelId: selectedModelId,
            startSocPercent: startSoc,
            targetSocPercent: Math.max(startSoc + 5, targetSoc),
            measuredVoltage,
            extensionLengthMeters,
            hourlySocketRateRupees: hourlySocketRate,
            localTariffRatePerUnitRupees: localTariffRate,
          }),
        });
        const data = await res.json();
        setCalculationResult(data);
      } catch (err) {
        console.error('Failed to calculate charging metrics:', err);
      } finally {
        setIsLoading(false);
      }
    };

    computeMetrics();
  }, [selectedModelId, startSoc, targetSoc, measuredVoltage, extensionLengthMeters, hourlySocketRate, localTariffRate]);

  // Filter vehicles
  const filteredVehicles = vehicles.filter((v) => {
    const matchCat = selectedCategory === 'ALL' || v.category === selectedCategory;
    const matchBrand = selectedBrand === 'ALL' || v.brand === selectedBrand;
    return matchCat && matchBrand;
  });

  const activeVehicle = vehicles.find((v) => v.id === selectedModelId) || vehicles[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header Banner */}
      <div className="clean-card p-6 md:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                UNIVERSAL MULTI-EV TELEMATICS
              </span>
              <span className="text-xs text-slate-500 font-medium">Indian 2W, 3W, 4W & LCV Commercial Fleets</span>
            </div>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight">
              EV Battery & Roadside Socket Analyzer
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              Calculate exact charging durations, extension cord voltage drops, units consumed, and fair pricing 
              profitability for roadside dhabas, village kirana shops, and rural farmstay hosts.
            </p>
          </div>

          {/* Quick Metrics Badge */}
          <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <Coins className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Host Fair Price Guidance</div>
              <div className="text-xl font-black text-slate-900 mt-0.5">₹25 - ₹45 <span className="text-xs font-semibold text-slate-500">/ hour</span></div>
              <div className="text-[10px] text-emerald-700 font-bold">~₹15 - ₹28 pure profit/hr over DISCOM tariff</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid: Left Controls (5 cols) + Right Analytics (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Column: Vehicle Selection & Sliders */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Step 1: Vehicle Selector Card */}
          <div className="clean-card p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Car className="w-4 h-4 text-emerald-600" />
                <span>1. Select EV Model & Variant</span>
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {vehicles.length} Models Indexed
              </span>
            </div>

            {/* Category Pills */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Vehicle Category</label>
              <div className="flex flex-wrap gap-1.5">
                {['ALL', ...categories].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => {
                      setSelectedCategory(cat);
                      const matching = vehicles.find(v => cat === 'ALL' || v.category === cat);
                      if (matching) setSelectedModelId(matching.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Classes' : cat.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Vehicle Model Dropdown */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Model Variant & Battery Pack</label>
              <select
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-xs text-slate-900 font-bold focus:outline-none focus:border-emerald-500 shadow-inner"
              >
                {filteredVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} - {v.modelName} ({v.batteryCapacityKwh} kWh)
                  </option>
                ))}
              </select>
            </div>

            {/* Active Vehicle Specs Pill Box */}
            {activeVehicle && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2 text-xs">
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-medium">Battery Pack:</span>
                  <span className="font-bold text-slate-900 font-mono">{activeVehicle.batteryCapacityKwh} kWh</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-medium">AC Onboard Charger (OBC) Intake:</span>
                  <span className="font-bold text-emerald-700 font-mono">Max {activeVehicle.maxAcChargingKw} kW</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-medium">Safe 15A Socket Continuous Intake:</span>
                  <span className="font-bold text-slate-900 font-mono">3.1 kW (13.5A limit)</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span className="font-medium">Real-World Certified Range:</span>
                  <span className="font-bold text-slate-900 font-mono">~{activeVehicle.realWorldRangeKm} km</span>
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Battery State of Charge (SoC) Controls */}
          <div className="clean-card p-6 space-y-5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Battery className="w-4 h-4 text-emerald-600" />
              <span>2. State of Charge (SoC%) Target</span>
            </h3>

            {/* Start SoC Slider */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-600">Starting Battery Level:</span>
                <span className="font-black text-slate-900 font-mono px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                  {startSoc}%
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="85"
                step="5"
                value={startSoc}
                onChange={(e) => setStartSoc(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
            </div>

            {/* Target SoC Slider */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-600">Target Charge Level:</span>
                <span className="font-black text-emerald-700 font-mono px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200">
                  {targetSoc}%
                </span>
              </div>
              <input
                type="range"
                min={startSoc + 5}
                max="100"
                step="5"
                value={targetSoc}
                onChange={(e) => setTargetSoc(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
            </div>

            {/* Segmented Battery Preview (Reference Screen 2/3 style) */}
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200 flex items-center justify-between shadow-sm">
              <div className="text-xs">
                <div className="font-bold text-slate-900">Session Delta: +{Math.max(0, targetSoc - startSoc)}%</div>
                <div className="text-[10px] text-slate-500 font-medium">Adding safe highway driving buffer</div>
              </div>
              <div className="flex gap-1 items-center bg-slate-50 px-2 py-2 rounded-xl border border-slate-200">
                <span className={`w-2 h-7 rounded-full transition-all ${startSoc >= 20 ? 'bg-[#00e599]' : 'bg-slate-200'}`}></span>
                <span className={`w-2 h-7 rounded-full transition-all ${startSoc >= 40 || targetSoc >= 40 ? 'bg-[#00e599]' : 'bg-slate-200'}`}></span>
                <span className={`w-2 h-7 rounded-full transition-all ${targetSoc >= 60 ? 'bg-[#00e599]' : 'bg-slate-200'}`}></span>
                <span className={`w-2 h-7 rounded-full transition-all ${targetSoc >= 80 ? 'bg-[#00e599]' : 'bg-slate-200'}`}></span>
                <span className={`w-2 h-7 rounded-full transition-all ${targetSoc >= 95 ? 'bg-[#00e599]' : 'bg-slate-200'}`}></span>
              </div>
            </div>
          </div>

          {/* Step 3: Roadside Socket & Extension Board Specs */}
          <div className="clean-card p-6 space-y-5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Cable className="w-4 h-4 text-emerald-600" />
              <span>3. Socket Voltage & Extension Cord</span>
            </h3>

            {/* Socket Voltage Slider */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-600">Measured Line Voltage:</span>
                <span className="font-black text-slate-900 font-mono px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                  {measuredVoltage} V AC
                </span>
              </div>
              <input
                type="range"
                min="190"
                max="250"
                step="2"
                value={measuredVoltage}
                onChange={(e) => setMeasuredVoltage(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                <span>190V (Rural Undervoltage)</span>
                <span>230V Nominal</span>
                <span>250V (Surge)</span>
              </div>
            </div>

            {/* Extension Cord Distance Slider */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-600">Extension Cord Distance:</span>
                <span className="font-black text-slate-900 font-mono px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200">
                  {extensionLengthMeters} meters
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="25"
                step="5"
                value={extensionLengthMeters}
                onChange={(e) => setExtensionLengthMeters(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                <span>0m (Direct Wall Socket)</span>
                <span>10m (Standard)</span>
                <span>25m (Courtyard Reach)</span>
              </div>
            </div>

            {/* Spot Hourly Pricing Slider */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-600">Host Hourly Socket Rate:</span>
                <span className="font-black text-emerald-700 font-mono px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200">
                  ₹{hourlySocketRate} / hr
                </span>
              </div>
              <input
                type="range"
                min="20"
                max="75"
                step="5"
                value={hourlySocketRate}
                onChange={(e) => setHourlySocketRate(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 font-medium flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  <strong>Sweet Spot: ₹25 - ₹45/hr.</strong> Keeps charging ultra-affordable for drivers while giving hosts a high margin over grid tariffs!
                </span>
              </div>
            </div>

          </div>

        </div>

        {/* Right Column: Real-Time Results & Spot Economics */}
        <div className="lg:col-span-7 space-y-6">
          
          {calculationResult && (
            <>
              {/* Primary Output Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                
                {/* Charging Time Card */}
                <div className="clean-card p-5 space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-bold uppercase tracking-wider">
                    <Clock className="w-4 h-4 text-emerald-600" />
                    <span>Estimated Time</span>
                  </div>
                  <div className="text-3xl font-black text-slate-900 tracking-tight mt-1">
                    {calculationResult.chargingTime.formattedTime}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    At continuous 13.5A draw (3.1 kW)
                  </p>
                </div>

                {/* Energy Units Card */}
                <div className="clean-card p-5 space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-bold uppercase tracking-wider">
                    <Zap className="w-4 h-4 text-cyan-600" />
                    <span>Energy Required</span>
                  </div>
                  <div className="text-3xl font-black text-slate-900 tracking-tight mt-1">
                    {calculationResult.sessionParameters.unitsConsumedKwh} <span className="text-base font-bold text-slate-500">kWh</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Sub-metered units from smart plug
                  </p>
                </div>

                {/* Added Range Card */}
                <div className="clean-card p-5 space-y-1">
                  <div className="flex items-center gap-2 text-slate-500 text-xs font-bold uppercase tracking-wider">
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                    <span>Range Added</span>
                  </div>
                  <div className="text-3xl font-black text-emerald-600 tracking-tight mt-1">
                    +{calculationResult.sessionParameters.addedRangeKm} <span className="text-base font-bold text-slate-500">km</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Based on real Indian road efficiency
                  </p>
                </div>

              </div>

              {/* Extension Board Safety & Voltage Drop Analysis */}
              <div className="clean-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Extension Cord & Voltage Drop Safety Assessment</span>
                  </h3>
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                    calculationResult.electricalDelivery.extensionSafetyStatus === 'SAFE'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-300'
                  }`}>
                    {calculationResult.electricalDelivery.extensionSafetyStatus === 'SAFE' ? 'CEA SAFE RUN' : 'CABLE CAUTION'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="clean-card-subtle p-3">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Socket Voltage</div>
                    <div className="text-base font-black text-slate-900 font-mono mt-0.5">
                      {calculationResult.electricalDelivery.measuredSocketVoltage}V
                    </div>
                  </div>
                  <div className="clean-card-subtle p-3">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Voltage Drop</div>
                    <div className="text-base font-black text-amber-600 font-mono mt-0.5">
                      -{calculationResult.electricalDelivery.voltageDropVolts}V
                    </div>
                  </div>
                  <div className="clean-card-subtle p-3">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Voltage At Car</div>
                    <div className="text-base font-black text-emerald-600 font-mono mt-0.5">
                      {calculationResult.electricalDelivery.effectiveVoltageAtCar}V
                    </div>
                  </div>
                  <div className="clean-card-subtle p-3">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Power Rate</div>
                    <div className="text-base font-black text-slate-900 font-mono mt-0.5">
                      {calculationResult.electricalDelivery.deliveredKw} kW
                    </div>
                  </div>
                </div>

                {/* Safety Advice Box */}
                <div className={`p-4 rounded-2xl border text-xs font-medium flex items-start gap-3 ${
                  calculationResult.electricalDelivery.extensionSafetyStatus === 'SAFE'
                    ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50/70 border-amber-200 text-amber-900'
                }`}>
                  <AlertTriangle className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                    calculationResult.electricalDelivery.extensionSafetyStatus === 'SAFE' ? 'text-emerald-600' : 'text-amber-600'
                  }`} />
                  <div>
                    <div className="font-bold">
                      Recommended Wiring: {calculationResult.electricalDelivery.recommendedCable}
                    </div>
                    <p className="mt-0.5 text-slate-700">
                      {calculationResult.electricalDelivery.extensionAdvice}
                    </p>
                  </div>
                </div>
              </div>

              {/* Roadside Dhaba / Shop / House Economics Breakdown */}
              <div className="clean-card p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Coins className="w-4 h-4 text-emerald-600" />
                      <span>Roadside Spot Provider Economics (Dhaba / Shop / Homestay)</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Transparent accounting of electricity bills, driver savings, and host net profit
                    </p>
                  </div>
                  <span className="text-xs font-black font-mono px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                    +{calculationResult.spotEconomics.marginPercent}% Net Margin
                  </span>
                </div>

                {/* Financial Ledger Table */}
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between items-center py-2 border-b border-slate-100">
                    <span className="text-slate-600 font-medium">Driver Total Payment ({calculationResult.chargingTime.formattedTime} @ ₹{calculationResult.spotEconomics.hourlyRateRupees}/hr):</span>
                    <span className="font-black text-slate-900 font-mono">₹{calculationResult.spotEconomics.totalDriverPaymentRupees}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-slate-100">
                    <span className="text-slate-600 font-medium">
                      Host Grid Electricity Cost ({calculationResult.sessionParameters.unitsConsumedKwh} kWh @ ₹{localTariffRate}/unit):
                    </span>
                    <span className="font-bold text-red-600 font-mono">- ₹{calculationResult.spotEconomics.hostElectricityCostRupees}</span>
                  </div>
                  <div className="flex justify-between items-center py-2.5 bg-emerald-50/60 px-3 rounded-xl border border-emerald-200">
                    <span className="text-emerald-900 font-black">Net Socket Profit Pocketed by Host:</span>
                    <span className="font-black text-emerald-700 font-mono text-sm">+ ₹{calculationResult.spotEconomics.hostNetSocketProfitRupees}</span>
                  </div>
                </div>

                {/* Auxiliary Business Value Note */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-900 font-bold text-xs">
                      <Utensils className="w-3.5 h-3.5 text-amber-600" />
                      <span>Highway Dhaba</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      While car charges for 1-2 hours, family orders meals/tea generating <strong>₹250 - ₹500 extra revenue</strong>.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-900 font-bold text-xs">
                      <Store className="w-3.5 h-3.5 text-cyan-600" />
                      <span>Village Kirana</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Drivers stop for packaged snacks, coconut water, and groceries during rural transit.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-900 font-bold text-xs">
                      <Home className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Rural Homestay</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Overnight 8-hour charge provides 100% full battery for Ghat climbs to Ooty or Coonoor.
                    </p>
                  </div>
                </div>

              </div>

              {/* IoT Smart Sub-Meter ("VoltPlug") Hardware Card */}
              <div className="clean-card p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-200 flex items-center justify-center text-emerald-600">
                      <Gauge className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">VoltPlug IoT Sub-Meter Hardware</h4>
                      <p className="text-[10px] text-slate-500">Tamper-proof ESP32-C3 + HLW8032 Module (~₹1,199)</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    CLASS 1.0 ACCURACY
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  The VoltPlug sub-meter connects between the 15A wall socket and the driver's charging cable. 
                  It streams live voltage, current, pin temperature, and cumulative energy (kWh) to the platform in real-time, 
                  automatically cutting off power if voltage drops below 195V or pin temperature exceeds 65°C.
                </p>
              </div>
            </>
          )}

        </div>

      </div>
    </div>
  );
};
