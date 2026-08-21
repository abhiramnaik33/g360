import { randomBytes, timingSafeEqual } from "node:crypto";
import { CctvFeed, Pandal, TrafficIncident } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import { recordAudit, notify } from "./audit.js";
import { ROLES } from "../lib/constants.js";

/**
 * CCTV and ITMS integration, section 18 of the framework.
 *
 * This is an integration surface, not a video platform. The portal keeps the
 * registry of which camera watches which pandal and where its stream lives,
 * and accepts incidents pushed by an existing ITMS. Frames are never proxied
 * through this server: the stream URL is handed to the operator's browser, so
 * the district's existing video infrastructure stays the system of record and
 * no footage is stored or retransmitted here.
 *
 * Be clear about what is and is not connected. Everything below is real and
 * works; what does not exist yet is a Shivamogga ITMS pushing to it. Until one
 * does, the ingest endpoint is exercised only by whatever you point at it.
 */

const NEARBY_METRES = 400;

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

/**
 * Constant-time comparison of the shared ingest key.
 *
 * An ITMS pushes unauthenticated-by-session, so this key is the only thing
 * standing between the incident feed and anyone who finds the URL.
 */
export function itmsKeyValid(presented: string | undefined): boolean {
  const expected = process.env.ITMS_API_KEY?.trim();
  if (!expected) return false;
  if (!presented) return false;

  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function itmsConfigured(): boolean {
  return Boolean(process.env.ITMS_API_KEY?.trim());
}

// ---------------------------------------------------------------------------
// Camera registry
// ---------------------------------------------------------------------------

export async function listFeeds(filters: { pandalId?: string; ward?: string } = {}) {
  const query: Record<string, unknown> = {};
  if (filters.pandalId) query.pandal = filters.pandalId;
  if (filters.ward) query.ward = filters.ward;

  return CctvFeed.find(query)
    .populate("pandal", "name pandalCode")
    .sort({ name: 1 })
    .lean();
}

/**
 * Cameras that overlook a pandal.
 *
 * Matches on an explicit link first, then falls back to proximity, because a
 * junction camera is often the most useful view of a pandal nobody thought to
 * link it to.
 */
export async function feedsForPandal(pandalId: string) {
  const pandal = await Pandal.findById(pandalId).select("location").lean();
  const linked = await CctvFeed.find({ pandal: pandalId }).lean();

  const lat = (pandal?.location as { latitude?: number } | undefined)?.latitude;
  const lng = (pandal?.location as { longitude?: number } | undefined)?.longitude;
  if (typeof lat !== "number" || typeof lng !== "number") return linked;

  const linkedIds = new Set(linked.map((f) => String(f._id)));
  const others = await CctvFeed.find({ pandal: { $exists: false } }).lean();

  const nearby = others
    .filter((f) => typeof f.latitude === "number" && typeof f.longitude === "number")
    .map((f) => ({
      ...f,
      metres: Math.round(metresBetween(lat, lng, Number(f.latitude), Number(f.longitude))),
    }))
    .filter((f) => f.metres <= NEARBY_METRES && !linkedIds.has(String(f._id)))
    .sort((a, b) => a.metres - b.metres);

  return [...linked, ...nearby];
}

/** A camera reporting that it is alive. Also the ITMS health signal. */
export async function recordHeartbeat(feedCode: string, status = "ONLINE") {
  const feed = await CctvFeed.findOneAndUpdate(
    { feedCode },
    { lastHeartbeatAt: new Date(), status },
    { new: true },
  );
  if (!feed) throw new HttpError("Unknown camera", 404);
  return feed;
}

// ---------------------------------------------------------------------------
// ITMS incident ingest
// ---------------------------------------------------------------------------

export type ItmsIncident = {
  externalRef: string;
  type: string;
  severity?: string;
  description?: string;
  latitude: number;
  longitude: number;
  feedCode?: string;
  detectedAt?: string;
};

/**
 * Accepts an incident detected by the traffic system.
 *
 * Idempotent on externalRef: an ITMS that retries a delivery must not create a
 * second incident on the command map. Anything of HIGH severity or worse raises
 * a notification, because a detection nobody is told about is not a detection.
 */
export async function ingestItmsIncident(input: ItmsIncident) {
  const externalRef = String(input.externalRef ?? "").trim();
  if (!externalRef) throw new HttpError("externalRef is required", 400);

  const existing = await TrafficIncident.findOne({ externalRef }).lean();
  if (existing) {
    return { created: false, incidentCode: String(existing.incidentCode) };
  }

  // Attach to a pandal when the detection falls near one, so the incident
  // lands on that pandal's record rather than only on the district map.
  const pandals = await Pandal.find({ status: { $in: ["ACTIVE", "APPROVED"] } })
    .select("location")
    .lean();

  let nearestId: string | null = null;
  let nearestMetres = Infinity;
  for (const p of pandals) {
    const loc = p.location as { latitude?: number; longitude?: number } | undefined;
    if (typeof loc?.latitude !== "number" || typeof loc?.longitude !== "number") continue;
    const d = metresBetween(input.latitude, input.longitude, loc.latitude, loc.longitude);
    if (d < nearestMetres) {
      nearestMetres = d;
      nearestId = String(p._id);
    }
  }

  const incidentCode = `ITM-${new Date().getFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const severity = String(input.severity ?? "MEDIUM").toUpperCase();

  const incident = await TrafficIncident.create({
    incidentCode,
    externalRef,
    source: "ITMS",
    feedCode: input.feedCode,
    type: String(input.type ?? "CONGESTION").toUpperCase(),
    severity,
    description: input.description?.slice(0, 500),
    latitude: input.latitude,
    longitude: input.longitude,
    pandal: nearestMetres <= NEARBY_METRES ? nearestId : undefined,
    reportedAt: input.detectedAt ? new Date(input.detectedAt) : new Date(),
    status: "OPEN",
  });

  await recordAudit({
    action: "TRAFFIC_INCIDENT_INGESTED",
    entityType: "TrafficIncident",
    entityId: String(incident._id),
    pandalId: nearestMetres <= NEARBY_METRES ? nearestId : null,
    summary: `${incidentCode} detected by ITMS: ${incident.type} (${severity})`,
    actor: null,
    actorName: `ITMS${input.feedCode ? ` · ${input.feedCode}` : ""}`,
  });

  if (severity === "HIGH" || severity === "CRITICAL" || severity === "EMERGENCY") {
    await notify({
      title: `ITMS detection — ${incident.type}`,
      body: input.description?.slice(0, 200) ?? `${severity} incident detected by the traffic system.`,
      type: "WARNING",
      targetRole: ROLES.TRAFFIC_OFFICER,
      entityType: "TrafficIncident",
      entityId: String(incident._id),
      pandalId: nearestMetres <= NEARBY_METRES ? nearestId : null,
    });
  }

  return { created: true, incidentCode };
}
