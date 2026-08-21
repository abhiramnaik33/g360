import {
  Application,
  AuditLog,
  Complaint,
  DepartmentApproval,
  ImmersionPlan,
  Inspection,
  Organisation,
  Pandal,
  QRIdentity,
  RiskScore,
  TrafficPlan,
} from "../models/index.js";
import { pandalScope } from "../middleware/auth.js";
import type { SessionUser } from "../lib/auth.js";
import {
  DEPARTMENT_ORDER,
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
} from "../lib/constants.js";

/**
 * PANDAL 360 — the complete operational picture for one pandal.
 *
 * A single call so an officer opening a pandal sees permission, safety, live
 * complaints, inspections, immersion and the full activity timeline without
 * navigating anywhere else. Everything is `.lean()`: this is a read model,
 * nothing here is ever saved back.
 */
export async function getPandal360(id: string, user: SessionUser) {
  const pandal = await Pandal.findOne({ _id: id, ...pandalScope(user) })
    .populate({
      path: "organisation",
      populate: { path: "owner", select: "name email phone" },
    })
    .populate("policeStation")
    .lean();

  if (!pandal) return null;

  const [
    qrIdentity,
    application,
    approvals,
    inspections,
    complaints,
    riskScores,
    immersionPlan,
    trafficPlans,
    auditLogs,
    openComplaintCount,
    totalComplaintCount,
    lastCompletedInspection,
  ] = await Promise.all([
    QRIdentity.findOne({ pandal: id }).lean(),
    Application.findOne({ pandal: id })
      .populate("submittedBy", "name email")
      .lean(),
    DepartmentApproval.find({ pandal: id })
      .populate("department")
      .populate("officer", "name rank")
      .lean(),
    Inspection.find({ pandal: id })
      .sort({ createdAt: -1 })
      .limit(6)
      .populate("officer", "name rank")
      .lean(),
    Complaint.find({ pandal: id }).sort({ reportedAt: -1 }).limit(8).lean(),
    RiskScore.find({ pandal: id }).sort({ computedAt: -1 }).limit(12).lean(),
    ImmersionPlan.findOne({ pandal: id }).populate("slot").lean(),
    TrafficPlan.find({ pandal: id }).lean(),
    AuditLog.find({ pandal: id }).sort({ createdAt: -1 }).limit(60).lean(),
    Complaint.countDocuments({ pandal: id, status: { $in: OPEN_COMPLAINT_STATUSES } }),
    Complaint.countDocuments({ pandal: id }),
    Inspection.findOne({ pandal: id, status: "COMPLETED" })
      .sort({ completedAt: -1 })
      .lean(),
  ]);

  const inspectionCutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);
  const inspectionDue =
    !lastCompletedInspection?.completedAt ||
    new Date(lastCompletedInspection.completedAt) < inspectionCutoff;

  // Departments always render in a fixed order, including ones with no row yet.
  const approvalsByDepartment = DEPARTMENT_ORDER.map((code) => {
    const found = approvals.find(
      (a) => (a.department as { code?: string } | null)?.code === code,
    );
    const department = found?.department as { code?: string; name?: string } | null;
    const officer = found?.officer as { name?: string; rank?: string } | null;
    return {
      code,
      name: department?.name ?? code,
      status: found?.status ?? "PENDING",
      officer: officer?.name ?? null,
      officerRank: officer?.rank ?? null,
      remarks: found?.remarks ?? null,
      conditions: found?.conditions ?? null,
      decidedAt: found?.decidedAt ?? null,
      id: found?._id ? String(found._id) : null,
    };
  });

  const latestRisk = riskScores[0];

  const permissionExpired =
    !!pandal.permissionValidTo && new Date(pandal.permissionValidTo) < new Date();

  return {
    pandal: { ...pandal, qrIdentity, application, inspections, complaints, trafficPlans },
    approvalsByDepartment,
    riskFactors: latestRisk?.factors ?? [],
    riskHistory: [...riskScores].reverse(),
    immersionPlan,
    auditLogs,
    openComplaintCount,
    totalComplaintCount,
    lastCompletedInspection,
    inspectionDue,
    permissionExpired,
  };
}

export type PandalFilters = {
  status?: string;
  risk?: string;
  ward?: string;
  stationId?: string;
  mismatch?: boolean;
  search?: string;
};

/** Filterable pandal register used by /pandals and /risk. */
export async function listPandals(user: SessionUser, filters: PandalFilters = {}) {
  const query: Record<string, unknown> = { ...pandalScope(user) };

  if (filters.status && filters.status !== "ALL") {
    query.status = filters.status === "OPEN" ? { $in: ["APPROVED", "ACTIVE"] } : filters.status;
  }
  if (filters.risk && filters.risk !== "ALL") query.currentRiskLevel = filters.risk;
  if (filters.mismatch) query.locationMismatch = true;
  if (filters.stationId && filters.stationId !== "ALL") query.policeStation = filters.stationId;
  if (filters.ward && filters.ward !== "ALL") query["location.ward"] = filters.ward;

  if (filters.search) {
    // Mongo has no `contains` operator — an escaped case-insensitive regex is
    // the equivalent, and the organisation match needs its own lookup because
    // it lives in another collection.
    const needle = new RegExp(filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const orgIds = await Organisation.find({ name: needle }).distinct("_id");
    query.$or = [{ name: needle }, { pandalCode: needle }, { organisation: { $in: orgIds } }];
  }

  const pandals = await Pandal.find(query)
    .populate("policeStation", "name")
    .populate("organisation", "name")
    .sort({ currentRiskScore: -1, name: 1 })
    .lean();

  const ids = pandals.map((p) => p._id);

  const [openCounts, inspectionCounts, qrIdentities] = await Promise.all([
    Complaint.aggregate<{ _id: unknown; count: number }>([
      { $match: { pandal: { $in: ids }, status: { $in: OPEN_COMPLAINT_STATUSES } } },
      { $group: { _id: "$pandal", count: { $sum: 1 } } },
    ]),
    Inspection.aggregate<{ _id: unknown; count: number }>([
      { $match: { pandal: { $in: ids }, status: "COMPLETED" } },
      { $group: { _id: "$pandal", count: { $sum: 1 } } },
    ]),
    QRIdentity.find({ pandal: { $in: ids } }).select("pandal status").lean(),
  ]);

  const openBy = new Map(openCounts.map((r) => [String(r._id), r.count]));
  const inspectedBy = new Map(inspectionCounts.map((r) => [String(r._id), r.count]));
  const qrBy = new Map(qrIdentities.map((q) => [String(q.pandal), q.status]));

  return pandals.map((p) => ({
    ...p,
    qrStatus: qrBy.get(String(p._id)) ?? null,
    openComplaints: openBy.get(String(p._id)) ?? 0,
    completedInspections: inspectedBy.get(String(p._id)) ?? 0,
  }));
}

/**
 * The risk register: live pandals plus the factors behind each score, so the
 * list is actionable rather than a league table of opaque numbers.
 */
export async function getRiskRegister(user: SessionUser) {
  const pandals = await listPandals(user, { status: "OPEN" });

  const scores = await RiskScore.find({ pandal: { $in: pandals.map((p) => p._id) } })
    .select("pandal factors computedAt")
    .sort({ computedAt: -1 })
    .lean();

  // The first row per pandal is its most recent assessment.
  const latest = new Map<string, { factors: unknown[]; computedAt: Date }>();
  for (const row of scores) {
    const key = String(row.pandal);
    if (latest.has(key)) continue;
    latest.set(key, { factors: row.factors ?? [], computedAt: row.computedAt! });
  }

  return pandals.map((pandal) => {
    const entry = latest.get(String(pandal._id));
    return {
      ...pandal,
      riskFactors: entry?.factors ?? [],
      riskComputedAt: entry?.computedAt ?? null,
    };
  });
}

/** The pandals owned by the signed-in organiser, for their portal. */
export async function listOrganiserPandals(user: SessionUser) {
  const orgIds = await Organisation.find({ owner: user.id }).distinct("_id");
  const pandals = await Pandal.find({ organisation: { $in: orgIds } })
    .populate("policeStation", "name contactPhone")
    .sort({ createdAt: -1 })
    .lean();

  const ids = pandals.map((p) => p._id);
  const [qrIdentities, approvals, immersion] = await Promise.all([
    QRIdentity.find({ pandal: { $in: ids } }).lean(),
    DepartmentApproval.find({ pandal: { $in: ids } }).populate("department", "code name").lean(),
    ImmersionPlan.find({ pandal: { $in: ids } }).populate("slot").lean(),
  ]);

  return pandals.map((p) => ({
    ...p,
    qrIdentity: qrIdentities.find((q) => String(q.pandal) === String(p._id)) ?? null,
    approvals: approvals.filter((a) => String(a.pandal) === String(p._id)),
    immersionPlan: immersion.find((i) => String(i.pandal) === String(p._id)) ?? null,
  }));
}
