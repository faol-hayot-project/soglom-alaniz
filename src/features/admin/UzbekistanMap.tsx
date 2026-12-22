import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import uzbekistanGeoJson from '@/assets/uzbekistan-regions.json';
import type { RegionCode } from '@shared/constants/regions';

export interface RegionMapDatum {
  code: RegionCode;
  nameUz: string;
  count: number;
  metricValue: number | null;
  avgStti: number | null;
  avgActivity: number | null;
}

interface UzbekistanMapProps {
  dataByRegion: Map<RegionCode, RegionMapDatum>;
  selectedRegion: RegionCode | null;
  metricLabel: string;
  onSelectRegion: (code: RegionCode) => void;
}

function getFillColor(val: number | null, count: number): string {
  if (count === 0 || val === null) return '#e2e8f0';
  if (val >= 80) return '#15803d';
  if (val >= 65) return '#22c55e';
  if (val >= 50) return '#0284c7';
  if (val >= 35) return '#f59e0b';
  return '#dc2626';
}

export function UzbekistanMap({
  dataByRegion,
  selectedRegion,
  metricLabel,
  onSelectRegion,
}: UzbekistanMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [41.3, 64.5],
      zoom: 5,
      minZoom: 4,
      maxZoom: 8,
      scrollWheelZoom: false,
      attributionControl: false,
    });

    L.control
      .attribution({ prefix: 'geoBoundaries (CC BY 4.0) · STTI Admin Xarita' })
      .addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (geoLayerRef.current) {
      geoLayerRef.current.remove();
      geoLayerRef.current = null;
    }

    const layer = L.geoJSON(uzbekistanGeoJson as unknown as GeoJSON.GeoJsonObject, {
      style: (feature) => {
        const code = feature?.properties?.region_code as RegionCode | undefined;
        const datum = code ? dataByRegion.get(code) : undefined;
        const isSelected = code && code === selectedRegion;

        return {
          fillColor: getFillColor(datum?.metricValue ?? null, datum?.count ?? 0),
          weight: isSelected ? 3 : 1.2,
          opacity: 1,
          color: isSelected ? '#1e3a8a' : '#ffffff',
          fillOpacity: isSelected ? 0.92 : 0.78,
        };
      },
      onEachFeature: (feature, featureLayer) => {
        const code = feature.properties?.region_code as RegionCode;
        const nameUz = (feature.properties?.name_uz as string) ?? code;
        const datum = dataByRegion.get(code);

        const tooltipHtml = `
          <div style="font-family:Inter,sans-serif;font-size:12px;line-height:1.4">
            <strong>${nameUz}</strong><br/>
            Respondentlar: <strong>${datum?.count ?? 0}</strong><br/>
            ${metricLabel}: <strong>${datum?.metricValue !== null && datum?.metricValue !== undefined ? datum.metricValue : "Ma'lumot yo'q"}</strong>
          </div>
        `;
        featureLayer.bindTooltip(tooltipHtml, { sticky: true });

        featureLayer.on({
          click: () => onSelectRegion(code),
          mouseover: (e) => {
            const target = e.target as L.Path;
            target.setStyle({ weight: 2.5, fillOpacity: 0.92 });
          },
          mouseout: (e) => {
            layer.resetStyle(e.target as L.Path);
          },
        });
      },
    }).addTo(map);

    geoLayerRef.current = layer;

    if (layer.getBounds().isValid()) {
      map.fitBounds(layer.getBounds(), { padding: [14, 14] });
    }
  }, [dataByRegion, selectedRegion, metricLabel, onSelectRegion]);

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        className="h-[420px] w-full overflow-hidden rounded-2xl border border-slate-200 bg-sky-50/40"
        aria-label="O'zbekiston 14 ta hududi interaktiv xaritasi"
      />
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span className="font-semibold">Rang kodi ({metricLabel}):</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs bg-[#15803d]" /> 80+ (Yuqori)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs bg-[#22c55e]" /> 65–79
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs bg-[#0284c7]" /> 50–64 (O&apos;rta)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs bg-[#f59e0b]" /> 35–49
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs bg-[#dc2626]" /> &lt;35 (Past)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-xs bg-[#e2e8f0] border border-slate-300" /> Ma&apos;lumot yo&apos;q
        </span>
      </div>
    </div>
  );
}
