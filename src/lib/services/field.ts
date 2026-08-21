import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import {
  INSPECTION_DUE_DAYS,
  OPEN_COMPLAINT_STATUSES,
} from "@/lib/constants/domain";
import { distanceMeters } from "@/lib/utils";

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
  const inspectionCutoff = new Date(
    Date.now() - INSPECTION_DUE_DAYS * 86_400_000,
  );

  const stationFilter = user.policeStationId
    ? { policeStationId: user.policeStationId }
    : {};

  const [station, pandals, assignments, myInspections] = await Promise.all([
    user.policeStationId
      ? prisma.policeStation.findUnique({ where: { id: user.policeStationId } })
      : null,
    prisma.pandal.findMany({
      where: {
        ...stationFilter,
        status: { in: ["APPROVED", "ACTIVE"] },
        location: { isNot: null },
      },
      include: {
        location: true,
        inspections: {
          where: { status: "COMPLETED" },
          orderBy: { completedAt: "desc" },
          take: 1,
          select: { completedAt: true, overallResult: true },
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
    prisma.complaintAssignment.findMany({
      where: { assignedToUserId: user.id, status: "ACTIVE" },
      include: {
        complaint: {
          include: {
            pandal: {
              select: {
                id: true,
                name: true,
                pandalCode: true,
                location: { select: { latitude: true, longitude: true, address: true } },
              },
            },
          },
        },
      },
      orderBy: { assignedAt: "desc" },
    }),
    prisma.safetyInspection.findMany({
      where: { officerUserId: user.id },
      include: { pandal: { select: { id: true, name: true, pandalCode: true } } },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const origin =
    position ??
    (station ? { lat: station.latitude, lng: station.longitude } : null);

  const nearby = pandals
    .map((pandal) => {
      const lastInspection = pandal.inspections[0];
      const inspectionDue =
        !lastInspection?.completedAt || lastInspection.completedAt < inspectionCutoff;
      return {
        id: pandal.id,
        name: pandal.name,
        code: pandal.pandalCode,
        latitude: pandal.location!.latitude,
        longitude: pandal.location!.longitude,
        address: pandal.location!.address,
        ward: pandal.location!.ward,
        beat: pandal.location!.beat,
        riskScore: pandal.currentRiskScore,
        riskLevel: pandal.currentRiskLevel,
        status: pandal.status,
        openComplaints: pandal._count.complaints,
        lastInspectionAt: lastInspection?.completedAt ?? null,
        lastInspectionResult: lastInspection?.overallResult ?? null,
        inspectionDue,
        locationMismatch: pandal.locationMismatch,
        distanceM: origin
          ? distanceMeters(
              origin.lat,
              origin.lng,
              pandal.location!.latitude,
              pandal.location!.longitude,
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
    assignments,
    myInspections,
    counts: {
      nearby: nearby.length,
      assigned: assignments.length,
      inspectionsDue: nearby.filter((p) => p.inspectionDue).length,
      highRisk: nearby.filter((p) => p.riskLevel === "HIGH").length,
    },
  };
}
