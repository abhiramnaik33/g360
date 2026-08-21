import { Complaint, Inspection, Pandal, PoliceStation } from "../models/index.js";
import type { SessionUser } from "../lib/auth.js";
import { INSPECTION_DUE_DAYS, OPEN_COMPLAINT_STATUSES } from "../lib/constants.js";
import { distanceMeters } from "../lib/utils.js";

/**
 * Data for the beat officer's mobile surface.
 *
 * The officer's station scopes everything; distance is computed on the server
 * from a position the client supplies, falling back to the station's own
 * coordinates so the screen is useful even before location permission is given.
 */
export async function getFieldHome(
  user: SessionUser,
  position?: { lat: number; lng: number },
) {
  const inspectionCutoff = new Date(Date.now() - INSPECTION_DUE_DAYS * 86_400_000);
  const stationFilter = user.policeStationId ? { policeStation: user.policeStationId } : {};

  const [station, pandals, assignedComplaints, myInspections] = await Promise.all([
    user.policeStationId ? PoliceStation.findById(user.policeStationId).lean() : null,
    Pandal.find({
      ...stationFilter,
      status: { $in: ["APPROVED", "ACTIVE"] },
      "location.latitude": { $ne: null },
    }).lean(),
    // The active assignment lives inside the complaint document, so the query
    // matches on the embedded sub-document rather than a join table.
    Complaint.find({
      assignments: { $elemMatch: { assignedTo: user.id, status: "ACTIVE" } },
    })
      .populate("pandal", "name pandalCode location")
      .sort({ reportedAt: -1 })
      .lean(),
    Inspection.find({ officer: user.id })
      .populate("pandal", "name pandalCode")
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  const pandalIds = pandals.map((p) => p._id);
  const [openCounts, lastInspections] = await Promise.all([
    Complaint.aggregate<{ _id: unknown; count: number }>([
      { $match: { pandal: { $in: pandalIds }, status: { $in: OPEN_COMPLAINT_STATUSES } } },
      { $group: { _id: "$pandal", count: { $sum: 1 } } },
    ]),
    Inspection.aggregate<{ _id: unknown; completedAt: Date; overallResult: string }>([
      { $match: { pandal: { $in: pandalIds }, status: "COMPLETED" } },
      { $sort: { completedAt: -1 } },
      {
        $group: {
          _id: "$pandal",
          completedAt: { $first: "$completedAt" },
          overallResult: { $first: "$overallResult" },
        },
      },
    ]),
  ]);

  const openBy = new Map(openCounts.map((r) => [String(r._id), r.count]));
  const inspectedBy = new Map(lastInspections.map((r) => [String(r._id), r]));

  const origin =
    position ?? (station ? { lat: station.latitude!, lng: station.longitude! } : null);

  const nearby = pandals
    .map((pandal) => {
      const last = inspectedBy.get(String(pandal._id));
      const inspectionDue = !last?.completedAt || new Date(last.completedAt) < inspectionCutoff;
      return {
        id: String(pandal._id),
        name: pandal.name!,
        code: pandal.pandalCode!,
        latitude: pandal.location!.latitude!,
        longitude: pandal.location!.longitude!,
        address: pandal.location!.address ?? "",
        ward: pandal.location?.ward ?? "",
        beat: pandal.location?.beat ?? null,
        riskScore: pandal.currentRiskScore ?? 0,
        riskLevel: pandal.currentRiskLevel!,
        status: pandal.status!,
        openComplaints: openBy.get(String(pandal._id)) ?? 0,
        lastInspectionAt: last?.completedAt ?? null,
        lastInspectionResult: last?.overallResult ?? null,
        inspectionDue,
        locationMismatch: !!pandal.locationMismatch,
        distanceM: origin
          ? distanceMeters(
              origin.lat,
              origin.lng,
              pandal.location!.latitude!,
              pandal.location!.longitude!,
            )
          : null,
      };
    })
    .sort((a, b) => {
      if (a.distanceM == null || b.distanceM == null) return 0;
      return a.distanceM - b.distanceM;
    });

  return {
    station,
    nearby,
    assignments: assignedComplaints,
    myInspections,
    counts: {
      nearby: nearby.length,
      assigned: assignedComplaints.length,
      inspectionsDue: nearby.filter((p) => p.inspectionDue).length,
      highRisk: nearby.filter((p) => p.riskLevel === "HIGH").length,
    },
  };
}
