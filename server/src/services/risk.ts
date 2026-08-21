import {
  Complaint,
  EmergencyResource,
  Inspection,
  Pandal,
  RiskScore,
  TrafficIncident,
} from "../models/index.js";
import {
  INSPECTION_DUE_DAYS,
  LOCATION_MISMATCH_THRESHOLD_M,
  OPEN_COMPLAINT_STATUSES,
  RESOURCE_TYPES,
  RISK_BANDS,
  ROAD_TYPES,
  type RiskLevel,
} from "../lib/constants.js";
import { distanceMeters } from "../lib/utils.js";

/**
 * RISK ENGINE — deliberately rule-based and fully transparent.
 *
 * Every point added carries a human-readable reason, because the score exists
 * to direct an officer's attention, not to replace their judgement. An AI
 * scorer can later sit behind the same RiskInput/RiskResult contract without
 * touching a single caller.
 */

export type RiskFactor = {
  group: "CROWD" | "LOCATION" | "SAFETY" | "HISTORY" | "RESOURCES" | "LIVE";
  code: string;
  label: string;
  points: number;
  detail?: string;
};

export type RiskResult = { score: number; level: RiskLevel; factors: RiskFactor[] };

export type RiskInput = {
  expectedDailyFootfall: number;
  peakHoursStart?: string | null;
  volunteerCount: number;
  pandalSizeSqm?: number | null;
  roadType?: string | null;
  accessWidthM?: number | null;
  nearSensitiveLocation: boolean;
  fireExtinguishers: number;
  fireNocNumber?: string | null;
  electricalLoadKw?: number | null;
  electricalContractor?: string | null;
  emergencyExits: number;
  cctvCameras: number;
  firstAidAvailable: boolean;
  locationMismatch: boolean;
  historicComplaints: number;
  openComplaints: number;
  openHighPriorityComplaints: number;
  lastInspectionResult?: string | null;
  lastInspectionAt?: Date | null;
  lastInspectionCriticalIssues: number;
  distanceToPoliceM: number | null;
  distanceToFireM: number | null;
  distanceToHospitalM: number | null;
  openTrafficIncidentsNearby: number;
};

function band(score: number): RiskLevel {
  return (RISK_BANDS.find((b) => score >= b.min && score <= b.max)?.level ?? "HIGH") as RiskLevel;
}

export function computeRisk(input: RiskInput): RiskResult {
  const factors: RiskFactor[] = [];
  const add = (f: RiskFactor) => {
    if (f.points > 0) factors.push(f);
  };

  // ---- CROWD -------------------------------------------------------------
  const crowd = input.expectedDailyFootfall;
  let crowdPoints = 0;
  if (crowd >= 20_000) crowdPoints = 20;
  else if (crowd >= 10_000) crowdPoints = 15;
  else if (crowd >= 5_000) crowdPoints = 10;
  else if (crowd >= 2_000) crowdPoints = 6;
  else if (crowd >= 500) crowdPoints = 3;
  add({
    group: "CROWD",
    code: "EXPECTED_CROWD",
    label: "Expected crowd",
    points: crowdPoints,
    detail: `${crowd.toLocaleString("en-IN")} visitors/day declared`,
  });

  // One volunteer per 500 daily visitors is the working benchmark.
  const needed = Math.ceil(crowd / 500);
  if (crowd >= 2_000 && input.volunteerCount < needed) {
    add({
      group: "CROWD",
      code: "VOLUNTEER_SHORTFALL",
      label: "Volunteer shortfall",
      points: 6,
      detail: `${input.volunteerCount} volunteers for ${crowd.toLocaleString("en-IN")} visitors (≈${needed} expected)`,
    });
  }

  const peakHour = input.peakHoursStart ? Number(input.peakHoursStart.split(":")[0]) : null;
  if (peakHour !== null && !Number.isNaN(peakHour) && peakHour >= 17) {
    add({
      group: "CROWD",
      code: "EVENING_PEAK",
      label: "Evening peak window",
      points: 4,
      detail: `Peak begins ${input.peakHoursStart}`,
    });
  }

  // ---- LOCATION ----------------------------------------------------------
  const roadPoints: Record<string, number> = {
    [ROAD_TYPES.MAIN_ROAD]: 15,
    [ROAD_TYPES.JUNCTION]: 12,
    [ROAD_TYPES.NARROW_LANE]: 10,
    [ROAD_TYPES.INTERNAL_ROAD]: 4,
    [ROAD_TYPES.OPEN_GROUND]: 0,
  };
  const roadLabels: Record<string, string> = {
    [ROAD_TYPES.MAIN_ROAD]: "Located on a main road",
    [ROAD_TYPES.JUNCTION]: "Located at a road junction",
    [ROAD_TYPES.NARROW_LANE]: "Narrow lane access",
    [ROAD_TYPES.INTERNAL_ROAD]: "Internal road",
    [ROAD_TYPES.OPEN_GROUND]: "Open ground",
  };
  if (input.roadType) {
    add({
      group: "LOCATION",
      code: `ROAD_${input.roadType}`,
      label: roadLabels[input.roadType] ?? "Road type",
      points: roadPoints[input.roadType] ?? 4,
    });
  }

  if (input.accessWidthM != null && input.accessWidthM < 4) {
    add({
      group: "LOCATION",
      code: "NARROW_ACCESS",
      label: "Narrow emergency access",
      points: 10,
      detail: `${input.accessWidthM} m access width (fire tender needs ≥4 m)`,
    });
  }

  if (input.nearSensitiveLocation) {
    add({ group: "LOCATION", code: "SENSITIVE_LOCATION", label: "Near sensitive location", points: 8 });
  }

  // ---- SAFETY ------------------------------------------------------------
  const requiredExtinguishers = Math.max(2, Math.ceil((input.pandalSizeSqm ?? 100) / 100));
  if (input.fireExtinguishers < requiredExtinguishers) {
    add({
      group: "SAFETY",
      code: "FIRE_EQUIPMENT",
      label: "Insufficient fire extinguishers",
      points: 12,
      detail: `${input.fireExtinguishers} present, ${requiredExtinguishers} required`,
    });
  }

  if (!input.fireNocNumber) {
    add({ group: "SAFETY", code: "NO_FIRE_NOC", label: "Fire NOC not recorded", points: 6 });
  }

  if ((input.electricalLoadKw ?? 0) > 25 && !input.electricalContractor) {
    add({
      group: "SAFETY",
      code: "UNLICENSED_ELECTRICAL",
      label: "High electrical load without licensed contractor",
      points: 10,
      detail: `${input.electricalLoadKw} kW declared`,
    });
  }

  if (input.emergencyExits < 2) {
    add({
      group: "SAFETY",
      code: "EXITS",
      label: "Fewer than two emergency exits",
      points: 10,
      detail: `${input.emergencyExits} exit(s) declared`,
    });
  }

  if (input.cctvCameras === 0) {
    add({ group: "SAFETY", code: "NO_CCTV", label: "No CCTV coverage", points: 4 });
  }

  if (!input.firstAidAvailable && crowd >= 2_000) {
    add({ group: "SAFETY", code: "NO_FIRST_AID", label: "No first-aid arrangement", points: 5 });
  }

  // ---- HISTORY -----------------------------------------------------------
  if (input.historicComplaints > 0) {
    add({
      group: "HISTORY",
      code: "PAST_COMPLAINTS",
      label: "Previous complaints",
      points: Math.min(15, input.historicComplaints * 3),
      detail: `${input.historicComplaints} complaint(s) in the last 30 days`,
    });
  }

  if (!input.lastInspectionAt) {
    add({ group: "HISTORY", code: "NEVER_INSPECTED", label: "Never inspected", points: 8 });
  } else {
    const ageDays = (Date.now() - new Date(input.lastInspectionAt).getTime()) / 86_400_000;
    if (ageDays > INSPECTION_DUE_DAYS) {
      add({
        group: "HISTORY",
        code: "INSPECTION_OVERDUE",
        label: "Inspection overdue",
        points: 6,
        detail: `Last inspected ${Math.floor(ageDays)} days ago`,
      });
    }
    if (input.lastInspectionResult === "FAIL") {
      add({
        group: "HISTORY",
        code: "FAILED_INSPECTION",
        label: "Last inspection failed",
        points: 14,
        detail: `${input.lastInspectionCriticalIssues} critical issue(s)`,
      });
    } else if (input.lastInspectionResult === "PASS_WITH_OBSERVATIONS") {
      add({ group: "HISTORY", code: "INSPECTION_OBSERVATIONS", label: "Open inspection observations", points: 5 });
    }
  }

  // ---- RESOURCES ---------------------------------------------------------
  if (input.distanceToPoliceM != null && input.distanceToPoliceM > 2_000) {
    add({
      group: "RESOURCES",
      code: "POLICE_DISTANCE",
      label: "Police response distance",
      points: 6,
      detail: `${(input.distanceToPoliceM / 1000).toFixed(1)} km to nearest police unit`,
    });
  }
  if (input.distanceToFireM != null && input.distanceToFireM > 3_000) {
    add({
      group: "RESOURCES",
      code: "FIRE_DISTANCE",
      label: "Fire station distance",
      points: 6,
      detail: `${(input.distanceToFireM / 1000).toFixed(1)} km to nearest fire station`,
    });
  }
  if (input.distanceToHospitalM != null && input.distanceToHospitalM > 3_000) {
    add({
      group: "RESOURCES",
      code: "HOSPITAL_DISTANCE",
      label: "Medical facility distance",
      points: 5,
      detail: `${(input.distanceToHospitalM / 1000).toFixed(1)} km to nearest hospital`,
    });
  }

  // ---- LIVE SIGNALS ------------------------------------------------------
  if (input.openComplaints > 0) {
    add({
      group: "LIVE",
      code: "OPEN_COMPLAINTS",
      label: "Open complaints",
      points: Math.min(16, input.openComplaints * 4),
      detail: `${input.openComplaints} awaiting closure`,
    });
  }
  if (input.openHighPriorityComplaints > 0) {
    add({
      group: "LIVE",
      code: "HIGH_PRIORITY_COMPLAINTS",
      label: "High-priority complaint active",
      points: Math.min(12, input.openHighPriorityComplaints * 6),
    });
  }
  if (input.openTrafficIncidentsNearby > 0) {
    add({
      group: "LIVE",
      code: "TRAFFIC_INCIDENT",
      label: "Traffic incident nearby",
      points: 6,
      detail: `${input.openTrafficIncidentsNearby} open incident(s) within 500 m`,
    });
  }
  if (input.locationMismatch) {
    add({
      group: "LIVE",
      code: "LOCATION_MISMATCH",
      label: "Physical location does not match permission",
      points: 12,
      detail: `Verified GPS is more than ${LOCATION_MISMATCH_THRESHOLD_M} m away`,
    });
  }

  factors.sort((a, b) => b.points - a.points);
  const score = Math.min(100, factors.reduce((sum, f) => sum + f.points, 0));
  return { score, level: band(score), factors };
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

/** Gathers every live signal for a pandal and returns a fresh assessment. */
export async function assessPandalRisk(pandalId: string): Promise<RiskResult> {
  const pandal = await Pandal.findById(pandalId).lean();
  if (!pandal) throw new Error(`Pandal ${pandalId} not found`);

  const thirtyDaysAgo = new Date(Date.now() - 30 * 86_400_000);

  const [historic, open, highPriority, lastInspection, resources, incidents] = await Promise.all([
    Complaint.countDocuments({ pandal: pandalId, reportedAt: { $gte: thirtyDaysAgo } }),
    Complaint.countDocuments({ pandal: pandalId, status: { $in: OPEN_COMPLAINT_STATUSES } }),
    Complaint.countDocuments({
      pandal: pandalId,
      status: { $in: OPEN_COMPLAINT_STATUSES },
      priority: { $in: ["EMERGENCY", "HIGH"] },
    }),
    Inspection.findOne({ pandal: pandalId, status: "COMPLETED" }).sort({ completedAt: -1 }).lean(),
    EmergencyResource.find({ status: { $ne: "UNAVAILABLE" } })
      .select("type latitude longitude")
      .lean(),
    TrafficIncident.find({ status: { $in: ["OPEN", "RESPONDING"] } })
      .select("latitude longitude")
      .lean(),
  ]);

  const lat = pandal.location?.latitude;
  const lng = pandal.location?.longitude;

  const nearest = (types: string[]): number | null => {
    if (lat == null || lng == null) return null;
    const candidates = resources.filter((r) => types.includes(r.type as string));
    if (!candidates.length) return null;
    return Math.min(...candidates.map((r) => distanceMeters(lat, lng, r.latitude!, r.longitude!)));
  };

  const nearby =
    lat == null || lng == null
      ? 0
      : incidents.filter(
          (i) => i.latitude != null && distanceMeters(lat, lng, i.latitude, i.longitude!) <= 500,
        ).length;

  return computeRisk({
    expectedDailyFootfall: pandal.expectedDailyFootfall ?? 0,
    peakHoursStart: pandal.peakHoursStart,
    volunteerCount: pandal.volunteerCount ?? 0,
    pandalSizeSqm: pandal.pandalSizeSqm,
    roadType: pandal.location?.roadType,
    accessWidthM: pandal.location?.accessWidthM,
    nearSensitiveLocation: pandal.location?.nearSensitiveLocation ?? false,
    fireExtinguishers: pandal.fireExtinguishers ?? 0,
    fireNocNumber: pandal.fireNocNumber,
    electricalLoadKw: pandal.electricalLoadKw,
    electricalContractor: pandal.electricalContractor,
    emergencyExits: pandal.emergencyExits ?? 0,
    cctvCameras: pandal.cctvCameras ?? 0,
    firstAidAvailable: pandal.firstAidAvailable ?? false,
    locationMismatch: pandal.locationMismatch ?? false,
    historicComplaints: historic,
    openComplaints: open,
    openHighPriorityComplaints: highPriority,
    lastInspectionResult: lastInspection?.overallResult,
    lastInspectionAt: lastInspection?.completedAt,
    lastInspectionCriticalIssues: lastInspection?.criticalIssues ?? 0,
    distanceToPoliceM: nearest([RESOURCE_TYPES.POLICE_STATION, RESOURCE_TYPES.POLICE_PICKET]),
    distanceToFireM: nearest([RESOURCE_TYPES.FIRE_STATION]),
    distanceToHospitalM: nearest([RESOURCE_TYPES.HOSPITAL, RESOURCE_TYPES.MEDICAL_CAMP]),
    openTrafficIncidentsNearby: nearby,
  });
}

/**
 * Recomputes and persists risk. Called after every event that can change it:
 * approval, inspection, complaint create/resolve, location mismatch.
 */
export async function recomputePandalRisk(
  pandalId: string,
  triggerEvent: string,
  computedBy = "SYSTEM",
): Promise<RiskResult> {
  const result = await assessPandalRisk(pandalId);

  await Promise.all([
    RiskScore.create({
      pandal: pandalId,
      score: result.score,
      level: result.level,
      factors: result.factors,
      triggerEvent,
      computedBy,
    }),
    Pandal.findByIdAndUpdate(pandalId, {
      currentRiskScore: result.score,
      currentRiskLevel: result.level,
    }),
  ]);

  return result;
}
