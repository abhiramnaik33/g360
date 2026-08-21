import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { pandalScopeFilter } from "@/lib/auth/rbac";
import {
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
} from "@/lib/constants/domain";
import { minutesBetween } from "@/lib/utils";

/**
 * Command-centre aggregates. Every number is scoped to what the signed-in
 * officer is allowed to see, so a station officer's dashboard shows their
 * station rather than the whole district.
 */

export type CommandKpis = Awaited<ReturnType<typeof getCommandKpis>>;

export async function getCommandKpis(user: SessionUser) {
  const scope = pandalScopeFilter(user);
  const pandalWhere = scope;
  const complaintWhere = Object.keys(scope).length ? { pandal: scope } : {};

  const inspectionCutoff = new Date(
    Date.now() - INSPECTION_DUE_DAYS * 86_400_000,
  );
  const now = new Date();

  const [
    pandalsByStatus,
    pandalsByRisk,
    locationMismatch,
    totalPandals,
    inspectedRecently,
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
    prisma.pandal.groupBy({
      by: ["status"],
      where: pandalWhere,
      _count: true,
    }),
    prisma.pandal.groupBy({
      by: ["currentRiskLevel"],
      where: { ...pandalWhere, status: { in: ["APPROVED", "ACTIVE"] } },
      _count: true,
    }),
    prisma.pandal.count({ where: { ...pandalWhere, locationMismatch: true } }),
    prisma.pandal.count({ where: pandalWhere }),
    prisma.pandal.count({
      where: {
        ...pandalWhere,
        status: { in: ["APPROVED", "ACTIVE"] },
        inspections: {
          some: { status: "COMPLETED", completedAt: { gte: inspectionCutoff } },
        },
      },
    }),
    prisma.safetyInspection.count({
      where: {
        status: "COMPLETED",
        overallResult: "FAIL",
        completedAt: { gte: inspectionCutoff },
        ...(Object.keys(scope).length ? { pandal: scope } : {}),
      },
    }),
    prisma.complaint.groupBy({
      by: ["status"],
      where: complaintWhere,
      _count: true,
    }),
    prisma.complaint.count({ where: complaintWhere }),
    prisma.complaint.count({
      where: {
        ...complaintWhere,
        status: { in: [...OPEN_COMPLAINT_STATUSES] },
        slaDueAt: { lt: now },
      },
    }),
    prisma.complaint.findMany({
      where: {
        ...complaintWhere,
        resolvedAt: { not: null },
      },
      select: { reportedAt: true, resolvedAt: true },
      take: 500,
      orderBy: { resolvedAt: "desc" },
    }),
    prisma.trafficPlan.groupBy({
      by: ["type"],
      where: { status: { in: ["ACTIVE", "PLANNED"] } },
      _count: true,
    }),
    prisma.trafficIncident.count({
      where: { status: { in: ["OPEN", "RESPONDING"] } },
    }),
    prisma.pandal.count({
      where: {
        ...pandalWhere,
        status: { in: ["APPROVED", "ACTIVE"] },
        expectedDailyFootfall: { gte: 10_000 },
      },
    }),
    prisma.immersionPlan.groupBy({ by: ["status"], _count: true }),
    prisma.immersionPlan.count(),
    prisma.immersionSlot.aggregate({
      _sum: { capacity: true, allocated: true },
      _count: true,
    }),
  ]);

  const countOf = <T extends { _count: number }>(
    rows: T[],
    key: keyof T,
    value: string,
  ) => rows.find((r) => r[key] === value)?._count ?? 0;

  // ---- PANDALS -----------------------------------------------------------
  const approved =
    countOf(pandalsByStatus, "status", "APPROVED") +
    countOf(pandalsByStatus, "status", "ACTIVE");
  const pending =
    countOf(pandalsByStatus, "status", "PENDING") +
    countOf(pandalsByStatus, "status", "DRAFT");
  const expired = countOf(pandalsByStatus, "status", "EXPIRED");
  const suspended = countOf(pandalsByStatus, "status", "SUSPENDED");

  // ---- SAFETY ------------------------------------------------------------
  const highRisk = countOf(pandalsByRisk, "currentRiskLevel", "HIGH");
  const mediumRisk = countOf(pandalsByRisk, "currentRiskLevel", "MEDIUM");
  const lowRisk = countOf(pandalsByRisk, "currentRiskLevel", "LOW");
  const liveCount = approved;
  const inspectionsDue = Math.max(0, liveCount - inspectedRecently);

  // ---- COMPLAINTS --------------------------------------------------------
  const openComplaints = OPEN_COMPLAINT_STATUSES.reduce(
    (sum, status) => sum + countOf(complaintsByStatus, "status", status),
    0,
  );
  const resolved =
    countOf(complaintsByStatus, "status", "RESOLVED") +
    countOf(complaintsByStatus, "status", "CLOSED");

  const responseTimes = resolvedComplaints
    .map((c) => minutesBetween(c.reportedAt, c.resolvedAt))
    .filter((v): v is number => v != null && v >= 0);
  const avgResponseMinutes = responseTimes.length
    ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
    : null;

  // ---- TRAFFIC -----------------------------------------------------------
  const trafficCount = (type: string) =>
    trafficByType.find((t) => t.type === type)?._count ?? 0;

  // ---- IMMERSION ---------------------------------------------------------
  const immersionCount = (status: string) =>
    immersionByStatus.find((i) => i.status === status)?._count ?? 0;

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
      new: countOf(complaintsByStatus, "status", "NEW"),
      escalated: countOf(complaintsByStatus, "status", "ESCALATED"),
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
      slots: slotStats._count,
      slotCapacity: slotStats._sum.capacity ?? 0,
      slotAllocated: slotStats._sum.allocated ?? 0,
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

/** Pandals needing attention right now, ordered by urgency. */
export async function getAttentionList(user: SessionUser, limit = 8) {
  const scope = pandalScopeFilter(user);
  return prisma.pandal.findMany({
    where: {
      ...scope,
      status: { in: ["APPROVED", "ACTIVE"] },
      OR: [
        { currentRiskLevel: "HIGH" },
        { locationMismatch: true },
        {
          complaints: {
            some: { status: { in: [...OPEN_COMPLAINT_STATUSES] } },
          },
        },
      ],
    },
    include: {
      location: true,
      policeStation: true,
      _count: {
        select: {
          complaints: { where: { status: { in: [...OPEN_COMPLAINT_STATUSES] } } },
        },
      },
    },
    orderBy: [{ currentRiskScore: "desc" }],
    take: limit,
  });
}

/** The live complaint queue for the command centre. */
export async function getLiveComplaints(user: SessionUser, limit = 8) {
  const scope = pandalScopeFilter(user);
  return prisma.complaint.findMany({
    where: {
      status: { in: [...OPEN_COMPLAINT_STATUSES] },
      ...(Object.keys(scope).length ? { pandal: scope } : {}),
    },
    include: {
      pandal: { select: { id: true, name: true, pandalCode: true } },
      assignments: {
        where: { status: "ACTIVE" },
        include: { assignedTo: { select: { name: true } } },
        take: 1,
      },
    },
    orderBy: [{ slaDueAt: "asc" }],
    take: limit,
  });
}
