import { prisma } from "@/lib/db";

/**
 * PUBLIC PANDAL VIEW — what a citizen sees after scanning the QR.
 *
 * This function is the security boundary for the public surface: it selects
 * only fields safe to show anyone standing in the street. Organiser contact
 * details, officer names, internal remarks, risk scores and complaint history
 * are deliberately excluded.
 */

export type PublicVerification =
  | "VALID"
  | "EXPIRED"
  | "REVOKED"
  | "NOT_ACTIVE"
  | "UNKNOWN_CODE"
  | "QR_SUPERSEDED";

export type PublicPandal = {
  id: string;
  pandalCode: string;
  name: string;
  verification: PublicVerification;
  permissionValidFrom: Date | null;
  permissionValidTo: Date | null;
  address: string | null;
  landmark: string | null;
  ward: string | null;
  latitude: number | null;
  longitude: number | null;
  policeStationName: string | null;
  policeStationPhone: string | null;
  soundHours: string | null;
  emergencyExits: number;
  firstAidAvailable: boolean;
  nearestHelp: Array<{ name: string; type: string; phone: string | null; lat: number; lng: number }>;
};

export async function getPublicPandal(
  pandalCode: string,
  qrToken?: string,
): Promise<PublicPandal | null> {
  const pandal = await prisma.pandal.findUnique({
    where: { pandalCode },
    select: {
      id: true,
      pandalCode: true,
      name: true,
      status: true,
      permissionValidFrom: true,
      permissionValidTo: true,
      soundSystemUsed: true,
      soundStartTime: true,
      soundEndTime: true,
      emergencyExits: true,
      firstAidAvailable: true,
      location: {
        select: {
          address: true,
          landmark: true,
          ward: true,
          latitude: true,
          longitude: true,
        },
      },
      policeStation: { select: { name: true, contactPhone: true } },
      qrIdentity: { select: { token: true, status: true } },
    },
  });

  if (!pandal) return null;

  const now = new Date();

  let verification: PublicVerification = "VALID";
  if (pandal.qrIdentity?.status === "REVOKED") verification = "REVOKED";
  else if (pandal.status === "SUSPENDED") verification = "REVOKED";
  else if (
    pandal.status === "EXPIRED" ||
    (pandal.permissionValidTo && pandal.permissionValidTo < now)
  )
    verification = "EXPIRED";
  else if (!["ACTIVE", "APPROVED"].includes(pandal.status))
    verification = "NOT_ACTIVE";
  else if (qrToken && pandal.qrIdentity && qrToken !== pandal.qrIdentity.token)
    // A printed code from an earlier QR version — the permission may be fine,
    // but this particular printed code is no longer the current one.
    verification = "QR_SUPERSEDED";

  // Nearest public help points. Only public-safety resources are exposed.
  const resources = await prisma.emergencyResource.findMany({
    where: {
      type: {
        in: ["POLICE_STATION", "POLICE_PICKET", "FIRE_STATION", "HOSPITAL", "AMBULANCE", "MEDICAL_CAMP"],
      },
    },
    select: {
      name: true,
      type: true,
      contactPhone: true,
      latitude: true,
      longitude: true,
    },
  });

  const lat = pandal.location?.latitude ?? null;
  const lng = pandal.location?.longitude ?? null;

  const nearestHelp = resources
    .map((r) => ({
      name: r.name,
      type: r.type,
      phone: r.contactPhone,
      lat: r.latitude,
      lng: r.longitude,
      distance:
        lat == null || lng == null
          ? Number.MAX_SAFE_INTEGER
          : (r.latitude - lat) ** 2 + (r.longitude - lng) ** 2,
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 4)
    // Drop the sort key — the public payload carries no ranking metadata.
    .map(({ distance, ...rest }) => {
      void distance;
      return rest;
    });

  return {
    id: pandal.id,
    pandalCode: pandal.pandalCode,
    name: pandal.name,
    verification,
    permissionValidFrom: pandal.permissionValidFrom,
    permissionValidTo: pandal.permissionValidTo,
    address: pandal.location?.address ?? null,
    landmark: pandal.location?.landmark ?? null,
    ward: pandal.location?.ward ?? null,
    latitude: lat,
    longitude: lng,
    policeStationName: pandal.policeStation?.name ?? null,
    policeStationPhone: pandal.policeStation?.contactPhone ?? null,
    soundHours:
      pandal.soundSystemUsed && pandal.soundStartTime
        ? `${pandal.soundStartTime} – ${pandal.soundEndTime}`
        : null,
    emergencyExits: pandal.emergencyExits,
    firstAidAvailable: pandal.firstAidAvailable,
    nearestHelp,
  };
}
