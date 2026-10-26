import React from 'react';
import { 
  Zap, 
  ShieldCheck, 
  Navigation, 
  BarChart3, 
  Calculator, 
  Award, 
  Radio, 
  MapPin, 
  Bell, 
  User, 
  Layers,
  Gauge,
  Car
} from 'lucide-react';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  driverPoints: number;
  driverWallet: number;
  onOpenPingModal: () => void;
  onOpenOnboardModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  driverPoints,
  driverWallet,
  onOpenPingModal,
  onOpenOnboardModal,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/80 shadow-[0_2px_15px_-3px_rgba(0,0,0,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          
          {/* Logo & Brand matching reference Luxora aesthetic */}
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#00e599] to-emerald-600 flex items-center justify-center shadow-[0_4px_12px_rgba(0,229,153,0.35)]">
              <Zap className="w-6 h-6 text-slate-950 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-xl text-slate-900 tracking-tight">VoltShare</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  INDIA P2P
                </span>
              </div>
              <p className="text-xs text-slate-700 hidden sm:block font-medium">
                Rural Socket Sharing & Real Estate Parking
              </p>
            </div>
          </div>

          {/* Navigation Pill Dock (matching Screen 2 & 3 center dock) */}
          <nav className="hidden md:flex items-center p-1.5 rounded-2xl bg-slate-100 border border-slate-200/70 shadow-inner">
            <button
              onClick={() => setActiveTab('explore')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'explore'
                  ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Explore & Map
            </button>
            <button
              onClick={() => setActiveTab('vehicles')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'vehicles'
                  ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Car className="w-3.5 h-3.5 text-emerald-600" />
              <span>Multi-EV & Socket</span>
            </button>
            <button
              onClick={() => setActiveTab('pricing')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'pricing'
                  ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Dynamic Pricing</span>
            </button>
            <button
              onClick={() => setActiveTab('estimator')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'estimator'
                  ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Traffic Estimator</span>
            </button>
            <button
              onClick={() => setActiveTab('legal')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === 'legal'
                  ? 'bg-white text-slate-900 shadow-[0_2px_8px_rgba(0,0,0,0.06)]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Legal & GST</span>
            </button>
          </nav>

          {/* Right Action Elements (matching Screen 2 top right buttons) */}
          <div className="flex items-center gap-2.5">
            {/* Onboard Host Button */}
            <button
              onClick={onOpenOnboardModal}
              className="px-3.5 py-2 rounded-full mint-cta-btn text-xs font-bold flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Onboard Host (Drop Pin)</span>
            </button>

            {/* Host Ping test */}
            <button
              onClick={onOpenPingModal}
              title="Host Ping Heartbeat Test (24h verification badge)"
              className="w-10 h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700 transition-all"
            >
              <Radio className="w-4 h-4 text-emerald-600" />
            </button>

            {/* Green Rewards Points */}
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
              <Award className="w-4 h-4 text-emerald-600" />
              <span>{driverPoints} pts</span>
            </div>

            {/* User Avatar Circle */}
            <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shadow-md">
              AL
            </div>
          </div>
        </div>

        {/* Mobile Navigation bar */}
        <div className="flex md:hidden border-t border-slate-200 py-2.5 gap-1.5 overflow-x-auto">
          <button
            onClick={() => setActiveTab('explore')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
              activeTab === 'explore' ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
            }`}
          >
            Explore & Map
          </button>
          <button
            onClick={() => setActiveTab('pricing')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
              activeTab === 'pricing' ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
            }`}
          >
            Dynamic Pricing
          </button>
          <button
            onClick={() => setActiveTab('estimator')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
              activeTab === 'estimator' ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
            }`}
          >
            Traffic Estimator
          </button>
          <button
            onClick={() => setActiveTab('legal')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap ${
              activeTab === 'legal' ? 'bg-slate-900 text-white' : 'text-slate-600 bg-slate-100'
            }`}
          >
            Legal & GST
          </button>
        </div>
      </div>
    </header>
  );
};
