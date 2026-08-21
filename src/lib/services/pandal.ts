import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { pandalScopeFilter } from "@/lib/auth/rbac";
import {
  DEPARTMENT_ORDER,
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
} from "@/lib/constants/domain";
import type { RiskFactor } from "@/lib/services/risk";
import { safeJsonParse } from "@/lib/utils";

/**
 * PANDAL 360 — the complete operational picture for one pandal.
 *
 * A single query set so an officer opening a pandal sees permission, safety,
 * live complaints, inspections, immersion and the full activity timeline
 * without navigating anywhere else.
 */
export async function getPandal360(id: string, user: SessionUser) {
  const scope = pandalScopeFilter(user);

  const pandal = await prisma.pandal.findFirst({
    where: { id, ...scope },
    include: {
      organisation: { include: { owner: { select: { name: true, email: true, phone: true } } } },
      location: true,
      policeStation: true,
      qrIdentity: true,
      application: {
        include: {
          documents: { orderBy: { createdAt: "asc" } },
          submittedBy: { select: { name: true, email: true } },
        },
      },
      approvals: {
        include: {
          department: true,
          officer: { select: { name: true, rank: true } },
        },
      },
      inspections: {
        orderBy: { createdAt: "desc" },
        take: 6,
        include: {
          officer: { select: { name: true, rank: true } },
          _count: { select: { items: true, evidence: true } },
        },
      },
      complaints: {
        orderBy: { reportedAt: "desc" },
        take: 8,
        include: {
          assignments: {
            where: { status: "ACTIVE" },
            include: { assignedTo: { select: { name: true } } },
            take: 1,
          },
        },
      },
      riskScores: { orderBy: { computedAt: "desc" }, take: 12 },
      immersionPlan: { include: { slot: true } },
      trafficPlans: true,
      auditLogs: { orderBy: { createdAt: "desc" }, take: 60 },
    },
  });

  if (!pandal) return null;

  const [openComplaintCount, totalComplaintCount, lastCompletedInspection] =
    await Promise.all([
      prisma.complaint.count({
        where: { pandalId: id, status: { in: [...OPEN_COMPLAINT_STATUSES] } },
      }),
      prisma.complaint.count({ where: { pandalId: id } }),
      prisma.safetyInspection.findFirst({
        where: { pandalId: id, status: "COMPLETED" },
        orderBy: { completedAt: "desc" },
      }),
    ]);

  const inspectionCutoff = new Date(
    Date.now() - INSPECTION_DUE_DAYS * 86_400_000,
  );
  const inspectionDue =
    !lastCompletedInspection?.completedAt ||
    lastCompletedInspection.completedAt < inspectionCutoff;

  // Departments always render in a fixed order, including ones with no row yet.
  const approvalsByDepartment = DEPARTMENT_ORDER.map((code) => {
    const found = pandal.approvals.find((a) => a.department.code === code);
    return {
      code,
      name: found?.department.name ?? code,
      status: found?.status ?? "PENDING",
      officer: found?.officer?.name ?? null,
      officerRank: found?.officer?.rank ?? null,
      remarks: found?.remarks ?? null,
      conditions: found?.conditions ?? null,
      decidedAt: found?.decidedAt ?? null,
      id: found?.id ?? null,
    };
  });

  const latestRisk = pandal.riskScores[0];
  const riskFactors = safeJsonParse<RiskFactor[]>(
    latestRisk?.factorsJson ?? null,
    [],
  );

  const permissionExpired =
    !!pandal.permissionValidTo && pandal.permissionValidTo < new Date();

  return {
    pandal,
    approvalsByDepartment,
    riskFactors,
    riskHistory: [...pandal.riskScores].reverse(),
    openComplaintCount,
    totalComplaintCount,
    lastCompletedInspection,
    inspectionDue,
    permissionExpired,
  };
}

export type Pandal360 = NonNullable<Awaited<ReturnType<typeof getPandal360>>>;

/** Filterable pandal register used by /pandals and /risk. */
export async function listPandals(
  user: SessionUser,
  filters: {
    status?: string;
    risk?: string;
    ward?: string;
    stationId?: string;
    mismatch?: boolean;
    search?: string;
  } = {},
) {
  const scope = pandalScopeFilter(user);

  return prisma.pandal.findMany({
    where: {
      ...scope,
      ...(filters.status && filters.status !== "ALL"
        ? filters.status === "OPEN"
          ? { status: { in: ["APPROVED", "ACTIVE"] } }
          : { status: filters.status }
        : {}),
      ...(filters.risk && filters.risk !== "ALL"
        ? { currentRiskLevel: filters.risk }
        : {}),
      ...(filters.mismatch ? { locationMismatch: true } : {}),
      ...(filters.stationId && filters.stationId !== "ALL"
        ? { policeStationId: filters.stationId }
        : {}),
      ...(filters.ward && filters.ward !== "ALL"
        ? { location: { ward: filters.ward } }
        : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search } },
              { pandalCode: { contains: filters.search } },
              { organisation: { name: { contains: filters.search } } },
            ],
          }
        : {}),
    },
    include: {
      location: true,
      policeStation: { select: { name: true } },
      organisation: { select: { name: true } },
      qrIdentity: { select: { status: true } },
      _count: {
        select: {
          complaints: { where: { status: { in: [...OPEN_COMPLAINT_STATUSES] } } },
          inspections: { where: { status: "COMPLETED" } },
        },
      },
    },
    orderBy: [{ currentRiskScore: "desc" }, { name: "asc" }],
  });
}
