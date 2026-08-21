/**
 * G-PANDAL 360 — demo dataset (MongoDB).
 *
 * Produces a command centre that is populated and *internally consistent*:
 * every pandal has a real application, real department decisions, a real audit
 * timeline, and a risk score computed by the actual risk engine rather than a
 * hard-coded number. Dates are generated relative to "today" so the console
 * always looks live.
 *
 * Run with `npm run seed` inside server/.
 */

import "dotenv/config";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import mongoose, { type Model } from "mongoose";
import { randomBytes } from "node:crypto";
import {
  Application,
  AuditLog,
  Complaint,
  Department,
  DepartmentApproval,
  EmergencyResource,
  Feedback,
  ImmersionPlan,
  ImmersionSlot,
  Inspection,
  Notification,
  Organisation,
  Pandal,
  PoliceStation,
  QRIdentity,
  RiskScore,
  SlaPolicy,
  TrafficIncident,
  TrafficPlan,
  User,
  connectDb,
} from "./models/index.js";
import { recomputePandalRisk } from "./services/risk.js";
import {
  CHECKLIST,
  COMPLAINT_BANK,
  DEPARTMENTS,
  EMERGENCY_RESOURCES,
  PANDALS,
  POLICE_STATIONS,
  type PandalSeed,
} from "./seed-data.js";

const APP_URL = process.env.PUBLIC_APP_URL ?? "http://localhost:5173";
const DEMO_PASSWORD = "Pandal@360";
const YEAR = new Date().getFullYear();

// ---------------------------------------------------------------------------
// Deterministic randomness — reseeding produces the same demo every time.
// ---------------------------------------------------------------------------

let seedState = 20260819;
function rnd(): number {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function pick<T>(items: readonly T[]): T {
  return items[Math.floor(rnd() * items.length)];
}
function int(min: number, max: number): number {
  return Math.floor(rnd() * (max - min + 1)) + min;
}

// ---------------------------------------------------------------------------
// Time helpers — the festival window straddles today.
// ---------------------------------------------------------------------------

const NOW = new Date();
const DAY = 86_400_000;
const HOUR = 3_600_000;

const days = (n: number) => new Date(NOW.getTime() + n * DAY);
const hours = (n: number) => new Date(NOW.getTime() + n * HOUR);
const mins = (n: number) => new Date(NOW.getTime() + n * 60_000);

const FESTIVAL_START = days(-4);
const FESTIVAL_END = days(6);
const IMMERSION_DAYS = [days(4), days(5), days(6)];

/**
 * Mongoose stamps its own createdAt on insert, which would flatten the whole
 * demo into "just now". Seeding therefore writes the timestamps explicitly with
 * the automatic stamping switched off.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyModel = Model<any>;

async function insert(model: AnyModel, data: Record<string, unknown>) {
  const createdAt = (data.createdAt as Date) ?? NOW;
  const [doc] = await model.create([{ updatedAt: createdAt, ...data, createdAt }], {
    timestamps: false,
  });
  return doc;
}

async function clean() {
  // Mongo has no foreign keys, so order does not matter — everything goes.
  const models: AnyModel[] = [
    Feedback,
    AuditLog,
    Notification,
    Inspection,
    Complaint,
    RiskScore,
    QRIdentity,
    ImmersionPlan,
    ImmersionSlot,
    TrafficIncident,
    TrafficPlan,
    DepartmentApproval,
    Application,
    Pandal,
    Organisation,
    User,
    EmergencyResource,
    PoliceStation,
    Department,
    SlaPolicy,
  ];
  await Promise.all(models.map((model) => model.deleteMany({})));
}

async function main() {
  const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/g360";
  await connectDb(uri);
  console.log(`Connected to ${uri}`);

  console.log("Clearing existing data…");
  await clean();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // --- SLA policy ---------------------------------------------------------
  await SlaPolicy.create([
    { priority: "EMERGENCY", responseMinutes: 5, escalationMinutes: 5, description: "Life-safety incidents — immediate dispatch" },
    { priority: "HIGH", responseMinutes: 15, escalationMinutes: 15, description: "Fire, electrical and public-safety hazards" },
    { priority: "MEDIUM", responseMinutes: 30, escalationMinutes: 30, description: "Traffic and noise nuisance" },
    { priority: "LOW", responseMinutes: 60, escalationMinutes: 60, description: "Sanitation and general grievances" },
  ]);

  // --- Departments & stations --------------------------------------------
  await Department.create(DEPARTMENTS);
  await PoliceStation.create(POLICE_STATIONS);
  await EmergencyResource.create(EMERGENCY_RESOURCES);

  const departments = await Department.find().lean();
  const deptId = (code: string) => String(departments.find((d) => d.code === code)!._id);
  const stations = await PoliceStation.find().lean();
  const stationId = (code: string) => String(stations.find((s) => s.code === code)!._id);

  // --- Officers -----------------------------------------------------------
  const officerSeeds = [
    { email: "control@gpandal.gov.in", name: "Smt. Anupama Shenoy", role: "SUPER_ADMIN", rank: "Superintendent of Police", badge: "KA-SP-001", dept: "POLICE", ps: null, beat: null, phone: "+919480000001" },
    { email: "psi.doddapet@gpandal.gov.in", name: "Sri Prakash Gowda", role: "POLICE_OFFICER", rank: "Police Sub-Inspector", badge: "KA-PSI-114", dept: "POLICE", ps: "PS-DDP", beat: null, phone: "+919480000002" },
    { email: "psi.kote@gpandal.gov.in", name: "Sri Nagaraj Hegde", role: "POLICE_OFFICER", rank: "Police Sub-Inspector", badge: "KA-PSI-127", dept: "POLICE", ps: "PS-KTE", beat: null, phone: "+919480000003" },
    { email: "pi.tunganagar@gpandal.gov.in", name: "Sri Manjunath Patil", role: "POLICE_OFFICER", rank: "Police Inspector", badge: "KA-PI-042", dept: "POLICE", ps: "PS-TNG", beat: null, phone: "+919480000004" },
    { email: "psi.vinobanagar@gpandal.gov.in", name: "Smt. Rekha Kulkarni", role: "POLICE_OFFICER", rank: "Police Sub-Inspector", badge: "KA-PSI-158", dept: "POLICE", ps: "PS-VNB", beat: null, phone: "+919480000005" },
    { email: "beat.ramesh@gpandal.gov.in", name: "HC Ramesh Naik", role: "BEAT_OFFICER", rank: "Head Constable", badge: "KA-HC-2211", dept: "POLICE", ps: "PS-DDP", beat: "GB-01", phone: "+919480000006" },
    { email: "beat.suresh@gpandal.gov.in", name: "PC Suresh Kumar", role: "BEAT_OFFICER", rank: "Police Constable", badge: "KA-PC-3390", dept: "POLICE", ps: "PS-KTE", beat: "KT-02", phone: "+919480000007" },
    { email: "beat.lakshmi@gpandal.gov.in", name: "WPC Lakshmi Devi", role: "BEAT_OFFICER", rank: "Woman Police Constable", badge: "KA-WPC-1180", dept: "POLICE", ps: "PS-TNG", beat: "SR-03", phone: "+919480000008" },
    { email: "beat.vijay@gpandal.gov.in", name: "HC Vijay Kumar", role: "BEAT_OFFICER", rank: "Head Constable", badge: "KA-HC-2456", dept: "POLICE", ps: "PS-VNB", beat: "VN-01", phone: "+919480000009" },
    { email: "traffic.kiran@gpandal.gov.in", name: "Sri Kiran Bhat", role: "TRAFFIC_OFFICER", rank: "Traffic Inspector", badge: "KA-TI-018", dept: "TRAFFIC", ps: null, beat: null, phone: "+919480000010" },
    { email: "traffic.shobha@gpandal.gov.in", name: "Smt. Shobha Rani", role: "TRAFFIC_OFFICER", rank: "Traffic Sub-Inspector", badge: "KA-TSI-064", dept: "TRAFFIC", ps: null, beat: null, phone: "+919480000011" },
    { email: "fire.mahesh@gpandal.gov.in", name: "Sri Mahesh Acharya", role: "DEPARTMENT_OFFICER", rank: "Station Fire Officer", badge: "KA-FIRE-207", dept: "FIRE", ps: null, beat: null, phone: "+919480000012" },
    { email: "electrical.ravi@gpandal.gov.in", name: "Sri Ravi Shankar", role: "DEPARTMENT_OFFICER", rank: "Assistant Executive Engineer", badge: "MESCOM-AEE-31", dept: "ELECTRICAL", ps: null, beat: null, phone: "+919480000013" },
    { email: "municipal.geetha@gpandal.gov.in", name: "Smt. Geetha Murthy", role: "DEPARTMENT_OFFICER", rank: "Health Inspector", badge: "SMC-HI-77", dept: "MUNICIPALITY", ps: null, beat: null, phone: "+919480000014" },
  ];

  for (const o of officerSeeds) {
    await User.create({
      email: o.email,
      name: o.name,
      phone: o.phone,
      passwordHash,
      role: o.role,
      rank: o.rank,
      badgeNumber: o.badge,
      department: deptId(o.dept),
      policeStation: o.ps ? stationId(o.ps) : undefined,
      beat: o.beat ?? undefined,
    });
  }

  type SeededUser = {
    id: string;
    email: string;
    name: string;
    role: string;
    beat: string | null;
    policeStationId: string | null;
  };

  const loadUsers = async (): Promise<SeededUser[]> =>
    (await User.find().lean()).map((u) => ({
      id: String(u._id),
      email: u.email!,
      name: u.name!,
      role: u.role!,
      beat: u.beat ?? null,
      policeStationId: u.policeStation ? String(u.policeStation) : null,
    }));

  const users = await loadUsers();
  const userByEmail = (email: string) => users.find((u) => u.email === email)!;
  const beatOfficers = users.filter((u) => u.role === "BEAT_OFFICER");
  const policeOfficers = users.filter((u) => u.role === "POLICE_OFFICER");
  const trafficOfficer = userByEmail("traffic.kiran@gpandal.gov.in");
  const fireOfficer = userByEmail("fire.mahesh@gpandal.gov.in");
  const electricalOfficer = userByEmail("electrical.ravi@gpandal.gov.in");
  const municipalOfficer = userByEmail("municipal.geetha@gpandal.gov.in");

  const officerForStation = (psCode: string) =>
    policeOfficers.find((p) => p.policeStationId === stationId(psCode)) ?? policeOfficers[0];
  const beatForStation = (psCode: string) =>
    beatOfficers.find((b) => b.policeStationId === stationId(psCode)) ?? beatOfficers[0];

  const approverFor = (deptCode: string, psCode: string) => {
    switch (deptCode) {
      case "POLICE": return officerForStation(psCode);
      case "TRAFFIC": return trafficOfficer;
      case "FIRE": return fireOfficer;
      case "ELECTRICAL": return electricalOfficer;
      default: return municipalOfficer;
    }
  };

  // --- Organisers & organisations ----------------------------------------
  // Organiser accounts are derived from the pandal list so every organisation
  // has a real owner who can sign in and see their own pandal.
  const orgNames = [...new Set(PANDALS.map((p) => p.org))];
  const organisationIdByName = new Map<string, string>();
  const organisationOwner = new Map<string, { id: string; name: string }>();

  const ORGANISER_EMAILS: Record<string, string> = {
    "Gandhi Bazaar Ganesh Utsav Samithi": "organiser.gandhibazaar@gmail.com",
  };

  function organiserEmail(orgName: string, index: number): string {
    if (ORGANISER_EMAILS[orgName]) return ORGANISER_EMAILS[orgName];
    const slug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 18);
    return `organiser.${slug}${index}@gmail.com`;
  }

  const PRESIDENT_NAMES = [
    "Sri Basavaraj Patil", "Sri Girish Rao", "Sri Umesh Shetty", "Smt. Sunitha Rao",
    "Sri Harish Gowda", "Sri Chandrashekar M", "Sri Naveen Kumar", "Sri Praveen Achar",
    "Smt. Vidya Hegde", "Sri Santhosh Kumar", "Sri Mohan Das", "Sri Ganesh Prasad",
    "Sri Anil Kumar", "Sri Raghavendra Bhat", "Sri Shivakumar N", "Sri Vinayak Joshi",
    "Sri Dinesh Shetty", "Sri Prashanth Rai", "Sri Kumar Swamy", "Sri Arun Kamath",
  ];

  for (const [index, orgName] of orgNames.entries()) {
    const source = PANDALS.find((p) => p.org === orgName)!;
    const ownerName = PRESIDENT_NAMES[index % PRESIDENT_NAMES.length];
    const ownerPhone = `+9198450${String(10000 + index).slice(-5)}`;
    const ownerEmail = organiserEmail(orgName, index + 1);

    const owner = await User.create({
      email: ownerEmail,
      name: ownerName,
      phone: ownerPhone,
      passwordHash,
      role: "ORGANISER",
    });

    const organisation = await Organisation.create({
      name: orgName,
      registrationNumber: `SHM/REG/${YEAR - int(1, 20)}/${1000 + index}`,
      type: source.orgType,
      establishedYear: YEAR - int(3, 45),
      address: `${source.address}, Shivamogga`,
      ward: source.ward,
      presidentName: ownerName,
      presidentPhone: ownerPhone,
      secretaryName: PRESIDENT_NAMES[(index + 7) % PRESIDENT_NAMES.length],
      secretaryPhone: `+9198460${String(20000 + index).slice(-5)}`,
      email: ownerEmail,
      owner: owner._id,
    });

    organisationIdByName.set(orgName, String(organisation._id));
    organisationOwner.set(orgName, { id: String(owner._id), name: ownerName });
  }

  console.log(`Created ${orgNames.length} organisers and organisations`);

  // --- Traffic layers -----------------------------------------------------
  const trafficPlans = [
    { title: "Gandhi Bazaar Main Road — Peak Hour Hotspot", type: "HOTSPOT", severity: "HIGH", ward: "Gandhi Bazaar", latitude: 13.9314, longitude: 75.5676, description: "Severe congestion 18:00–22:00 due to pandal footfall and on-street parking.", status: "ACTIVE" },
    { title: "Kote Circle — Junction Hotspot", type: "HOTSPOT", severity: "HIGH", ward: "Durgigudi", latitude: 13.9258, longitude: 75.5649, description: "Four-arm junction saturated during evening aarti.", status: "ACTIVE" },
    { title: "Sagar Road / BH Road — Hotspot", type: "HOTSPOT", severity: "MEDIUM", ward: "Sagar Road", latitude: 13.9446, longitude: 75.5659, description: "Bus stand traffic mixes with pandal visitors.", status: "ACTIVE" },
    { title: "Balaraj Urs Road — Market Hotspot", type: "HOTSPOT", severity: "MEDIUM", ward: "Balaraj Urs Road", latitude: 13.9359, longitude: 75.5716, description: "Market loading bays occupied by visitor vehicles.", status: "ACTIVE" },
    { title: "Clock Tower → Nehru Road Diversion", type: "DIVERSION", severity: "HIGH", ward: "Gandhi Bazaar", latitude: 13.9308, longitude: 75.5688, description: "All four-wheelers diverted via Nehru Road between 17:00 and 23:00.", status: "ACTIVE" },
    { title: "Durgigudi Diversion — Light Vehicles", type: "DIVERSION", severity: "MEDIUM", ward: "Durgigudi", latitude: 13.9251, longitude: 75.5661, description: "Light vehicles routed through Old Town Road during immersion procession.", status: "PLANNED" },
    { title: "Gandhi Bazaar Main Road — One Way", type: "ONE_WAY", severity: "MEDIUM", ward: "Gandhi Bazaar", latitude: 13.932, longitude: 75.5665, description: "One-way north-bound during festival evenings.", status: "ACTIVE" },
    { title: "Kote Road — Road Block", type: "ROAD_BLOCK", severity: "HIGH", ward: "Durgigudi", latitude: 13.9243, longitude: 75.5657, description: "Full closure for pandal frontage; emergency vehicles only.", status: "ACTIVE" },
    { title: "Old Town Lane — Road Block", type: "ROAD_BLOCK", severity: "MEDIUM", ward: "Durgigudi", latitude: 13.9227, longitude: 75.5666, description: "Narrow lane closed to all vehicles during pandal hours.", status: "ACTIVE" },
    { title: "No Parking — Gandhi Bazaar Frontage", type: "NO_PARKING", severity: "HIGH", ward: "Gandhi Bazaar", latitude: 13.9316, longitude: 75.5671, description: "Absolute no-parking 300 m either side of the pandal.", status: "ACTIVE" },
    { title: "No Parking — Kote Circle Approach", type: "NO_PARKING", severity: "MEDIUM", ward: "Durgigudi", latitude: 13.9262, longitude: 75.5641, description: "No parking on both approaches to the junction.", status: "ACTIVE" },
    { title: "Visitor Parking — Nehru Maidan", type: "PARKING", severity: "LOW", ward: "Nehru Road", latitude: 13.9276, longitude: 75.5698, description: "200-vehicle overflow parking with shuttle to Gandhi Bazaar.", status: "ACTIVE" },
    { title: "Visitor Parking — Vinoba Nagar Ground", type: "PARKING", severity: "LOW", ward: "Vinoba Nagar", latitude: 13.9179, longitude: 75.5602, description: "90-vehicle parking for south-zone pandals.", status: "ACTIVE" },
    { title: "Emergency Corridor — Hospital Route", type: "EMERGENCY_CORRIDOR", severity: "HIGH", ward: "Durgigudi", latitude: 13.9288, longitude: 75.5664, description: "Reserved corridor to McGann District Hospital, kept clear at all times.", status: "ACTIVE" },
    { title: "Emergency Corridor — Fire Station Route", type: "EMERGENCY_CORRIDOR", severity: "HIGH", ward: "Nehru Road", latitude: 13.9275, longitude: 75.5724, description: "Fire tender approach to Gandhi Bazaar and Nehru Road pandals.", status: "ACTIVE" },
  ];

  for (const plan of trafficPlans) {
    await TrafficPlan.create({
      ...plan,
      activeFrom: FESTIVAL_START,
      activeTo: FESTIVAL_END,
      createdBy: trafficOfficer.id,
    });
  }

  // --- Immersion slots ----------------------------------------------------
  const immersionPoints = [
    { name: "Tunga Immersion Point — Gandhi Bazaar Ghat", lat: 13.9367, lng: 75.5615 },
    { name: "Tunga Immersion Point — Old Bridge Ghat", lat: 13.9421, lng: 75.5583 },
    { name: "Municipal Immersion Tank — Vinoba Nagar", lat: 13.9161, lng: 75.5578 },
  ];
  const slotWindows = [
    { start: "08:00", end: "11:00" },
    { start: "11:00", end: "14:00" },
    { start: "16:00", end: "19:00" },
    { start: "19:00", end: "22:00" },
  ];

  let slotCounter = 1;
  for (const day of IMMERSION_DAYS) {
    for (const point of immersionPoints) {
      for (const window of slotWindows) {
        await ImmersionSlot.create({
          slotCode: `SLOT-${YEAR}-${String(slotCounter++).padStart(3, "0")}`,
          date: day,
          startTime: window.start,
          endTime: window.end,
          immersionPointName: point.name,
          latitude: point.lat,
          longitude: point.lng,
          capacity: 8,
        });
      }
    }
  }
  const slots = await ImmersionSlot.find().sort({ slotCode: 1 }).lean();
  console.log(`Created ${slots.length} immersion slots`);

  // --- Pandals ------------------------------------------------------------
  const createdPandals: { id: string; code: string; seed: PandalSeed }[] = [];

  for (const [index, seed] of PANDALS.entries()) {
    const orgId = organisationIdByName.get(seed.org)!;
    const owner = organisationOwner.get(seed.org)!;
    const psId = stationId(seed.ps);
    const station = POLICE_STATIONS.find((s) => s.code === seed.ps)!;

    const applicationCode = `APP-SHM-${YEAR}-${String(index + 1).padStart(4, "0")}`;
    const pandalCode = `PND-SHM-${YEAR}-${String(index + 1).padStart(4, "0")}`;

    const isDraft = seed.outcome === "DRAFT";
    const isPending = seed.outcome === "PENDING";
    const isRejected = seed.outcome === "REJECTED";
    const isExpired = seed.outcome === "EXPIRED";
    const isSuspended = seed.outcome === "SUSPENDED";
    const isApproved = !isDraft && !isPending && !isRejected;

    const submittedAt = days(-int(14, 22));
    const reviewedAt = new Date(submittedAt.getTime() + int(4, 20) * HOUR);
    const decidedAt = new Date(reviewedAt.getTime() + int(6, 40) * HOUR);

    const pandalStatus = isDraft
      ? "DRAFT"
      : isPending
        ? "PENDING"
        : isRejected
          ? "REJECTED"
          : isExpired
            ? "EXPIRED"
            : isSuspended
              ? "SUSPENDED"
              : seed.outcome === "APPROVED"
                ? "APPROVED"
                : "ACTIVE";

    const pandal = await insert(Pandal, {
      pandalCode,
      name: seed.name,
      organisation: orgId,
      status: pandalStatus,
      year: YEAR,
      policeStation: psId,
      festivalStartDate: FESTIVAL_START,
      festivalEndDate: FESTIVAL_END,
      permissionValidFrom: isApproved ? FESTIVAL_START : undefined,
      permissionValidTo: isApproved ? (isExpired ? days(-1) : FESTIVAL_END) : undefined,
      expectedDailyFootfall: seed.footfall,
      peakHoursStart: seed.footfall > 8000 ? "18:00" : "19:00",
      peakHoursEnd: "22:00",
      soundSystemUsed: seed.sound,
      soundStartTime: seed.sound ? "09:00" : undefined,
      soundEndTime: seed.sound ? "22:00" : undefined,
      volunteerCount: seed.volunteers,
      pandalSizeSqm: seed.sizeSqm,
      idolHeightFt: seed.idolFt,
      fireExtinguishers: seed.extinguishers,
      fireNocNumber: seed.fireNoc ? `FIRE/NOC/${YEAR}/${2000 + index}` : undefined,
      electricalLoadKw: seed.loadKw,
      electricalContractor: seed.contractor
        ? `M/s ${pick(["Sri Sai", "Tunga", "Shakti", "Vinayaka"])} Electricals (Lic. ${1000 + index})`
        : undefined,
      emergencyExits: seed.exits,
      cctvCameras: seed.cctv,
      firstAidAvailable: seed.firstAid,
      drinkingWaterAvailable: seed.footfall > 3000,
      toiletsAvailable: seed.footfall > 5000,
      activatedAt: isApproved ? decidedAt : undefined,
      suspendedAt: isSuspended ? days(-2) : undefined,
      // The location is embedded rather than a side table.
      location: {
        latitude: seed.lat,
        longitude: seed.lng,
        address: `${seed.address}, Shivamogga 577201`,
        landmark: seed.landmark,
        city: seed.city ?? "Shivamogga",
        ward: seed.ward,
        zone: station.zone,
        policeStationName: station.name,
        beat: seed.beat,
        roadType: seed.roadType,
        accessWidthM: seed.accessWidthM,
        nearSensitiveLocation: seed.sensitive,
        sensitiveLocationNote: seed.sensitive
          ? "Adjacent to place of worship — coordinate timings with the local peace committee."
          : undefined,
      },
      createdAt: submittedAt,
    });

    const pandalId = String(pandal._id);

    // Documents are embedded in the application document.
    const docTypes = isDraft
      ? ["IDENTITY_PROOF", "ORG_REGISTRATION"]
      : [
          "IDENTITY_PROOF",
          "ORG_REGISTRATION",
          "SITE_PLAN",
          "LAND_PERMISSION",
          ...(seed.fireNoc ? ["FIRE_NOC"] : []),
          ...(seed.contractor ? ["ELECTRICAL_CERTIFICATE"] : []),
          ...(seed.sound ? ["SOUND_PERMISSION"] : []),
        ];

    const application = await insert(Application, {
      applicationCode,
      pandal: pandalId,
      organisation: orgId,
      submittedBy: owner.id,
      status: isDraft
        ? "DRAFT"
        : isPending
          ? "UNDER_REVIEW"
          : isRejected
            ? "REJECTED"
            : "ACTIVATED",
      currentStep: isDraft ? 4 : 8,
      formData: { seededFrom: "demo-dataset" },
      submittedAt: isDraft ? undefined : submittedAt,
      reviewStartedAt: isDraft ? undefined : reviewedAt,
      decidedAt: isApproved || isRejected ? decidedAt : undefined,
      decisionRemarks: isApproved
        ? "All departmental clearances received. Permission granted subject to conditions."
        : isRejected
          ? "Rejected — site obstructs the emergency corridor."
          : undefined,
      documents: docTypes.map((type) => ({
        type,
        fileName: `${type.toLowerCase()}-${pandalCode}.pdf`,
        filePath: `/uploads/demo/${type.toLowerCase()}.pdf`,
        mimeType: "application/pdf",
        sizeBytes: int(80_000, 900_000),
        uploadedBy: owner.id,
        verified: isApproved,
        verifiedBy: isApproved ? officerForStation(seed.ps).id : undefined,
        verifiedAt: isApproved ? reviewedAt : undefined,
        createdAt: submittedAt,
      })),
      createdAt: submittedAt,
    });

    // Department approvals
    const deptCodes = ["POLICE", "FIRE", "ELECTRICAL", "TRAFFIC", "MUNICIPALITY"];
    for (const [dIndex, code] of deptCodes.entries()) {
      const approver = approverFor(code, seed.ps);
      let status = "PENDING";
      let remarks: string | null = null;
      let conditions: string | null = null;
      let approvalDecidedAt: Date | null = null;

      if (isDraft) {
        status = "PENDING";
      } else if (isPending) {
        // Partially decided so the approvals queue has real work in it.
        if (dIndex === 0) {
          status = "APPROVED";
          remarks = "Site verified. No law-and-order objection.";
          approvalDecidedAt = new Date(reviewedAt.getTime() + 3 * HOUR);
        } else if (dIndex === 1 && !seed.fireNoc) {
          status = "CHANGES_REQUESTED";
          remarks = "Fire NOC not attached and extinguisher count is below requirement.";
          approvalDecidedAt = new Date(reviewedAt.getTime() + 6 * HOUR);
        }
      } else if (isRejected) {
        status = code === "TRAFFIC" ? "REJECTED" : "APPROVED";
        remarks =
          code === "TRAFFIC"
            ? "Proposed site obstructs the designated emergency corridor."
            : "No objection.";
        approvalDecidedAt = decidedAt;
      } else {
        status = "APPROVED";
        approvalDecidedAt = new Date(reviewedAt.getTime() + (dIndex + 1) * 5 * HOUR);
        remarks = {
          POLICE: "Site inspected. Bandobast allotted from the local station.",
          FIRE: seed.fireNoc
            ? "Fire safety arrangements verified against NOC."
            : "Provisional clearance — extinguishers to be augmented before peak days.",
          ELECTRICAL: seed.contractor
            ? "Temporary connection sanctioned; licensed contractor on record."
            : "Clearance issued with the condition that a licensed contractor certifies the wiring.",
          TRAFFIC: "Parking and diversion plan agreed with the local traffic unit.",
          MUNICIPALITY: "Sanitation and waste-clearance schedule agreed.",
        }[code]!;
        conditions = {
          POLICE: "Volunteer list to be submitted daily to the station.",
          FIRE: "Two additional 9 kg ABC extinguishers before peak days.",
          ELECTRICAL: "Load not to exceed the sanctioned value.",
          TRAFFIC: "No parking on the carriageway at any time.",
          MUNICIPALITY: "Waste to be handed to the municipal vehicle twice daily.",
        }[code]!;
      }

      await DepartmentApproval.create({
        pandal: pandalId,
        application: application._id,
        department: deptId(code),
        status,
        officer: status === "PENDING" ? undefined : approver.id,
        remarks: remarks ?? undefined,
        conditions: status === "APPROVED" ? (conditions ?? undefined) : undefined,
        slaDueAt: new Date(submittedAt.getTime() + 3 * DAY),
        decidedAt: approvalDecidedAt ?? undefined,
      });
    }

    // QR identity for anything that reached approval
    if (isApproved) {
      const token = randomBytes(16).toString("hex");
      const path = `/pandal/${encodeURIComponent(pandalCode)}?k=${token}`;
      const qrDataUrl = await QRCode.toDataURL(`${APP_URL}${path}`, {
        errorCorrectionLevel: "M",
        margin: 1,
        width: 512,
        color: { dark: "#0b1220", light: "#ffffff" },
      });
      await QRIdentity.create({
        pandal: pandalId,
        token,
        publicPath: path,
        qrDataUrl,
        status: isSuspended ? "REVOKED" : "ACTIVE",
        revokedAt: isSuspended ? days(-2) : undefined,
        issuedAt: decidedAt,
        scanCount: isExpired ? int(30, 90) : int(40, 480),
        lastScannedAt: hours(-int(1, 30)),
      });
    }

    // Audit timeline
    const timeline: {
      action: string;
      summary: string;
      actorId: string | null;
      actorName: string;
      actorRole: string | null;
      dept?: string;
      at: Date;
    }[] = [
      {
        action: "APPLICATION_CREATED",
        summary: `Application ${applicationCode} created for ${seed.name}`,
        actorId: owner.id,
        actorName: owner.name,
        actorRole: "ORGANISER",
        at: submittedAt,
      },
    ];

    if (!isDraft) {
      timeline.push({
        action: "APPLICATION_SUBMITTED",
        summary: `Application submitted with ${docTypes.length} supporting documents`,
        actorId: owner.id,
        actorName: owner.name,
        actorRole: "ORGANISER",
        at: submittedAt,
      });
      timeline.push({
        action: "APPLICATION_REVIEW_STARTED",
        summary: `Review started at ${station.name}`,
        actorId: officerForStation(seed.ps).id,
        actorName: officerForStation(seed.ps).name,
        actorRole: "POLICE_OFFICER",
        dept: "POLICE",
        at: reviewedAt,
      });
    }

    if (isApproved || isRejected) {
      for (const [dIndex, code] of deptCodes.entries()) {
        const approver = approverFor(code, seed.ps);
        const rejected = isRejected && code === "TRAFFIC";
        timeline.push({
          action: rejected ? "DEPARTMENT_REJECTED" : "DEPARTMENT_APPROVED",
          summary: rejected ? `${code} rejected the application` : `${code} clearance granted`,
          actorId: approver.id,
          actorName: approver.name,
          actorRole: approver.role,
          dept: code,
          at: new Date(reviewedAt.getTime() + (dIndex + 1) * 5 * HOUR),
        });
      }
    }

    if (isApproved) {
      timeline.push({
        action: "APPLICATION_APPROVED",
        summary: "All five departmental clearances received; application approved",
        actorId: officerForStation(seed.ps).id,
        actorName: officerForStation(seed.ps).name,
        actorRole: "POLICE_OFFICER",
        dept: "POLICE",
        at: decidedAt,
      });
      timeline.push({
        action: "PERMISSION_ACTIVATED",
        summary: `Pandal ID ${pandalCode} issued; permission active ${FESTIVAL_START.toDateString()} – ${(isExpired ? days(-1) : FESTIVAL_END).toDateString()}`,
        actorId: null,
        actorName: "SYSTEM",
        actorRole: null,
        at: decidedAt,
      });
      timeline.push({
        action: "QR_GENERATED",
        summary: "Dynamic QR identity generated and issued to the organiser",
        actorId: null,
        actorName: "SYSTEM",
        actorRole: null,
        at: new Date(decidedAt.getTime() + 60_000),
      });
    }

    if (isRejected) {
      timeline.push({
        action: "APPLICATION_REJECTED",
        summary: "Application rejected on traffic objection",
        actorId: trafficOfficer.id,
        actorName: trafficOfficer.name,
        actorRole: "TRAFFIC_OFFICER",
        dept: "TRAFFIC",
        at: decidedAt,
      });
    }

    if (isExpired) {
      timeline.push({
        action: "PERMISSION_EXPIRED",
        summary: "Permission validity ended; pandal marked expired",
        actorId: null,
        actorName: "SYSTEM",
        actorRole: null,
        at: days(-1),
      });
    }

    if (isSuspended) {
      timeline.push({
        action: "PERMISSION_SUSPENDED",
        summary: "Permission suspended after repeated safety violations; QR revoked",
        actorId: officerForStation(seed.ps).id,
        actorName: officerForStation(seed.ps).name,
        actorRole: "POLICE_OFFICER",
        dept: "POLICE",
        at: days(-2),
      });
    }

    for (const entry of timeline) {
      await AuditLog.create({
        action: entry.action,
        entityType: "Pandal",
        entityId: pandalId,
        pandal: pandalId,
        actor: entry.actorId ?? undefined,
        actorName: entry.actorName,
        actorRole: entry.actorRole ?? undefined,
        departmentCode: entry.dept,
        summary: entry.summary,
        createdAt: entry.at,
      });
    }

    createdPandals.push({ id: pandalId, code: pandalCode, seed });
  }

  console.log(`Created ${createdPandals.length} pandals`);

  // --- Location mismatch on one active pandal -----------------------------
  const mismatchTarget = createdPandals.find(
    (p) => p.seed.name === "Ashoka Road Ganesha Balaga",
  )!;
  await Pandal.findByIdAndUpdate(mismatchTarget.id, {
    locationMismatch: true,
    "location.verifiedLatitude": mismatchTarget.seed.lat + 0.0021,
    "location.verifiedLongitude": mismatchTarget.seed.lng + 0.0016,
    "location.verifiedAt": days(-1),
    "location.mismatchDistanceM": 289,
  });
  await AuditLog.create({
    action: "LOCATION_MISMATCH_FLAGGED",
    entityType: "Pandal",
    entityId: mismatchTarget.id,
    pandal: mismatchTarget.id,
    actor: beatForStation(mismatchTarget.seed.ps).id,
    actorName: beatForStation(mismatchTarget.seed.ps).name,
    actorRole: "BEAT_OFFICER",
    departmentCode: "POLICE",
    summary:
      "Physical pandal found 289 m away from the approved location during beat verification",
    createdAt: days(-1),
  });

  // --- Complaints ---------------------------------------------------------
  const liveP = createdPandals.filter((p) =>
    ["ACTIVE", "EXPIRED", "SUSPENDED"].includes(p.seed.outcome),
  );

  const SLA: Record<string, number> = { EMERGENCY: 5, HIGH: 15, MEDIUM: 30, LOW: 60 };
  const CATEGORY_PRIORITY: Record<string, string> = {
    EMERGENCY: "EMERGENCY", MISSING_PERSON: "EMERGENCY", FIRE_SAFETY: "HIGH",
    ELECTRICAL: "HIGH", TRAFFIC: "MEDIUM", NOISE: "MEDIUM", SANITATION: "LOW", OTHER: "LOW",
  };

  // Weighted so the demo has a realistic mix, dominated by noise and traffic.
  const CATEGORY_POOL = [
    "NOISE", "NOISE", "NOISE", "NOISE", "NOISE", "NOISE",
    "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC", "TRAFFIC",
    "FIRE_SAFETY", "FIRE_SAFETY", "FIRE_SAFETY",
    "ELECTRICAL", "ELECTRICAL", "ELECTRICAL",
    "SANITATION", "SANITATION", "SANITATION", "SANITATION",
    "EMERGENCY", "MISSING_PERSON", "OTHER", "OTHER",
  ];

  const CITIZEN_NAMES = [
    "Ravi K", "Shruthi B", "Manjunath S", "Anitha R", "Kiran P",
    "Deepa N", "Sudhir Rao", "Bhavya M", "Chetan V", "Latha H",
  ];

  let complaintCounter = 0;

  for (let i = 0; i < 30; i++) {
    const target = liveP[i % liveP.length];
    const category = CATEGORY_POOL[i % CATEGORY_POOL.length];
    const priority = CATEGORY_PRIORITY[category];
    const slaMinutes = SLA[priority];

    // Spread reports across the last five days, biased towards recent hours.
    const ageMinutes = i < 8 ? int(3, 180) : i < 16 ? int(180, 1440) : int(1440, 7200);
    const reportedAt = mins(-ageMinutes);
    const slaDueAt = new Date(reportedAt.getTime() + slaMinutes * 60_000);

    // Older complaints are resolved; recent ones are still in flight.
    let status: string;
    if (ageMinutes > 1440) status = rnd() > 0.15 ? "CLOSED" : "RESOLVED";
    else if (ageMinutes > 240) status = rnd() > 0.35 ? "RESOLVED" : "IN_PROGRESS";
    else if (ageMinutes > 90) status = pick(["IN_PROGRESS", "ASSIGNED", "ESCALATED"]);
    else if (ageMinutes > 30) status = pick(["ASSIGNED", "ACKNOWLEDGED", "IN_PROGRESS"]);
    else status = pick(["NEW", "NEW", "ACKNOWLEDGED"]);

    const isClosedState = status === "RESOLVED" || status === "CLOSED";
    const responseMinutes = int(2, Math.max(4, slaMinutes * 2));
    const acknowledgedAt =
      status === "NEW" ? null : new Date(reportedAt.getTime() + int(1, 6) * 60_000);
    const assignedAt =
      acknowledgedAt && status !== "ACKNOWLEDGED"
        ? new Date(acknowledgedAt.getTime() + int(1, 8) * 60_000)
        : null;
    const firstResponseAt = assignedAt
      ? new Date(assignedAt.getTime() + responseMinutes * 60_000)
      : null;
    const resolvedAt = isClosedState
      ? new Date(reportedAt.getTime() + int(slaMinutes, slaMinutes * 3) * 60_000)
      : null;
    const closedAt =
      status === "CLOSED" && resolvedAt
        ? new Date(resolvedAt.getTime() + int(10, 120) * 60_000)
        : null;

    const slaBreached = resolvedAt ? resolvedAt > slaDueAt : slaDueAt.getTime() < Date.now();

    complaintCounter += 1;
    const anonymous = rnd() > 0.55;
    const citizen = CITIZEN_NAMES[i % CITIZEN_NAMES.length];
    const bank = COMPLAINT_BANK[category];
    const complaintCode = `CMP-${YEAR}-${String(complaintCounter).padStart(6, "0")}`;
    const latitude = target.seed.lat + (rnd() - 0.5) * 0.0008;
    const longitude = target.seed.lng + (rnd() - 0.5) * 0.0008;

    const beat = beatForStation(target.seed.ps);
    const assigner = officerForStation(target.seed.ps);

    // Assignments, actions and evidence are embedded in the complaint.
    const assignments = assignedAt
      ? [
          {
            assignedTo: beat.id,
            assignedBy: assigner.id,
            assignedToName: beat.name,
            assignedByName: assigner.name,
            level: 1,
            status: isClosedState ? "COMPLETED" : "ACTIVE",
            note: "Attend and report within SLA.",
            assignedAt,
            acceptedAt: firstResponseAt ?? undefined,
            completedAt: resolvedAt ?? undefined,
          },
        ]
      : [];

    const actions = assignedAt
      ? [
          {
            actor: assigner.id,
            actorName: assigner.name,
            actionType: "ASSIGNED",
            note: `Assigned to ${beat.name} (${beat.beat ?? "beat"})`,
            createdAt: assignedAt,
          },
          ...(firstResponseAt
            ? [
                {
                  actor: beat.id,
                  actorName: beat.name,
                  actionType: "ON_SITE",
                  note: "Reached the pandal and verified the complaint.",
                  createdAt: firstResponseAt,
                },
              ]
            : []),
          ...(resolvedAt
            ? [
                {
                  actor: beat.id,
                  actorName: beat.name,
                  actionType: "RESOLVED",
                  note: "Issue addressed on site; organiser counselled.",
                  createdAt: resolvedAt,
                },
              ]
            : []),
        ]
      : [];

    const evidence =
      rnd() > 0.5
        ? [
            {
              source: "CITIZEN",
              filePath: "/uploads/demo/citizen-photo.jpg",
              fileName: `citizen-${complaintCode}.jpg`,
              mimeType: "image/jpeg",
              caption: "Photograph submitted by the citizen at the time of reporting",
              latitude,
              longitude,
              capturedAt: reportedAt,
              createdAt: reportedAt,
            },
          ]
        : [];

    const complaint = await insert(Complaint, {
      complaintCode,
      pandal: target.id,
      category,
      description: bank[i % bank.length],
      priority,
      status,
      source: "QR",
      citizenName: anonymous ? undefined : citizen,
      citizenPhone: anonymous ? undefined : `+9199${String(80000000 + i * 137).slice(-8)}`,
      isAnonymous: anonymous,
      latitude,
      longitude,
      address: target.seed.address,
      reportedAt,
      acknowledgedAt: acknowledgedAt ?? undefined,
      assignedAt: assignedAt ?? undefined,
      firstResponseAt: firstResponseAt ?? undefined,
      resolvedAt: resolvedAt ?? undefined,
      closedAt: closedAt ?? undefined,
      slaMinutes,
      slaDueAt,
      slaBreached,
      escalationLevel: status === "ESCALATED" ? 2 : 1,
      escalatedAt: status === "ESCALATED" ? new Date(slaDueAt.getTime() + 60_000) : undefined,
      resolutionSummary: isClosedState
        ? pick([
            "Officer attended the spot. Organiser advised and the issue was corrected on site.",
            "Sound level reduced to permissible limits in the presence of the beat officer.",
            "Vehicles towed and no-parking boards reinstated at the location.",
            "Municipal team cleared the waste; organiser instructed to place additional bins.",
            "Electrical contractor called; loose joints insulated and the board covered.",
          ])
        : undefined,
      resolutionCategory: isClosedState
        ? pick(["ACTION_TAKEN", "ACTION_TAKEN", "ADVISORY_GIVEN", "NO_ISSUE_FOUND"])
        : undefined,
      trackingToken: randomBytes(12).toString("hex"),
      assignments,
      actions,
      evidence,
      createdAt: reportedAt,
    });

    await AuditLog.create({
      action: "COMPLAINT_CREATED",
      entityType: "Complaint",
      entityId: String(complaint._id),
      pandal: target.id,
      complaint: complaint._id,
      actorName: anonymous ? "Anonymous Citizen" : citizen,
      summary: `${complaintCode} — ${category} reported via QR`,
      createdAt: reportedAt,
    });

    if (assignedAt) {
      await AuditLog.create({
        action: "COMPLAINT_ASSIGNED",
        entityType: "Complaint",
        entityId: String(complaint._id),
        pandal: target.id,
        complaint: complaint._id,
        actor: assigner.id,
        actorName: assigner.name,
        actorRole: "POLICE_OFFICER",
        departmentCode: "POLICE",
        summary: `${complaintCode} assigned to ${beat.name}`,
        createdAt: assignedAt,
      });
    }
    if (resolvedAt) {
      await AuditLog.create({
        action: "COMPLAINT_RESOLVED",
        entityType: "Complaint",
        entityId: String(complaint._id),
        pandal: target.id,
        complaint: complaint._id,
        actor: beat.id,
        actorName: beat.name,
        actorRole: "BEAT_OFFICER",
        departmentCode: "POLICE",
        summary: `${complaintCode} resolved`,
        createdAt: resolvedAt,
      });
    }
  }

  console.log(`Created ${complaintCounter} complaints`);

  // --- Inspections --------------------------------------------------------
  // Live pandals get a routine inspection; the two APPROVED-but-not-yet-open
  // ones get a pre-approval inspection, which is how they reach 15 in total.
  const inspectionTargets = [
    ...liveP,
    ...createdPandals.filter((p) => p.seed.outcome === "APPROVED"),
  ];

  for (const [i, target] of inspectionTargets.entries()) {
    const officer = beatForStation(target.seed.ps);
    const completedAt = hours(-int(3, 96));
    const startedAt = new Date(completedAt.getTime() - int(12, 35) * 60_000);

    // Failures are driven by the same weaknesses the risk engine reads.
    const weak =
      target.seed.extinguishers < 2 ||
      target.seed.exits < 2 ||
      !target.seed.fireNoc ||
      !target.seed.contractor;
    const failCount = weak ? int(2, 4) : int(0, 1);

    const items = CHECKLIST.map((item, index) => {
      const shouldFail = weak && index % 4 === 1 && index / 4 < failCount;
      const critical =
        shouldFail &&
        ["FIRE_EXTINGUISHERS", "EXIT_CLEAR", "NO_EXPOSED_HAZARD"].includes(item.code);
      return {
        category: item.category,
        code: item.code,
        label: item.label,
        result: shouldFail ? "NO" : "YES",
        severity: shouldFail ? (critical ? "CRITICAL" : "MEDIUM") : "NONE",
        remarks: shouldFail
          ? ({
              FIRE_EXTINGUISHERS: "Only one extinguisher available; two more required.",
              EXIT_CLEAR: "Exit partially blocked by a stall.",
              NO_EXPOSED_HAZARD: "Exposed joint near the entrance covered temporarily.",
              WIRING_SAFE: "Temporary joints observed on the lighting circuit.",
              PARKING: "Vehicles parked on the carriageway.",
              QUEUE_CONTROL: "Barricading insufficient at the entry point.",
            }[item.code] ?? "Deficiency observed; organiser advised to rectify.")
          : undefined,
      };
    });

    const failed = items.filter((it) => it.result === "NO");
    const criticalIssues = failed.filter((it) => it.severity === "CRITICAL").length;
    const score = Math.round(((items.length - failed.length) / items.length) * 100);
    const overallResult =
      criticalIssues > 0 ? "FAIL" : failed.length > 0 ? "PASS_WITH_OBSERVATIONS" : "PASS";
    const inspectionCode = `INS-${YEAR}-${String(i + 1).padStart(6, "0")}`;

    const inspection = await insert(Inspection, {
      inspectionCode,
      pandal: target.id,
      officer: officer.id,
      type:
        target.seed.outcome === "APPROVED"
          ? "PRE_APPROVAL"
          : i % 5 === 0
            ? "COMPLAINT_DRIVEN"
            : "ROUTINE",
      status: "COMPLETED",
      scheduledAt: startedAt,
      startedAt,
      completedAt,
      latitude: target.seed.lat + (rnd() - 0.5) * 0.0004,
      longitude: target.seed.lng + (rnd() - 0.5) * 0.0004,
      locationVerified: true,
      overallResult,
      score,
      criticalIssues,
      remarks:
        overallResult === "FAIL"
          ? "Critical deficiencies found. Organiser given 24 hours to rectify; re-inspection scheduled."
          : overallResult === "PASS_WITH_OBSERVATIONS"
            ? "Minor observations recorded. Organiser advised."
            : "All checklist items satisfactory.",
      items,
      evidence: [
        {
          filePath: "/uploads/demo/inspection-photo.jpg",
          fileName: `inspection-${inspectionCode}.jpg`,
          mimeType: "image/jpeg",
          caption: "Site photograph at the time of inspection",
          latitude: target.seed.lat,
          longitude: target.seed.lng,
          capturedAt: completedAt,
          uploadedBy: officer.id,
          createdAt: completedAt,
        },
      ],
      createdAt: startedAt,
    });

    await AuditLog.create({
      action: "INSPECTION_COMPLETED",
      entityType: "Inspection",
      entityId: String(inspection._id),
      pandal: target.id,
      actor: officer.id,
      actorName: officer.name,
      actorRole: "BEAT_OFFICER",
      departmentCode: "POLICE",
      summary: `${inspectionCode} completed — ${overallResult} (${score}%)`,
      createdAt: completedAt,
    });
  }
  console.log(`Created ${inspectionTargets.length} inspections`);

  // --- Traffic incidents --------------------------------------------------
  const incidents = [
    { type: "CONGESTION", severity: "HIGH", description: "Heavy congestion on Gandhi Bazaar Main Road; visitor vehicles blocking the carriageway.", lat: 13.9315, lng: 75.5675, status: "RESPONDING" },
    { type: "ILLEGAL_PARKING", severity: "MEDIUM", description: "Two-wheelers parked inside the no-parking zone at Kote Circle.", lat: 13.926, lng: 75.5646, status: "OPEN" },
    { type: "CROWD_SPILL", severity: "HIGH", description: "Queue spilling onto the road at Durgigudi pandal entrance.", lat: 13.9249, lng: 75.567, status: "OPEN" },
    { type: "BLOCKAGE", severity: "MEDIUM", description: "Decoration truck blocking Balaraj Urs Road.", lat: 13.936, lng: 75.5717, status: "CLEARED" },
    { type: "CONGESTION", severity: "MEDIUM", description: "Slow-moving traffic near Sagar Road bus stand.", lat: 13.9447, lng: 75.5658, status: "CLEARED" },
  ];
  for (const [i, incident] of incidents.entries()) {
    await TrafficIncident.create({
      incidentCode: `INC-${YEAR}-${String(i + 1).padStart(4, "0")}`,
      type: incident.type,
      severity: incident.severity,
      description: incident.description,
      latitude: incident.lat,
      longitude: incident.lng,
      status: incident.status,
      reportedBy: trafficOfficer.id,
      reportedAt: hours(-int(1, 20)),
      clearedAt: incident.status === "CLEARED" ? hours(-int(1, 4)) : undefined,
    });
  }

  // --- Immersion plans ----------------------------------------------------
  const immersionTargets = createdPandals.filter((p) =>
    ["ACTIVE", "APPROVED"].includes(p.seed.outcome),
  );

  for (const [i, target] of immersionTargets.entries()) {
    // A spread across the lifecycle: some complete, some in transit, some new.
    const stage = i % 6;
    const slot = stage === 0 ? null : slots[i % slots.length];

    const status =
      stage === 0
        ? "REGISTERED"
        : stage === 1
          ? "SLOT_ALLOCATED"
          : stage === 2
            ? "ROUTE_ASSIGNED"
            : stage === 3
              ? "VERIFIED"
              : stage === 4
                ? "IN_PROGRESS"
                : "COMPLETED";

    const policeStatus =
      status === "REGISTERED"
        ? "PENDING"
        : status === "SLOT_ALLOCATED"
          ? "ALLOCATED"
          : status === "COMPLETED"
            ? "COMPLETED"
            : status === "IN_PROGRESS"
              ? "IN_TRANSIT"
              : "VERIFIED";

    const point = immersionPoints[i % immersionPoints.length];
    const requestedDate = slot?.date ?? IMMERSION_DAYS[i % IMMERSION_DAYS.length];

    const plan = await ImmersionPlan.create({
      immersionCode: `IMM-${YEAR}-${String(i + 1).padStart(4, "0")}`,
      pandal: target.id,
      slot: slot?._id ?? undefined,
      requestedDate,
      vehicleType:
        target.seed.idolFt > 14 ? "TRUCK" : target.seed.idolFt > 10 ? "TRACTOR" : "TEMPO",
      vehicleNumber: `KA-14-${pick(["A", "B", "C", "M", "N"])}${pick(["A", "B", "J", "K"])}-${int(1000, 9999)}`,
      driverName: PRESIDENT_NAMES[(i + 3) % PRESIDENT_NAMES.length],
      driverPhone: `+9198470${String(30000 + i).slice(-5)}`,
      personCount: Math.max(10, Math.round(target.seed.volunteers * 1.5)),
      holdingAreaName:
        stage >= 2 ? `Holding Area ${String.fromCharCode(65 + (i % 4))} — ${point.name}` : undefined,
      route:
        stage >= 2
          ? {
              type: "LineString",
              coordinates: [
                [target.seed.lng, target.seed.lat],
                [
                  (target.seed.lng + point.lng) / 2,
                  (target.seed.lat + point.lat) / 2 + 0.0015,
                ],
                [point.lng, point.lat],
              ],
            }
          : undefined,
      routeDistanceKm: stage >= 2 ? Number((2 + rnd() * 5).toFixed(1)) : undefined,
      trafficControls:
        stage >= 2
          ? "Rolling block on the main road; two traffic points and one pilot vehicle."
          : undefined,
      escortRequired: target.seed.footfall > 12000,
      status,
      policeStatus,
      departedAt: ["IN_PROGRESS", "COMPLETED"].includes(status) ? hours(-int(2, 6)) : undefined,
      arrivedAt: status === "COMPLETED" ? hours(-int(1, 2)) : undefined,
      completedAt: status === "COMPLETED" ? hours(-int(0, 1)) : undefined,
      remarks: status === "COMPLETED" ? "Immersion completed peacefully; area cleared." : undefined,
    });

    if (slot) {
      await ImmersionSlot.findByIdAndUpdate(slot._id, { $inc: { allocated: 1 } });
    }

    await AuditLog.create({
      action: "IMMERSION_REGISTERED",
      entityType: "ImmersionPlan",
      entityId: String(plan._id),
      pandal: target.id,
      actorName: "Organiser",
      actorRole: "ORGANISER",
      summary: `${plan.immersionCode} registered for ${requestedDate.toDateString()}`,
      createdAt: days(-int(2, 6)),
    });

    if (status === "COMPLETED") {
      await AuditLog.create({
        action: "IMMERSION_COMPLETED",
        entityType: "ImmersionPlan",
        entityId: String(plan._id),
        pandal: target.id,
        actor: trafficOfficer.id,
        actorName: trafficOfficer.name,
        actorRole: "TRAFFIC_OFFICER",
        departmentCode: "TRAFFIC",
        summary: `${plan.immersionCode} completed at ${point.name}`,
        createdAt: hours(-1),
      });
    }
  }
  console.log(`Created ${immersionTargets.length} immersion plans`);

  // --- Visitor feedback ---------------------------------------------------
  const FEEDBACK_POSITIVE = [
    "Beautiful decoration and very well organised. The queue moved quickly.",
    "Lovely idol and the volunteers were very helpful with the elderly.",
    "Clean surroundings and drinking water was available. Well done.",
    "Darshan was peaceful, separate queues for men and women were maintained.",
    "The lighting work this year is excellent. Parking was easy to find.",
  ];
  const FEEDBACK_MIXED = [
    "Good pandal but the queue management could be better during the evening.",
    "Nice decoration, though parking nearby is very difficult after 7 PM.",
    "Idol is beautiful but the sound was a little loud for the neighbourhood.",
  ];
  const FEEDBACK_POOR = [
    "Very crowded with no crowd control. Felt unsafe near the entrance.",
    "Loudspeakers far too loud and the area around the pandal was dirty.",
  ];
  const VISITOR_NAMES = [
    "Ramya S", "Karthik B", "Nagaraj M", "Divya P", "Harsha K",
    "Sowmya R", "Vinay Kumar", "Ashwini T",
  ];

  let feedbackCount = 0;
  for (const target of liveP) {
    // A pandal with open complaints and weak safety reads worse to visitors —
    // the ratings should not contradict what the risk engine already knows.
    const weak =
      target.seed.extinguishers < 2 || target.seed.exits < 2 || !target.seed.fireNoc;
    const reviews = int(2, 6);

    for (let i = 0; i < reviews; i++) {
      const roll = rnd();
      const rating = weak
        ? roll > 0.75 ? 4 : roll > 0.4 ? 3 : roll > 0.15 ? 2 : 1
        : roll > 0.55 ? 5 : roll > 0.2 ? 4 : roll > 0.08 ? 3 : 2;

      const bank = rating >= 4 ? FEEDBACK_POSITIVE : rating === 3 ? FEEDBACK_MIXED : FEEDBACK_POOR;
      const anonymous = rnd() > 0.5;

      await insert(Feedback, {
        pandal: target.id,
        rating,
        comment: rnd() > 0.25 ? pick(bank) : undefined,
        visitorName: anonymous ? undefined : pick(VISITOR_NAMES),
        isAnonymous: anonymous,
        createdAt: hours(-int(1, 96)),
      });
      feedbackCount += 1;
    }
  }
  console.log(`Created ${feedbackCount} visitor reviews`);

  // --- Notifications ------------------------------------------------------
  const openCritical = await Complaint.find({ status: { $in: ["NEW", "ESCALATED"] } })
    .populate("pandal", "name")
    .limit(8)
    .lean();

  for (const complaint of openCritical) {
    const pandal = complaint.pandal as unknown as { _id?: string; name?: string } | null;
    await Notification.create({
      title: `${complaint.priority} complaint — ${complaint.complaintCode}`,
      body: `${complaint.category} reported at ${pandal?.name ?? "unknown pandal"}`,
      type: complaint.priority === "EMERGENCY" ? "CRITICAL" : "WARNING",
      targetRole: "POLICE_OFFICER",
      entityType: "Complaint",
      entityId: String(complaint._id),
      pandal: pandal?._id,
      complaint: complaint._id,
    });
  }

  // --- Risk scoring (uses the real engine) --------------------------------
  console.log("Computing risk scores…");
  for (const p of createdPandals) {
    await recomputePandalRisk(p.id, "SEED");
  }

  // --- Summary ------------------------------------------------------------
  const [pandalCount, complaintCount, inspectionCount, userCount, auditCount, feedbackTotal] =
    await Promise.all([
      Pandal.countDocuments(),
      Complaint.countDocuments(),
      Inspection.countDocuments(),
      User.countDocuments(),
      AuditLog.countDocuments(),
      Feedback.countDocuments(),
    ]);

  const cityGroups = await Pandal.aggregate<{ _id: string; count: number }>([
    { $group: { _id: "$location.city", count: { $sum: 1 } } },
  ]);
  const byRisk = await Pandal.aggregate<{ _id: string; count: number }>([
    { $group: { _id: "$currentRiskLevel", count: { $sum: 1 } } },
  ]);

  console.log("\n─────────────────────────────────────────");
  console.log(`Pandals      ${pandalCount}`);
  console.log(`Complaints   ${complaintCount}`);
  console.log(`Inspections  ${inspectionCount}`);
  console.log(`Users        ${userCount}`);
  console.log(`Audit rows   ${auditCount}`);
  console.log(`Feedback     ${feedbackTotal}`);
  console.log(`Cities       ${cityGroups.map((c) => `${c._id}:${c.count}`).join("  ")}`);
  console.log(`Risk mix     ${byRisk.map((r) => `${r._id}:${r.count}`).join("  ")}`);
  console.log(`Password     ${DEMO_PASSWORD}`);
  console.log("─────────────────────────────────────────\n");
}

main()
  .then(() => mongoose.disconnect())
  .catch(async (error) => {
    console.error(error);
    await mongoose.disconnect();
    process.exit(1);
  });
