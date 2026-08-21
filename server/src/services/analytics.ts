import { Complaint, ImmersionPlan, Inspection, Pandal, TrafficPlan } from "../models/index.js";
import { pandalScope } from "../middleware/auth.js";
import type { SessionUser } from "../lib/auth.js";
import { summariseRisk } from "./ai.js";
import {
  COMPLAINT_CATEGORY_LABELS,
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
  type ComplaintCategory,
} from "../lib/constants.js";
import { minutesBetween } from "../lib/utils.js";
import { pandalClause, scopedPandalIds } from "./scope.js";

/**
 * Analytics aggregates. Everything is derived from the operational collections,
 * so the charts move as the season progresses rather than being precomputed.
 */
export async function getAnalytics(user: SessionUser) {
  const scope = pandalScope(user);
  const scopeIds = await scopedPandalIds(user);
  const scopeClause = pandalClause(scopeIds);
  const cutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);

  const [complaints, pandals, inspections, trafficPlans, immersion, recentlyInspected] =
    await Promise.all([
      Complaint.find(scopeClause)
        .select("pandal category priority status reportedAt resolvedAt slaDueAt slaBreached")
        .lean(),
      Pandal.find(scope)
        .select("name status currentRiskScore currentRiskLevel expectedDailyFootfall location.ward")
        .lean(),
      Inspection.find({ status: "COMPLETED", ...scopeClause })
        .select("overallResult score completedAt criticalIssues")
        .lean(),
      TrafficPlan.find().select("type ward severity status").lean(),
      ImmersionPlan.find().select("status requestedDate personCount").lean(),
      Inspection.find({ status: "COMPLETED", completedAt: { $gte: cutoff } }).distinct("pandal"),
    ]);

  const wardOf = new Map(
    pandals.map((p) => [String(p._id), p.location?.ward ?? "Unassigned"]),
  );
  const openCountBy = new Map<string, number>();
  for (const complaint of complaints) {
    if (!OPEN_COMPLAINT_STATUSES.includes(complaint.status as never)) continue;
    const key = String(complaint.pandal);
    openCountBy.set(key, (openCountBy.get(key) ?? 0) + 1);
  }

  // ---- Complaints by category ----
  const byCategory = Object.entries(
    complaints.reduce<Record<string, number>>((acc, c) => {
      acc[c.category!] = (acc[c.category!] ?? 0) + 1;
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
    const ward = wardOf.get(String(complaint.pandal)) ?? "Unassigned";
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
    priorityMap.set(complaint.priority!, [...(priorityMap.get(complaint.priority!) ?? []), minutes]);
  }
  const responseByPriority = ["EMERGENCY", "HIGH", "MEDIUM", "LOW"].map((priority) => {
    const values = priorityMap.get(priority) ?? [];
    const avg = values.length
      ? Math.round(values.reduce((a, b) => a + b, 0) / values.length)
      : 0;
    return { priority, avgMinutes: avg, count: values.length };
  });

  // ---- Complaint volume by hour of day (peak-hour signal) ----
  const hourly = Array.from({ length: 24 }, (_, hour) => ({
    hour: `${String(hour).padStart(2, "0")}:00`,
    complaints: 0,
  }));
  for (const complaint of complaints) {
    hourly[new Date(complaint.reportedAt!).getHours()].complaints += 1;
  }

  // ---- Daily trend: reported vs resolved ----
  const dayKey = (date: Date | string) => new Date(date).toISOString().slice(0, 10);
  const dailyMap = new Map<string, { reported: number; resolved: number }>();
  for (const complaint of complaints) {
    const key = dayKey(complaint.reportedAt!);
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
    .map(([date, value]) => ({ date: date.slice(5), ...value }));

  // ---- Risk distribution ----
  const riskDistribution = ["LOW", "MEDIUM", "HIGH"].map((level) => ({
    level,
    count: pandals.filter((p) => p.currentRiskLevel === level).length,
  }));

  const topRisk = [...pandals]
    .sort((a, b) => (b.currentRiskScore ?? 0) - (a.currentRiskScore ?? 0))
    .slice(0, 10)
    .map((p) => ({
      name: p.name!.length > 26 ? `${p.name!.slice(0, 24)}…` : p.name!,
      score: p.currentRiskScore ?? 0,
      openComplaints: openCountBy.get(String(p._id)) ?? 0,
    }));

  // ---- Inspection coverage & outcomes ----
  const covered = new Set(recentlyInspected.map(String));
  const livePandals = pandals.filter((p) => ["APPROVED", "ACTIVE"].includes(p.status!));
  const coveredCount = livePandals.filter((p) => covered.has(String(p._id))).length;
  const inspectionOutcomes = ["PASS", "PASS_WITH_OBSERVATIONS", "FAIL"].map((result) => ({
    result: result.replace(/_/g, " "),
    count: inspections.filter((i) => i.overallResult === result).length,
  }));

  // ---- SLA compliance ----
  const resolved = complaints.filter((c) => c.resolvedAt);
  const withinSla = resolved.filter(
    (c) => new Date(c.resolvedAt!) <= new Date(c.slaDueAt!),
  ).length;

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
      acc[plan.status!] = (acc[plan.status!] ?? 0) + 1;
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
      slaCompliance: resolved.length ? Math.round((withinSla / resolved.length) * 100) : 0,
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
            (immersion.filter((i) => i.status === "COMPLETED").length / immersion.length) * 100,
          )
        : 0,
      avgInspectionScore: inspections.length
        ? Math.round(inspections.reduce((sum, i) => sum + (i.score ?? 0), 0) / inspections.length)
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

/**
 * Section 18 risk analytics.
 *
 * Deliberately a second call rather than part of getAnalytics: the board must
 * render at once, and this waits on an external model. The console asks for it
 * after the numbers are already on screen, and shows nothing if it fails.
 *
 * Only aggregates are sent upstream. No complaint text, no citizen name, no
 * phone number and no address leaves the district for this.
 */
export async function getRiskInsight(user: SessionUser) {
  const analytics = await getAnalytics(user);

  const facts = {
    complaintsTotal: analytics.totals.complaints,
    resolved: analytics.totals.resolved,
    slaCompliancePercent: analytics.totals.slaCompliance,
    averageResponseMinutes: analytics.totals.avgResponseMinutes,
    livePandals: analytics.totals.livePandals,
    inspectionCoveragePercent: analytics.totals.inspectionCoverage,
    averageInspectionScore: analytics.totals.avgInspectionScore,
    immersionCompletionPercent: analytics.totals.immersionCompletion,
    complaintsByCategory: analytics.byCategory,
    complaintsByWard: analytics.byWard.slice(0, 8),
    riskDistribution: analytics.riskDistribution,
    highestRiskPandals: analytics.topRisk
      .slice(0, 5)
      .map((p: { name?: string; currentRiskScore?: number; currentRiskLevel?: string }) => ({
        name: p.name,
        score: p.currentRiskScore,
        level: p.currentRiskLevel,
      })),
    inspectionOutcomes: analytics.inspectionOutcomes,
    busiestHours: analytics.hourly
      .slice()
      .sort((a: { complaints: number }, b: { complaints: number }) => b.complaints - a.complaints)
      .slice(0, 4),
  };

  const insight = await summariseRisk(facts);
  return { insight, generatedAt: new Date().toISOString() };
}
