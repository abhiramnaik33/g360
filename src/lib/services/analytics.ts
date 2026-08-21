import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { pandalScopeFilter } from "@/lib/auth/rbac";
import {
  COMPLAINT_CATEGORY_LABELS,
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
  type ComplaintCategory,
} from "@/lib/constants/domain";
import { minutesBetween } from "@/lib/utils";

/**
 * Analytics aggregates. Everything is derived from the operational tables, so
 * the charts move as the demo progresses rather than being precomputed.
 */
export async function getAnalytics(user: SessionUser) {
  const scope = pandalScopeFilter(user);
  const scopeClause = Object.keys(scope).length ? { pandal: scope } : {};
  const cutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);

  const [complaints, pandals, inspections, trafficPlans, immersion] =
    await Promise.all([
      prisma.complaint.findMany({
        where: scopeClause,
        select: {
          category: true,
          priority: true,
          status: true,
          reportedAt: true,
          resolvedAt: true,
          slaDueAt: true,
          slaBreached: true,
          pandal: { select: { location: { select: { ward: true } } } },
        },
      }),
      prisma.pandal.findMany({
        where: scope,
        select: {
          id: true,
          name: true,
          status: true,
          currentRiskScore: true,
          currentRiskLevel: true,
          expectedDailyFootfall: true,
          location: { select: { ward: true } },
          inspections: {
            where: { status: "COMPLETED", completedAt: { gte: cutoff } },
            select: { id: true },
            take: 1,
          },
          _count: {
            select: {
              complaints: {
                where: { status: { in: [...OPEN_COMPLAINT_STATUSES] } },
              },
            },
          },
        },
      }),
      prisma.safetyInspection.findMany({
        where: { status: "COMPLETED", ...(Object.keys(scope).length ? { pandal: scope } : {}) },
        select: { overallResult: true, score: true, completedAt: true, criticalIssues: true },
      }),
      prisma.trafficPlan.findMany({
        select: { type: true, ward: true, severity: true, status: true },
      }),
      prisma.immersionPlan.findMany({
        select: { status: true, requestedDate: true, personCount: true },
      }),
    ]);

  // ---- Complaints by category ----
  const byCategory = Object.entries(
    complaints.reduce<Record<string, number>>((acc, c) => {
      acc[c.category] = (acc[c.category] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([key, value]) => ({
      key,
      label: COMPLAINT_CATEGORY_LABELS[key as ComplaintCategory] ?? key,
      value,
    }))
    .sort((a, b) => b.value - a.value);

  // ---- Complaints by ward, with resolution split ----
  const wardMap = new Map<string, { total: number; open: number; resolved: number }>();
  for (const complaint of complaints) {
    const ward = complaint.pandal?.location?.ward ?? "Unassigned";
    const entry = wardMap.get(ward) ?? { total: 0, open: 0, resolved: 0 };
    entry.total += 1;
    if (OPEN_COMPLAINT_STATUSES.includes(complaint.status as never)) entry.open += 1;
    else entry.resolved += 1;
    wardMap.set(ward, entry);
  }
  const byWard = [...wardMap.entries()]
    .map(([ward, value]) => ({ ward, ...value }))
    .sort((a, b) => b.total - a.total);

  // ---- Response time by priority ----
  const priorityMap = new Map<string, number[]>();
  for (const complaint of complaints) {
    if (!complaint.resolvedAt) continue;
    const minutes = minutesBetween(complaint.reportedAt, complaint.resolvedAt);
    if (minutes == null) continue;
    priorityMap.set(complaint.priority, [
      ...(priorityMap.get(complaint.priority) ?? []),
      minutes,
    ]);
  }
  const responseByPriority = ["EMERGENCY", "HIGH", "MEDIUM", "LOW"].map(
    (priority) => {
      const values = priorityMap.get(priority) ?? [];
      const avg = values.length
        ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
        : 0;
      return { priority, avgMinutes: avg, count: values.length };
    },
  );

  // ---- Complaint volume by hour of day (peak-hour signal) ----
  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour: `${String(hour).padStart(2, "0")}:00`,
    complaints: 0,
  }));
  for (const complaint of complaints) {
    hourly[complaint.reportedAt.getHours()].complaints += 1;
  }

  // ---- Daily trend: reported vs resolved ----
  const dayKey = (date: Date) => date.toISOString().slice(0, 10);
  const dailyMap = new Map<string, { reported: number; resolved: number }>();
  for (const complaint of complaints) {
    const key = dayKey(complaint.reportedAt);
    const entry = dailyMap.get(key) ?? { reported: 0, resolved: 0 };
    entry.reported += 1;
    dailyMap.set(key, entry);
    if (complaint.resolvedAt) {
      const resolvedKey = dayKey(complaint.resolvedAt);
      const resolvedEntry = dailyMap.get(resolvedKey) ?? { reported: 0, resolved: 0 };
      resolvedEntry.resolved += 1;
      dailyMap.set(resolvedKey, resolvedEntry);
    }
  }
  const daily = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, value]) => ({
      date: date.slice(5),
      ...value,
    }));

  // ---- Risk distribution ----
  const riskDistribution = ["LOW", "MEDIUM", "HIGH"].map((level) => ({
    level,
    count: pandals.filter((p) => p.currentRiskLevel === level).length,
  }));

  const topRisk = [...pandals]
    .sort((a, b) => b.currentRiskScore - a.currentRiskScore)
    .slice(0, 10)
    .map((p) => ({
      name: p.name.length > 26 ? `${p.name.slice(0, 24)}…` : p.name,
      score: p.currentRiskScore,
      openComplaints: p._count.complaints,
    }));

  // ---- Inspection coverage & outcomes ----
  const livePandals = pandals.filter((p) =>
    ["APPROVED", "ACTIVE"].includes(p.status),
  );
  const coveredCount = livePandals.filter((p) => p.inspections.length > 0).length;
  const inspectionOutcomes = ["PASS", "PASS_WITH_OBSERVATIONS", "FAIL"].map(
    (result) => ({
      result: result.replace(/_/g, " "),
      count: inspections.filter((i) => i.overallResult === result).length,
    }),
  );

  // ---- SLA compliance ----
  const resolved = complaints.filter((c) => c.resolvedAt);
  const withinSla = resolved.filter((c) => c.resolvedAt! <= c.slaDueAt).length;

  // ---- Traffic hotspots by ward ----
  const trafficByWard = Object.entries(
    trafficPlans.reduce<Record<string, number>>((acc, plan) => {
      const ward = plan.ward ?? "Unassigned";
      acc[ward] = (acc[ward] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([ward, count]) => ({ ward, count }))
    .sort((a, b) => b.count - a.count);

  // ---- Immersion completion ----
  const immersionByStatus = Object.entries(
    immersion.reduce<Record<string, number>>((acc, plan) => {
      acc[plan.status] = (acc[plan.status] ?? 0) + 1;
      return acc;
    }, {}),
  ).map(([status, count]) => ({ status: status.replace(/_/g, " "), count }));

  return {
    totals: {
      complaints: complaints.length,
      pandals: pandals.length,
      livePandals: livePandals.length,
      inspections: inspections.length,
      resolved: resolved.length,
      slaCompliance: resolved.length
        ? Math.round((withinSla / resolved.length) * 100)
        : 0,
      avgResponseMinutes: resolved.length
        ? Math.round(
            resolved
              .map((c) => minutesBetween(c.reportedAt, c.resolvedAt) ?? 0)
              .reduce((a, b) => a + b, 0) / resolved.length,
          )
        : 0,
      inspectionCoverage: livePandals.length
        ? Math.round((coveredCount / livePandals.length) * 100)
        : 0,
      immersionCompletion: immersion.length
        ? Math.round(
            (immersion.filter((i) => i.status === "COMPLETED").length /
              immersion.length) *
              100,
          )
        : 0,
      avgInspectionScore: inspections.length
        ? Math.round(
            inspections.reduce((sum, i) => sum + i.score, 0) / inspections.length,
          )
        : 0,
    },
    byCategory,
    byWard,
    responseByPriority,
    hourly,
    daily,
    riskDistribution,
    topRisk,
    inspectionOutcomes,
    trafficByWard,
    immersionByStatus,
  };
}

export type Analytics = Awaited<ReturnType<typeof getAnalytics>>;
