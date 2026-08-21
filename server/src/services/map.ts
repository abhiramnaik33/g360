import {
  Complaint,
  EmergencyResource,
  ImmersionPlan,
  Inspection,
  Pandal,
  TrafficIncident,
  TrafficPlan,
} from "../models/index.js";
import { pandalScope } from "../middleware/auth.js";
import type { SessionUser } from "../lib/auth.js";
import { INSPECTION_DUE_DAYS, OPEN_COMPLAINT_STATUSES } from "../lib/constants.js";
import { deriveMarkerState, type MapPayload } from "../lib/map-types.js";
import { pandalClause, scopedPandalIds } from "./scope.js";

export type { MapLayerFeature, MapPayload, MarkerState, PandalMarker } from "../lib/map-types.js";
export { MARKER_COLOURS, MARKER_LABELS } from "../lib/map-types.js";

/**
 * Map payloads. The marker *state* is derived on the server so the map, the
 * pandal list and the risk register can never disagree about what a pandal's
 * situation is.
 */
export async function getMapPayload(user: SessionUser): Promise<MapPayload> {
  const scope = pandalScope(user);
  const scopeIds = await scopedPandalIds(user);
  const inspectionCutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);

  const [pandals, complaints, traffic, resources, incidents, immersion] = await Promise.all([
    Pandal.find({ ...scope, "location.latitude": { $ne: null } })
      .populate("policeStation", "name")
      .lean(),
    Complaint.find({ latitude: { $ne: null }, ...pandalClause(scopeIds) })
      .select("complaintCode latitude longitude category priority status")
      .sort({ reportedAt: -1 })
      .limit(300)
      .lean(),
    TrafficPlan.find({ status: { $in: ["ACTIVE", "PLANNED"] } }).lean(),
    EmergencyResource.find().lean(),
    TrafficIncident.find({ status: { $in: ["OPEN", "RESPONDING"] } }).lean(),
    ImmersionPlan.find({ route: { $ne: null } }).select("immersionCode route").lean(),
  ]);

  const pandalIds = pandals.map((p) => p._id);

  const [openCounts, lastInspections] = await Promise.all([
    Complaint.aggregate<{ _id: unknown; count: number }>([
      { $match: { pandal: { $in: pandalIds }, status: { $in: OPEN_COMPLAINT_STATUSES } } },
      { $group: { _id: "$pandal", count: { $sum: 1 } } },
    ]),
    Inspection.aggregate<{ _id: unknown; completedAt: Date }>([
      { $match: { pandal: { $in: pandalIds }, status: "COMPLETED" } },
      { $sort: { completedAt: -1 } },
      { $group: { _id: "$pandal", completedAt: { $first: "$completedAt" } } },
    ]),
  ]);

  const openBy = new Map(openCounts.map((r) => [String(r._id), r.count]));
  const inspectedBy = new Map(lastInspections.map((r) => [String(r._id), r.completedAt]));

  return {
    pandals: pandals
      .filter((p) => p.location?.latitude != null)
      .map((p) => {
        const lastInspection = inspectedBy.get(String(p._id)) ?? null;
        const inspectionDue = !lastInspection || new Date(lastInspection) < inspectionCutoff;
        const openComplaints = openBy.get(String(p._id)) ?? 0;
        const station = p.policeStation as { name?: string } | null;
        return {
          id: String(p._id),
          code: p.pandalCode!,
          name: p.name!,
          lat: p.location!.latitude!,
          lng: p.location!.longitude!,
          status: p.status!,
          riskScore: p.currentRiskScore ?? 0,
          riskLevel: p.currentRiskLevel!,
          ward: p.location?.ward ?? "",
          policeStation: station?.name ?? null,
          openComplaints,
          lastInspectionAt: lastInspection ? new Date(lastInspection).toISOString() : null,
          inspectionDue,
          locationMismatch: !!p.locationMismatch,
          state: deriveMarkerState({
            status: p.status!,
            riskLevel: p.currentRiskLevel!,
            openComplaints,
            inspectionDue,
          }),
        };
      }),
    complaints: complaints.map((c) => ({
      id: String(c._id),
      code: c.complaintCode!,
      lat: c.latitude!,
      lng: c.longitude!,
      category: c.category!,
      priority: c.priority!,
      status: c.status!,
    })),
    traffic: traffic.map((t) => ({
      id: String(t._id),
      type: t.type!,
      name: t.title!,
      lat: t.latitude!,
      lng: t.longitude!,
      detail: t.description ?? undefined,
      severity: t.severity ?? undefined,
      status: t.status ?? undefined,
    })),
    resources: resources.map((r) => ({
      id: String(r._id),
      type: r.type!,
      name: r.name!,
      lat: r.latitude!,
      lng: r.longitude!,
      detail: r.contactPhone ?? undefined,
      status: r.status ?? undefined,
    })),
    incidents: incidents.map((i) => ({
      id: String(i._id),
      type: i.type!,
      name: i.incidentCode!,
      lat: i.latitude!,
      lng: i.longitude!,
      detail: i.description ?? undefined,
      severity: i.severity ?? undefined,
      status: i.status ?? undefined,
    })),
    routes: immersion.flatMap((plan) => {
      const geo = plan.route as { coordinates?: [number, number][] } | null;
      if (!geo?.coordinates?.length) return [];
      return [{ id: String(plan._id), code: plan.immersionCode!, coordinates: geo.coordinates }];
    }),
  };
}
