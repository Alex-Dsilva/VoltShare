import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Gauge,
  Wrench,
  RefreshCw,
  AlertTriangle,
  Zap,
} from 'lucide-react';

interface FreelancerPortalProps {
  onListingsUpdated: () => void;
}

export const FreelancerPortal: React.FC<FreelancerPortalProps> = ({ onListingsUpdated }) => {
  const [audits, setAudits] = useState<any[]>([]);
  const [flaggedListings, setFlaggedListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Inspection & Calibration form state
  const [selectedListingId, setSelectedListingId] = useState<string>('');
  const [isWorking, setIsWorking] = useState<boolean>(true);
  const [measuredVoltageV, setMeasuredVoltageV] = useState<number>(228);
  const [measuredPowerKw, setMeasuredPowerKw] = useState<number>(3.1);
  const [freelancerName, setFreelancerName] = useState<string>('Arjun (Field Verifier)');
  const [notes, setNotes] = useState<string>('Tested earthing loop & 16A socket load under 15-min run.');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<any>(null);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/freelancer/tasks');
      const data = await res.json();
      setAudits(data.audits || []);
      setFlaggedListings(data.flaggedListings || []);
      if (!selectedListingId && data.flaggedListings?.length > 0) {
        setSelectedListingId(data.flaggedListings[0].id);
      }
    } catch (err) {
      console.error('Failed to load freelancer tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListingId) return;
    setSubmitting(true);
    setLastResult(null);
    try {
      const res = await fetch('/api/freelancer/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: selectedListingId,
          isWorking,
          measuredVoltageV,
          measuredPowerKw,
          freelancerName,
          notes,
        }),
      });
      const data = await res.json();
      setLastResult(data);
      await loadTasks();
      onListingsUpdated();
    } catch (err) {
      console.error('Verification submit failed:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const pendingAudits = audits.filter((a) => a.status === 'PENDING');

  return (
    <div className="px-3.5 pt-3 space-y-4">
      {/* Header */}
      <div className="clean-card p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
            Field Team &amp; Audits
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Verify 2-report delisted sockets, measure output kW, and calibrate fair charges.
          </p>
        </div>

        <button
          onClick={loadTasks}
          className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1.5 flex-shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="space-y-4">
        {/* Left: Flagged & External Stations Queue */}
        <div className="lg:col-span-6 space-y-4">
          <div className="clean-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>Delisted & Unverified Stations ({flaggedListings.length})</span>
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                {pendingAudits.length} Pending Audits
              </span>
            </div>

            {flaggedListings.length === 0 ? (
              <div className="p-6 text-center bg-emerald-50/50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 font-medium">
                All corridor sockets & external chargers are currently verified! You can still run periodic power calibration on any station by entering its ID.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {flaggedListings.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setSelectedListingId(s.id)}
                    className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                      selectedListingId === s.id
                        ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-black text-slate-900">{s.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{s.address}</div>
                      </div>
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 whitespace-nowrap">
                        {s.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-2 text-[10px] font-mono text-slate-600">
                      <span>ID: {s.id} • {s.socket_type}</span>
                      <span>Score: {Math.round((s.reliability_score || 0) * 100)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Audit History */}
          <div className="clean-card p-5 space-y-3">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-slate-700" />
              <span>Recent Field Inspection Log ({audits.length})</span>
            </h3>
            {audits.length === 0 ? (
              <p className="text-xs text-slate-500">No field inspections recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-[220px] overflow-y-auto">
                {audits.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <span>{a.listing_title}</span>
                      <span className={a.status === 'PENDING' ? 'text-amber-600' : 'text-emerald-700'}>
                        {a.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Trigger: {a.trigger_reason}
                      {a.measured_power_kw ? ` • Measured: ${a.measured_voltage_v}V / ${a.measured_power_kw} kW → ₹${(a.calibrated_rate_paise / 100).toFixed(0)}/hr` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: On-Site Power Output Measurement & Calibration Form */}
        <div className="lg:col-span-6 clean-card p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Gauge className="w-5 h-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Physical Socket Check & Output Power Calibration
              </h3>
              <p className="text-[11px] text-slate-500">
                Measure actual delivered voltage & kW output to auto-calculate fair hourly charges and restore verified status.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitVerification} className="space-y-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Station / Listing ID</label>
              <input
                type="text"
                required
                value={selectedListingId}
                onChange={(e) => setSelectedListingId(e.target.value)}
                placeholder="Select from queue or enter ID (e.g. lst-blr-01)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Physical Status</label>
                <select
                  value={isWorking ? 'WORKING' : 'DOWN'}
                  onChange={(e) => setIsWorking(e.target.value === 'WORKING')}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-bold text-slate-900"
                >
                  <option value="WORKING">Working & Safe (Restore)</option>
                  <option value="DOWN">Not Working / Keep Delisted</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Field Verifier Name</label>
                <input
                  type="text"
                  value={freelancerName}
                  onChange={(e) => setFreelancerName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Measured Voltage (V AC)</label>
                <input
                  type="number"
                  step="1"
                  value={measuredVoltageV}
                  onChange={(e) => setMeasuredVoltageV(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Measured Output Power (kW)</label>
                <input
                  type="number"
                  step="0.1"
                  value={measuredPowerKw}
                  onChange={(e) => setMeasuredPowerKw(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-emerald-600" />
                <span>Calibrated Fair Hourly Charge:</span>
              </span>
              <span className="font-mono font-black text-emerald-700 text-sm">
                ₹{Math.max(20, Math.min(120, Math.round(measuredPowerKw * 12)))}/hr
              </span>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Field Inspection Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedListingId}
              className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving Field Calibration...' : 'Submit Verification & Calibrate Rate'}</span>
            </button>
          </form>

          {lastResult?.success && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 space-y-1">
              <div className="font-black">✓ Verification Saved & Rate Calibrated</div>
              <div className="font-mono">
                Status: {lastResult.status} • Measured: {lastResult.measuredVoltageV}V / {lastResult.measuredPowerKw} kW • Fair Rate: ₹{lastResult.calibratedRateRupees}/hr
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
