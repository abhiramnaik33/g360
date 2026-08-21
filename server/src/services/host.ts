import {
  Application,
  Department,
  DepartmentApproval,
  Feedback,
  Organisation,
  Pandal,
  PoliceStation,
  User,
} from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import { hashPassword } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { nextApplicationCode, nextPandalCode } from "./codes.js";
import { recomputePandalRisk } from "./risk.js";
import {
  APPLICATION_STATUS,
  APPROVAL_STATUS,
  AUDIT_ACTIONS,
  DEPARTMENT_ORDER,
  PANDAL_STATUS,
  ROLES,
  cityByName,
  crowdCategoryFor,
} from "../lib/constants.js";

/**
 * HOST REGISTRATION — the public front door.
 *
 * One form creates the host's login, their organisation, the pandal, its
 * geo-tagged location, and one pending clearance per department. They leave
 * with an Application ID and can sign straight in to track it.
 */

export type HostRegistrationInput = {
  organisationName: string;
  presidentName: string;
  presidentPhone: string;
  email: string;
  password: string;
  organisationType: string;
  registrationNumber?: string | null;
  establishedYear?: number | null;
  secretaryName?: string | null;
  secretaryPhone?: string | null;
  organisationAddress: string;

  pandalName: string;
  city: string;
  ward: string;
  address: string;
  landmark?: string | null;
  latitude: number;
  longitude: number;
  roadType: string;
  accessWidthM?: number | null;
  nearSensitiveLocation: boolean;

  festivalStartDate: string;
  festivalEndDate: string;
  expectedDailyFootfall: number;
  peakHoursStart: string;
  peakHoursEnd: string;
  soundSystemUsed: boolean;
  soundStartTime?: string | null;
  soundEndTime?: string | null;
  volunteerCount: number;
  idolHeightFt?: number | null;
  pandalSizeSqm?: number | null;

  fireExtinguishers: number;
  fireNocNumber?: string | null;
  emergencyExits: number;
  electricalLoadKw?: number | null;
  electricalContractor?: string | null;
  cctvCameras: number;
  firstAidAvailable: boolean;
  drinkingWaterAvailable: boolean;
  toiletsAvailable: boolean;
};

export async function registerHost(input: HostRegistrationInput) {
  const email = input.email.trim().toLowerCase();

  if (await User.exists({ email })) {
    throw new HttpError(
      "An account already exists for this email. Sign in and use “New Application” in your portal instead.",
      409,
    );
  }

  const city = cityByName(input.city);
  const stations = await PoliceStation.find().lean();
  if (!stations.length) throw new HttpError("No police station is configured", 500);

  // Routed to the nearest station; an officer can reassign during review.
  const station = stations
    .map((s) => ({
      s,
      d: (s.latitude - input.latitude) ** 2 + (s.longitude - input.longitude) ** 2,
    }))
    .sort((a, b) => a.d - b.d)[0].s;

  const now = new Date();
  const year = now.getFullYear();

  const owner = await User.create({
    email,
    name: input.presidentName,
    phone: input.presidentPhone,
    passwordHash: await hashPassword(input.password),
    role: ROLES.ORGANISER,
  });

  const organisation = await Organisation.create({
    name: input.organisationName,
    type: input.organisationType,
    registrationNumber: input.registrationNumber ?? undefined,
    establishedYear: input.establishedYear ?? undefined,
    address: input.organisationAddress,
    city: city.name,
    ward: input.ward,
    presidentName: input.presidentName,
    presidentPhone: input.presidentPhone,
    secretaryName: input.secretaryName ?? undefined,
    secretaryPhone: input.secretaryPhone ?? undefined,
    email,
    owner: owner._id,
  });

  const pandal = await Pandal.create({
    pandalCode: await nextPandalCode(year),
    name: input.pandalName,
    organisation: organisation._id,
    status: PANDAL_STATUS.PENDING,
    year,
    policeStation: station._id,
    festivalStartDate: new Date(input.festivalStartDate),
    festivalEndDate: new Date(input.festivalEndDate),
    expectedDailyFootfall: input.expectedDailyFootfall,
    crowdCategory: crowdCategoryFor(input.expectedDailyFootfall),
    peakHoursStart: input.peakHoursStart,
    peakHoursEnd: input.peakHoursEnd,
    soundSystemUsed: input.soundSystemUsed,
    soundStartTime: input.soundSystemUsed ? input.soundStartTime : undefined,
    soundEndTime: input.soundSystemUsed ? input.soundEndTime : undefined,
    volunteerCount: input.volunteerCount,
    pandalSizeSqm: input.pandalSizeSqm ?? undefined,
    idolHeightFt: input.idolHeightFt ?? undefined,
    fireExtinguishers: input.fireExtinguishers,
    fireNocNumber: input.fireNocNumber ?? undefined,
    electricalLoadKw: input.electricalLoadKw ?? undefined,
    electricalContractor: input.electricalContractor ?? undefined,
    emergencyExits: input.emergencyExits,
    cctvCameras: input.cctvCameras,
    firstAidAvailable: input.firstAidAvailable,
    drinkingWaterAvailable: input.drinkingWaterAvailable,
    toiletsAvailable: input.toiletsAvailable,
    location: {
      latitude: input.latitude,
      longitude: input.longitude,
      address: input.address,
      landmark: input.landmark ?? undefined,
      city: city.name,
      ward: input.ward,
      zone: station.zone,
      policeStationName: station.name,
      roadType: input.roadType,
      accessWidthM: input.accessWidthM ?? undefined,
      nearSensitiveLocation: input.nearSensitiveLocation,
    },
  });

  const application = await Application.create({
    applicationCode: await nextApplicationCode(year),
    pandal: pandal._id,
    organisation: organisation._id,
    submittedBy: owner._id,
    status: APPLICATION_STATUS.SUBMITTED,
    currentStep: 8,
    formData: { source: "HOST_FORM" },
    submittedAt: now,
  });

  // One pending clearance per department — this is what fills the police queue.
  const departments = await Department.find({ code: { $in: DEPARTMENT_ORDER } }).lean();
  await DepartmentApproval.insertMany(
    departments.map((d) => ({
      application: application._id,
      pandal: pandal._id,
      department: d._id,
      status: APPROVAL_STATUS.PENDING,
      slaDueAt: new Date(now.getTime() + 3 * 86_400_000),
    })),
  );

  await recordAudit({
    action: AUDIT_ACTIONS.HOST_REGISTERED,
    entityType: "Application",
    entityId: String(application._id),
    pandalId: String(pandal._id),
    summary: `${organisation.name} registered as host for ${pandal.name} (${application.applicationCode})`,
    actorName: input.presidentName,
    actorRole: ROLES.ORGANISER,
  });
  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_SUBMITTED,
    entityType: "Application",
    entityId: String(application._id),
    pandalId: String(pandal._id),
    summary: `${application.applicationCode} submitted for police review`,
    actorName: input.presidentName,
    actorRole: ROLES.ORGANISER,
  });

  await notify({
    title: `New host request — ${application.applicationCode}`,
    body: `${organisation.name} wants to host ${pandal.name} at ${input.ward}, ${city.name}.`,
    targetRole: ROLES.POLICE_OFFICER,
    entityType: "Application",
    entityId: String(application._id),
    pandalId: String(pandal._id),
  });

  await recomputePandalRisk(String(pandal._id), "HOST_REGISTERED");

  return {
    applicationId: String(application._id),
    applicationCode: application.applicationCode,
    pandalId: String(pandal._id),
    pandalCode: pandal.pandalCode,
    email,
    stationName: station.name,
  };
}

// ---------------------------------------------------------------------------
// Public directory — what the landing-page city search reads
// ---------------------------------------------------------------------------

export async function listPandalsForVisitors(city?: string, query?: string) {
  const filter: Record<string, unknown> = {
    status: { $in: [PANDAL_STATUS.APPROVED, PANDAL_STATUS.ACTIVE] },
    "location.latitude": { $ne: null },
  };
  if (city && city !== "ALL") filter["location.city"] = city;
  if (query) {
    const rx = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: rx }, { pandalCode: rx }, { "location.ward": rx }];
  }

  const pandals = await Pandal.find(filter)
    .populate("organisation", "name")
    .select(
      "pandalCode name expectedDailyFootfall peakHoursStart peakHoursEnd permissionValidTo location organisation",
    )
    .sort({ name: 1 })
    .lean();

  // One grouped query for ratings beats one query per pandal.
  const ratings = await Feedback.aggregate([
    { $match: { pandal: { $in: pandals.map((p) => p._id) } } },
    { $group: { _id: "$pandal", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  const ratingMap = new Map(ratings.map((r) => [String(r._id), r]));

  return pandals.map((p) => {
    const r = ratingMap.get(String(p._id));
    return {
      id: String(p._id),
      code: p.pandalCode,
      name: p.name,
      organisation: (p.organisation as { name?: string } | null)?.name ?? "",
      city: p.location?.city,
      ward: p.location?.ward,
      address: p.location?.address,
      landmark: p.location?.landmark,
      latitude: p.location?.latitude,
      longitude: p.location?.longitude,
      visitingHours:
        p.peakHoursStart && p.peakHoursEnd ? `${p.peakHoursStart} – ${p.peakHoursEnd}` : null,
      expectedDailyFootfall: p.expectedDailyFootfall,
      averageRating: r ? Math.round(r.avg * 10) / 10 : null,
      reviewCount: r?.count ?? 0,
    };
  });
}

export async function listCitiesWithPandals() {
  const rows = await Pandal.aggregate([
    { $match: { status: { $in: [PANDAL_STATUS.APPROVED, PANDAL_STATUS.ACTIVE] } } },
    { $group: { _id: "$location.city", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  return rows.filter((r) => r._id).map((r) => ({ city: r._id as string, count: r.count as number }));
}
