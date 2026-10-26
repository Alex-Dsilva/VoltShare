import React, { useState } from 'react';
import { 
  AlertTriangle, 
  CheckCircle2, 
  ZapOff, 
  Clock, 
  Award, 
  ShieldAlert, 
  ArrowRight,
  Sparkles,
  X
} from 'lucide-react';
import { Listing } from '../types';

interface CrowdsourceReportModalProps {
  listing: Listing;
  isOpen: boolean;
  onClose: () => void;
  onReportSubmitted: (result: any) => void;
}

export const CrowdsourceReportModal: React.FC<CrowdsourceReportModalProps> = ({
  listing,
  isOpen,
  onClose,
  onReportSubmitted,
}) => {
  const [reportType, setReportType] = useState<string>('WORKING');
  const [comment, setComment] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<any>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: listing.id,
          userId: 'usr-driver-active',
          reportType,
          comment,
        }),
      });

      const result = await response.json();
      setSubmissionResult(result);
      onReportSubmitted(result);
    } catch (err) {
      console.error('Failed to submit status report:', err);
      alert('Failed to submit report.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="relative w-full max-w-lg bg-white border border-slate-200/90 rounded-3xl p-6 md:p-8 shadow-2xl space-y-5">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-all shadow-sm"
        >
          <X className="w-5 h-5" />
        </button>

        {!submissionResult ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-bold uppercase tracking-wider mb-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>Crowdsourced Verification Protocol</span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Report Live Station Status</h2>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">{listing.title} • {listing.address}</p>
            </div>

            {/* Protocol Notice */}
            <div className="clean-card-subtle p-3.5 text-xs text-slate-700 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                <Award className="w-4 h-4 text-emerald-600" />
                <span>Earn +50 Green Points (₹25 Platform Credit)</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed font-medium">
                Your report updates our live verification score. If <strong className="text-slate-900">3 consecutive drivers</strong> mark this station as Non-Functional or Phantom, its reliability drops to 0% and oncoming traffic is automatically routed away.
              </p>
            </div>

            {/* Select Status */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-900 uppercase block">Current Station Status</label>
              
              <div className="space-y-2">
                <label className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  reportType === 'WORKING' ? 'bg-emerald-50/80 border-emerald-500 ring-2 ring-emerald-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}>
                  <input
                    type="radio"
                    name="reportType"
                    value="WORKING"
                    checked={reportType === 'WORKING'}
                    onChange={() => setReportType('WORKING')}
                    className="accent-[#00e599]"
                  />
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Working & Available</div>
                    <div className="text-[10px] text-slate-500">Power is on, earth ground verified, socket ready</div>
                  </div>
                </label>

                <label className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  reportType === 'OCCUPIED' ? 'bg-sky-50/80 border-sky-500 ring-2 ring-sky-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}>
                  <input
                    type="radio"
                    name="reportType"
                    value="OCCUPIED"
                    checked={reportType === 'OCCUPIED'}
                    onChange={() => setReportType('OCCUPIED')}
                    className="accent-sky-500"
                  />
                  <Clock className="w-4 h-4 text-sky-600" />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Occupied / EV Charging in Progress</div>
                    <div className="text-[10px] text-slate-500">Hardware works, but currently charging another EV</div>
                  </div>
                </label>

                <label className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  reportType === 'POWER_CUT' ? 'bg-amber-50/80 border-amber-500 ring-2 ring-amber-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}>
                  <input
                    type="radio"
                    name="reportType"
                    value="POWER_CUT"
                    checked={reportType === 'POWER_CUT'}
                    onChange={() => setReportType('POWER_CUT')}
                    className="accent-amber-500"
                  />
                  <ZapOff className="w-4 h-4 text-amber-600" />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Power Cut / Phase Outage</div>
                    <div className="text-[10px] text-slate-500">DISCOM grid cut or MCB tripped</div>
                  </div>
                </label>

                <label className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  reportType === 'BROKEN_SOCKET' ? 'bg-orange-50/80 border-orange-500 ring-2 ring-orange-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}>
                  <input
                    type="radio"
                    name="reportType"
                    value="BROKEN_SOCKET"
                    checked={reportType === 'BROKEN_SOCKET'}
                    onChange={() => setReportType('BROKEN_SOCKET')}
                    className="accent-orange-500"
                  />
                  <AlertTriangle className="w-4 h-4 text-orange-600" />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Hardware Fault / Grounding Fault</div>
                    <div className="text-[10px] text-slate-500">Burnt pin, earthing error on OBC</div>
                  </div>
                </label>

                <label className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  reportType === 'PHANTOM_STATION' ? 'bg-red-50/80 border-red-500 ring-2 ring-red-500/20' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}>
                  <input
                    type="radio"
                    name="reportType"
                    value="PHANTOM_STATION"
                    checked={reportType === 'PHANTOM_STATION'}
                    onChange={() => setReportType('PHANTOM_STATION')}
                    className="accent-red-500"
                  />
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  <div>
                    <div className="text-xs font-bold text-slate-900">Phantom Station (Does Not Exist!)</div>
                    <div className="text-[10px] text-slate-500">Deceptive pin, locked premises, or non-existent hardware</div>
                  </div>
                </label>
              </div>
            </div>

            {/* Comment field */}
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Driver Observations (Optional)</label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="e.g. Grounding voltage 230V, host provided fresh tea, wide driveway..."
                className="w-full bg-slate-50 border border-slate-300 rounded-2xl p-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 h-16 font-medium shadow-inner"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 py-3 rounded-full mint-cta-btn text-xs font-black shadow-lg"
              >
                {isSubmitting ? 'Recording Report...' : 'Submit & Earn 50 Points'}
              </button>
            </div>
          </form>
        ) : (
          /* Submission Feedback Screen */
          <div className="space-y-5 animate-in fade-in duration-200 text-center">
            <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200 shadow-sm">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900">Report Successfully Recorded</h3>
              <p className="text-xs text-slate-600 mt-1 font-medium">
                You earned <strong className="text-emerald-700 font-bold">+50 Green Points</strong>! Wallet balance updated.
              </p>
            </div>

            {/* Verification Engine Evaluation Box */}
            <div className="clean-card p-4 space-y-2.5 text-xs text-left bg-slate-50 border border-slate-200">
              <div className="flex justify-between items-center text-slate-500 border-b border-slate-200 pb-2 font-bold">
                <span>Verification Engine Action:</span>
                <span className="font-mono text-emerald-700 font-bold">LIVE UPDATE</span>
              </div>

              <div className="flex justify-between items-center text-slate-700">
                <span>New Station Reliability:</span>
                <span className={`font-mono font-black text-sm ${
                  submissionResult.evaluation.updatedReliability >= 0.7 ? 'text-emerald-700' : 'text-red-700'
                }`}>
                  {Math.round(submissionResult.evaluation.updatedReliability * 100)}%
                </span>
              </div>

              <div className="flex justify-between items-center text-slate-700">
                <span>Status:</span>
                <span className="font-mono font-bold text-slate-900">{submissionResult.evaluation.updatedStatus}</span>
              </div>

              {submissionResult.evaluation.alertMessage && (
                <div className={`p-3 rounded-xl text-[11px] leading-relaxed mt-2 font-medium ${
                  submissionResult.evaluation.routeTrafficAway
                    ? 'bg-red-50 border border-red-200 text-red-800'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}>
                  {submissionResult.evaluation.alertMessage}
                </div>
              )}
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
