import { EmergencyResource } from "../models/index.js";
import { RESOURCE_TYPES, type ResourceType } from "../lib/constants.js";

/**
 * Find Help, section 13 of the framework.
 *
 * Answers one question for someone standing in a crowd: what is nearest, and
 * how do I get there. No session, no personal data in and none out — the reply
 * is a public directory ordered by distance, so it is safe to serve to anyone
 * who opens the page.
 *
 * Distance is computed here rather than with a geospatial index because the
 * directory is a few dozen rows for one district; a 2dsphere index would be
 * ceremony for a set this small.
 */

/** The groups a citizen actually thinks in, rather than the storage vocabulary. */
export const HELP_GROUPS = [
  {
    key: "POLICE",
    label: "Police",
    types: [RESOURCE_TYPES.POLICE_STATION, RESOURCE_TYPES.POLICE_PICKET, RESOURCE_TYPES.CONTROL_ROOM],
  },
  {
    key: "MEDICAL",
    label: "Medical",
    types: [RESOURCE_TYPES.HOSPITAL, RESOURCE_TYPES.AMBULANCE, RESOURCE_TYPES.MEDICAL_CAMP],
  },
  { key: "FIRE", label: "Fire", types: [RESOURCE_TYPES.FIRE_STATION] },
  { key: "PARKING", label: "Parking", types: [RESOURCE_TYPES.PARKING] },
  { key: "TOILET", label: "Toilets", types: [RESOURCE_TYPES.TOILET] },
  { key: "WATER", label: "Drinking water", types: [RESOURCE_TYPES.DRINKING_WATER] },
] as const;

export type HelpGroupKey = (typeof HELP_GROUPS)[number]["key"];

function metresBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type HelpPlace = {
  code: string;
  name: string;
  type: ResourceType;
  latitude: number;
  longitude: number;
  ward: string | null;
  contactPhone: string | null;
  metres: number | null;
};

export type HelpGroupResult = {
  key: string;
  label: string;
  places: HelpPlace[];
};

/**
 * Nearest few of each kind.
 *
 * Without coordinates the directory is still returned, alphabetically: someone
 * who declined the location prompt should still get the address of a police
 * station rather than an empty page.
 */
export async function findHelpNearby(
  point: { latitude?: number | null; longitude?: number | null },
  perGroup = 3,
): Promise<{ located: boolean; groups: HelpGroupResult[] }> {
  const resources = await EmergencyResource.find({ status: { $ne: "OUT_OF_SERVICE" } })
    .select("code name type latitude longitude ward contactPhone")
    .lean();

  const hasPoint =
    typeof point.latitude === "number" && typeof point.longitude === "number";

  const groups = HELP_GROUPS.map((group) => {
    const types = group.types as readonly string[];
    const places: HelpPlace[] = resources
      .filter((r) => types.includes(String(r.type)))
      .map((r) => ({
        code: String(r.code),
        name: String(r.name),
        type: r.type as ResourceType,
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        ward: r.ward ? String(r.ward) : null,
        contactPhone: r.contactPhone ? String(r.contactPhone) : null,
        metres: hasPoint
          ? Math.round(
              metresBetween(
                point.latitude as number,
                point.longitude as number,
                Number(r.latitude),
                Number(r.longitude),
              ),
            )
          : null,
      }))
      .sort((a, b) =>
        hasPoint
          ? (a.metres ?? Infinity) - (b.metres ?? Infinity)
          : a.name.localeCompare(b.name),
      )
      .slice(0, perGroup);

    return { key: group.key, label: group.label, places };
  }).filter((group) => group.places.length > 0);

  return { located: hasPoint, groups };
}
