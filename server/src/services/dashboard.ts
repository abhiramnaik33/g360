import {
  Complaint,
  ImmersionPlan,
  ImmersionSlot,
  Inspection,
  Pandal,
  TrafficIncident,
  TrafficPlan,
} from "../models/index.js";
import { pandalScope } from "../middleware/auth.js";
import type { SessionUser } from "../lib/auth.js";
import { INSPECTION_DUE_DAYS, OPEN_COMPLAINT_STATUSES } from "../lib/constants.js";
import { minutesBetween } from "../lib/utils.js";
import { pandalClause, scopedPandalIds } from "./scope.js";

/**
 * Command-centre aggregates. Every number is scoped to what the signed-in
 * officer is allowed to see, so a station officer's dashboard shows their
 * station rather than the whole district.
 */

type GroupRow = { _id: string | null; count: number };

const groupCount = (rows: GroupRow[], value: string) =>
  rows.find((r) => r._id === value)?.count ?? 0;

export async function getCommandKpis(user: SessionUser) {
  const pandalWhere = pandalScope(user);
  const scopeIds = await scopedPandalIds(user);
  const complaintWhere = pandalClause(scopeIds);

  const inspectionCutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);
  const now = new Date();

  const [
    pandalsByStatus,
    pandalsByRisk,
    locationMismatch,
    totalPandals,
    recentlyInspectedIds,
    livePandalIds,
    criticalInspections,
    complaintsByStatus,
    totalComplaints,
    overdueComplaints,
    resolvedComplaints,
    trafficByType,
    openIncidents,
    peakPandals,
    immersionByStatus,
    immersionTotal,
    slotStats,
  ] = await Promise.all([
    Pandal.aggregate<GroupRow>([
      { $match: pandalWhere },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Pandal.aggregate<GroupRow>([
      { $match: { ...pandalWhere, status: { $in: ["APPROVED", "ACTIVE"] } } },
      { $group: { _id: "$currentRiskLevel", count: { $sum: 1 } } },
    ]),
    Pandal.countDocuments({ ...pandalWhere, locationMismatch: true }),
    Pandal.countDocuments(pandalWhere),
    Inspection.find({ status: "COMPLETED", completedAt: { $gte: inspectionCutoff } }).distinct(
      "pandal",
    ),
    Pandal.find({ ...pandalWhere, status: { $in: ["APPROVED", "ACTIVE"] } }).distinct("_id"),
    Inspection.countDocuments({
      status: "COMPLETED",
      overallResult: "FAIL",
      completedAt: { $gte: inspectionCutoff },
      ...complaintWhere,
    }),
    Complaint.aggregate<GroupRow>([
      { $match: complaintWhere },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    Complaint.countDocuments(complaintWhere),
    Complaint.countDocuments({
      ...complaintWhere,
      status: { $in: OPEN_COMPLAINT_STATUSES },
      slaDueAt: { $lt: now },
    }),
    Complaint.find({ ...complaintWhere, resolvedAt: { $ne: null } })
      .select("reportedAt resolvedAt")
      .sort({ resolvedAt: -1 })
      .limit(500)
      .lean(),
    TrafficPlan.aggregate<GroupRow>([
      { $match: { status: { $in: ["ACTIVE", "PLANNED"] } } },
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]),
    TrafficIncident.countDocuments({ status: { $in: ["OPEN", "RESPONDING"] } }),
    Pandal.countDocuments({
      ...pandalWhere,
      status: { $in: ["APPROVED", "ACTIVE"] },
      expectedDailyFootfall: { $gte: 10_000 },
    }),
    ImmersionPlan.aggregate<GroupRow>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ImmersionPlan.countDocuments(),
    ImmersionSlot.aggregate<{ _id: null; capacity: number; allocated: number; count: number }>([
      {
        $group: {
          _id: null,
          capacity: { $sum: "$capacity" },
          allocated: { $sum: "$allocated" },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  // ---- PANDALS -----------------------------------------------------------
  const approved =
    groupCount(pandalsByStatus, "APPROVED") + groupCount(pandalsByStatus, "ACTIVE");
  const pending = groupCount(pandalsByStatus, "PENDING") + groupCount(pandalsByStatus, "DRAFT");
  const expired = groupCount(pandalsByStatus, "EXPIRED");
  const suspended = groupCount(pandalsByStatus, "SUSPENDED");

  // ---- SAFETY ------------------------------------------------------------
  const liveIds = new Set(livePandalIds.map(String));
  const inspectedRecently = recentlyInspectedIds.filter((id) => liveIds.has(String(id))).length;
  const highRisk = groupCount(pandalsByRisk, "HIGH");
  const mediumRisk = groupCount(pandalsByRisk, "MEDIUM");
  const lowRisk = groupCount(pandalsByRisk, "LOW");
  const inspectionsDue = Math.max(0, liveIds.size - inspectedRecently);

  // ---- COMPLAINTS --------------------------------------------------------
  const openComplaints = OPEN_COMPLAINT_STATUSES.reduce(
    (sum, status) => sum + groupCount(complaintsByStatus, status),
    0,
  );
  const resolved =
    groupCount(complaintsByStatus, "RESOLVED") + groupCount(complaintsByStatus, "CLOSED");

  const responseTimes = resolvedComplaints
    .map((c) => minutesBetween(c.reportedAt, c.resolvedAt))
    .filter((v): v is number => v != null && v >= 0);
  const avgResponseMinutes = responseTimes.length
    ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
    : null;

  const trafficCount = (type: string) => groupCount(trafficByType, type);
  const immersionCount = (status: string) => groupCount(immersionByStatus, status);
  const slots = slotStats[0] ?? { capacity: 0, allocated: 0, count: 0 };

  return {
    pandals: {
      total: totalPandals,
      approved,
      pending,
      expired,
      suspended,
      locationMismatch,
    },
    safety: {
      highRisk,
      mediumRisk,
      lowRisk,
      inspectionsDue,
      inspectedRecently,
      criticalIssues: criticalInspections,
    },
    citizen: {
      total: totalComplaints,
      open: openComplaints,
      resolved,
      overdue: overdueComplaints,
      avgResponseMinutes,
      new: groupCount(complaintsByStatus, "NEW"),
      escalated: groupCount(complaintsByStatus, "ESCALATED"),
    },
    traffic: {
      hotspots: trafficCount("HOTSPOT"),
      diversions: trafficCount("DIVERSION"),
      roadBlocks: trafficCount("ROAD_BLOCK"),
      parking: trafficCount("PARKING"),
      corridors: trafficCount("EMERGENCY_CORRIDOR"),
      openIncidents,
    },
    crowd: {
      peakPandals,
      densityAlerts: highRisk,
      resourceNeeds: Math.max(0, highRisk + overdueComplaints - inspectedRecently),
    },
    immersion: {
      total: immersionTotal,
      vehicles: immersionTotal,
      slots: slots.count,
      slotCapacity: slots.capacity,
      slotAllocated: slots.allocated,
      routesAssigned:
        immersionCount("ROUTE_ASSIGNED") +
        immersionCount("VERIFIED") +
        immersionCount("IN_PROGRESS") +
        immersionCount("COMPLETED"),
      inTransit: immersionCount("IN_PROGRESS"),
      completed: immersionCount("COMPLETED"),
      pending: immersionCount("REGISTERED"),
    },
  };
}

export type CommandKpis = Awaited<ReturnType<typeof getCommandKpis>>;

/** Pandals needing attention right now, ordered by urgency. */
export async function getAttentionList(user: SessionUser, limit = 8) {
  const scope = pandalScope(user);
  const withOpenComplaints = await Complaint.find({
    status: { $in: OPEN_COMPLAINT_STATUSES },
  }).distinct("pandal");

  const pandals = await Pandal.find({
    ...scope,
    status: { $in: ["APPROVED", "ACTIVE"] },
    $or: [
      { currentRiskLevel: "HIGH" },
      { locationMismatch: true },
      { _id: { $in: withOpenComplaints } },
    ],
  })
    .populate("policeStation")
    .sort({ currentRiskScore: -1 })
    .limit(limit)
    .lean();

  const counts = await Complaint.aggregate<{ _id: unknown; count: number }>([
    {
      $match: {
        pandal: { $in: pandals.map((p) => p._id) },
        status: { $in: OPEN_COMPLAINT_STATUSES },
      },
    },
    { $group: { _id: "$pandal", count: { $sum: 1 } } },
  ]);
  const openBy = new Map(counts.map((c) => [String(c._id), c.count]));

  return pandals.map((p) => ({ ...p, openComplaints: openBy.get(String(p._id)) ?? 0 }));
}

/** The live complaint queue for the command centre. */
export async function getLiveComplaints(user: SessionUser, limit = 8) {
  const scopeIds = await scopedPandalIds(user);
  return Complaint.find({
    status: { $in: OPEN_COMPLAINT_STATUSES },
    ...pandalClause(scopeIds),
  })
    .populate("pandal", "name pandalCode")
    .sort({ slaDueAt: 1 })
    .limit(limit)
    .lean();
}
