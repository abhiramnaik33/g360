"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MlMap, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { CITY } from "@/lib/constants/domain";
import {
  MARKER_COLOURS,
  MARKER_LABELS,
  type MapPayload,
  type MarkerState,
  type PandalMarker,
} from "@/lib/map-types";
import { cn } from "@/lib/utils";

/**
 * Live GIS command map.
 *
 * Base tiles come from the public OpenStreetMap raster service, so the map needs
 * no API key. When tiles cannot be reached the map still renders every
 * operational layer over a plain background — degraded, but never blank.
 */

const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#0d1420" },
    },
    {
      id: "osm",
      type: "raster",
      source: "osm",
      // Dark-console treatment of the light OSM raster.
      paint: { "raster-opacity": 0.55, "raster-saturation": -0.6, "raster-contrast": 0.1 },
    },
  ],
};

export type LayerKey =
  | "pandals"
  | "complaints"
  | "traffic"
  | "resources"
  | "incidents"
  | "routes";

const LAYER_LABELS: Record<LayerKey, string> = {
  pandals: "Pandals",
  complaints: "Complaint heatmap",
  traffic: "Traffic plans",
  resources: "Emergency resources",
  incidents: "Live incidents",
  routes: "Immersion routes",
};

const RESOURCE_COLOURS: Record<string, string> = {
  POLICE_STATION: "#3b82f6",
  POLICE_PICKET: "#60a5fa",
  FIRE_STATION: "#ef4444",
  HOSPITAL: "#a855f7",
  AMBULANCE: "#c084fc",
  CONTROL_ROOM: "#f59e0b",
  PARKING: "#14b8a6",
  MEDICAL_CAMP: "#d946ef",
};

const TRAFFIC_COLOURS: Record<string, string> = {
  HOTSPOT: "#f97316",
  DIVERSION: "#eab308",
  ONE_WAY: "#84cc16",
  ROAD_BLOCK: "#ef4444",
  PARKING: "#14b8a6",
  NO_PARKING: "#fb7185",
  EMERGENCY_CORRIDOR: "#22d3ee",
};

export function CommandMap({
  data,
  height = "560px",
  initialLayers = ["pandals", "traffic", "resources"],
  showFilters = true,
  focus,
  className,
}: {
  data: MapPayload;
  height?: string;
  initialLayers?: LayerKey[];
  showFilters?: boolean;
  focus?: { lat: number; lng: number; zoom?: number };
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<PandalMarker | null>(null);

  const [layers, setLayers] = useState<Set<LayerKey>>(
    () => new Set(initialLayers),
  );
  const [stateFilter, setStateFilter] = useState<Set<MarkerState>>(
    () => new Set(Object.keys(MARKER_COLOURS) as MarkerState[]),
  );
  const [ward, setWard] = useState<string>("ALL");
  const [station, setStation] = useState<string>("ALL");

  const wards = useMemo(
    () => [...new Set(data.pandals.map((p) => p.ward))].sort(),
    [data.pandals],
  );
  const stations = useMemo(
    () =>
      [...new Set(data.pandals.map((p) => p.policeStation).filter(Boolean))]
        .sort() as string[],
    [data.pandals],
  );

  const visiblePandals = useMemo(
    () =>
      data.pandals.filter(
        (p) =>
          stateFilter.has(p.state) &&
          (ward === "ALL" || p.ward === ward) &&
          (station === "ALL" || p.policeStation === station),
      ),
    [data.pandals, stateFilter, ward, station],
  );

  // --- Map initialisation --------------------------------------------------
  useEffect(() => {
    if (!container.current || map.current) return;

    const instance = new maplibregl.Map({
      container: container.current,
      style: OSM_STYLE,
      center: focus
        ? [focus.lng, focus.lat]
        : [CITY.centre.lng, CITY.centre.lat],
      zoom: focus?.zoom ?? CITY.defaultZoom,
      attributionControl: false,
    });

    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    instance.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right",
    );
    instance.addControl(
      new maplibregl.ScaleControl({ maxWidth: 90, unit: "metric" }),
      "bottom-left",
    );

    instance.on("load", () => {
      // --- Complaint heatmap ---
      instance.addSource("complaints", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.complaints.map((c) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [c.lng, c.lat] },
            properties: {
              weight:
                c.priority === "EMERGENCY" ? 4 : c.priority === "HIGH" ? 3 : 1,
            },
          })),
        },
      });
      instance.addLayer({
        id: "complaints-heat",
        type: "heatmap",
        source: "complaints",
        paint: {
          "heatmap-weight": ["get", "weight"],
          "heatmap-intensity": 1.1,
          "heatmap-radius": 34,
          "heatmap-opacity": 0.75,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0, "rgba(0,0,0,0)",
            0.2, "rgba(56,189,248,0.35)",
            0.45, "rgba(245,158,11,0.55)",
            0.7, "rgba(249,115,22,0.7)",
            1, "rgba(239,68,68,0.85)",
          ],
        },
      });

      // --- Immersion routes ---
      instance.addSource("routes", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.routes.map((r) => ({
            type: "Feature",
            geometry: { type: "LineString", coordinates: r.coordinates },
            properties: { code: r.code },
          })),
        },
      });
      instance.addLayer({
        id: "routes-line",
        type: "line",
        source: "routes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#22d3ee",
          "line-width": 2.5,
          "line-opacity": 0.8,
          "line-dasharray": [2, 1.5],
        },
      });

      // --- Traffic plans ---
      instance.addSource("traffic", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.traffic.map((t) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [t.lng, t.lat] },
            properties: {
              name: t.name,
              type: t.type,
              colour: TRAFFIC_COLOURS[t.type] ?? "#f59e0b",
            },
          })),
        },
      });
      instance.addLayer({
        id: "traffic-point",
        type: "circle",
        source: "traffic",
        paint: {
          "circle-radius": 7,
          "circle-color": ["get", "colour"],
          "circle-opacity": 0.35,
          "circle-stroke-width": 2,
          "circle-stroke-color": ["get", "colour"],
        },
      });

      // --- Emergency resources ---
      instance.addSource("resources", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.resources.map((r) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [r.lng, r.lat] },
            properties: {
              name: r.name,
              type: r.type,
              colour: RESOURCE_COLOURS[r.type] ?? "#94a3b8",
            },
          })),
        },
      });
      instance.addLayer({
        id: "resources-point",
        type: "circle",
        source: "resources",
        paint: {
          "circle-radius": 5,
          "circle-color": ["get", "colour"],
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "rgba(255,255,255,0.8)",
        },
      });

      // --- Live incidents ---
      instance.addSource("incidents", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.incidents.map((i) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [i.lng, i.lat] },
            properties: { name: i.name, detail: i.detail ?? "" },
          })),
        },
      });
      instance.addLayer({
        id: "incidents-point",
        type: "circle",
        source: "incidents",
        paint: {
          "circle-radius": 9,
          "circle-color": "#ef4444",
          "circle-opacity": 0.45,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#fca5a5",
        },
      });

      // Popups for the non-pandal layers.
      for (const layerId of ["traffic-point", "resources-point", "incidents-point"]) {
        instance.on("click", layerId, (event) => {
          const feature = event.features?.[0];
          if (!feature) return;
          const props = feature.properties as Record<string, string>;
          new maplibregl.Popup({ closeButton: true, maxWidth: "260px" })
            .setLngLat(event.lngLat)
            .setHTML(
              `<div style="padding:10px 12px">
                 <div style="font-size:12px;font-weight:600;color:#e8edf6">${escapeHtml(props.name ?? "")}</div>
                 <div style="font-size:11px;color:#93a2bb;margin-top:3px">${escapeHtml(
                   (props.type ?? "").replace(/_/g, " ") || props.detail || "",
                 )}</div>
               </div>`,
            )
            .addTo(instance);
        });
        instance.on("mouseenter", layerId, () => {
          instance.getCanvas().style.cursor = "pointer";
        });
        instance.on("mouseleave", layerId, () => {
          instance.getCanvas().style.cursor = "";
        });
      }

      setReady(true);
    });

    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
    // Sources are built once from the initial payload; marker updates are
    // handled by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Layer visibility ----------------------------------------------------
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;
    const toggle = (layerId: string, key: LayerKey) => {
      if (!instance.getLayer(layerId)) return;
      instance.setLayoutProperty(
        layerId,
        "visibility",
        layers.has(key) ? "visible" : "none",
      );
    };
    toggle("complaints-heat", "complaints");
    toggle("traffic-point", "traffic");
    toggle("resources-point", "resources");
    toggle("incidents-point", "incidents");
    toggle("routes-line", "routes");
  }, [layers, ready]);

  // --- Pandal markers ------------------------------------------------------
  useEffect(() => {
    const instance = map.current;
    if (!instance || !ready) return;

    for (const marker of markers.current) marker.remove();
    markers.current = [];

    if (!layers.has("pandals")) return;

    for (const pandal of visiblePandals) {
      const element = document.createElement("div");
      element.className = cn(
        "pandal-pin",
        pandal.state === "COMPLAINT_ACTIVE" && "pandal-pin--pulse",
      );
      element.style.backgroundColor = MARKER_COLOURS[pandal.state];
      element.style.color = MARKER_COLOURS[pandal.state];
      element.style.position = "relative";
      element.title = `${pandal.name} — ${MARKER_LABELS[pandal.state]}`;

      const marker = new maplibregl.Marker({ element })
        .setLngLat([pandal.lng, pandal.lat])
        .addTo(instance);

      element.addEventListener("click", (event: MouseEvent) => {
        event.stopPropagation();
        setSelected(pandal);
        instance.flyTo({
          center: [pandal.lng, pandal.lat],
          zoom: Math.max(instance.getZoom(), 15),
          duration: 600,
        });
      });

      markers.current.push(marker);
    }
  }, [visiblePandals, layers, ready]);

  const toggleLayer = (key: LayerKey) =>
    setLayers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const toggleState = (key: MarkerState) =>
    setStateFilter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className={cn("relative overflow-hidden rounded-card border border-cmd-border", className)}>
      <div ref={container} style={{ height }} className="w-full bg-[#0d1420]" />

      {/* Marker-state legend & filter */}
      {showFilters ? (
        <div className="pointer-events-auto absolute left-3 top-3 w-52 rounded-card border border-cmd-border bg-cmd-bg/92 p-2.5 backdrop-blur">
          <div className="label-caps mb-1.5">Pandal State</div>
          <div className="space-y-1">
            {(Object.keys(MARKER_COLOURS) as MarkerState[]).map((key) => {
              const count = data.pandals.filter((p) => p.state === key).length;
              const on = stateFilter.has(key);
              return (
                <button
                  key={key}
                  onClick={() => toggleState(key)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-[11px] transition-colors",
                    on ? "text-cmd-text" : "text-cmd-dim opacity-50",
                    "hover:bg-cmd-surface-2",
                  )}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/70"
                    style={{ backgroundColor: on ? MARKER_COLOURS[key] : "transparent" }}
                  />
                  <span className="truncate">{MARKER_LABELS[key]}</span>
                  <span className="ml-auto tabular">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="label-caps mb-1.5 mt-3">Layers</div>
          <div className="space-y-1">
            {(Object.keys(LAYER_LABELS) as LayerKey[]).map((key) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-2 px-1.5 py-0.5 text-[11px] text-cmd-muted hover:text-cmd-text"
              >
                <input
                  type="checkbox"
                  checked={layers.has(key)}
                  onChange={() => toggleLayer(key)}
                  className="h-3 w-3 accent-brand"
                />
                {LAYER_LABELS[key]}
              </label>
            ))}
          </div>

          <div className="label-caps mb-1 mt-3">Filter</div>
          <select
            value={ward}
            onChange={(e) => setWard(e.target.value)}
            className="mb-1 w-full rounded border border-cmd-border-strong bg-cmd-surface-2 px-1.5 py-1 text-[11px] text-cmd-text"
          >
            <option value="ALL">All wards</option>
            {wards.map((w) => (
              <option key={w} value={w}>{w}</option>
            ))}
          </select>
          <select
            value={station}
            onChange={(e) => setStation(e.target.value)}
            className="w-full rounded border border-cmd-border-strong bg-cmd-surface-2 px-1.5 py-1 text-[11px] text-cmd-text"
          >
            <option value="ALL">All stations</option>
            {stations.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      ) : null}

      {/* Selected pandal summary */}
      {selected ? (
        <div className="absolute bottom-3 left-3 right-3 rounded-card border border-cmd-border bg-cmd-bg/95 p-3 backdrop-blur sm:right-auto sm:w-80">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-cmd-text">
                {selected.name}
              </div>
              <div className="code-id mt-0.5 text-cmd-dim">{selected.code}</div>
            </div>
            <button
              onClick={() => setSelected(null)}
              className="shrink-0 text-cmd-dim hover:text-cmd-text"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            <Row label="Status" value={selected.status} />
            <Row
              label="Risk"
              value={`${selected.riskScore} ${selected.riskLevel}`}
              tone={selected.riskLevel === "HIGH" ? "crit" : selected.riskLevel === "MEDIUM" ? "warn" : "ok"}
            />
            <Row label="Ward" value={selected.ward} />
            <Row
              label="Open complaints"
              value={String(selected.openComplaints)}
              tone={selected.openComplaints > 0 ? "crit" : undefined}
            />
            <Row label="Station" value={selected.policeStation ?? "—"} />
            <Row
              label="Inspection"
              value={selected.inspectionDue ? "Due" : "Current"}
              tone={selected.inspectionDue ? "warn" : "ok"}
            />
          </div>

          {selected.locationMismatch ? (
            <p className="mt-2 rounded border border-status-crit/40 bg-status-crit-soft px-2 py-1 text-[11px] text-status-crit">
              Location mismatch flagged
            </p>
          ) : null}

          <a
            href={`/pandals/${selected.id}`}
            className="mt-2.5 block rounded-card bg-brand px-3 py-1.5 text-center text-xs font-semibold text-cmd-bg hover:bg-brand-strong"
          >
            Open Pandal 360
          </a>
        </div>
      ) : null}
    </div>
  );
}

function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn" | "crit";
}) {
  const colour =
    tone === "crit"
      ? "text-status-crit"
      : tone === "warn"
        ? "text-status-warn"
        : tone === "ok"
          ? "text-status-ok"
          : "text-cmd-text";
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-cmd-dim">{label}</span>
      <span className={cn("truncate font-medium", colour)}>{value}</span>
    </div>
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
