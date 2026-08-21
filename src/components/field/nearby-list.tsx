"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCheck, Compass, Navigation, Phone } from "lucide-react";
import { Badge, Card, EmptyState } from "@/components/ui";
import { RiskBadge } from "@/components/command/status";
import { distanceMeters, formatDistance, relativeTime } from "@/lib/utils";

export type NearbyPandal = {
  id: string;
  name: string;
  code: string;
  latitude: number;
  longitude: number;
  address: string;
  ward: string;
  beat: string | null;
  riskScore: number;
  riskLevel: string;
  status: string;
  openComplaints: number;
  lastInspectionAt: Date | string | null;
  lastInspectionResult: string | null;
  inspectionDue: boolean;
  locationMismatch: boolean;
  distanceM: number | null;
};

/**
 * Distance is recomputed on the client once the browser grants a position, so
 * the list re-sorts around where the officer actually is rather than around the
 * station. Until then the server-side ordering stands.
 */
export function NearbyList({
  pandals,
  filter = "all",
}: {
  pandals: NearbyPandal[];
  filter?: string;
}) {
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(true);

  useEffect(() => {
    if (!navigator.geolocation) {
      // Nothing to watch. Clear the flag on the next tick rather than
      // synchronously, so the update does not cascade out of this effect.
      const timer = setTimeout(() => setLocating(false), 0);
      return () => clearTimeout(timer);
    }
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        setPosition({ lat: p.coords.latitude, lng: p.coords.longitude });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, []);

  const list = useMemo(() => {
    const withDistance = pandals.map((pandal) => ({
      ...pandal,
      distanceM: position
        ? distanceMeters(position.lat, position.lng, pandal.latitude, pandal.longitude)
        : pandal.distanceM,
    }));

    const filtered = withDistance.filter((pandal) => {
      if (filter === "high") return pandal.riskLevel === "HIGH";
      if (filter === "complaints") return pandal.openComplaints > 0;
      if (filter === "due") return pandal.inspectionDue;
      return true;
    });

    return filtered.sort((a, b) =>
      a.distanceM == null || b.distanceM == null ? 0 : a.distanceM - b.distanceM,
    );
  }, [pandals, position, filter]);

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-[11px] text-cmd-dim">
        <Compass className="h-3.5 w-3.5" />
        {position
          ? `Sorted by distance from your position (±accuracy)`
          : locating
            ? "Getting your location…"
            : "Using station location — allow location access for live distances"}
      </p>

      {list.length ? (
        list.map((pandal) => (
          <Card key={pandal.id} className="p-3">
            <div className="flex items-start gap-2.5">
              <RiskBadge score={pandal.riskScore} level={pandal.riskLevel} />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/pandals/${pandal.id}`}
                  className="block truncate text-sm font-medium text-cmd-text"
                >
                  {pandal.name}
                </Link>
                <div className="code-id text-[10px] text-cmd-dim">
                  {pandal.code}
                </div>
              </div>
              {pandal.distanceM != null ? (
                <span className="shrink-0 text-xs font-semibold tabular text-brand">
                  {formatDistance(pandal.distanceM)}
                </span>
              ) : null}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone={pandal.status === "ACTIVE" ? "ok" : "neutral"}>
                {pandal.status}
              </Badge>
              {pandal.openComplaints > 0 ? (
                <Badge tone="crit" dot>
                  {pandal.openComplaints} open complaint
                  {pandal.openComplaints > 1 ? "s" : ""}
                </Badge>
              ) : null}
              {pandal.inspectionDue ? (
                <Badge tone="warn" dot>
                  Inspection due
                </Badge>
              ) : (
                <Badge tone="ok">
                  Inspected {relativeTime(pandal.lastInspectionAt)}
                </Badge>
              )}
              {pandal.locationMismatch ? (
                <Badge tone="crit" dot>
                  Location mismatch
                </Badge>
              ) : null}
            </div>

            <p className="mt-1.5 truncate text-[11px] text-cmd-dim">
              {pandal.address}
            </p>

            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${pandal.latitude},${pandal.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1 rounded-card border border-cmd-border-strong py-2 text-[11px] font-medium text-cmd-text active:bg-cmd-surface-2"
              >
                <Navigation className="h-3.5 w-3.5" />
                Navigate
              </a>
              <Link
                href={`/officer/inspections/new?pandal=${pandal.id}`}
                className="flex items-center justify-center gap-1 rounded-card bg-brand py-2 text-[11px] font-bold text-cmd-bg active:bg-brand-strong"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Inspect
              </Link>
              <Link
                href={`/pandals/${pandal.id}`}
                className="flex items-center justify-center gap-1 rounded-card border border-cmd-border-strong py-2 text-[11px] font-medium text-cmd-text active:bg-cmd-surface-2"
              >
                <Phone className="h-3.5 w-3.5" />
                Details
              </Link>
            </div>
          </Card>
        ))
      ) : (
        <EmptyState title="No pandal matches this filter" />
      )}
    </div>
  );
}
