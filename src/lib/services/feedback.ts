import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/api";
import { recordAudit } from "@/lib/services/audit";
import { AUDIT_ACTIONS, ROLES } from "@/lib/constants/domain";
import { notify } from "@/lib/services/notifications";

/**
 * VISITOR FEEDBACK
 *
 * What a person leaves after visiting a pandal: a rating and, optionally, a few
 * words. Kept deliberately separate from Complaint — a complaint is a problem
 * that puts an officer on a clock, whereas feedback is how the place was
 * received. Both are reachable from the same QR page, as two clearly different
 * actions.
 *
 * A low rating is worth an officer's attention, so it raises a notification —
 * but it never creates a complaint or an SLA on its own.
 */

export type FeedbackInput = {
  pandalCode: string;
  rating: number;
  comment?: string | null;
  visitorName?: string | null;
  isAnonymous?: boolean;
};

export async function submitFeedback(input: FeedbackInput) {
  const pandal = await prisma.pandal.findUnique({
    where: { pandalCode: input.pandalCode },
    select: {
      id: true,
      name: true,
      status: true,
      organisation: { select: { ownerUserId: true } },
    },
  });
  if (!pandal) throw new HttpError("Pandal not found", 404);
  if (!["APPROVED", "ACTIVE", "EXPIRED", "ARCHIVED"].includes(pandal.status)) {
    throw new HttpError("This pandal is not open for feedback", 409);
  }
  if (input.rating < 1 || input.rating > 5) {
    throw new HttpError("Rating must be between 1 and 5", 422);
  }

  const anonymous = input.isAnonymous ?? !input.visitorName;

  const feedback = await prisma.feedback.create({
    data: {
      pandalId: pandal.id,
      rating: input.rating,
      comment: input.comment?.trim() || null,
      visitorName: anonymous ? null : (input.visitorName ?? null),
      isAnonymous: anonymous,
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.FEEDBACK_RECEIVED,
    entityType: "Feedback",
    entityId: feedback.id,
    pandalId: pandal.id,
    summary: `${input.rating}★ feedback received for ${pandal.name}`,
    actorName: anonymous ? "Anonymous Visitor" : (input.visitorName ?? "Visitor"),
  });

  // The organiser always hears about it; the police only when it is poor.
  await notify({
    title: `${input.rating}★ visitor feedback`,
    body: input.comment?.slice(0, 160) || `A visitor rated ${pandal.name} ${input.rating} out of 5.`,
    type: input.rating <= 2 ? "WARNING" : "INFO",
    userId: pandal.organisation.ownerUserId,
    entityType: "Feedback",
    entityId: feedback.id,
    pandalId: pandal.id,
  });

  if (input.rating <= 2) {
    await notify({
      title: `Poor visitor feedback — ${pandal.name}`,
      body: `Rated ${input.rating}/5. ${input.comment?.slice(0, 140) ?? ""}`.trim(),
      type: "WARNING",
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "Feedback",
      entityId: feedback.id,
      pandalId: pandal.id,
    });
  }

  return feedback;
}

/** Rating summary plus the most recent comments, for a pandal. */
export async function getFeedbackSummary(pandalId: string, take = 10) {
  const [all, recent] = await Promise.all([
    prisma.feedback.findMany({
      where: { pandalId },
      select: { rating: true },
    }),
    prisma.feedback.findMany({
      where: { pandalId },
      orderBy: { createdAt: "desc" },
      take,
    }),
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
