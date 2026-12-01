import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Zap,
  ShieldCheck,
  Gauge,
  Plus,
  RefreshCw,
} from 'lucide-react';

interface ProviderDashboardProps {
  onOpenOnboardModal: () => void;
}

export const ProviderDashboard: React.FC<ProviderDashboardProps> = ({ onOpenOnboardModal }) => {
  const [bookings, setBookings] = useState<any[]>([]);
  const [summary, setSummary] = useState<{ listings: any[]; audits: any[] }>({ listings: [], audits: [] });
  const [loading, setLoading] = useState(true);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-dev-user': 'host-demo',
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [bRes, sRes] = await Promise.all([
        fetch('/api/provider/requests', { headers: authHeaders }),
        fetch('/api/hosts/summary', { headers: authHeaders }),
      ]);
      if (bRes.ok) {
        const bData = await bRes.json();
        setBookings(bData.bookings || []);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setSummary({ listings: sData.listings || [], audits: sData.audits || [] });
      }
    } catch (err) {
      console.error('Failed to load provider dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRespond = async (bookingId: string, decision: 'ALLOW' | 'DECLINE') => {
    setRespondingId(bookingId);
    try {
      const res = await fetch(`/api/bookings/${bookingId}/respond`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        await loadData();
      }
    } catch (err) {
      console.error('Failed to respond to request:', err);
    } finally {
      setRespondingId(null);
    }
  };

  const pendingRequests = bookings.filter((b) => b.status === 'PENDING_APPROVAL');
  const totalHours = summary.listings.reduce((acc, l) => acc + (Number(l.total_hours_charged) || 0), 0);

  return (
    <div className="px-3.5 pt-3 space-y-4">
      {/* Header */}
      <div className="clean-card p-4 flex flex-col gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Provider (P) Hub
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Allow or decline Customer (C) requests, track hours charged, and view field power calibrations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={onOpenOnboardModal}
            className="flex-1 h-10 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>List Socket / Parking</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="clean-card p-3">
          <div className="text-[11px] font-semibold text-slate-500">Pending</div>
          <div className="text-lg font-bold text-blue-700 mt-0.5 tabular-nums">{pendingRequests.length}</div>
        </div>
        <div className="clean-card p-3">
          <div className="text-[11px] font-semibold text-slate-500">Hours</div>
          <div className="text-lg font-bold text-emerald-600 mt-0.5 tabular-nums">{totalHours.toFixed(1)}h</div>
        </div>
        <div className="clean-card p-3">
          <div className="text-[11px] font-semibold text-slate-500">Audits</div>
          <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">{summary.audits.length}</div>
        </div>
      </div>

      {/* Allow / Decline Incoming Charging Requests */}
      <div className="clean-card p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-600" />
            <span>Customer (C) Charging & Parking Requests</span>
          </h3>
          <span className="text-[11px] font-mono text-slate-500">{bookings.length} total</span>
        </div>

        {bookings.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200/70">
            No booking requests yet for this provider account. New requests requiring approval will appear here for you to Allow or Decline.
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-900">{b.listing_title}</span>
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        b.status === 'PENDING_APPROVAL'
                          ? 'bg-amber-100 text-amber-800'
                          : b.status === 'CONFIRMED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 font-mono">
                    Vehicle: {b.vehicle_reg || 'N/A'} • Service: {b.service_selected} • {b.duration_hours} hrs
                    {b.expected_travel_percent ? ` • Expected Travel: ${b.expected_travel_percent}%` : ''}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Slot: {new Date(b.start_at).toLocaleString()} – {new Date(b.end_at).toLocaleTimeString()} • Payout: ₹{((b.amount_paise || 0) / 100).toFixed(0)}
                  </div>
                </div>

                {b.status === 'PENDING_APPROVAL' && (
                  <div className="flex items-center gap-2">
                    <button
                      disabled={respondingId === b.id}
                      onClick={() => handleRespond(b.id, 'ALLOW')}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Allow</span>
                    </button>
                    <button
                      disabled={respondingId === b.id}
                      onClick={() => handleRespond(b.id, 'DECLINE')}
                      className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Periodic Power Output Calibration & Charges */}
      <div className="clean-card p-6 space-y-4">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
          <Gauge className="w-4 h-4 text-emerald-600" />
          <span>Periodic Field Power Measurements & Fair Charge Calibrations</span>
        </h3>
        {summary.audits.length === 0 ? (
          <p className="text-xs text-slate-500">
            Field engineers periodically visit sockets to measure actual output voltage (V) & power (kW) and calibrate fair hourly charges.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {summary.audits.map((a) => (
              <div key={a.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex items-center justify-between font-bold text-slate-900">
                  <span>{a.listing_title}</span>
                  <span className="text-emerald-700">{a.status}</span>
                </div>
                <div className="text-slate-600 font-mono">
                  Measured: {a.measured_voltage_v ?? '--'}V • {a.measured_power_kw ?? '--'} kW → Calibrated Rate: ₹{((a.calibrated_rate_paise || 0) / 100).toFixed(0)}/hr
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
