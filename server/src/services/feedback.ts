import { Feedback, Organisation, Pandal } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import { notify, recordAudit } from "./audit.js";
import { AUDIT_ACTIONS, ROLES } from "../lib/constants.js";

/**
 * VISITOR FEEDBACK — what a person leaves after visiting a pandal.
 *
 * Deliberately separate from Complaint: a complaint is a problem that puts an
 * officer on a clock, whereas feedback is how the place was received. A poor
 * rating alerts the police but never opens a complaint or starts an SLA.
 */
export async function submitFeedback(input: {
  pandalCode: string;
  rating: number;
  comment?: string | null;
  visitorName?: string | null;
  isAnonymous?: boolean;
}) {
  const pandal = await Pandal.findOne({ pandalCode: input.pandalCode })
    .select("name status organisation")
    .lean();
  if (!pandal) throw new HttpError("Pandal not found", 404);
  if (!["APPROVED", "ACTIVE", "EXPIRED", "ARCHIVED"].includes(pandal.status!)) {
    throw new HttpError("This pandal is not open for feedback", 409);
  }
  if (input.rating < 1 || input.rating > 5) {
    throw new HttpError("Rating must be between 1 and 5", 422);
  }

  const anonymous = input.isAnonymous ?? !input.visitorName;
  const feedback = await Feedback.create({
    pandal: pandal._id,
    rating: input.rating,
    comment: input.comment?.trim() || undefined,
    visitorName: anonymous ? undefined : input.visitorName,
    isAnonymous: anonymous,
  });

  await recordAudit({
    action: AUDIT_ACTIONS.FEEDBACK_RECEIVED,
    entityType: "Feedback",
    entityId: String(feedback._id),
    pandalId: String(pandal._id),
    summary: `${input.rating}★ feedback received for ${pandal.name}`,
    actorName: anonymous ? "Anonymous Visitor" : (input.visitorName ?? "Visitor"),
  });

  const org = await Organisation.findById(pandal.organisation).select("owner").lean();
  if (org?.owner) {
    await notify({
      title: `${input.rating}★ visitor feedback`,
      body: input.comment?.slice(0, 160) || `A visitor rated ${pandal.name} ${input.rating} out of 5.`,
      type: input.rating <= 2 ? "WARNING" : "INFO",
      userId: String(org.owner),
      entityType: "Feedback",
      entityId: String(feedback._id),
      pandalId: String(pandal._id),
    });
  }

  if (input.rating <= 2) {
    await notify({
      title: `Poor visitor feedback — ${pandal.name}`,
      body: `Rated ${input.rating}/5. ${input.comment?.slice(0, 140) ?? ""}`.trim(),
      type: "WARNING",
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "Feedback",
      entityId: String(feedback._id),
      pandalId: String(pandal._id),
    });
  }

  return feedback;
}

/** Rating summary plus the most recent comments, for one pandal. */
export async function getFeedbackSummary(pandalId: string, take = 10) {
  const [all, recent] = await Promise.all([
    Feedback.find({ pandal: pandalId }).select("rating").lean(),
    Feedback.find({ pandal: pandalId }).sort({ createdAt: -1 }).limit(take).lean(),
  ]);

  const total = all.length;
  const average = total
    ? Math.round((all.reduce((sum, f) => sum + f.rating, 0) / total) * 10) / 10
    : null;
  const distribution = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: all.filter((f) => f.rating === star).length,
  }));

  return { total, average, distribution, recent };
}
