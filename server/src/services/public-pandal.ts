import { EmergencyResource, Pandal, QRIdentity } from "../models/index.js";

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
  nearestHelp: Array<{
    name: string;
    type: string;
    phone: string | null;
    lat: number;
    lng: number;
  }>;
};

const PUBLIC_RESOURCE_TYPES = [
  "POLICE_STATION",
  "POLICE_PICKET",
  "FIRE_STATION",
  "HOSPITAL",
  "AMBULANCE",
  "MEDICAL_CAMP",
];

export async function getPublicPandal(
  pandalCode: string,
  qrToken?: string,
): Promise<PublicPandal | null> {
  const pandal = await Pandal.findOne({ pandalCode })
    .select(
      "pandalCode name status permissionValidFrom permissionValidTo soundSystemUsed soundStartTime soundEndTime emergencyExits firstAidAvailable location",
    )
    .populate("policeStation", "name contactPhone")
    .lean();

  if (!pandal) return null;

  const qrIdentity = await QRIdentity.findOne({ pandal: pandal._id })
    .select("token status")
    .lean();

  const now = new Date();

  let verification: PublicVerification = "VALID";
  if (qrIdentity?.status === "REVOKED") verification = "REVOKED";
  else if (pandal.status === "SUSPENDED") verification = "REVOKED";
  else if (
    pandal.status === "EXPIRED" ||
    (pandal.permissionValidTo && new Date(pandal.permissionValidTo) < now)
  )
    verification = "EXPIRED";
  else if (!["ACTIVE", "APPROVED"].includes(pandal.status!)) verification = "NOT_ACTIVE";
  else if (qrToken && qrIdentity && qrToken !== qrIdentity.token)
    // A printed code from an earlier QR version — the permission may be fine,
    // but this particular printed code is no longer the current one.
    verification = "QR_SUPERSEDED";

  // Nearest public help points. Only public-safety resources are exposed.
  const resources = await EmergencyResource.find({ type: { $in: PUBLIC_RESOURCE_TYPES } })
    .select("name type contactPhone latitude longitude")
    .lean();

  const lat = pandal.location?.latitude ?? null;
  const lng = pandal.location?.longitude ?? null;
  const station = pandal.policeStation as { name?: string; contactPhone?: string } | null;

  const nearestHelp = resources
    .map((r) => ({
      name: r.name!,
      type: r.type!,
      phone: r.contactPhone ?? null,
      lat: r.latitude!,
      lng: r.longitude!,
      distance:
        lat == null || lng == null
          ? Number.MAX_SAFE_INTEGER
          : (r.latitude! - lat) ** 2 + (r.longitude! - lng) ** 2,
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 4)
    // Drop the sort key — the public payload carries no ranking metadata.
    .map(({ distance, ...rest }) => {
      void distance;
      return rest;
    });

  return {
    id: String(pandal._id),
    pandalCode: pandal.pandalCode!,
    name: pandal.name!,
    verification,
    permissionValidFrom: pandal.permissionValidFrom ?? null,
    permissionValidTo: pandal.permissionValidTo ?? null,
    address: pandal.location?.address ?? null,
    landmark: pandal.location?.landmark ?? null,
    ward: pandal.location?.ward ?? null,
    latitude: lat,
    longitude: lng,
    policeStationName: station?.name ?? null,
    policeStationPhone: station?.contactPhone ?? null,
    soundHours:
      pandal.soundSystemUsed && pandal.soundStartTime
        ? `${pandal.soundStartTime} – ${pandal.soundEndTime}`
        : null,
    emergencyExits: pandal.emergencyExits ?? 0,
    firstAidAvailable: !!pandal.firstAidAvailable,
    nearestHelp,
  };
}
