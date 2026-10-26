import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Navigation, Compass, AlertCircle, Zap, ShieldCheck } from 'lucide-react';
import { Listing, BackupStation, RoutePlan } from '../types';

interface CorridorMapProps {
  listings: Listing[];
  selectedListing: Listing | null;
  onSelectListing: (listing: Listing) => void;
  backupStations?: BackupStation[];
  activeRoutePlan?: RoutePlan | null;
  onClearRoute?: () => void;
}

// Available Tile Layers for Rural India & Highway Corridor
const TILE_LAYERS = {
  OSM_RURAL: {
    name: 'OpenStreetMap (PMGSY Rural Roads)',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors (PMGSY Data)',
    maxZoom: 19,
  },
  CARTO_VOYAGER: {
    name: 'Carto Voyager (Daytime Clean)',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CARTO &copy; OpenStreetMap',
    maxZoom: 19,
  },
  CARTO_DARK: {
    name: 'Dark Matter (Night Highway)',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CARTO &copy; OpenStreetMap',
    maxZoom: 19,
  },
  TOPO_TERRAIN: {
    name: 'OpenTopoMap (Ghats & Contours)',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenTopoMap contributors',
    maxZoom: 17,
  },
};

// Highway Corridor Waypoints
const CORRIDOR_POINTS: [number, number][] = [
  [12.9719, 77.6412], // Bengaluru Urban
  [12.8985, 77.4820], // NICE Road Cloverleaf
  [12.7981, 77.3871], // Bidadi
  [12.7210, 77.2805], // Ramanagara
  [12.6515, 77.2091], // Channapatna
  [12.5240, 76.8965], // Mandya
  [12.4230, 76.6948], // Srirangapatna
  [12.3045, 76.6850], // Mysuru
  [12.1185, 76.6815], // Nanjangud
  [11.8080, 76.6890], // Gundlupet
  [11.6660, 76.6340], // Bandipur Border
  [11.5720, 76.6430], // Masinagudi Foothills
  [11.4720, 76.6830], // Kalhatty Hairpins
  [11.4085, 76.6965], // Ooty Town
];

export const CorridorMap: React.FC<CorridorMapProps> = ({
  listings,
  selectedListing,
  onSelectListing,
  backupStations = [],
  activeRoutePlan = null,
  onClearRoute,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const currentTileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const backupLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.Polyline | null>(null);

  const [activeLayerKey, setActiveLayerKey] = useState<keyof typeof TILE_LAYERS>('OSM_RURAL');
  const [showLayerMenu, setShowLayerMenu] = useState<boolean>(false);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [12.2, 76.9],
        zoom: 8,
        minZoom: 6,
        maxZoom: 19,
      });

      // Load initial tile layer (OSM Rural with PMGSY paths)
      const tileConfig = TILE_LAYERS[activeLayerKey];
      const initialLayer = L.tileLayer(tileConfig.url, {
        attribution: tileConfig.attribution,
        maxZoom: tileConfig.maxZoom,
      }).addTo(map);

      currentTileLayerRef.current = initialLayer;

      // Draw Highway corridor route polyline
      L.polyline(CORRIDOR_POINTS, {
        color: '#10b981',
        weight: 3.5,
        opacity: 0.65,
        dashArray: '6, 6',
      }).addTo(map);

      const markersGroup = L.layerGroup().addTo(map);
      markersLayerRef.current = markersGroup;

      const backupGroup = L.layerGroup().addTo(map);
      backupLayerRef.current = backupGroup;

      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Handle Layer Switching
  const handleSwitchLayer = (layerKey: keyof typeof TILE_LAYERS) => {
    if (!mapInstanceRef.current) return;

    if (currentTileLayerRef.current) {
      mapInstanceRef.current.removeLayer(currentTileLayerRef.current);
    }

    const tileConfig = TILE_LAYERS[layerKey];
    const newLayer = L.tileLayer(tileConfig.url, {
      attribution: tileConfig.attribution,
      maxZoom: tileConfig.maxZoom,
    }).addTo(mapInstanceRef.current);

    currentTileLayerRef.current = newLayer;
    setActiveLayerKey(layerKey);
    setShowLayerMenu(false);
  };

  // Update Markers
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current) return;

    markersLayerRef.current.clearLayers();

    listings.forEach(listing => {
      let pinColor = '#10b981'; // Green verified
      let pinLabel = '⚡';

      if (listing.status === 'PHANTOM_FLAGGED') {
        pinColor = '#ef4444'; // Red
        pinLabel = '✕';
      } else if (listing.status === 'POWER_OUTAGE') {
        pinColor = '#f97316'; // Orange
        pinLabel = '!';
      } else if (listing.verification_badge === 'UNVERIFIED_PUBLIC') {
        pinColor = '#eab308'; // Amber
        pinLabel = '?';
      } else if (listing.verification_badge === 'HOST_ACTIVE') {
        pinColor = '#06b6d4'; // Cyan
        pinLabel = '⚡';
      }

      const isSelected = selectedListing?.id === listing.id;

      const customIcon = L.divIcon({
        className: 'station-pin-container',
        html: `
          <div style="
            position: relative;
            width: ${isSelected ? '36px' : '28px'};
            height: ${isSelected ? '36px' : '28px'};
            background-color: ${pinColor};
            border: 2px solid ${isSelected ? '#ffffff' : '#0f172a'};
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 4px 10px rgba(0,0,0,0.5);
            color: #020617;
            font-weight: 800;
            font-size: ${isSelected ? '15px' : '12px'};
            cursor: pointer;
            transition: all 0.2s ease;
          ">
            ${pinLabel}
            ${listing.verification_badge === 'COMMUNITY_VERIFIED' ? `
              <div style="
                position: absolute;
                top: -2px;
                right: -2px;
                width: 9px;
                height: 9px;
                background: #3b82f6;
                border: 1.5px solid #0f172a;
                border-radius: 50%;
              " title="Community Verified"></div>
            ` : ''}
          </div>
        `,
        iconSize: [isSelected ? 36 : 28, isSelected ? 36 : 28],
        iconAnchor: [isSelected ? 18 : 14, isSelected ? 18 : 14],
      });

      const marker = L.marker([listing.latitude, listing.longitude], { icon: customIcon });

      marker.on('click', () => {
        onSelectListing(listing);
      });

      marker.bindPopup(`
        <div style="min-width: 210px; font-family: inherit;">
          <h4 style="font-weight: 700; font-size: 13px; color: #f8fafc; margin: 0 0 4px 0;">${listing.title}</h4>
          <p style="font-size: 11px; color: #94a3b8; margin: 0 0 6px 0;">${listing.address}</p>
          <div style="display: flex; justify-content: space-between; font-size: 11px; background: #1e293b; padding: 6px 8px; border-radius: 6px; margin-bottom: 6px;">
            <span style="color: #38bdf8; font-weight: 700;">₹${(listing.charging_price_per_hr / 100).toFixed(0)}/hr</span>
            <span style="color: ${listing.reliability_score >= 0.8 ? '#34d399' : '#f87171'}; font-weight: 700;">
              ${Math.round(listing.reliability_score * 100)}% Reliability
            </span>
          </div>
          <div style="font-size: 10px; color: #cbd5e1;">🔌 ${listing.socket_type}</div>
        </div>
      `);

      markersLayerRef.current?.addLayer(marker);
    });
  }, [listings, selectedListing]);

  // Handle Backup Stations Layer & 5 km Radius Ring
  useEffect(() => {
    if (!mapInstanceRef.current || !backupLayerRef.current) return;

    backupLayerRef.current.clearLayers();

    if (selectedListing) {
      // 5 km safety backup circle
      const radiusCircle = L.circle([selectedListing.latitude, selectedListing.longitude], {
        radius: 5000,
        color: '#38bdf8',
        fillColor: '#38bdf8',
        fillOpacity: 0.08,
        weight: 1.5,
        dashArray: '4, 4',
      });
      backupLayerRef.current.addLayer(radiusCircle);

      // Lines to backup stations
      if (backupStations && backupStations.length > 0) {
        backupStations.forEach(backup => {
          const connector = L.polyline(
            [
              [selectedListing.latitude, selectedListing.longitude],
              [backup.latitude, backup.longitude],
            ],
            {
              color: '#34d399',
              weight: 2,
              opacity: 0.8,
              dashArray: '6, 6',
            }
          );
          backupLayerRef.current?.addLayer(connector);

          const backupIcon = L.divIcon({
            className: 'backup-pin',
            html: `
              <div style="
                width: 22px;
                height: 22px;
                background-color: #059669;
                border: 2px solid #ffffff;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #ffffff;
                font-weight: 800;
                font-size: 10px;
                box-shadow: 0 0 8px rgba(52, 211, 153, 0.6);
              ">
                B
              </div>
            `,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          });

          const backupMarker = L.marker([backup.latitude, backup.longitude], { icon: backupIcon });
          backupMarker.bindPopup(`
            <div style="min-width: 170px;">
              <span style="font-size: 10px; background: #065f46; color: #a7f3d0; padding: 1px 6px; border-radius: 4px; font-weight: 700;">
                OPERATIONAL BACKUP
              </span>
              <h5 style="margin: 4px 0 2px 0; font-size: 12px; font-weight: 700; color: #f8fafc;">${backup.title}</h5>
              <div style="font-size: 11px; color: #34d399; font-weight: 600;">₹${backup.chargingPricePerHrRupees}/hr • ${backup.distanceKm} km</div>
            </div>
          `);
          backupLayerRef.current?.addLayer(backupMarker);
        });
      }

      // Smooth pan
      mapInstanceRef.current.panTo([selectedListing.latitude, selectedListing.longitude], {
        animate: true,
        duration: 0.8,
      });
    }
  }, [selectedListing, backupStations]);

  // Handle OSRM Route Rendering
  useEffect(() => {
    if (!mapInstanceRef.current) return;

    if (routeLayerRef.current) {
      mapInstanceRef.current.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }

    if (activeRoutePlan && activeRoutePlan.routeCoordinates.length > 0) {
      const polyline = L.polyline(activeRoutePlan.routeCoordinates, {
        color: '#38bdf8',
        weight: 5,
        opacity: 0.85,
      }).addTo(mapInstanceRef.current);

      routeLayerRef.current = polyline;
      mapInstanceRef.current.fitBounds(polyline.getBounds(), { padding: [50, 50] });
    }
  }, [activeRoutePlan]);

  return (
    <div className="relative w-full h-full min-h-[500px] rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
      <div ref={mapContainerRef} className="w-full h-full min-h-[500px]" />
      
      {/* Tile Layer Selector Control (Top Right) */}
      <div className="absolute top-4 right-4 z-[500]">
        <div className="relative">
          <button
            onClick={() => setShowLayerMenu(!showLayerMenu)}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-200 shadow-xl backdrop-blur-md transition-all"
          >
            <Layers className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">{TILE_LAYERS[activeLayerKey].name}</span>
          </button>

          {showLayerMenu && (
            <div className="absolute right-0 mt-2 w-64 bg-slate-900 border border-slate-700 rounded-2xl p-2 shadow-2xl backdrop-blur-md space-y-1 z-50">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                Select Base Map Tiles
              </div>
              {Object.entries(TILE_LAYERS).map(([key, config]) => (
                <button
                  key={key}
                  onClick={() => handleSwitchLayer(key as keyof typeof TILE_LAYERS)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-all ${
                    activeLayerKey === key
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="font-semibold">{config.name}</div>
                  <div className={`text-[10px] ${activeLayerKey === key ? 'text-slate-900' : 'text-slate-400'}`}>
                    {key === 'OSM_RURAL' ? 'Shows PMGSY village tracks & dirt pathways' : 'General highway & urban navigation'}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Route Active Banner (if navigation active) */}
      {activeRoutePlan && (
        <div className="absolute top-4 left-4 z-[500] max-w-sm bg-slate-900/95 border border-sky-500/50 rounded-2xl p-3.5 shadow-2xl backdrop-blur-md space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" />
              <span>OSRM Rural Route Navigation</span>
            </span>
            {onClearRoute && (
              <button onClick={onClearRoute} className="text-[11px] text-slate-400 hover:text-white">
                Clear
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="bg-slate-950 p-1.5 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-400">Distance</div>
              <div className="font-bold text-white font-mono">{activeRoutePlan.metrics.roadDistanceKm} km</div>
            </div>
            <div className="bg-slate-950 p-1.5 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-400">Est. Time</div>
              <div className="font-bold text-white font-mono">{activeRoutePlan.metrics.durationMinutes} min</div>
            </div>
            <div className="bg-slate-950 p-1.5 rounded-lg border border-slate-800">
              <div className="text-[10px] text-slate-400">Arrival SoC</div>
              <div className={`font-bold font-mono ${
                activeRoutePlan.batteryAnalysis.estimatedArrivalBatteryPercent > 20 ? 'text-emerald-400' : 'text-red-400'
              }`}>
                {activeRoutePlan.batteryAnalysis.estimatedArrivalBatteryPercent}%
              </div>
            </div>
          </div>

          {activeRoutePlan.batteryAnalysis.criticalWarning && (
            <div className="text-[11px] text-amber-300 bg-amber-950/60 border border-amber-700/50 p-2 rounded-lg leading-tight flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
              <span>{activeRoutePlan.batteryAnalysis.criticalWarning}</span>
            </div>
          )}
        </div>
      )}

      {/* Map Legend (Bottom Left) */}
      <div className="absolute bottom-4 left-4 z-[400] bg-slate-900/90 backdrop-blur-md px-3.5 py-2.5 rounded-xl text-xs space-y-1.5 shadow-xl border border-slate-700/60 max-w-[270px]">
        <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1 flex items-center justify-between">
          <span>Map Reliability & Terrain</span>
          <span className="text-[10px] text-emerald-400 font-mono">PMGSY</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
          <span className="text-slate-300 text-[11px]">Verified Working (&ge;70%)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400"></span>
          <span className="text-slate-300 text-[11px]">Host Active (Heartbeat &lt;24h)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
          <span className="text-slate-300 text-[11px]">Unverified Public CPO Scraped</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
          <span className="text-slate-300 text-[11px]">Phantom Flagged (0% - Auto-rerouted)</span>
        </div>
      </div>
    </div>
  );
};
