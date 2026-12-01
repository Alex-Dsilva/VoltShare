import React from 'react';
import {
  Zap,
  MapPin,
  Compass,
  ShieldAlert,
  SlidersHorizontal,
  Award,
  Radio,
  Plus,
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
  driverPoints,
  onOpenPingModal,
  onOpenOnboardModal,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 h-14 flex items-center justify-between">
      {/* App Brand */}
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-700 to-emerald-600 flex items-center justify-center shadow-sm">
          <Zap className="w-4 h-4 text-white fill-current" />
        </div>
        <div className="leading-tight">
          <span className="font-bold text-[15px] text-slate-900 tracking-tight block">
            VoltShare
          </span>
          <span className="text-[11px] text-slate-500 font-medium block">
            EV Charging &amp; Parking
          </span>
        </div>
      </div>

      {/* Compact Action Bar */}
      <div className="flex items-center gap-2">
        <div
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs font-semibold text-emerald-800 tabular-nums"
          title="Green Reward Points"
        >
          <Award className="w-3.5 h-3.5 text-emerald-600" />
          <span>{driverPoints}</span>
        </div>

        <button
          onClick={onOpenPingModal}
          aria-label="Host Ping Heartbeat Test"
          title="Host Ping Test"
          className="w-9 h-9 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 transition-colors"
        >
          <Radio className="w-4 h-4 text-blue-700" />
        </button>

        <button
          onClick={onOpenOnboardModal}
          className="h-9 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>List Spot</span>
        </button>
      </div>
    </header>
  );
};

interface AndroidBottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const NAV_ITEMS = [
  { id: 'explore', label: 'Explore', icon: MapPin },
  { id: 'trip', label: 'Trip', icon: Compass },
  { id: 'provider', label: 'Host (P)', icon: Zap },
  { id: 'freelancer', label: 'Verify', icon: ShieldAlert },
  { id: 'tools', label: 'Tools', icon: SlidersHorizontal },
];

export const AndroidBottomNav: React.FC<AndroidBottomNavProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const normalizedTab = ['vehicles', 'pricing', 'estimator', 'legal'].includes(activeTab)
    ? 'tools'
    : activeTab;

  return (
    <nav
      aria-label="Primary Android Navigation"
      className="sticky bottom-0 z-40 bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-5 gap-1"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = normalizedTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className="min-h-[50px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors"
          >
            <span
              className={`px-3.5 py-1 rounded-full transition-colors ${
                isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
            </span>
            <span
              className={`text-[11px] font-semibold leading-none ${
                isActive ? 'text-blue-700' : 'text-slate-500'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
