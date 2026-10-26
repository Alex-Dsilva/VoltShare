import React, { useState } from 'react';
import { ShieldCheck, Scale, FileText, CheckCircle2, Calculator } from 'lucide-react';

export const LegalTechHub: React.FC = () => {
  const [calcServiceType, setCalcServiceType] = useState<string>('PARKING_AND_CHARGING');
  const [calcHourlySocketRupees, setCalcHourlySocketRupees] = useState<number>(30);
  const [calcHourlyParkingRupees, setCalcHourlyParkingRupees] = useState<number>(20);
  const [calcDurationHours, setCalcDurationHours] = useState<number>(2);
  const [calcIsCommercialHost, setCalcIsCommercialHost] = useState<boolean>(false);

  // Quick live math for the interactive auditor tool
  const socketSubtotal = calcServiceType !== 'PARKING_ONLY' ? calcHourlySocketRupees * calcDurationHours : 0;
  const parkingSubtotal = calcServiceType !== 'CHARGING_ONLY' ? calcHourlyParkingRupees * calcDurationHours : 0;
  const bookingSubtotal = socketSubtotal + parkingSubtotal;

  // 12% platform fee with ₹10 floor
  let platformFee = bookingSubtotal * 0.12;
  const isFloorApplied = platformFee < 10;
  if (isFloorApplied) platformFee = 10;

  // 2% gateway fee
  const gatewayFee = (bookingSubtotal + platformFee) * 0.02;

  // GST 18% on platform fee (SAC 9983)
  const gstPlatformFee = platformFee * 0.18;

  // GST 18% on facility if commercial host (SAC 998714 / SAC 997212)
  const gstFacility = calcIsCommercialHost ? bookingSubtotal * 0.18 : 0;
  const totalGst = gstPlatformFee + gstFacility;

  const totalAmountPayable = bookingSubtotal + platformFee + gatewayFee + totalGst;
  const netPlatformMargin = platformFee - gatewayFee - 2; // minus ₹2 server cost

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-10 animate-in fade-in duration-300">
      {/* Title */}
      <div>
        <div className="flex items-center gap-2 mb-1.5 text-emerald-700 text-xs font-bold uppercase tracking-wider">
          <Scale className="w-4 h-4 text-emerald-600" />
          <span>Regulatory Compliance & Legal Tech Architecture</span>
        </div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">
          Indian Legal, GST & Ministry of Power Framework
        </h1>
        <p className="text-slate-600 text-sm mt-1 max-w-2xl font-medium">
          Comprehensive statutory compliance architecture governing peer-to-peer electrical socket sharing and parking stall licensing under Indian law.
        </p>
      </div>

      {/* 3 Core Pillars Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Pillar 1 */}
        <div className="clean-card p-6 space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shadow-sm">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-base font-black text-slate-900">1. MoP De-Licensed Utility Model</h3>
          <p className="text-xs text-slate-600 leading-relaxed font-medium">
            Under Ministry of Power guidelines, EV battery charging is a <strong className="text-emerald-700">de-licensed activity</strong>. Sockets are billed strictly on a <strong className="text-slate-900">Facility Usage & Time Access</strong> model rather than per-unit kWh resale, avoiding state DISCOM licensing mandates under Section 12 of the Electricity Act 2003.
          </p>
        </div>

        {/* Pillar 2 */}
        <div className="clean-card p-6 space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-600 shadow-sm">
            <FileText className="w-5 h-5" />
          </div>
          <h3 className="text-base font-black text-slate-900">2. Dual-Service Separation</h3>
          <p className="text-xs text-slate-600 leading-relaxed font-medium">
            The platform contractually bifurcates transactions into:
            <br />• <strong className="text-sky-800">Service 1 (Parking):</strong> Short-term real estate license (SAC 997212).
            <br />• <strong className="text-emerald-800">Service 2 (Socket):</strong> Electrical socket usage fee (SAC 998714).
            <br />Prevents adverse tenancy claims on host driveways.
          </p>
        </div>

        {/* Pillar 3 */}
        <div className="clean-card p-6 space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600 shadow-sm">
            <Scale className="w-5 h-5" />
          </div>
          <h3 className="text-base font-black text-slate-900">3. GST & ECO Section 9(5)</h3>
          <p className="text-xs text-slate-600 leading-relaxed font-medium">
            Platform acts as an <strong className="text-purple-800">Electronic Commerce Operator (ECO)</strong> under Section 9(5) CGST Act 2017. 18% GST collected on Platform Fees (SAC 9983). For small unregistered hosts (&lt; ₹20L/yr), platform operates as an agency/facilitator.
          </p>
        </div>
      </div>

      {/* Interactive Compliance & Invoice Audit Workbench */}
      <div className="clean-card p-6 md:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-600" />
              <span>Interactive GST & Profit Margin Audit Simulator</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              Verify platform profitability, statutory GST collections, and guaranteed host payouts in real-time.
            </p>
          </div>
          <span className="hidden sm:inline-block px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            PROFITABILITY FLOOR: ₹10
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Controls Column */}
          <div className="lg:col-span-6 space-y-4">
            {/* Service Toggle */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-900">Selected Service:</label>
              <div className="grid grid-cols-3 gap-2">
                {['PARKING_AND_CHARGING', 'CHARGING_ONLY', 'PARKING_ONLY'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setCalcServiceType(type)}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all ${
                      calcServiceType === type
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-2 ring-emerald-500/20'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {type === 'PARKING_AND_CHARGING' ? 'Both Services' : type === 'CHARGING_ONLY' ? 'Socket Only' : 'Parking Only'}
                  </button>
                ))}
              </div>
            </div>

            {/* Socket & Parking rates */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-slate-700 font-bold">Socket Rate (₹/hr):</label>
                <input
                  type="number"
                  min="20"
                  max="120"
                  value={calcHourlySocketRupees}
                  onChange={(e) => setCalcHourlySocketRupees(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-700 font-bold">Parking Rate (₹/hr):</label>
                <input
                  type="number"
                  min="10"
                  max="100"
                  value={calcHourlyParkingRupees}
                  onChange={(e) => setCalcHourlyParkingRupees(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-sm"
                />
              </div>
            </div>

            {/* Duration Slider */}
            <div className="space-y-1 clean-card-subtle p-3.5">
              <div className="flex justify-between text-xs text-slate-900 font-bold">
                <span>Duration (Hours):</span>
                <span className="font-mono text-emerald-700">{calcDurationHours}h</span>
              </div>
              <input
                type="range"
                min="1"
                max="8"
                step="0.5"
                value={calcDurationHours}
                onChange={(e) => setCalcDurationHours(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
              />
            </div>

            {/* Commercial Host Toggle */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl clean-card-subtle">
              <div>
                <div className="text-xs font-bold text-slate-900">Commercial Host (Turnover &gt; ₹20L)</div>
                <div className="text-[10px] text-slate-500 font-medium">Applies 18% GST on Charging Facility (SAC 998714)</div>
              </div>
              <input
                type="checkbox"
                checked={calcIsCommercialHost}
                onChange={(e) => setCalcIsCommercialHost(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 accent-[#00e599] cursor-pointer"
              />
            </div>
          </div>

          {/* Audit Result Column */}
          <div className="lg:col-span-6 clean-card-subtle p-6 space-y-4 text-xs font-mono">
            <div className="text-xs font-black text-slate-900 border-b border-slate-200 pb-2 flex justify-between">
              <span>STATUTORY INVOICE LEDGER</span>
              <span className="text-emerald-700 font-bold">INR (₹)</span>
            </div>

            <div className="space-y-2 text-slate-700">
              <div className="flex justify-between">
                <span>Base Facility Subtotal:</span>
                <span className="text-slate-900 font-bold">₹{bookingSubtotal.toFixed(2)}</span>
              </div>

              <div className="flex justify-between">
                <span className="flex items-center gap-1">
                  <span>Platform Fee (12%):</span>
                  {isFloorApplied && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">
                      ₹10 Floor Active
                    </span>
                  )}
                </span>
                <span className="text-slate-900 font-bold">₹{platformFee.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-slate-500">
                <span>Gateway Fee Recovery (2%):</span>
                <span>₹{gatewayFee.toFixed(2)}</span>
              </div>

              <div className="flex justify-between text-emerald-800 font-bold pt-1 border-t border-slate-200">
                <span>Platform GST @ 18% (SAC 9983):</span>
                <span>₹{gstPlatformFee.toFixed(2)}</span>
              </div>

              {calcIsCommercialHost && (
                <div className="flex justify-between text-emerald-800 font-bold">
                  <span>Facility GST @ 18% (SAC 998714):</span>
                  <span>₹{gstFacility.toFixed(2)}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-300 flex justify-between text-sm font-black text-slate-900">
                <span>Total Amount Paid by Driver:</span>
                <span className="text-emerald-700 text-base">₹{totalAmountPayable.toFixed(2)}</span>
              </div>
            </div>

            {/* Profitability Margin Breakdown */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-1.5 text-[11px] shadow-sm">
              <div className="font-bold text-slate-900">Platform Margin & Payout Breakdown:</div>
              <div className="flex justify-between text-slate-700">
                <span>Host Net Payout:</span>
                <span className="text-emerald-700 font-bold">₹{(bookingSubtotal + gstFacility).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>Net Platform Margin (Fee - Gateway - ₹2 Server):</span>
                <span className="text-sky-700 font-bold">₹{netPlatformMargin.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mandatory Digital Agreements Summary */}
      <div className="space-y-4">
        <h2 className="text-xl font-black text-slate-900">Mandatory Digital Agreement Architecture</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="clean-card p-6 space-y-2.5 text-xs">
            <h4 className="font-bold text-emerald-800 text-sm flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Host Property License Agreement</span>
            </h4>
            <p className="text-slate-600 leading-relaxed font-medium">
              Grants a temporary, revocable, non-exclusive license for verified drivers to park and connect to the socket. Explicitly disclaims tenancy or leasehold rights under Indian Transfer of Property Act 1882. Requires dedicated earthing under Central Electricity Authority (CEA) safety guidelines.
            </p>
          </div>

          <div className="clean-card p-6 space-y-2.5 text-xs">
            <h4 className="font-bold text-emerald-800 text-sm flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Driver P2P Waiver & Surge Release</span>
            </h4>
            <p className="text-slate-600 leading-relaxed font-medium">
              Voluntary waiver acknowledging peer-to-peer nature. Drivers release host from claims relating to local grid voltage fluctuations, unexpected phase drops, slow charging speeds, or incidental vehicle battery management system (BMS) lockouts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
