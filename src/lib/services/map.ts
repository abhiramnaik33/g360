import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { pandalScopeFilter } from "@/lib/auth/rbac";
import {
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
} from "@/lib/constants/domain";
import { deriveMarkerState, type MapPayload } from "@/lib/map-types";

export type {
  MapLayerFeature,
  MapPayload,
  MarkerState,
  PandalMarker,
} from "@/lib/map-types";
export { MARKER_COLOURS, MARKER_LABELS } from "@/lib/map-types";

/**
 * Map payloads. The marker *state* is derived on the server so the map, the
 * pandal list and the risk register can never disagree about what a pandal's
 * situation is.
 */

export async function getMapPayload(user: SessionUser): Promise<MapPayload> {
  const scope = pandalScopeFilter(user);
  const inspectionCutoff = new Date(
    Date.now() - INSPECTION_DUE_DAYS * 86_400_000,
  );

  const [pandals, complaints, traffic, resources, incidents, immersion] =
    await Promise.all([
      prisma.pandal.findMany({
        where: { ...scope, location: { isNot: null } },
        include: {
          location: true,
          policeStation: { select: { name: true } },
          inspections: {
            where: { status: "COMPLETED" },
            orderBy: { completedAt: "desc" },
            take: 1,
            select: { completedAt: true },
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
      prisma.complaint.findMany({
        where: {
          latitude: { not: null },
          ...(Object.keys(scope).length ? { pandal: scope } : {}),
        },
        select: {
          id: true,
          complaintCode: true,
          latitude: true,
          longitude: true,
          category: true,
          priority: true,
          status: true,
        },
        orderBy: { reportedAt: "desc" },
        take: 300,
      }),
      prisma.trafficPlan.findMany({
        where: { status: { in: ["ACTIVE", "PLANNED"] } },
      }),
      prisma.emergencyResource.findMany(),
      prisma.trafficIncident.findMany({
        where: { status: { in: ["OPEN", "RESPONDING"] } },
      }),
      prisma.immersionPlan.findMany({
        where: { routeJson: { not: null } },
        select: { id: true, immersionCode: true, routeJson: true },
      }),
    ]);

  return {
    pandals: pandals
      .filter((p) => p.location)
      .map((p) => {
        const lastInspection = p.inspections[0]?.completedAt ?? null;
        const inspectionDue =
          !lastInspection || lastInspection < inspectionCutoff;
        const openComplaints = p._count.complaints;
        return {
          id: p.id,
          code: p.pandalCode,
          name: p.name,
          lat: p.location!.latitude,
          lng: p.location!.longitude,
          status: p.status,
          riskScore: p.currentRiskScore,
          riskLevel: p.currentRiskLevel,
          ward: p.location!.ward,
          policeStation: p.policeStation?.name ?? null,
          openComplaints,
          lastInspectionAt: lastInspection?.toISOString() ?? null,
          inspectionDue,
          locationMismatch: p.locationMismatch,
          state: deriveMarkerState({
            status: p.status,
            riskLevel: p.currentRiskLevel,
            openComplaints,
            inspectionDue,
          }),
        };
      }),
    complaints: complaints.map((c) => ({
      id: c.id,
      code: c.complaintCode,
      lat: c.latitude!,
      lng: c.longitude!,
      category: c.category,
      priority: c.priority,
      status: c.status,
    })),
    traffic: traffic.map((t) => ({
      id: t.id,
      type: t.type,
      name: t.title,
      lat: t.latitude,
      lng: t.longitude,
      detail: t.description ?? undefined,
      severity: t.severity,
      status: t.status,
    })),
    resources: resources.map((r) => ({
      id: r.id,
      type: r.type,
      name: r.name,
      lat: r.latitude,
      lng: r.longitude,
      detail: r.contactPhone ?? undefined,
      status: r.status,
    })),
    incidents: incidents.map((i) => ({
      id: i.id,
      type: i.type,
      name: i.incidentCode,
      lat: i.latitude,
      lng: i.longitude,
      detail: i.description,
      severity: i.severity,
      status: i.status,
    })),
    routes: immersion.flatMap((plan) => {
      try {
        const geo = JSON.parse(plan.routeJson!) as {
          coordinates: [number, number][];
        };
        return [
          {
            id: plan.id,
            code: plan.immersionCode,
            coordinates: geo.coordinates,
          },
        ];
      } catch {
        return [];
      }
    }),
  };
}
