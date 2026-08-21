import {
  Application,
  Complaint,
  DepartmentApproval,
  Feedback,
  ImmersionPlan,
  Notification,
  Organisation,
  Pandal,
  QRIdentity,
} from "../models/index.js";
import type { SessionUser } from "../lib/auth.js";
import { OPEN_COMPLAINT_STATUSES, ROLES } from "../lib/constants.js";

/**
 * The organiser portal, in one payload.
 *
 * An organiser sees exactly their own organisation: its pandals, the clearance
 * state of each, their QR codes, their applications with the message thread,
 * and what citizens have reported about them.
 */
export async function getOrganiserHome(user: SessionUser) {
  const organisation = await Organisation.findOne({ owner: user.id }).lean();
  if (!organisation) return { organisation: null };

  const pandals = await Pandal.find({ organisation: organisation._id })
    .populate("policeStation", "name")
    .sort({ createdAt: -1 })
    .lean();
  const pandalIds = pandals.map((p) => p._id);

  const [qrIdentities, approvals, immersion, applications, notifications, complaints, ratings, openCounts] =
    await Promise.all([
      QRIdentity.find({ pandal: { $in: pandalIds } }).lean(),
      DepartmentApproval.find({ pandal: { $in: pandalIds } })
        .populate("department", "code name")
        .lean(),
      ImmersionPlan.find({ pandal: { $in: pandalIds } }).populate("slot").lean(),
      Application.find({ organisation: organisation._id })
        .select("-formData")
        .populate("pandal", "name pandalCode")
        .sort({ createdAt: -1 })
        .lean(),
      Notification.find({ $or: [{ user: user.id }, { targetRole: ROLES.ORGANISER }] })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Complaint.find({ pandal: { $in: pandalIds } })
        .select("complaintCode category status reportedAt resolutionSummary pandal")
        .populate("pandal", "name")
        .sort({ reportedAt: -1 })
        .limit(6)
        .lean(),
      Feedback.aggregate<{ _id: unknown; avg: number; count: number }>([
        { $match: { pandal: { $in: pandalIds } } },
        { $group: { _id: "$pandal", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
      ]),
      Complaint.aggregate<{ _id: unknown; count: number }>([
        { $match: { pandal: { $in: pandalIds }, status: { $in: OPEN_COMPLAINT_STATUSES } } },
        { $group: { _id: "$pandal", count: { $sum: 1 } } },
      ]),
    ]);

  const ratingBy = new Map(ratings.map((r) => [String(r._id), r]));
  const openBy = new Map(openCounts.map((r) => [String(r._id), r.count]));

  return {
    organisation,
    pandals: pandals.map((pandal) => {
      const key = String(pandal._id);
      const rating = ratingBy.get(key);
      return {
        ...pandal,
        qrIdentity: qrIdentities.find((q) => String(q.pandal) === key) ?? null,
        approvals: approvals.filter((a) => String(a.pandal) === key),
        immersionPlan: immersion.find((i) => String(i.pandal) === key) ?? null,
        openComplaints: openBy.get(key) ?? 0,
        feedback: rating
          ? { total: rating.count, average: Math.round(rating.avg * 10) / 10 }
          : { total: 0, average: 0 },
      };
    }),
    applications,
    notifications,
    complaints,
  };
}

/** What the application wizard needs to start or resume a draft. */
export async function getApplicationDraft(user: SessionUser) {
  const [organisation, draft] = await Promise.all([
    Organisation.findOne({ owner: user.id }).lean(),
    Application.findOne({
      submittedBy: user.id,
      status: { $in: ["DRAFT", "CHANGES_REQUESTED"] },
    })
      .sort({ updatedAt: -1 })
      .lean(),
  ]);

  return { organisation, draft };
}
