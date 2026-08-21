import { Complaint } from "../models/index.js";
import { OPEN_COMPLAINT_STATUSES, type ComplaintCategory } from "../lib/constants.js";

/**
 * Duplicate complaint detection, section 18 of the framework.
 *
 * Deliberately rule-based rather than a model call. Ten people reporting one
 * fire at the same pandal is precisely when the system is busiest and least
 * able to wait on an upstream API, and "same pandal, same category, same few
 * minutes" is a strong enough signal on its own.
 *
 * The result is advisory. A suspected duplicate is still recorded as its own
 * complaint with its own tracking token, because the citizen who reported it
 * deserves an answer either way; it is only flagged so the control room can
 * see one incident instead of ten.
 */

/** Reports of the same incident arrive in a tight cluster. */
const WINDOW_MINUTES = 90;

/** Below this the two descriptions are simply about different things. */
const SIMILARITY_THRESHOLD = 0.42;

/** Two reports this close together are plausibly the same spot. */
const NEARBY_METRES = 120;

const STOP_WORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "at", "in", "on", "of", "and",
  "or", "to", "for", "with", "there", "here", "this", "that", "it", "its",
  "very", "some", "has", "have", "been", "near", "from", "we", "i", "they",
]);

function tokenise(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
  );
}

/** Dice coefficient: forgiving about length, which suits terse street reports. */
function similarity(a: string, b: string): number {
  const left = tokenise(a);
  const right = tokenise(b);
  if (!left.size || !right.size) return 0;

  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return (2 * shared) / (left.size + right.size);
}

function metresBetween(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type DuplicateMatch = {
  complaintId: string;
  complaintCode: string;
  score: number;
  reason: string;
};

/**
 * Looks for an open complaint that appears to describe the same incident.
 *
 * Only complaints attached to the same pandal are considered: without a pandal
 * there is no reliable anchor, and guessing across the district would produce
 * false matches on common phrases like "too much noise".
 */
export async function findDuplicate(input: {
  pandalId?: string | null;
  category: ComplaintCategory;
  description: string;
  latitude?: number | null;
  longitude?: number | null;
  excludeId?: string;
}): Promise<DuplicateMatch | null> {
  if (!input.pandalId) return null;

  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000);

  const candidates = await Complaint.find({
    pandal: input.pandalId,
    category: input.category,
    status: { $in: OPEN_COMPLAINT_STATUSES },
    reportedAt: { $gte: since },
    ...(input.excludeId ? { _id: { $ne: input.excludeId } } : {}),
  })
    .select("complaintCode description latitude longitude reportedAt")
    .sort({ reportedAt: -1 })
    .limit(25)
    .lean();

  let best: DuplicateMatch | null = null;

  for (const candidate of candidates) {
    const textScore = similarity(input.description, String(candidate.description ?? ""));

    let close = false;
    if (
      typeof input.latitude === "number" &&
      typeof input.longitude === "number" &&
      typeof candidate.latitude === "number" &&
      typeof candidate.longitude === "number"
    ) {
      close =
        metresBetween(
          input.latitude,
          input.longitude,
          candidate.latitude,
          candidate.longitude,
        ) <= NEARBY_METRES;
    }

    // Same pandal, same category and same few minutes is already suggestive, so
    // a matching location lifts a weaker text match over the line.
    const score = Math.min(1, textScore + (close ? 0.15 : 0));
    if (score < SIMILARITY_THRESHOLD) continue;

    if (!best || score > best.score) {
      best = {
        complaintId: String(candidate._id),
        complaintCode: String(candidate.complaintCode),
        score: Number(score.toFixed(2)),
        reason: close
          ? "Same pandal and category, matching wording, reported from the same spot"
          : "Same pandal and category, matching wording, reported minutes apart",
      };
    }
  }

  return best;
}
