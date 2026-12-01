import React, { useState, useEffect } from 'react';
import { 
  Zap, 
  ShieldCheck, 
  FileText, 
  CreditCard, 
  CheckCircle, 
  ChevronDown, 
  ChevronUp, 
  Download, 
  Car,
  X
} from 'lucide-react';
import { Listing, ServiceType, TaxQuote } from '../types';

interface BookingModalProps {
  listing: Listing;
  isOpen: boolean;
  onClose: () => void;
  onBookingSuccess: (bookingData: any) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  listing,
  isOpen,
  onClose,
  onBookingSuccess,
}) => {
  const [serviceSelected, setServiceSelected] = useState<ServiceType>('PARKING_AND_CHARGING');
  const [durationHours, setDurationHours] = useState<number>(2);
  const [vehicleType, setVehicleType] = useState<string>('EV_SCOOTER');
  const [vehicleReg, setVehicleReg] = useState<string>('KA01EV1234');
  const [startTime, setStartTime] = useState<string>('10:00 AM');
  const [endTime, setEndTime] = useState<string>('01:00 PM');
  const [expectedTravelPercent, setExpectedTravelPercent] = useState<number>(60);
  const [targetSocPercent, setTargetSocPercent] = useState<number>(90);
  const [rangeDataConsent, setRangeDataConsent] = useState<boolean>(true);
  const [requestApproval, setRequestApproval] = useState<boolean>(false);
  const [quote, setQuote] = useState<TaxQuote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState<boolean>(true);

  // Mandatory Digital Legal Acceptance
  const [hostAgreementAccepted, setHostAgreementAccepted] = useState<boolean>(false);
  const [driverWaiverAccepted, setDriverWaiverAccepted] = useState<boolean>(false);
  const [signatureName, setSignatureName] = useState<string>('Alex (Verified Driver)');
  const [expandedDoc, setExpandedDoc] = useState<'NONE' | 'HOST_AGREEMENT' | 'DRIVER_WAIVER'>('NONE');

  // Checkout & Payment State
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [paymentCaptured, setPaymentCaptured] = useState<boolean>(false);
  const [confirmedBooking, setConfirmedBooking] = useState<any>(null);

  // Fetch real-time Tax Quote whenever parameters change
  useEffect(() => {
    if (!isOpen) return;

    const fetchQuote = async () => {
      setLoadingQuote(true);
      try {
        const response = await fetch('/api/tax/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceType: serviceSelected,
            chargingPricePerHourPaise: listing.charging_price_per_hr,
            parkingPricePerHourPaise: listing.parking_price_per_hr,
            durationHours,
            isCommercialHost: listing.host?.is_commercial_host || false,
            commissionRate: 0.12,
          }),
        });
        const data = await response.json();
        setQuote(data);
      } catch (err) {
        console.error('Error fetching tax quote:', err);
      } finally {
        setLoadingQuote(false);
      }
    };

    fetchQuote();
  }, [isOpen, serviceSelected, durationHours, listing]);

  if (!isOpen) return null;

  const handleConfirmAndPay = async () => {
    if (!hostAgreementAccepted || !driverWaiverAccepted) {
      alert('You must accept both the Host License Agreement and the Driver Liability Waiver.');
      return;
    }

    setIsProcessingPayment(true);

    try {
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-dev-user': 'driver-demo',
        },
        body: JSON.stringify({
          listingId: listing.id,
          service_selected: serviceSelected,
          start_at: new Date(Date.now() + 60_000).toISOString(),
          duration_hours: durationHours,
          vehicle_reg: vehicleReg,
          expected_travel_percent: serviceSelected !== 'PARKING_ONLY' ? expectedTravelPercent : undefined,
          target_soc_percent: serviceSelected !== 'PARKING_ONLY' ? targetSocPercent : undefined,
          range_data_consent: rangeDataConsent,
          request_approval: requestApproval,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        alert(result.message || result.error || 'Booking failed');
        return;
      }
      setConfirmedBooking(result.booking);
      setPaymentCaptured(true);
      onBookingSuccess(result.booking);
    } catch (err) {
      console.error('Booking failed:', err);
      alert('Failed to process booking.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white border border-slate-200/90 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6 my-8 max-h-[92vh] overflow-y-auto">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-all shadow-sm"
        >
          <X className="w-5 h-5" />
        </button>

        {!paymentCaptured ? (
          <>
            {/* Header */}
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  DUAL-SERVICE UTILITY CHECKOUT
                </span>
                <span className="text-[11px] font-mono text-slate-500 font-semibold">
                  SAC 9983 • SAC 998714
                </span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">{listing.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5 font-medium">{listing.address}</p>
            </div>

            {/* Service Selection */}
            <div className="space-y-2.5">
              <label className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                Select Service Package
              </label>
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setServiceSelected('PARKING_AND_CHARGING')}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    serviceSelected === 'PARKING_AND_CHARGING'
                      ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900">Both Services</span>
                    <Zap className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-xs text-emerald-700 font-bold mt-1">
                    Socket + Bay Rental
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Most Recommended</div>
                </button>

                <button
                  type="button"
                  onClick={() => setServiceSelected('CHARGING_ONLY')}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    serviceSelected === 'CHARGING_ONLY'
                      ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900">Socket Only</span>
                    <Zap className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-xs text-slate-900 font-bold mt-1">
                    ₹{(listing.charging_price_per_hr / 100).toFixed(0)}/hr
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Facility Usage Fee</div>
                </button>

                <button
                  type="button"
                  onClick={() => setServiceSelected('PARKING_ONLY')}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    serviceSelected === 'PARKING_ONLY'
                      ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/30'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-900">Parking Only</span>
                    <Car className="w-4 h-4 text-sky-600" />
                  </div>
                  <div className="text-xs text-slate-900 font-bold mt-1">
                    ₹{(listing.parking_price_per_hr / 100).toFixed(0)}/hr
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Real Estate License</div>
                </button>
              </div>
            </div>

            {/* Vehicle Profile & Time Window Alignment */}
            <div className="clean-card-subtle p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Vehicle Type & Timing Window
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Any Vehicle Type Permitted
                </span>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Vehicle Classification</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="EV_SCOOTER">EV Scooter (Ola, Ather, Simple)</option>
                    <option value="PETROL_CAR">Petrol / Diesel Car (i20, Swift)</option>
                    <option value="EV_CAR">EV Passenger Car (Tata Nexon, MG)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Vehicle Registration No (VAHAN)</label>
                  <input
                    type="text"
                    value={vehicleReg}
                    onChange={(e) => setVehicleReg(e.target.value.toUpperCase())}
                    placeholder="e.g. KA01EV1234"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Start Time</label>
                  <input
                    type="text"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">End Time</label>
                  <input
                    type="text"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {serviceSelected !== 'PARKING_ONLY' && (
                <div className="pt-2 border-t border-slate-200/80 space-y-2.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Expected % to Travel Next
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={expectedTravelPercent}
                        onChange={(e) => setExpectedTravelPercent(Number(e.target.value))}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Target Charge SoC (%)
                      </label>
                      <input
                        type="number"
                        min={20}
                        max={100}
                        value={targetSocPercent}
                        onChange={(e) => setTargetSocPercent(Number(e.target.value))}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="text-[11px] text-emerald-800 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200 font-medium flex items-center justify-between">
                    <span>Estimated Charge Time for {expectedTravelPercent}% trip:</span>
                    <span className="font-mono font-black">~{(expectedTravelPercent / 35).toFixed(1)} hrs @ AC Socket</span>
                  </div>
                </div>
              )}

              <div className="pt-2 space-y-2 border-t border-slate-200/80">
                <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rangeDataConsent}
                    onChange={(e) => setRangeDataConsent(e.target.checked)}
                    className="mt-0.5 accent-emerald-600"
                  />
                  <span>
                    <strong>Share Real-World Range Data (with permission):</strong> Allow app to ask my actual km mileage after this trip to improve EV range predictions.
                  </span>
                </label>

                <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requestApproval}
                    onChange={(e) => setRequestApproval(e.target.checked)}
                    className="mt-0.5 accent-emerald-600"
                  />
                  <span>
                    <strong>Request Provider (P) Approval First:</strong> Send as pending request for host to Allow or Decline before locking socket.
                  </span>
                </label>
              </div>
            </div>

            {/* Duration Slider */}
            <div className="clean-card-subtle p-4 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-900">Scheduled Duration</span>
                <span className="text-emerald-700 font-black font-mono text-base">
                  {durationHours} {durationHours === 1 ? 'Hour' : 'Hours'}
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="8"
                step="0.5"
                value={durationHours}
                onChange={(e) => setDurationHours(parseFloat(e.target.value))}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00e599]"
              />
              <div className="flex justify-between text-[10px] text-slate-500 font-medium">
                <span>30 mins</span>
                <span>2 hrs (Highway pitstop)</span>
                <span>4 hrs (Top-up)</span>
                <span>8 hrs (Overnight)</span>
              </div>
            </div>

            {/* Transparent GST & Platform Profit Margin Breakdown */}
            <div className="clean-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>Itemized Tax & Commission Breakdown</span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono font-bold">Sec 9(5) CGST Act</span>
              </div>

              {loadingQuote || !quote ? (
                <div className="text-xs text-slate-500 py-3 text-center animate-pulse">
                  Computing GST and platform margin...
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  {serviceSelected !== 'PARKING_ONLY' && (
                    <div className="flex justify-between text-slate-700">
                      <span>Electrical Socket Access ({durationHours}h @ ₹{(listing.charging_price_per_hr/100).toFixed(0)}/h):</span>
                      <span className="font-mono text-slate-900 font-bold">₹{quote.pricingBreakdown.baseChargingRupees}</span>
                    </div>
                  )}

                  {serviceSelected !== 'CHARGING_ONLY' && (
                    <div className="flex justify-between text-slate-700">
                      <span>Parking Space License ({durationHours}h @ ₹{(listing.parking_price_per_hr/100).toFixed(0)}/h):</span>
                      <span className="font-mono text-slate-900 font-bold">₹{quote.pricingBreakdown.baseParkingRupees}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-600 pt-1 border-t border-slate-100">
                    <span>Subtotal Facility Fees:</span>
                    <span className="font-mono text-slate-900 font-semibold">₹{quote.pricingBreakdown.bookingSubtotalRupees}</span>
                  </div>

                  <div className="flex justify-between text-slate-700">
                    <span className="flex items-center gap-1">
                      <span>Platform Convenience Fee (12%):</span>
                      {quote.feesAndCommission.isFloorCommissionApplied && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">
                          ₹10 Floor Applied
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-slate-900 font-bold">₹{quote.feesAndCommission.platformFeeRupees}</span>
                  </div>

                  <div className="flex justify-between text-slate-500">
                    <span>Payment Gateway Recovery Fee (2% UPI/Card):</span>
                    <span className="font-mono text-slate-700">₹{quote.feesAndCommission.gatewayFeeRecoveryRupees}</span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <div className="flex justify-between text-slate-700">
                      <span>GST @ 18% on Platform Fee (SAC {quote.gstBreakdown.sacPlatform}):</span>
                      <span className="font-mono text-emerald-700 font-bold">₹{quote.gstBreakdown.gstOnPlatformFeeRupees}</span>
                    </div>

                    {quote.isCommercialHost && (
                      <div className="flex justify-between text-slate-700">
                        <span>GST @ 18% on Commercial Facility (SAC {quote.gstBreakdown.sacCharging}):</span>
                        <span className="font-mono text-emerald-700 font-bold">₹{quote.gstBreakdown.gstOnChargingFacilityRupees}</span>
                      </div>
                    )}
                  </div>

                  {/* Total Amount Payable */}
                  <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-sm">
                    <span className="font-black text-slate-900">Total Amount Payable (incl. GST):</span>
                    <span className="font-mono font-black text-emerald-700 text-lg">
                      ₹{quote.totals.totalAmountRupees}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Mandatory Digital Agreements */}
            <div className="space-y-3 clean-card-subtle p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Mandatory Digital Legal Agreements
                </span>
                <span className="text-[10px] text-slate-500 font-mono">MoP EV Guidelines 2022</span>
              </div>

              {/* Host Agreement Checkbox */}
              <div className="space-y-1.5">
                <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hostAgreementAccepted}
                    onChange={(e) => setHostAgreementAccepted(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 accent-[#00e599]"
                  />
                  <div>
                    <span className="font-bold text-slate-900">Host License Agreement: </span>
                    <span className="text-slate-600">
                      I accept the temporary non-exclusive real estate license to enter host property. The socket is provided under Ministry of Power de-licensed guidelines.
                    </span>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => setExpandedDoc(expandedDoc === 'HOST_AGREEMENT' ? 'NONE' : 'HOST_AGREEMENT')}
                  className="text-[11px] text-emerald-700 font-bold hover:underline flex items-center gap-1 ml-6"
                >
                  {expandedDoc === 'HOST_AGREEMENT' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  View Full Host Property License Clauses
                </button>

                {expandedDoc === 'HOST_AGREEMENT' && (
                  <div className="ml-6 p-3 bg-white rounded-xl text-[11px] text-slate-700 border border-slate-200 space-y-1.5">
                    <p className="font-bold text-slate-900">Section 1: Temporary Short-Term License</p>
                    <p>Grants a temporary revocable license. Does not constitute tenancy or leasehold under the Transfer of Property Act 1882.</p>
                  </div>
                )}
              </div>

              {/* Driver Waiver Checkbox */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={driverWaiverAccepted}
                    onChange={(e) => setDriverWaiverAccepted(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 accent-[#00e599]"
                  />
                  <div>
                    <span className="font-bold text-slate-900">Driver P2P Liability Waiver: </span>
                    <span className="text-slate-600">
                      I acknowledge peer-to-peer nature and release Host & Platform from claims regarding grid voltage fluctuations, unexpected phase drops, or BMS lockouts.
                    </span>
                  </div>
                </label>
                <button
                  type="button"
                  onClick={() => setExpandedDoc(expandedDoc === 'DRIVER_WAIVER' ? 'NONE' : 'DRIVER_WAIVER')}
                  className="text-[11px] text-emerald-700 font-bold hover:underline flex items-center gap-1 ml-6"
                >
                  {expandedDoc === 'DRIVER_WAIVER' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  View Comprehensive Grid Surge & Battery Waiver
                </button>
              </div>

              {/* Signature Field */}
              <div className="pt-2 border-t border-slate-200">
                <label className="block text-[11px] font-bold text-slate-900 mb-1">
                  Driver Digital Signature (VAHAN Verified Name):
                </label>
                <input
                  type="text"
                  value={signatureName}
                  onChange={(e) => setSignatureName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-mono font-medium focus:outline-none focus:border-emerald-500 shadow-sm"
                />
              </div>
            </div>

            {/* Bottom CTA Button */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="w-1/3 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAndPay}
                disabled={isProcessingPayment || !hostAgreementAccepted || !driverWaiverAccepted}
                className={`w-2/3 py-3.5 px-6 rounded-full mint-cta-btn text-xs font-black flex items-center justify-center gap-2 shadow-lg transition-all ${
                  !hostAgreementAccepted || !driverWaiverAccepted
                    ? 'opacity-40 cursor-not-allowed bg-slate-200 text-slate-500'
                    : ''
                }`}
              >
                {isProcessingPayment ? (
                  <>
                    <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                    <span>Processing Gateway...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4 fill-current" />
                    <span>Accept Agreements & Pay ₹{quote?.totals.totalAmountRupees || '0.00'}</span>
                  </>
                )}
              </button>
            </div>
          </>
        ) : (
          /* Confirmed Screen & Digital Entry Pass & Tax Invoice */
          <div className="space-y-6 animate-in fade-in zoom-in-95 duration-200 text-center">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-200 shadow-sm">
              <CheckCircle className="w-9 h-9" />
            </div>
            <div>
              <div className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black tracking-wide uppercase mb-2">
                Permit Issued • Status: {confirmedBooking?.booking_status || 'CONFIRMED'}
              </div>
              <h2 className="text-2xl font-black text-slate-900">Booking Confirmed & Permit Active</h2>
              <p className="text-xs text-slate-500 mt-1">
                Order ID: <span className="font-mono font-bold text-slate-900">{confirmedBooking?.razorpay_order_id}</span>
              </p>
            </div>

            {/* Digital Entry Pass (QR Code & PIN) */}
            {confirmedBooking?.digital_entry_pass && (
              <div className="clean-card p-5 bg-gradient-to-br from-emerald-50/80 via-white to-slate-50 border-2 border-emerald-400 text-left space-y-4 shadow-lg">
                <div className="flex items-center justify-between border-b border-emerald-200 pb-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      Digital Entry Pass
                    </span>
                    <h3 className="text-sm font-black text-slate-900 mt-1 font-mono">
                      {confirmedBooking.digital_entry_pass.passId}
                    </h3>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">Entry PIN</span>
                    <span className="text-lg font-black font-mono text-emerald-700 bg-white px-2.5 py-0.5 rounded-lg border border-emerald-300 shadow-inner">
                      {confirmedBooking.digital_entry_pass.entryPin}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-5">
                  {confirmedBooking.digital_entry_pass.qrCodeDataUrl && (
                    <div className="p-2 bg-white rounded-2xl border-2 border-slate-200 shadow-md">
                      <img
                        src={confirmedBooking.digital_entry_pass.qrCodeDataUrl}
                        alt="Digital QR Permit"
                        className="w-32 h-32"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs text-slate-700 flex-1 w-full">
                    <div className="flex justify-between py-0.5 border-b border-slate-100">
                      <span className="text-slate-500">Vehicle:</span>
                      <span className="font-bold text-slate-900 font-mono">
                        {confirmedBooking.vehicle_reg} ({confirmedBooking.vehicle_type})
                      </span>
                    </div>
                    <div className="flex justify-between py-0.5 border-b border-slate-100">
                      <span className="text-slate-500">Facility Location:</span>
                      <span className="font-bold text-slate-900 truncate max-w-[200px]">
                        {listing.title}
                      </span>
                    </div>
                    <div className="flex justify-between py-0.5 border-b border-slate-100">
                      <span className="text-slate-500">Valid Window:</span>
                      <span className="font-bold text-slate-900 font-mono">
                        {confirmedBooking.start_time || startTime} – {confirmedBooking.end_time || endTime} ({durationHours} hrs)
                      </span>
                    </div>
                    <div className="flex justify-between py-0.5">
                      <span className="text-slate-500">Host Calendar:</span>
                      <span className="font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                        Slot Marked {confirmedBooking.host_calendar_slot?.slotStatus || 'UNAVAILABLE'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Official GST Invoice */}
            <div className="clean-card p-5 text-left text-xs font-mono space-y-3 bg-slate-50 border border-slate-200">
              <div className="flex justify-between items-start border-b border-slate-200 pb-2">
                <div>
                  <div className="font-bold text-slate-900">VOLTSHARE INDIA PVT LTD</div>
                  <div className="text-[10px] text-slate-500">GSTIN: 29AABCV9983E1Z4 • SAC: 9983 / 998714 / 997212</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-emerald-700">{confirmedBooking?.invoice_number}</div>
                  <div className="text-[10px] text-slate-500">{new Date().toLocaleDateString('en-IN')}</div>
                </div>
              </div>

              <div className="space-y-1.5 text-slate-700">
                <div className="flex justify-between">
                  <span>Facility:</span>
                  <span className="font-bold text-slate-900">{listing.title}</span>
                </div>
                <div className="flex justify-between">
                  <span>Service Package:</span>
                  <span className="font-bold text-slate-900">{confirmedBooking?.service_selected}</span>
                </div>
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span className="font-bold text-slate-900">₹{confirmedBooking?.pricing_breakdown?.subtotalRupees}</span>
                </div>
                <div className="flex justify-between">
                  <span>GST (18% SAC):</span>
                  <span className="font-bold text-slate-900">₹{confirmedBooking?.pricing_breakdown?.gstOnPlatformFeeRupees}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200">
                  <span className="font-bold text-slate-900">Total Amount Paid:</span>
                  <span className="font-bold text-emerald-700 text-sm">₹{confirmedBooking?.quote?.totals?.totalAmountRupees || confirmedBooking?.pricing_breakdown?.totalAmountPayableRupees}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => window.print()}
                className="flex-1 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 transition-all shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Print Permit & Invoice</span>
              </button>
              <button
                onClick={onClose}
                className="flex-1 py-3 rounded-full mint-cta-btn text-xs font-black shadow-md transition-all"
              >
                <span>Done</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
