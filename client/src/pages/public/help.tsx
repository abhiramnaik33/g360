import { useEffect, useState } from "react";
import {
  Building2,
  Droplets,
  Flame,
  Loader2,
  MapPin,
  Navigation,
  ParkingCircle,
  Phone,
  ShieldCheck,
  Stethoscope,
  Toilet,
} from "lucide-react";
import { PublicCard, PublicShell } from "@/components/public/shell";
import { useTitle } from "@/lib/hooks";
import { api } from "@/lib/api";

/**
 * Find Help, section 13.
 *
 * Written for the worst case it will actually meet: someone in a crowd, on a
 * phone, in a hurry. So the emergency numbers are at the top and never move,
 * they work before any location is known, and everything below them is a
 * bonus. Location is requested rather than demanded — declining still gives
 * the full directory, just alphabetically instead of by distance.
 */

type Place = {
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  ward: string | null;
  contactPhone: string | null;
  metres: number | null;
};

type Group = { key: string; label: string; places: Place[] };

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  POLICE: ShieldCheck,
  MEDICAL: Stethoscope,
  FIRE: Flame,
  PARKING: ParkingCircle,
  TOILET: Toilet,
  WATER: Droplets,
};

const EMERGENCY = [
  { number: "112", label: "Police and all emergencies" },
  { number: "101", label: "Fire and rescue" },
  { number: "108", label: "Ambulance" },
];

function distance(metres: number | null): string {
  if (metres === null) return "";
  if (metres < 1000) return `${metres} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

export default function HelpPage() {
  useTitle("Find Help");
  const [groups, setGroups] = useState<Group[]>([]);
  const [located, setLocated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);

  async function load(coords?: { lat: number; lng: number }) {
    setLoading(true);
    try {
      const search = coords ? `?lat=${coords.lat}&lng=${coords.lng}` : "";
      const data = await api.get<{ located: boolean; groups: Group[] }>(
        `/public/help${search}`,
      );
      setGroups(data.groups);
      setLocated(data.located);
    } catch {
      setGroups([]);
    } finally {
      setLoading(false);
    }
  }

  // The directory loads immediately, then re-sorts if a location arrives. A
  // permission prompt must never stand between someone and a phone number.
  useEffect(() => {
    void load();
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        void load({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <PublicShell title="Find Help" back={{ href: "/", label: "Back to home" }}>
      {/* Always first, always available, no location required. */}
      <PublicCard className="border-red-300 bg-red-50">
        <h1 className="text-base font-bold text-red-900">Emergency numbers</h1>
        <p className="mt-0.5 text-xs text-red-800">
          If someone is in danger, call. Do not wait for this page to find
          anything.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {EMERGENCY.map((e) => (
            <a
              key={e.number}
              href={`tel:${e.number}`}
              className="flex items-center gap-2.5 rounded-lg bg-red-600 px-3 py-2.5 text-white hover:bg-red-700"
            >
              <Phone className="h-4 w-4 shrink-0" />
              <span className="text-lg font-bold tabular-nums">{e.number}</span>
              <span className="text-[11px] leading-tight opacity-90">{e.label}</span>
            </a>
          ))}
        </div>
      </PublicCard>

      <p className="mt-4 flex items-center gap-2 text-xs text-slate-600">
        {locating ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Finding what is nearest to you
          </>
        ) : located ? (
          <>
            <Navigation className="h-3.5 w-3.5 text-amber-600" />
            Sorted by distance from where you are
          </>
        ) : (
          <>
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            Location not shared, so this is the full district list
          </>
        )}
      </p>

      {loading && !groups.length ? (
        <PublicCard className="mt-3 text-center text-sm text-slate-500">
          Loading the directory
        </PublicCard>
      ) : groups.length ? (
        <div className="mt-3 space-y-3">
          {groups.map((group) => {
            const Icon = ICONS[group.key] ?? Building2;
            return (
              <PublicCard key={group.key}>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Icon className="h-4 w-4 text-amber-600" />
                  {group.label}
                </h2>
                <ul className="mt-2 divide-y divide-slate-100">
                  {group.places.map((place) => (
                    <li
                      key={place.code}
                      className="flex items-center gap-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {place.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {place.ward ?? "Shivamogga"}
                          {place.metres !== null ? ` · ${distance(place.metres)} away` : ""}
                        </p>
                      </div>

                      {place.contactPhone ? (
                        <a
                          href={`tel:${place.contactPhone}`}
                          aria-label={`Call ${place.name}`}
                          className="shrink-0 rounded-md border border-slate-300 p-2 text-slate-600 hover:border-amber-400 hover:text-amber-700"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      ) : null}

                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${place.latitude},${place.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Directions to ${place.name}`}
                        className="shrink-0 rounded-md bg-slate-900 p-2 text-white hover:bg-slate-800"
                      >
                        <Navigation className="h-4 w-4" />
                      </a>
                    </li>
                  ))}
                </ul>
              </PublicCard>
            );
          })}
        </div>
      ) : (
        <PublicCard className="mt-3 text-center">
          <p className="text-sm font-medium text-slate-700">
            The directory could not be loaded
          </p>
          <p className="mt-1 text-xs text-slate-500">
            The emergency numbers above still work. They do not depend on this
            page.
          </p>
        </PublicCard>
      )}
    </PublicShell>
  );
}
