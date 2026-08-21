// Central vocabulary for G-PANDAL 360.
// The database stores these as plain strings so the schema stays portable
// between SQLite and PostgreSQL; this file is the authority on valid values.

// ---------------------------------------------------------------------------
// ROLES
// ---------------------------------------------------------------------------

export const ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  POLICE_OFFICER: "POLICE_OFFICER",
  BEAT_OFFICER: "BEAT_OFFICER",
  TRAFFIC_OFFICER: "TRAFFIC_OFFICER",
  DEPARTMENT_OFFICER: "DEPARTMENT_OFFICER",
  ORGANISER: "ORGANISER",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Command Centre",
  POLICE_OFFICER: "Police Station Officer",
  BEAT_OFFICER: "Beat Officer",
  TRAFFIC_OFFICER: "Traffic Officer",
  DEPARTMENT_OFFICER: "Department Officer",
  ORGANISER: "Organiser",
};

/** Officer-side roles that get the command-centre shell. */
export const COMMAND_ROLES: Role[] = [
  ROLES.SUPER_ADMIN,
  ROLES.POLICE_OFFICER,
  ROLES.TRAFFIC_OFFICER,
  ROLES.DEPARTMENT_OFFICER,
  ROLES.BEAT_OFFICER,
];

/** Escalation ladder used by the complaint SLA engine. */
export const ESCALATION_LADDER = [
  { level: 1, label: "Beat Officer", role: ROLES.BEAT_OFFICER },
  { level: 2, label: "PSI", role: ROLES.POLICE_OFFICER },
  { level: 3, label: "PI", role: ROLES.POLICE_OFFICER },
  { level: 4, label: "Control Room", role: ROLES.SUPER_ADMIN },
] as const;

// ---------------------------------------------------------------------------
// DEPARTMENTS
// ---------------------------------------------------------------------------

export const DEPARTMENTS = {
  POLICE: "POLICE",
  TRAFFIC: "TRAFFIC",
  FIRE: "FIRE",
  ELECTRICAL: "ELECTRICAL",
  MUNICIPALITY: "MUNICIPALITY",
} as const;

export type DepartmentCode = (typeof DEPARTMENTS)[keyof typeof DEPARTMENTS];

export const DEPARTMENT_ORDER: DepartmentCode[] = [
  DEPARTMENTS.POLICE,
  DEPARTMENTS.FIRE,
  DEPARTMENTS.ELECTRICAL,
  DEPARTMENTS.TRAFFIC,
  DEPARTMENTS.MUNICIPALITY,
];

export const DEPARTMENT_LABELS: Record<DepartmentCode, string> = {
  POLICE: "Police",
  TRAFFIC: "Traffic",
  FIRE: "Fire & Emergency",
  ELECTRICAL: "Electrical",
  MUNICIPALITY: "Municipality",
};

// ---------------------------------------------------------------------------
// PANDAL LIFECYCLE
// ---------------------------------------------------------------------------

export const PANDAL_STATUS = {
  DRAFT: "DRAFT",
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  ACTIVE: "ACTIVE",
  REJECTED: "REJECTED",
  SUSPENDED: "SUSPENDED",
  EXPIRED: "EXPIRED",
  ARCHIVED: "ARCHIVED",
} as const;

export type PandalStatus = (typeof PANDAL_STATUS)[keyof typeof PANDAL_STATUS];

export const PANDAL_STATUS_LABELS: Record<PandalStatus, string> = {
  DRAFT: "Draft",
  PENDING: "Pending Approval",
  APPROVED: "Approved",
  ACTIVE: "Active",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
  EXPIRED: "Expired",
  ARCHIVED: "Archived",
};

/** Statuses where the pandal is operating in the field. */
export const LIVE_PANDAL_STATUSES: PandalStatus[] = [
  PANDAL_STATUS.APPROVED,
  PANDAL_STATUS.ACTIVE,
];

// ---------------------------------------------------------------------------
// APPLICATION WORKFLOW
// ---------------------------------------------------------------------------

export const APPLICATION_STATUS = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  UNDER_REVIEW: "UNDER_REVIEW",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  ACTIVATED: "ACTIVATED",
} as const;

export type ApplicationStatus =
  (typeof APPLICATION_STATUS)[keyof typeof APPLICATION_STATUS];

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under Review",
  CHANGES_REQUESTED: "Changes Requested",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  ACTIVATED: "Activated",
};

export const APPLICATION_STEPS = [
  { step: 1, key: "organisation", title: "Organisation" },
  { step: 2, key: "location", title: "Location / GPS" },
  { step: 3, key: "festival", title: "Festival Information" },
  { step: 4, key: "safety", title: "Safety Information" },
  { step: 5, key: "documents", title: "Documents" },
  { step: 6, key: "immersion", title: "Immersion Information" },
  { step: 7, key: "review", title: "Review" },
  { step: 8, key: "submit", title: "Submit" },
] as const;

export const APPROVAL_STATUS = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
} as const;

export type ApprovalStatus =
  (typeof APPROVAL_STATUS)[keyof typeof APPROVAL_STATUS];

// ---------------------------------------------------------------------------
// DOCUMENTS
// ---------------------------------------------------------------------------

export const DOCUMENT_TYPES = {
  IDENTITY_PROOF: "IDENTITY_PROOF",
  ORG_REGISTRATION: "ORG_REGISTRATION",
  SITE_PLAN: "SITE_PLAN",
  ELECTRICAL_CERTIFICATE: "ELECTRICAL_CERTIFICATE",
  FIRE_NOC: "FIRE_NOC",
  LAND_PERMISSION: "LAND_PERMISSION",
  SOUND_PERMISSION: "SOUND_PERMISSION",
  INSURANCE: "INSURANCE",
  OTHER: "OTHER",
} as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[keyof typeof DOCUMENT_TYPES];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  IDENTITY_PROOF: "Identity Proof (Organiser)",
  ORG_REGISTRATION: "Organisation Registration",
  SITE_PLAN: "Site / Layout Plan",
  ELECTRICAL_CERTIFICATE: "Electrical Safety Certificate",
  FIRE_NOC: "Fire NOC",
  LAND_PERMISSION: "Land / Space Permission",
  SOUND_PERMISSION: "Sound System Permission",
  INSURANCE: "Public Liability Insurance",
  OTHER: "Other Supporting Document",
};

export const REQUIRED_DOCUMENT_TYPES: DocumentType[] = [
  DOCUMENT_TYPES.IDENTITY_PROOF,
  DOCUMENT_TYPES.ORG_REGISTRATION,
  DOCUMENT_TYPES.SITE_PLAN,
  DOCUMENT_TYPES.LAND_PERMISSION,
];

// ---------------------------------------------------------------------------
// COMPLAINTS
// ---------------------------------------------------------------------------

export const COMPLAINT_CATEGORIES = {
  EMERGENCY: "EMERGENCY",
  TRAFFIC: "TRAFFIC",
  NOISE: "NOISE",
  FIRE_SAFETY: "FIRE_SAFETY",
  ELECTRICAL: "ELECTRICAL",
  MISSING_PERSON: "MISSING_PERSON",
  SANITATION: "SANITATION",
  OTHER: "OTHER",
} as const;

export type ComplaintCategory =
  (typeof COMPLAINT_CATEGORIES)[keyof typeof COMPLAINT_CATEGORIES];

export const COMPLAINT_CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  EMERGENCY: "Emergency",
  TRAFFIC: "Traffic / Parking",
  NOISE: "Noise / Sound",
  FIRE_SAFETY: "Fire & Safety",
  ELECTRICAL: "Electrical Hazard",
  MISSING_PERSON: "Missing Person",
  SANITATION: "Sanitation",
  OTHER: "Other",
};

export const COMPLAINT_STATUS = {
  NEW: "NEW",
  ACKNOWLEDGED: "ACKNOWLEDGED",
  ASSIGNED: "ASSIGNED",
  IN_PROGRESS: "IN_PROGRESS",
  ESCALATED: "ESCALATED",
  RESOLVED: "RESOLVED",
  CLOSED: "CLOSED",
} as const;

export type ComplaintStatus =
  (typeof COMPLAINT_STATUS)[keyof typeof COMPLAINT_STATUS];

export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = {
  NEW: "New",
  ACKNOWLEDGED: "Acknowledged",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  ESCALATED: "Escalated",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

/** Complaints in these states still demand officer attention. */
export const OPEN_COMPLAINT_STATUSES: ComplaintStatus[] = [
  COMPLAINT_STATUS.NEW,
  COMPLAINT_STATUS.ACKNOWLEDGED,
  COMPLAINT_STATUS.ASSIGNED,
  COMPLAINT_STATUS.IN_PROGRESS,
  COMPLAINT_STATUS.ESCALATED,
];

export const PRIORITIES = {
  EMERGENCY: "EMERGENCY",
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
} as const;

export type Priority = (typeof PRIORITIES)[keyof typeof PRIORITIES];

/** Default SLA in minutes. Overridable per deployment via the SlaPolicy table. */

// ---------------------------------------------------------------------------
// CROWD SCALE
// ---------------------------------------------------------------------------

/**
 * Section 12 of the framework plans deployment by crowd band rather than by
 * raw headcount, because "about eight thousand people" and "a Mega pandal"
 * call for different conversations with the same officer.
 */
export const CROWD_CATEGORIES = {
  SMALL: "SMALL",
  MEDIUM: "MEDIUM",
  LARGE: "LARGE",
  MEGA: "MEGA",
} as const;

export type CrowdCategory = (typeof CROWD_CATEGORIES)[keyof typeof CROWD_CATEGORIES];

export const CROWD_CATEGORY_LABELS: Record<CrowdCategory, string> = {
  SMALL: "Small",
  MEDIUM: "Medium",
  LARGE: "Large",
  MEGA: "Mega",
};

/** Lower bound of expected daily footfall for each band. */
export const CROWD_CATEGORY_THRESHOLDS: Array<{ category: CrowdCategory; from: number }> = [
  { category: "MEGA", from: 25000 },
  { category: "LARGE", from: 10000 },
  { category: "MEDIUM", from: 2500 },
  { category: "SMALL", from: 0 },
];

export function crowdCategoryFor(expectedDailyFootfall: number): CrowdCategory {
  const band = CROWD_CATEGORY_THRESHOLDS.find((b) => expectedDailyFootfall >= b.from);
  return band?.category ?? "SMALL";
}

/** Deployment guidance shown beside the band in the console. */
export const CROWD_CATEGORY_GUIDANCE: Record<CrowdCategory, string> = {
  SMALL: "Beat patrol coverage; no dedicated posting required.",
  MEDIUM: "Dedicated beat officer during peak hours.",
  LARGE: "Posted deployment, marked parking and a queue plan.",
  MEGA: "Standing deployment, traffic diversion and an emergency corridor.",
};

export const DEFAULT_SLA_MINUTES: Record<Priority, number> = {
  EMERGENCY: 5,
  HIGH: 15,
  MEDIUM: 30,
  LOW: 60,
};

export const DEFAULT_ESCALATION_MINUTES: Record<Priority, number> = {
  EMERGENCY: 5,
  HIGH: 15,
  MEDIUM: 30,
  LOW: 60,
};

/** Category → default priority. The officer can always override. */
export const CATEGORY_DEFAULT_PRIORITY: Record<ComplaintCategory, Priority> = {
  EMERGENCY: PRIORITIES.EMERGENCY,
  MISSING_PERSON: PRIORITIES.EMERGENCY,
  FIRE_SAFETY: PRIORITIES.HIGH,
  ELECTRICAL: PRIORITIES.HIGH,
  TRAFFIC: PRIORITIES.MEDIUM,
  NOISE: PRIORITIES.MEDIUM,
  SANITATION: PRIORITIES.LOW,
  OTHER: PRIORITIES.LOW,
};

export const COMPLAINT_SOURCES = {
  QR: "QR",
  WEB: "WEB",
  PHONE: "PHONE",
  OFFICER: "OFFICER",
  CONTROL_ROOM: "CONTROL_ROOM",
} as const;

export const RESOLUTION_CATEGORIES = {
  ACTION_TAKEN: "ACTION_TAKEN",
  ADVISORY_GIVEN: "ADVISORY_GIVEN",
  NO_ISSUE_FOUND: "NO_ISSUE_FOUND",
  REFERRED: "REFERRED",
  DUPLICATE: "DUPLICATE",
} as const;

export const RESOLUTION_CATEGORY_LABELS: Record<string, string> = {
  ACTION_TAKEN: "Action Taken",
  ADVISORY_GIVEN: "Advisory Given",
  NO_ISSUE_FOUND: "No Issue Found",
  REFERRED: "Referred to Other Department",
  DUPLICATE: "Duplicate",
};

// ---------------------------------------------------------------------------
// INSPECTIONS
// ---------------------------------------------------------------------------

export const INSPECTION_STATUS = {
  SCHEDULED: "SCHEDULED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
} as const;

export type InspectionStatus =
  (typeof INSPECTION_STATUS)[keyof typeof INSPECTION_STATUS];

export const INSPECTION_TYPES = {
  ROUTINE: "ROUTINE",
  COMPLAINT_DRIVEN: "COMPLAINT_DRIVEN",
  PRE_APPROVAL: "PRE_APPROVAL",
  SPECIAL: "SPECIAL",
} as const;

export const INSPECTION_RESULTS = {
  PASS: "PASS",
  PASS_WITH_OBSERVATIONS: "PASS_WITH_OBSERVATIONS",
  FAIL: "FAIL",
} as const;

export const SEVERITIES = {
  NONE: "NONE",
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;

/** Days after which a completed inspection is considered stale. */
export const INSPECTION_DUE_DAYS = 3;

// ---------------------------------------------------------------------------
// RISK
// ---------------------------------------------------------------------------

export const RISK_LEVELS = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
} as const;

export type RiskLevel = (typeof RISK_LEVELS)[keyof typeof RISK_LEVELS];

export const RISK_BANDS = [
  { level: RISK_LEVELS.LOW, min: 0, max: 30 },
  { level: RISK_LEVELS.MEDIUM, min: 31, max: 60 },
  { level: RISK_LEVELS.HIGH, min: 61, max: 100 },
] as const;

// ---------------------------------------------------------------------------
// LOCATION
// ---------------------------------------------------------------------------

export const ROAD_TYPES = {
  MAIN_ROAD: "MAIN_ROAD",
  INTERNAL_ROAD: "INTERNAL_ROAD",
  NARROW_LANE: "NARROW_LANE",
  OPEN_GROUND: "OPEN_GROUND",
  JUNCTION: "JUNCTION",
} as const;

export type RoadType = (typeof ROAD_TYPES)[keyof typeof ROAD_TYPES];

export const ROAD_TYPE_LABELS: Record<RoadType, string> = {
  MAIN_ROAD: "Main Road",
  INTERNAL_ROAD: "Internal Road",
  NARROW_LANE: "Narrow Lane",
  OPEN_GROUND: "Open Ground",
  JUNCTION: "Road Junction",
};

/** Distance beyond which an officer GPS reading flags a location mismatch. */
export const LOCATION_MISMATCH_THRESHOLD_M = 100;

// ---------------------------------------------------------------------------
// TRAFFIC
// ---------------------------------------------------------------------------

export const TRAFFIC_PLAN_TYPES = {
  HOTSPOT: "HOTSPOT",
  DIVERSION: "DIVERSION",
  ONE_WAY: "ONE_WAY",
  ROAD_BLOCK: "ROAD_BLOCK",
  PARKING: "PARKING",
  NO_PARKING: "NO_PARKING",
  EMERGENCY_CORRIDOR: "EMERGENCY_CORRIDOR",
} as const;

export type TrafficPlanType =
  (typeof TRAFFIC_PLAN_TYPES)[keyof typeof TRAFFIC_PLAN_TYPES];

export const TRAFFIC_PLAN_TYPE_LABELS: Record<TrafficPlanType, string> = {
  HOTSPOT: "Traffic Hotspot",
  DIVERSION: "Diversion",
  ONE_WAY: "One-Way Route",
  ROAD_BLOCK: "Road Block",
  PARKING: "Parking Zone",
  NO_PARKING: "No-Parking Zone",
  EMERGENCY_CORRIDOR: "Emergency Corridor",
};

export const TRAFFIC_PLAN_STATUS = {
  PLANNED: "PLANNED",
  ACTIVE: "ACTIVE",
  LIFTED: "LIFTED",
} as const;

// ---------------------------------------------------------------------------
// IMMERSION
// ---------------------------------------------------------------------------

export const IMMERSION_STATUS = {
  REGISTERED: "REGISTERED",
  SLOT_ALLOCATED: "SLOT_ALLOCATED",
  ROUTE_ASSIGNED: "ROUTE_ASSIGNED",
  VERIFIED: "VERIFIED",
  IN_PROGRESS: "IN_PROGRESS",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
} as const;

export type ImmersionStatus =
  (typeof IMMERSION_STATUS)[keyof typeof IMMERSION_STATUS];

export const IMMERSION_STATUS_LABELS: Record<ImmersionStatus, string> = {
  REGISTERED: "Registered",
  SLOT_ALLOCATED: "Slot Allocated",
  ROUTE_ASSIGNED: "Route Assigned",
  VERIFIED: "Verified",
  IN_PROGRESS: "In Transit",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

/** The immersion lifecycle, in order, for progress rendering. */
export const IMMERSION_LIFECYCLE: ImmersionStatus[] = [
  IMMERSION_STATUS.REGISTERED,
  IMMERSION_STATUS.SLOT_ALLOCATED,
  IMMERSION_STATUS.ROUTE_ASSIGNED,
  IMMERSION_STATUS.VERIFIED,
  IMMERSION_STATUS.IN_PROGRESS,
  IMMERSION_STATUS.COMPLETED,
];

export const VEHICLE_TYPES = {
  HAND_CART: "HAND_CART",
  TEMPO: "TEMPO",
  TRUCK: "TRUCK",
  TRACTOR: "TRACTOR",
  CRANE: "CRANE",
} as const;

export const VEHICLE_TYPE_LABELS: Record<string, string> = {
  HAND_CART: "Hand Cart",
  TEMPO: "Tempo / Mini Truck",
  TRUCK: "Truck",
  TRACTOR: "Tractor Trolley",
  CRANE: "Crane Mounted",
};

// ---------------------------------------------------------------------------
// EMERGENCY RESOURCES
// ---------------------------------------------------------------------------

export const RESOURCE_TYPES = {
  POLICE_STATION: "POLICE_STATION",
  POLICE_PICKET: "POLICE_PICKET",
  FIRE_STATION: "FIRE_STATION",
  HOSPITAL: "HOSPITAL",
  AMBULANCE: "AMBULANCE",
  CONTROL_ROOM: "CONTROL_ROOM",
  PARKING: "PARKING",
  MEDICAL_CAMP: "MEDICAL_CAMP",
  TOILET: "TOILET",
  DRINKING_WATER: "DRINKING_WATER",
} as const;

export type ResourceType = (typeof RESOURCE_TYPES)[keyof typeof RESOURCE_TYPES];

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  POLICE_STATION: "Police Station",
  POLICE_PICKET: "Police Picket",
  FIRE_STATION: "Fire Station",
  HOSPITAL: "Hospital",
  AMBULANCE: "Ambulance Post",
  CONTROL_ROOM: "Control Room",
  PARKING: "Parking",
  MEDICAL_CAMP: "Medical Camp",
  TOILET: "Public Toilet",
  DRINKING_WATER: "Drinking Water",
};

// ---------------------------------------------------------------------------
// QR
// ---------------------------------------------------------------------------

export const QR_STATUS = {
  ACTIVE: "ACTIVE",
  REVOKED: "REVOKED",
  EXPIRED: "EXPIRED",
} as const;

// ---------------------------------------------------------------------------
// AUDIT ACTIONS
// ---------------------------------------------------------------------------

export const AUDIT_ACTIONS = {
  APPLICATION_CREATED: "APPLICATION_CREATED",
  APPLICATION_SUBMITTED: "APPLICATION_SUBMITTED",
  APPLICATION_REVIEW_STARTED: "APPLICATION_REVIEW_STARTED",
  APPLICATION_APPROVED: "APPLICATION_APPROVED",
  APPLICATION_REJECTED: "APPLICATION_REJECTED",
  APPLICATION_CHANGES_REQUESTED: "APPLICATION_CHANGES_REQUESTED",
  DEPARTMENT_APPROVED: "DEPARTMENT_APPROVED",
  DEPARTMENT_REJECTED: "DEPARTMENT_REJECTED",
  DEPARTMENT_CHANGES_REQUESTED: "DEPARTMENT_CHANGES_REQUESTED",
  PERMISSION_ACTIVATED: "PERMISSION_ACTIVATED",
  PERMISSION_SUSPENDED: "PERMISSION_SUSPENDED",
  PERMISSION_EXPIRED: "PERMISSION_EXPIRED",
  QR_GENERATED: "QR_GENERATED",
  QR_REVOKED: "QR_REVOKED",
  QR_SCANNED: "QR_SCANNED",
  COMPLAINT_CREATED: "COMPLAINT_CREATED",
  COMPLAINT_ACKNOWLEDGED: "COMPLAINT_ACKNOWLEDGED",
  COMPLAINT_ASSIGNED: "COMPLAINT_ASSIGNED",
  COMPLAINT_IN_PROGRESS: "COMPLAINT_IN_PROGRESS",
  COMPLAINT_ESCALATED: "COMPLAINT_ESCALATED",
  COMPLAINT_EVIDENCE_UPLOADED: "COMPLAINT_EVIDENCE_UPLOADED",
  COMPLAINT_RESOLVED: "COMPLAINT_RESOLVED",
  COMPLAINT_CLOSED: "COMPLAINT_CLOSED",
  INSPECTION_SCHEDULED: "INSPECTION_SCHEDULED",
  INSPECTION_STARTED: "INSPECTION_STARTED",
  INSPECTION_COMPLETED: "INSPECTION_COMPLETED",
  INSPECTION_EVIDENCE_UPLOADED: "INSPECTION_EVIDENCE_UPLOADED",
  LOCATION_MISMATCH_FLAGGED: "LOCATION_MISMATCH_FLAGGED",
  RISK_RECOMPUTED: "RISK_RECOMPUTED",
  IMMERSION_REGISTERED: "IMMERSION_REGISTERED",
  IMMERSION_SLOT_ALLOCATED: "IMMERSION_SLOT_ALLOCATED",
  IMMERSION_ROUTE_ASSIGNED: "IMMERSION_ROUTE_ASSIGNED",
  IMMERSION_VERIFIED: "IMMERSION_VERIFIED",
  IMMERSION_STARTED: "IMMERSION_STARTED",
  IMMERSION_COMPLETED: "IMMERSION_COMPLETED",
  PANDAL_ARCHIVED: "PANDAL_ARCHIVED",
  TRAFFIC_PLAN_CREATED: "TRAFFIC_PLAN_CREATED",
  TRAFFIC_PLAN_UPDATED: "TRAFFIC_PLAN_UPDATED",
  USER_LOGIN: "USER_LOGIN",
  USER_LOGOUT: "USER_LOGOUT",
  USER_CREATED: "USER_CREATED",
  HOST_REGISTERED: "HOST_REGISTERED",
  FEEDBACK_RECEIVED: "FEEDBACK_RECEIVED",
  MESSAGE_SENT: "MESSAGE_SENT",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  APPLICATION_CREATED: "Application created",
  APPLICATION_SUBMITTED: "Application submitted",
  APPLICATION_REVIEW_STARTED: "Application review started",
  APPLICATION_APPROVED: "Application approved",
  APPLICATION_REJECTED: "Application rejected",
  APPLICATION_CHANGES_REQUESTED: "Changes requested",
  DEPARTMENT_APPROVED: "Department approved",
  DEPARTMENT_REJECTED: "Department rejected",
  DEPARTMENT_CHANGES_REQUESTED: "Department requested changes",
  PERMISSION_ACTIVATED: "Permission activated",
  PERMISSION_SUSPENDED: "Permission suspended",
  PERMISSION_EXPIRED: "Permission expired",
  QR_GENERATED: "QR identity generated",
  QR_REVOKED: "QR revoked",
  QR_SCANNED: "QR scanned",
  COMPLAINT_CREATED: "Complaint received",
  COMPLAINT_ACKNOWLEDGED: "Complaint acknowledged",
  COMPLAINT_ASSIGNED: "Complaint assigned",
  COMPLAINT_IN_PROGRESS: "Officer responding",
  COMPLAINT_ESCALATED: "Complaint escalated",
  COMPLAINT_EVIDENCE_UPLOADED: "Evidence uploaded",
  COMPLAINT_RESOLVED: "Complaint resolved",
  COMPLAINT_CLOSED: "Complaint closed",
  INSPECTION_SCHEDULED: "Inspection scheduled",
  INSPECTION_STARTED: "Inspection started",
  INSPECTION_COMPLETED: "Inspection completed",
  INSPECTION_EVIDENCE_UPLOADED: "Inspection evidence uploaded",
  LOCATION_MISMATCH_FLAGGED: "Location mismatch flagged",
  RISK_RECOMPUTED: "Risk score updated",
  IMMERSION_REGISTERED: "Immersion registered",
  IMMERSION_SLOT_ALLOCATED: "Immersion slot allocated",
  IMMERSION_ROUTE_ASSIGNED: "Immersion route assigned",
  IMMERSION_VERIFIED: "Immersion verified",
  IMMERSION_STARTED: "Immersion started",
  IMMERSION_COMPLETED: "Immersion completed",
  PANDAL_ARCHIVED: "Pandal archived",
  TRAFFIC_PLAN_CREATED: "Traffic plan created",
  TRAFFIC_PLAN_UPDATED: "Traffic plan updated",
  USER_LOGIN: "User signed in",
  USER_LOGOUT: "User signed out",
  USER_CREATED: "User created",
  HOST_REGISTERED: "Host registered",
  FEEDBACK_RECEIVED: "Visitor feedback received",
  MESSAGE_SENT: "Message sent",
};

// ---------------------------------------------------------------------------
// GEOGRAPHY (demo deployment — Shivamogga city)
// ---------------------------------------------------------------------------

export const CITY = {
  name: "Shivamogga",
  code: "SHM",
  centre: { lat: 13.9299, lng: 75.568 },
  defaultZoom: 13,
} as const;

/**
 * Cities the platform covers. The landing-page search is a city selector, so a
 * visitor picks from this list and sees the pandals registered there.
 * Shivamogga is the primary deployment; the others carry a smaller demo set.
 */
export const CITIES = [
  { name: "Shivamogga", code: "SHM", lat: 13.9299, lng: 75.568 },
  { name: "Bengaluru", code: "BLR", lat: 12.9716, lng: 77.5946 },
  { name: "Mysuru", code: "MYS", lat: 12.2958, lng: 76.6394 },
] as const;

export type CityName = (typeof CITIES)[number]["name"];

export function cityByName(name: string) {
  return CITIES.find((c) => c.name === name) ?? CITIES[0];
}

/** Visitor feedback rating scale, used by the QR feedback form. */
export const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Below average",
  3: "Fine",
  4: "Good",
  5: "Excellent",
};

export const WARDS = [
  "Gandhi Bazaar",
  "Balaraj Urs Road",
  "Vinoba Nagar",
  "Sagar Road",
  "Nehru Road",
  "Ashoka Road",
  "Durgigudi",
  "Jayanagar",
  "Vidyanagar",
  "Shivappa Nayaka Nagar",
] as const;

// ---------------------------------------------------------------------------
// INSPECTION CHECKLIST
// ---------------------------------------------------------------------------

/** Category order for the inspection form and the inspection detail screen. */
export const CHECKLIST_CATEGORIES = [
  { key: "PERMISSION", label: "Permission" },
  { key: "FIRE", label: "Fire Safety" },
  { key: "ELECTRICAL", label: "Electrical" },
  { key: "CROWD", label: "Crowd Management" },
  { key: "TRAFFIC", label: "Traffic & Access" },
] as const;
