import React, { useState, useEffect } from 'react';
import { Calculator, TrendingUp, Zap, CheckCircle2 } from 'lucide-react';
import { DynamicPricingResult } from '../types';

export const DynamicPricingSimulator: React.FC = () => {
  const [baseRateRupees, setBaseRateRupees] = useState<number>(30);
  const [dayOfWeek, setDayOfWeek] = useState<string>('SATURDAY');
  const [hourOfDay, setHourOfDay] = useState<number>(9);
  const [distanceToNextKm, setDistanceToNextKm] = useState<number>(18);
  const [isHolidaySeason, setIsHolidaySeason] = useState<boolean>(false);
  const [result, setResult] = useState<DynamicPricingResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchDynamicPricing = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/pricing/dynamic-quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseRatePaise: baseRateRupees * 100,
          dayOfWeek,
          hourOfDay,
          distanceToNextFunctionalKm: distanceToNextKm,
          isHolidaySeason,
          minPriceCapPaise: 2000,  // ₹20.00 Floor
          maxPriceCapPaise: 12000, // ₹120.00 Ceiling
        }),
      });
      const data = await response.json();
      setResult(data);
    } catch (err) {
      console.error('Pricing calculation error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDynamicPricing();
  }, [baseRateRupees, dayOfWeek, hourOfDay, distanceToNextKm, isHolidaySeason]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8 animate-in fade-in duration-300">
      {/* Title */}
      <div>
        <div className="flex items-center gap-2 mb-1.5 text-emerald-700 text-xs font-bold uppercase tracking-wider">
          <Calculator className="w-4 h-4 text-emerald-600" />
          <span>Dynamic Pricing & Scarcity Recommendation Engine</span>
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">
          Algorithmic Surge & Scarcity Optimizer
        </h1>
        <p className="text-slate-600 text-sm mt-1 max-w-2xl font-medium">
          Simulate platform rate recommendations along highway corridors based on real-time traffic volume, calendar surge factors, and charging scarcity gaps while strictly enforcing regulatory floor and ceiling caps.
        </p>
      </div>

      {/* Formula Banner */}
      <div className="clean-card p-6 space-y-2">
        <div className="text-xs font-mono text-emerald-700 font-black uppercase">Dynamic Pricing Formula</div>
        <div className="text-lg md:text-xl font-black font-mono text-slate-900 flex flex-wrap items-center gap-2">
          <span className="text-emerald-700">Recommended Price</span>
          <span className="text-slate-400">=</span>
          <span className="text-sky-700">Base Rate</span>
          <span className="text-slate-400">×</span>
          <span className="text-amber-600">Surge Factor</span>
          <span className="text-slate-400">×</span>
          <span className="text-purple-700">Scarcity Multiplier</span>
        </div>
        <p className="text-xs text-slate-600 font-medium">
          Enforces regulatory <strong className="text-slate-900">₹20/hr Floor</strong> (to ensure host power cost recovery) and <strong className="text-slate-900">₹120/hr Ceiling Cap</strong> (to prevent predatory gouging in remote mountain sections).
        </p>
      </div>

      {/* Interactive Controls & Output Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Controls Column */}
        <div className="lg:col-span-7 clean-card p-6 space-y-6">
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <span>Corridor & Environmental Parameters</span>
          </h3>

          {/* 1. Base Rate */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-700 font-bold">Host Base Socket Rate:</span>
              <span className="text-emerald-700 font-black font-mono text-sm">₹{baseRateRupees}/hr</span>
            </div>
            <input
              type="range"
              min="20"
              max="90"
              step="5"
              value={baseRateRupees}
              onChange={(e) => setBaseRateRupees(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-medium font-mono">
              <span>₹20 (Floor)</span>
              <span>₹40 (Standard 16A)</span>
              <span>₹90 (Fast 7.4kW AC)</span>
            </div>
          </div>

          {/* 2. Corridor Traffic Day & Rush Hour */}
          <div className="space-y-3">
            <label className="text-xs text-slate-900 font-bold block">Highway Transit Period</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'FRIDAY', label: 'Fri Evening', desc: 'Outbound Rush', hour: 18 },
                { id: 'SATURDAY', label: 'Sat Morning', desc: 'Peak Getaway', hour: 9 },
                { id: 'SUNDAY', label: 'Sun Return', desc: 'Inbound Return', hour: 17 },
                { id: 'WEEKDAY', label: 'Normal Weekday', desc: 'Baseline Transit', hour: 12 },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDayOfWeek(opt.id);
                    setHourOfDay(opt.hour);
                  }}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    dayOfWeek === opt.id
                      ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-black text-slate-900">{opt.label}</div>
                  <div className="text-[10px] text-slate-500 font-medium">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Distance to Next Functional Charger (Scarcity Multiplier) */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-700 font-bold">Distance to Next Functional Charger:</span>
              <span className="text-purple-700 font-black font-mono text-sm">{distanceToNextKm} km</span>
            </div>
            <input
              type="range"
              min="2"
              max="35"
              step="1"
              value={distanceToNextKm}
              onChange={(e) => setDistanceToNextKm(Number(e.target.value))}
              className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-medium font-mono">
              <span>2 km (Urban Density)</span>
              <span>15 km (Threshold)</span>
              <span>35 km (Bandipur/Kalhatty Gap)</span>
            </div>
          </div>

          {/* 4. Holiday Season Spike Toggle */}
          <div className="flex items-center justify-between p-3.5 rounded-2xl clean-card-subtle">
            <div>
              <div className="text-xs font-bold text-slate-900">Long Weekend / Festival Holiday Spike</div>
              <div className="text-[10px] text-slate-500 font-medium">Applies 1.60x holiday corridor rush factor</div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isHolidaySeason}
                onChange={(e) => setIsHolidaySeason(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#00e599]"></div>
            </label>
          </div>
        </div>

        {/* Dynamic Result Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="clean-card p-6 space-y-5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Algorithm Recommendation
              </span>
              {result?.capEnforced !== 'NONE' && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                  {result?.capEnforced}
                </span>
              )}
            </div>

            {/* Big Recommended Price */}
            <div>
              <div className="text-4xl font-black text-slate-900 tracking-tight">
                ₹{result?.finalPriceInRupees || '0'}
                <span className="text-base text-slate-500 font-normal"> / hour</span>
              </div>
              <p className="text-xs text-emerald-700 font-bold mt-1">
                Optimized for maximum host revenue & high driver booking conversion.
              </p>
            </div>

            {/* Formula Step-by-Step Breakdown */}
            <div className="clean-card-subtle p-4 space-y-2 text-xs font-mono">
              <div className="flex justify-between text-slate-700">
                <span>Base Rate:</span>
                <span className="text-slate-900 font-bold">₹{baseRateRupees}.00</span>
              </div>

              <div className="flex justify-between text-slate-700">
                <span>Highway Surge Factor:</span>
                <span className="text-amber-700 font-bold">{result?.surgeFactor}x</span>
              </div>

              <div className="flex justify-between text-slate-700">
                <span>Scarcity Multiplier:</span>
                <span className="text-purple-700 font-bold">{result?.scarcityMultiplier}x</span>
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-between text-slate-500 text-[11px]">
                <span>Raw Mathematical Product:</span>
                <span>₹{((result?.rawCalculatedPrice || 0) / 100).toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-slate-500 text-[11px]">
                <span>Enforced Caps (Floor - Ceiling):</span>
                <span>₹20.00 - ₹120.00</span>
              </div>
            </div>

            {/* Scarcity Rationale Card */}
            <div className="clean-card-subtle p-3.5 text-xs space-y-1">
              <div className="text-slate-500 font-bold">Scarcity Engine Assessment:</div>
              <div className="text-slate-900 font-bold">{result?.scarcityReason}</div>
            </div>

            {/* Visual Gauge */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[11px] text-slate-600 font-mono font-bold">
                <span>Floor: ₹20</span>
                <span className="text-emerald-700">Current: ₹{result?.finalPriceInRupees}</span>
                <span>Ceiling: ₹120</span>
              </div>
              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden flex">
                <div
                  className="bg-gradient-to-r from-[#00e599] via-amber-400 to-purple-600 h-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(10, (((result?.finalPriceInRupees || 20) - 20) / (120 - 20)) * 100))}%`,
                  }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
