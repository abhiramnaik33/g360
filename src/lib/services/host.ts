import { prisma } from "@/lib/db";
import { HttpError } from "@/lib/api";
import { hashPassword } from "@/lib/auth/password";
import { recordAudit } from "@/lib/services/audit";
import { notify } from "@/lib/services/notifications";
import { nextApplicationCode, nextPandalCode } from "@/lib/services/codes";
import { recomputePandalRisk } from "@/lib/services/risk";
import {
  APPLICATION_STATUS,
  APPROVAL_STATUS,
  AUDIT_ACTIONS,
  DEPARTMENT_ORDER,
  PANDAL_STATUS,
  ROLES,
  cityByName,
} from "@/lib/constants/domain";

/**
 * HOST REGISTRATION — the public front door.
 *
 * A person who wants to put up a pandal fills one form. This creates, in a
 * single transaction-shaped flow: their login, their organisation, the pandal
 * record, its geo-tagged location, and one pending clearance row per
 * department. They leave with an Application ID and can sign straight in to
 * track it.
 *
 * The organiser wizard in the portal remains for an existing host registering
 * an *additional* pandal — that path already has an account and an
 * organisation, so it starts further along.
 */

export type HostRegistrationInput = {
  // Step 1 — who is hosting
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

  // Step 2 — the pandal and where it will stand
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

  // Step 3 — the celebration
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

  // Step 4 — safety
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

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new HttpError(
      "An account already exists for this email. Sign in and use “New Application” in your portal instead.",
      409,
    );
  }

  // The pandal falls under whichever station is nearest in the chosen city;
  // an officer can reassign it during review.
  const city = cityByName(input.city);
  const stations = await prisma.policeStation.findMany();
  if (!stations.length) {
    throw new HttpError("No police station is configured", 500);
  }
  const station =
    stations
      .map((s) => ({
        s,
        d: (s.latitude - input.latitude) ** 2 + (s.longitude - input.longitude) ** 2,
      }))
      .sort((a, b) => a.d - b.d)[0]?.s ?? stations[0];

  const now = new Date();
  const year = now.getFullYear();

  const owner = await prisma.user.create({
    data: {
      email,
      name: input.presidentName,
      phone: input.presidentPhone,
      passwordHash: await hashPassword(input.password),
      role: ROLES.ORGANISER,
    },
  });

  const organisation = await prisma.organisation.create({
    data: {
      name: input.organisationName,
      type: input.organisationType,
      registrationNumber: input.registrationNumber ?? null,
      establishedYear: input.establishedYear ?? null,
      address: input.organisationAddress,
      ward: input.ward,
      presidentName: input.presidentName,
      presidentPhone: input.presidentPhone,
      secretaryName: input.secretaryName ?? null,
      secretaryPhone: input.secretaryPhone ?? null,
      email,
      ownerUserId: owner.id,
    },
  });

  const pandal = await prisma.pandal.create({
    data: {
      pandalCode: await nextPandalCode(prisma, year),
      name: input.pandalName,
      organisationId: organisation.id,
      status: PANDAL_STATUS.PENDING,
      year,
      policeStationId: station.id,
      festivalStartDate: new Date(input.festivalStartDate),
      festivalEndDate: new Date(input.festivalEndDate),
      expectedDailyFootfall: input.expectedDailyFootfall,
      peakHoursStart: input.peakHoursStart,
      peakHoursEnd: input.peakHoursEnd,
      soundSystemUsed: input.soundSystemUsed,
      soundStartTime: input.soundSystemUsed ? (input.soundStartTime ?? null) : null,
      soundEndTime: input.soundSystemUsed ? (input.soundEndTime ?? null) : null,
      volunteerCount: input.volunteerCount,
      pandalSizeSqm: input.pandalSizeSqm ?? null,
      idolHeightFt: input.idolHeightFt ?? null,
      fireExtinguishers: input.fireExtinguishers,
      fireNocNumber: input.fireNocNumber ?? null,
      electricalLoadKw: input.electricalLoadKw ?? null,
      electricalContractor: input.electricalContractor ?? null,
      emergencyExits: input.emergencyExits,
      cctvCameras: input.cctvCameras,
      firstAidAvailable: input.firstAidAvailable,
      drinkingWaterAvailable: input.drinkingWaterAvailable,
      toiletsAvailable: input.toiletsAvailable,
    },
  });

  await prisma.pandalLocation.create({
    data: {
      pandalId: pandal.id,
      latitude: input.latitude,
      longitude: input.longitude,
      address: input.address,
      landmark: input.landmark ?? null,
      city: city.name,
      ward: input.ward,
      zone: station.zone,
      policeStationName: station.name,
      roadType: input.roadType,
      accessWidthM: input.accessWidthM ?? null,
      nearSensitiveLocation: input.nearSensitiveLocation,
    },
  });

  const application = await prisma.application.create({
    data: {
      applicationCode: await nextApplicationCode(prisma, year),
      pandalId: pandal.id,
      organisationId: organisation.id,
      submittedByUserId: owner.id,
      status: APPLICATION_STATUS.SUBMITTED,
      currentStep: 8,
      formData: JSON.stringify({ source: "HOST_FORM" }),
      submittedAt: now,
    },
  });

  // One pending clearance per department — this is what fills the police queue.
  const departments = await prisma.department.findMany({
    where: { code: { in: [...DEPARTMENT_ORDER] } },
  });
  await prisma.departmentApproval.createMany({
    data: departments.map((department) => ({
      applicationId: application.id,
      pandalId: pandal.id,
      departmentId: department.id,
      status: APPROVAL_STATUS.PENDING,
      slaDueAt: new Date(now.getTime() + 3 * 86_400_000),
    })),
  });

  await recordAudit({
    action: AUDIT_ACTIONS.HOST_REGISTERED,
    entityType: "Application",
    entityId: application.id,
    pandalId: pandal.id,
    summary: `${organisation.name} registered as host for ${pandal.name} (${application.applicationCode})`,
    actorName: input.presidentName,
    actorRole: ROLES.ORGANISER,
  });
  await recordAudit({
    action: AUDIT_ACTIONS.APPLICATION_SUBMITTED,
    entityType: "Application",
    entityId: application.id,
    pandalId: pandal.id,
    summary: `${application.applicationCode} submitted for police review`,
    actorName: input.presidentName,
    actorRole: ROLES.ORGANISER,
  });

  await notify({
    title: `New host request — ${application.applicationCode}`,
    body: `${organisation.name} wants to host ${pandal.name} at ${input.ward}, ${city.name}.`,
    type: "INFO",
    targetRole: ROLES.POLICE_OFFICER,
    entityType: "Application",
    entityId: application.id,
    pandalId: pandal.id,
  });

  await recomputePandalRisk(pandal.id, "HOST_REGISTERED");

  return {
    applicationId: application.id,
    applicationCode: application.applicationCode,
    pandalCode: pandal.pandalCode,
    pandalId: pandal.id,
    email,
    stationName: station.name,
  };
}

// ---------------------------------------------------------------------------
// Public directory — what the landing-page city search reads
// ---------------------------------------------------------------------------

/** Pandals a visitor can go and see, for a chosen city. */
export async function listPandalsForVisitors(city?: string, query?: string) {
  const pandals = await prisma.pandal.findMany({
    where: {
      status: { in: ["APPROVED", "ACTIVE"] },
      location: {
        isNot: null,
        ...(city && city !== "ALL" ? { is: { city } } : {}),
      },
      ...(query
        ? {
            OR: [
              { name: { contains: query } },
              { pandalCode: { contains: query } },
              { organisation: { name: { contains: query } } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      pandalCode: true,
      name: true,
      expectedDailyFootfall: true,
      peakHoursStart: true,
      peakHoursEnd: true,
      permissionValidTo: true,
      organisation: { select: { name: true } },
      location: {
        select: {
          city: true,
          ward: true,
          address: true,
          landmark: true,
          latitude: true,
          longitude: true,
        },
      },
      feedback: { select: { rating: true } },
    },
    orderBy: { name: "asc" },
  });

  return pandals.map((pandal) => {
    const ratings = pandal.feedback.map((f) => f.rating);
    const average = ratings.length
      ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
      : null;
    return {
      id: pandal.id,
      code: pandal.pandalCode,
      name: pandal.name,
      organisation: pandal.organisation.name,
      city: pandal.location!.city,
      ward: pandal.location!.ward,
      address: pandal.location!.address,
      landmark: pandal.location!.landmark,
      latitude: pandal.location!.latitude,
      longitude: pandal.location!.longitude,
      visitingHours:
        pandal.peakHoursStart && pandal.peakHoursEnd
          ? `${pandal.peakHoursStart} – ${pandal.peakHoursEnd}`
          : null,
      expectedDailyFootfall: pandal.expectedDailyFootfall,
      averageRating: average,
      reviewCount: ratings.length,
    };
  });
}

/** Cities that actually have something to visit, with counts for the selector. */
export async function listCitiesWithPandals() {
  const rows = await prisma.pandalLocation.findMany({
    where: { pandal: { status: { in: ["APPROVED", "ACTIVE"] } } },
    select: { city: true },
  });
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.city, (counts.get(row.city) ?? 0) + 1);
  return [...counts.entries()]
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count);
}
