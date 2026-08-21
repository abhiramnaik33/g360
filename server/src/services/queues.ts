import {
  Application,
  AuditLog,
  Complaint,
  Department,
  DepartmentApproval,
  ImmersionPlan,
  ImmersionSlot,
  Inspection,
  Pandal,
} from "../models/index.js";
import { pandalScope } from "../middleware/auth.js";
import type { SessionUser } from "../lib/auth.js";
import {
  APPROVAL_STATUS,
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
  ROLES,
} from "../lib/constants.js";
import { pandalClause, scopedPandalIds } from "./scope.js";
import { listPandals } from "./pandal.js";

/**
 * The operational queues: complaints, inspections, approvals and immersion.
 *
 * Each function returns exactly what one screen renders, so the client makes a
 * single request per page rather than stitching several lists together.
 */

// ---------------------------------------------------------------------------
// Complaints
// ---------------------------------------------------------------------------

export async function getComplaintsBoard(
  user: SessionUser,
  filters: {
    status?: string;
    priority?: string;
    category?: string;
    overdue?: boolean;
    pandalId?: string;
  } = {},
) {
  const scopeIds = await scopedPandalIds(user);
  const query: Record<string, unknown> = { ...pandalClause(scopeIds) };

  if (filters.pandalId) query.pandal = filters.pandalId;
  if (filters.status === "OPEN") query.status = { $in: OPEN_COMPLAINT_STATUSES };
  else if (filters.status && filters.status !== "ALL") query.status = filters.status;
  if (filters.priority && filters.priority !== "ALL") query.priority = filters.priority;
  if (filters.category && filters.category !== "ALL") query.category = filters.category;
  if (filters.overdue) {
    query.status = { $in: OPEN_COMPLAINT_STATUSES };
    query.slaDueAt = { $lt: new Date() };
  }

  const scopeClause = pandalClause(scopeIds);

  const [complaints, statusCounts, overdueCount, resolvedSample] = await Promise.all([
    Complaint.find(query)
      .populate("pandal", "name pandalCode")
      .sort({ status: 1, slaDueAt: 1 })
      .limit(200)
      .lean(),
    Complaint.aggregate<{ _id: string; count: number }>([
      { $match: scopeClause },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Complaint.countDocuments({
      ...scopeClause,
      status: { $in: OPEN_COMPLAINT_STATUSES },
      slaDueAt: { $lt: new Date() },
    }),
    Complaint.find({ ...scopeClause, resolvedAt: { $ne: null } })
      .select("reportedAt resolvedAt")
      .sort({ resolvedAt: -1 })
      .limit(200)
      .lean(),
  ]);

  return {
    complaints: complaints.map(withActiveAssignment),
    statusCounts: statusCounts.map((s) => ({ status: s._id, count: s.count })),
    overdueCount,
    resolvedSample,
  };
}

/** The active assignment is the one the queue and detail header display. */
function withActiveAssignment<T extends { assignments?: unknown[] }>(complaint: T) {
  const assignments = (complaint.assignments ?? []) as Array<{
    status?: string;
    assignedToName?: string;
  }>;
  return {
    ...complaint,
    activeAssignment: assignments.find((a) => a.status === "ACTIVE") ?? null,
  };
}

export async function getComplaintDetail(id: string, user: SessionUser) {
  const complaint = await Complaint.findById(id)
    .populate({
      path: "pandal",
      select: "name pandalCode status location policeStation currentRiskScore currentRiskLevel organisation",
      populate: [
        { path: "organisation", select: "name presidentName presidentPhone" },
        { path: "policeStation", select: "name" },
      ],
    })
    .lean();
  if (!complaint) return null;

  const scopeIds = await scopedPandalIds(user);
  if (scopeIds !== null && complaint.pandal) {
    const pandalId = String(
      (complaint.pandal as unknown as { _id?: unknown })._id ?? complaint.pandal,
    );
    if (!scopeIds.includes(pandalId)) return null;
  }

  const inspections = await Inspection.find({ complaint: id })
    .populate("officer", "name rank")
    .sort({ createdAt: -1 })
    .lean();

  return { complaint: withActiveAssignment(complaint), inspections };
}

// ---------------------------------------------------------------------------
// Inspections
// ---------------------------------------------------------------------------

export async function getInspectionsBoard(user: SessionUser) {
  const scopeIds = await scopedPandalIds(user);
  const cutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);

  const [inspections, livePandals, byResult] = await Promise.all([
    Inspection.find(pandalClause(scopeIds))
      .populate("pandal", "name pandalCode location")
      .populate("officer", "name")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    listPandals(user, { status: "OPEN" }),
    Inspection.aggregate<{ _id: string; count: number }>([
      { $match: { status: "COMPLETED" } },
      { $group: { _id: "$overallResult", count: { $sum: 1 } } },
    ]),
  ]);

  const inspectedRecently = new Set(
    inspections
      .filter(
        (i) => i.status === "COMPLETED" && i.completedAt && new Date(i.completedAt) >= cutoff,
      )
      .map((i) => String((i.pandal as unknown as { _id?: unknown })?._id ?? i.pandal)),
  );

  return {
    inspections: inspections.map((i) => ({
      ...i,
      itemCount: i.items?.length ?? 0,
      evidenceCount: i.evidence?.length ?? 0,
    })),
    due: livePandals.filter((p) => !inspectedRecently.has(String(p._id))),
    coverage: livePandals.length
      ? Math.round((inspectedRecently.size / livePandals.length) * 100)
      : 0,
    livePandalCount: livePandals.length,
    byResult: byResult.map((r) => ({ result: r._id, count: r.count })),
  };
}

export async function getInspectionDetail(id: string) {
  return Inspection.findById(id)
    .populate("officer", "name rank badgeNumber")
    .populate("pandal", "name pandalCode status location policeStation currentRiskScore currentRiskLevel")
    .populate("complaint", "complaintCode category")
    .lean();
}

// ---------------------------------------------------------------------------
// Approvals
// ---------------------------------------------------------------------------

export async function getApprovalsBoard(
  user: SessionUser,
  filters: { department?: string; status?: string } = {},
) {
  // A department officer defaults to their own queue; command roles see all.
  const defaultDepartment =
    user.role === ROLES.DEPARTMENT_OFFICER
      ? (user.departmentCode ?? "ALL")
      : user.role === ROLES.TRAFFIC_OFFICER
        ? "TRAFFIC"
        : "ALL";
  const department = filters.department ?? defaultDepartment;
  const status = filters.status ?? APPROVAL_STATUS.PENDING;

  const query: Record<string, unknown> = {};
  if (department !== "ALL") {
    const departmentIds = await Department.find({ code: department }).distinct("_id");
    query.department = { $in: departmentIds };
  }
  if (status !== "ALL") query.status = status;

  const [approvals, byStatus, byDepartment, applications, departments] = await Promise.all([
    DepartmentApproval.find(query)
      .populate("department")
      .populate("officer", "name")
      .populate({ path: "application", populate: { path: "organisation", select: "name" } })
      .populate("pandal", "name pandalCode location policeStation currentRiskLevel")
      .sort({ slaDueAt: 1 })
      .limit(200)
      .lean(),
    DepartmentApproval.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    DepartmentApproval.aggregate<{ _id: unknown; count: number }>([
      { $match: { status: APPROVAL_STATUS.PENDING } },
      { $group: { _id: "$department", count: { $sum: 1 } } },
    ]),
    Application.find({ status: { $in: ["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED"] } })
      .select("-formData -documents -messages")
      .populate("organisation", "name")
      .populate("pandal", "name pandalCode status location")
      .sort({ submittedAt: 1 })
      .lean(),
    Department.find().select("code name").lean(),
  ]);

  const pendingBy = new Map(byDepartment.map((d) => [String(d._id), d.count]));

  return {
    approvals,
    department,
    status,
    byStatus: byStatus.map((s) => ({ status: s._id, count: s.count })),
    byDepartment: departments.map((d) => ({
      code: d.code!,
      name: d.name!,
      pending: pendingBy.get(String(d._id)) ?? 0,
    })),
    applications,
  };
}

// ---------------------------------------------------------------------------
// Immersion
// ---------------------------------------------------------------------------

export async function getImmersionBoard() {
  const [plans, slots, byStatus] = await Promise.all([
    ImmersionPlan.find()
      .populate("pandal", "name pandalCode expectedDailyFootfall location")
      .populate("slot")
      .sort({ requestedDate: 1, immersionCode: 1 })
      .lean(),
    ImmersionSlot.find().sort({ date: 1, startTime: 1 }).lean(),
    ImmersionPlan.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  const planCounts = await ImmersionPlan.aggregate<{ _id: unknown; count: number }>([
    { $match: { slot: { $ne: null } } },
    { $group: { _id: "$slot", count: { $sum: 1 } } },
  ]);
  const plansBy = new Map(planCounts.map((r) => [String(r._id), r.count]));

  return {
    plans,
    slots: slots.map((s) => ({ ...s, planCount: plansBy.get(String(s._id)) ?? 0 })),
    byStatus: byStatus.map((s) => ({ status: s._id, count: s.count })),
  };
}

export async function getImmersionDetail(id: string) {
  const plan = await ImmersionPlan.findById(id)
    .populate({
      path: "pandal",
      select: "name pandalCode location status currentRiskScore currentRiskLevel organisation policeStation",
      populate: [
        { path: "organisation", select: "name presidentName presidentPhone" },
        { path: "policeStation", select: "name" },
      ],
    })
    .populate("slot")
    .lean();
  if (!plan) return null;

  // Every slot, not just the open ones — the control panel offers a change.
  const [slots, timeline] = await Promise.all([
    ImmersionSlot.find().sort({ date: 1, startTime: 1 }).lean(),
    AuditLog.find({ entityId: id }).sort({ createdAt: -1 }).lean(),
  ]);

  return { plan, slots, timeline };
}

/** The organiser's own immersion registration, if they have one. */
export async function getMyImmersion(user: SessionUser) {
  const { Organisation } = await import("../models/index.js");
  const orgIds = await Organisation.find({ owner: user.id }).distinct("_id");
  const pandalIds = await Pandal.find({ organisation: { $in: orgIds } }).distinct("_id");

  const [plans, slots, pandals] = await Promise.all([
    ImmersionPlan.find({ pandal: { $in: pandalIds } })
      .populate("pandal", "name pandalCode")
      .populate("slot")
      .lean(),
    ImmersionSlot.find({ status: "OPEN" }).sort({ date: 1, startTime: 1 }).lean(),
    Pandal.find({ _id: { $in: pandalIds }, status: { $in: ["APPROVED", "ACTIVE"] } })
      .select("name pandalCode status")
      .lean(),
  ]);

  return { plans, slots, pandals };
}
