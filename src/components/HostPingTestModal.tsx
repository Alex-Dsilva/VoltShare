import React, { useState } from 'react';
import { Radio, CheckCircle2, Activity, X } from 'lucide-react';
import { Listing } from '../types';

interface HostPingTestModalProps {
  listings: Listing[];
  isOpen: boolean;
  onClose: () => void;
  onPingSuccess: (result: any) => void;
}

export const HostPingTestModal: React.FC<HostPingTestModalProps> = ({
  listings,
  isOpen,
  onClose,
  onPingSuccess,
}) => {
  const [selectedListingId, setSelectedListingId] = useState<string>(listings[0]?.id || '');
  const [measuredVoltage, setMeasuredVoltage] = useState<number>(232);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [pingSuccess, setPingSuccess] = useState<boolean>(false);

  if (!isOpen) return null;

  const handlePing = async () => {
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/hosts/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: selectedListingId || listings[0]?.id,
          measuredVoltage,
          socketActive: true,
        }),
      });

      const result = await response.json();
      setPingSuccess(true);
      onPingSuccess(result);
    } catch (err) {
      console.error('Ping test failed:', err);
      alert('Failed to send heartbeat ping.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="relative w-full max-w-md bg-white border border-slate-200/90 rounded-3xl p-6 md:p-8 shadow-2xl space-y-5">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-all shadow-sm"
        >
          <X className="w-5 h-5" />
        </button>

        {!pingSuccess ? (
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-indigo-700 text-xs font-bold uppercase tracking-wider mb-1">
                <Radio className="w-3.5 h-3.5 text-indigo-600 animate-pulse" />
                <span>Host Socket Ping & Heartbeat Test</span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Daily Socket Heartbeat</h2>
              <p className="text-xs text-slate-600 mt-1 font-medium">
                Submit an in-app ping test every 24 hours to maintain the <strong className="text-cyan-700">HOST_ACTIVE</strong> verification badge on public corridor maps.
              </p>
            </div>

            {/* Select Host Listing */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Select Your Socket Listing:</label>
              <select
                value={selectedListingId}
                onChange={(e) => setSelectedListingId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 font-medium focus:outline-none focus:border-indigo-500 shadow-sm"
              >
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title} ({l.corridor_name})
                  </option>
                ))}
              </select>
            </div>

            {/* Voltage Sensor Simulation */}
            <div className="clean-card-subtle p-4 space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Measured AC Grid Voltage:</span>
                </span>
                <span className="font-mono text-emerald-700 font-black text-base">{measuredVoltage} V AC</span>
              </div>

              <input
                type="range"
                min="200"
                max="250"
                step="1"
                value={measuredVoltage}
                onChange={(e) => setMeasuredVoltage(Number(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
              />

              <div className="flex justify-between text-[10px] text-slate-500 font-medium">
                <span>200V (Low)</span>
                <span className="text-emerald-700 font-bold">230V (Ideal Single Phase)</span>
                <span>250V (High)</span>
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600 font-medium">
                <span>Earth-to-Neutral Potential:</span>
                <span className="text-emerald-700 font-mono font-bold">1.2 V (Safe Grounding)</span>
              </div>
            </div>

            {/* CTA */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePing}
                disabled={isSubmitting}
                className="flex-1 py-3 rounded-full mint-cta-btn text-xs font-black shadow-lg"
              >
                {isSubmitting ? 'Pinging Socket...' : 'Submit 24h Heartbeat'}
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center space-y-4 animate-in fade-in duration-200">
            <div className="w-14 h-14 bg-cyan-50 text-cyan-600 rounded-full flex items-center justify-center mx-auto border border-cyan-200 shadow-sm">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900">Ping Verified! Badge Refreshed</h3>
              <p className="text-xs text-slate-600 mt-1 font-medium">
                Your socket has been awarded the <span className="text-cyan-700 font-bold">HOST_ACTIVE</span> badge. Valid on public driver maps for the next 24 hours.
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full py-3 rounded-full mint-cta-btn text-xs font-black shadow-md"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
