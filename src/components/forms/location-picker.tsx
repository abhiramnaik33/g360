"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MlMap, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Crosshair, MapPin } from "lucide-react";
import { Button } from "@/components/ui";
import { CITY } from "@/lib/constants/domain";

/**
 * Geo-tagging is a first-class step of the application, not an afterthought.
 * Three ways to set the point — browser GPS, dragging the marker, or typing
 * coordinates — because an organiser may be filling this in at the site or at
 * home, and the approved point has to be right either way.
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
    { id: "bg", type: "background", paint: { "background-color": "#0d1420" } },
    {
      id: "osm",
      type: "raster",
      source: "osm",
      paint: { "raster-opacity": 0.75, "raster-saturation": -0.35 },
    },
  ],
};

export function LocationPicker({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number;
  longitude: number;
  onChange: (position: { lat: number; lng: number }) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!container.current || map.current) return;

    const instance = new maplibregl.Map({
      container: container.current,
      style: OSM_STYLE,
      center: [longitude || CITY.centre.lng, latitude || CITY.centre.lat],
      zoom: 15,
      attributionControl: false,
    });
    instance.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "top-right",
    );
    instance.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right",
    );

    const pin = new maplibregl.Marker({ color: "#f59e0b", draggable: true })
      .setLngLat([longitude || CITY.centre.lng, latitude || CITY.centre.lat])
      .addTo(instance);

    pin.on("dragend", () => {
      const position = pin.getLngLat();
      onChange({ lat: position.lat, lng: position.lng });
    });

    // Clicking anywhere moves the pin — faster than dragging on a phone.
    instance.on("click", (event) => {
      pin.setLngLat(event.lngLat);
      onChange({ lat: event.lngLat.lat, lng: event.lngLat.lng });
    });

    map.current = instance;
    marker.current = pin;

    return () => {
      instance.remove();
      map.current = null;
      marker.current = null;
    };
    // The map is created once; coordinate changes are pushed in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the marker in step with values typed into the coordinate fields.
  useEffect(() => {
    if (!marker.current || !map.current) return;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    const current = marker.current.getLngLat();
    if (
      Math.abs(current.lat - latitude) < 1e-7 &&
      Math.abs(current.lng - longitude) < 1e-7
    ) {
      return;
    }
    marker.current.setLngLat([longitude, latitude]);
    map.current.easeTo({ center: [longitude, latitude], duration: 400 });
  }, [latitude, longitude]);

  function useGps() {
    if (!navigator.geolocation) {
      setMessage("This browser cannot provide a location.");
      return;
    }
    setLocating(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setMessage(
          `GPS fix accurate to about ${Math.round(position.coords.accuracy)} m.`,
        );
        setLocating(false);
      },
      () => {
        setMessage(
          "Could not read your location. Drag the pin to the exact spot instead.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  }

  return (
    <div className="space-y-2">
      <div
        ref={container}
        className="h-64 w-full overflow-hidden rounded-card border border-cmd-border bg-[#0d1420]"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={useGps} disabled={locating}>
          <Crosshair className="h-3.5 w-3.5" />
          {locating ? "Getting GPS…" : "Use my current location"}
        </Button>
        <span className="flex items-center gap-1 text-[11px] text-cmd-dim">
          <MapPin className="h-3.5 w-3.5" />
          Tap the map or drag the pin to place the pandal exactly
        </span>
      </div>
      {message ? (
        <p className="text-[11px] text-cmd-muted">{message}</p>
      ) : null}
    </div>
  );
}
