/**
 * The shapes the API returns.
 *
 * Dates cross the wire as ISO strings, and every document carries both `_id`
 * and the `id` the boundary adds (see lib/api.ts). These types describe what a
 * screen actually receives — not the Mongoose documents behind them.
 */

export type Id = string;

export type PandalLocation = {
  latitude: number;
  longitude: number;
  address: string;
  landmark?: string | null;
  city?: string;
  ward?: string;
  zone?: string | null;
  policeStationName?: string | null;
  beat?: string | null;
  roadType?: string;
  accessWidthM?: number | null;
  nearSensitiveLocation?: boolean;
  sensitiveLocationNote?: string | null;
  verifiedLatitude?: number | null;
  verifiedLongitude?: number | null;
  verifiedAt?: string | null;
  mismatchDistanceM?: number | null;
};

export type PoliceStationRef = {
  id: Id;
  code?: string;
  name: string;
  city?: string;
  ward?: string | null;
  zone?: string | null;
  latitude?: number;
  longitude?: number;
  contactPhone?: string | null;
};

export type OrganisationRef = {
  id: Id;
  name: string;
  type?: string;
  registrationNumber?: string | null;
  establishedYear?: number | null;
  address?: string;
  ward?: string | null;
  presidentName?: string;
  presidentPhone?: string;
  secretaryName?: string | null;
  secretaryPhone?: string | null;
  email?: string | null;
  owner?: { id: Id; name: string; email: string; phone?: string | null } | null;
};

export type Pandal = {
  id: Id;
  pandalCode: string;
  name: string;
  status: string;
  year?: number;
  organisation?: OrganisationRef | null;
  policeStation?: PoliceStationRef | null;
  location?: PandalLocation | null;
  festivalStartDate?: string | null;
  festivalEndDate?: string | null;
  permissionValidFrom?: string | null;
  permissionValidTo?: string | null;
  expectedDailyFootfall: number;
  peakHoursStart?: string | null;
  peakHoursEnd?: string | null;
  soundSystemUsed: boolean;
  soundStartTime?: string | null;
  soundEndTime?: string | null;
  volunteerCount: number;
  pandalSizeSqm?: number | null;
  idolHeightFt?: number | null;
  fireExtinguishers: number;
  fireNocNumber?: string | null;
  electricalLoadKw?: number | null;
  electricalContractor?: string | null;
  emergencyExits: number;
  cctvCameras: number;
  firstAidAvailable: boolean;
  drinkingWaterAvailable: boolean;
  toiletsAvailable: boolean;
  currentRiskScore: number;
  currentRiskLevel: string;
  locationMismatch: boolean;
  activatedAt?: string | null;
  suspendedAt?: string | null;
  archivedAt?: string | null;
  createdAt?: string;
};

/** A row from /pandals — the register, with its aggregated counters. */
export type PandalRow = Pandal & {
  qrStatus: string | null;
  openComplaints: number;
  completedInspections: number;
};

export type AttentionPandal = Pandal & { openComplaints: number };

export type ComplaintAssignment = {
  id: Id;
  assignedTo: Id;
  assignedBy?: Id;
  assignedToName?: string;
  assignedByName?: string;
  level: number;
  status: string;
  note?: string | null;
  assignedAt: string;
  acceptedAt?: string | null;
  completedAt?: string | null;
};

export type ComplaintAction = {
  id: Id;
  actor?: Id;
  actorName?: string;
  actionType: string;
  note?: string | null;
  createdAt: string;
};

export type Evidence = {
  id: Id;
  filePath: string;
  fileName: string;
  mimeType: string;
  caption?: string | null;
  source?: string;
  latitude?: number | null;
  longitude?: number | null;
  capturedAt?: string;
  createdAt: string;
};

export type Complaint = {
  id: Id;
  complaintCode: string;
  pandal?: (Pick<Pandal, "id" | "name" | "pandalCode"> & Partial<Pandal>) | null;
  category: string;
  description: string;
  priority: string;
  status: string;
  source: string;
  citizenName?: string | null;
  citizenPhone?: string | null;
  isAnonymous: boolean;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  reportedAt: string;
  acknowledgedAt?: string | null;
  assignedAt?: string | null;
  firstResponseAt?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  slaMinutes: number;
  slaDueAt: string;
  slaBreached: boolean;
  escalationLevel: number;
  escalatedAt?: string | null;
  resolutionSummary?: string | null;
  resolutionCategory?: string | null;
  trackingToken?: string;
  assignments?: ComplaintAssignment[];
  actions?: ComplaintAction[];
  evidence?: Evidence[];
};

export type QueuedComplaint = Complaint & { activeAssignment?: ComplaintAssignment | null };

export type InspectionItem = {
  category: string;
  code: string;
  label: string;
  result: string;
  severity: string;
  remarks?: string | null;
};

export type Inspection = {
  id: Id;
  inspectionCode: string;
  pandal?: (Pick<Pandal, "id" | "name" | "pandalCode"> & Partial<Pandal>) | null;
  officer?: { id: Id; name: string; rank?: string | null; badgeNumber?: string | null } | null;
  complaint?: Id | null;
  type: string;
  status: string;
  scheduledAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationVerified: boolean;
  locationMismatchM?: number | null;
  overallResult?: string | null;
  score: number;
  criticalIssues: number;
  remarks?: string | null;
  items?: InspectionItem[];
  evidence?: Evidence[];
  itemCount?: number;
  evidenceCount?: number;
  createdAt?: string;
};

export type DepartmentApproval = {
  id: Id;
  application?: (Application & Partial<Application>) | Id | null;
  pandal?: (Pick<Pandal, "id" | "name" | "pandalCode"> & Partial<Pandal>) | null;
  department?: { id: Id; code: string; name: string } | null;
  status: string;
  officer?: { id: Id; name: string } | null;
  remarks?: string | null;
  conditions?: string | null;
  slaDueAt?: string | null;
  decidedAt?: string | null;
};

export type ApplicationDocument = {
  id: Id;
  type: string;
  fileName?: string;
  filePath?: string;
  mimeType?: string;
  sizeBytes?: number;
  verified?: boolean;
  verifiedAt?: string | null;
  remarks?: string | null;
  createdAt: string;
};

export type ApplicationMessage = {
  id: Id;
  senderName: string;
  senderRole: string;
  body: string;
  readAt?: string | null;
  createdAt: string;
};

export type Application = {
  id: Id;
  applicationCode: string;
  pandal?: (Pick<Pandal, "id" | "name" | "pandalCode"> & Partial<Pandal>) | null;
  organisation?: OrganisationRef | null;
  submittedBy?: { id: Id; name: string; email: string } | null;
  status: string;
  currentStep: number;
  formData?: Record<string, unknown>;
  submittedAt?: string | null;
  reviewStartedAt?: string | null;
  decidedAt?: string | null;
  decisionRemarks?: string | null;
  documents?: ApplicationDocument[];
  messages?: ApplicationMessage[];
  createdAt?: string;
  approvals?: DepartmentApproval[];
};

export type ApprovalSummary = {
  id: Id | null;
  code: string;
  name: string;
  status: string;
  officer: string | null;
  officerRank: string | null;
  remarks: string | null;
  conditions: string | null;
  slaDueAt?: string | null;
  decidedAt: string | null;
};

export type RiskFactor = {
  group: string;
  code: string;
  label: string;
  points: number;
  detail?: string;
};

export type RiskScore = {
  id: Id;
  score: number;
  level: string;
  factors: RiskFactor[];
  triggerEvent: string;
  computedAt: string;
};

export type AuditLog = {
  id: Id;
  action: string;
  entityType: string;
  entityId: string;
  pandal?: (Pick<Pandal, "id" | "name" | "pandalCode"> & Partial<Pandal>) | null;
  actor?: { id: Id; name: string; rank?: string | null } | null;
  actorName: string;
  actorRole?: string | null;
  departmentCode?: string | null;
  summary: string;
  meta?: Record<string, unknown>;
  createdAt: string;
};

export type TrafficPlan = {
  id: Id;
  title: string;
  type: string;
  description?: string | null;
  pandal?: { id: Id; name: string } | null;
  city?: string;
  ward?: string | null;
  latitude: number;
  longitude: number;
  severity: string;
  status: string;
  activeFrom?: string | null;
  activeTo?: string | null;
  createdBy?: { id: Id; name: string } | null;
  incidentCount?: number;
};

export type TrafficIncident = {
  id: Id;
  incidentCode: string;
  pandal?: { id: Id; name: string } | null;
  type: string;
  severity: string;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: string;
  reportedAt: string;
  clearedAt?: string | null;
};

export type ImmersionSlot = {
  id: Id;
  slotCode: string;
  date: string;
  startTime: string;
  endTime: string;
  immersionPointName: string;
  latitude: number;
  longitude: number;
  capacity: number;
  allocated: number;
  status: string;
  planCount?: number;
};

export type ImmersionPlan = {
  id: Id;
  immersionCode: string;
  pandal?: (Pick<Pandal, "id" | "name" | "pandalCode"> & Partial<Pandal>) | null;
  slot?: ImmersionSlot | null;
  requestedDate?: string | null;
  vehicleType?: string | null;
  vehicleNumber?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  personCount: number;
  holdingAreaName?: string | null;
  route?: { type: string; coordinates: [number, number][] } | null;
  routeDistanceKm?: number | null;
  trafficControls?: string | null;
  escortRequired: boolean;
  status: string;
  policeStatus: string;
  departedAt?: string | null;
  arrivedAt?: string | null;
  completedAt?: string | null;
  remarks?: string | null;
};

export type OfficerUser = {
  id: Id;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  rank?: string | null;
  badgeNumber?: string | null;
  beat?: string | null;
  isActive: boolean;
  lastLoginAt?: string | null;
  department?: { code: string } | null;
  policeStation?: { name: string } | null;
  assignmentsReceived: number;
  inspectionCount: number;
};

export type CommandKpis = {
  pandals: {
    total: number;
    approved: number;
    pending: number;
    expired: number;
    suspended: number;
    locationMismatch: number;
  };
  safety: {
    highRisk: number;
    mediumRisk: number;
    lowRisk: number;
    inspectionsDue: number;
    inspectedRecently: number;
    criticalIssues: number;
  };
  citizen: {
    total: number;
    open: number;
    resolved: number;
    overdue: number;
    avgResponseMinutes: number | null;
    new: number;
    escalated: number;
  };
  traffic: {
    hotspots: number;
    diversions: number;
    roadBlocks: number;
    parking: number;
    corridors: number;
    openIncidents: number;
  };
  crowd: { peakPandals: number; densityAlerts: number; resourceNeeds: number };
  immersion: {
    total: number;
    vehicles: number;
    slots: number;
    slotCapacity: number;
    slotAllocated: number;
    routesAssigned: number;
    inTransit: number;
    completed: number;
    pending: number;
  };
};

export type Analytics = {
  totals: {
    complaints: number;
    pandals: number;
    livePandals: number;
    inspections: number;
    resolved: number;
    slaCompliance: number;
    avgResponseMinutes: number;
    inspectionCoverage: number;
    immersionCompletion: number;
    avgInspectionScore: number;
  };
  byCategory: Array<{ key: string; label: string; value: number }>;
  byWard: Array<{ ward: string; total: number; open: number; resolved: number }>;
  responseByPriority: Array<{ priority: string; avgMinutes: number; count: number }>;
  hourly: Array<{ hour: string; complaints: number }>;
  daily: Array<{ date: string; reported: number; resolved: number }>;
  riskDistribution: Array<{ level: string; count: number }>;
  topRisk: Array<{ name: string; score: number; openComplaints: number }>;
  inspectionOutcomes: Array<{ result: string; count: number }>;
  trafficByWard: Array<{ ward: string; count: number }>;
  immersionByStatus: Array<{ status: string; count: number }>;
};

export type ReferenceData = {
  stations: PoliceStationRef[];
  departments: Array<{ id: Id; code: string; name: string; contactPhone?: string | null }>;
  wards: string[];
};

/** The beat officer's home payload. */
export type FieldHome = {
  station: PoliceStationRef | null;
  nearby: Array<{
    id: Id;
    name: string;
    code: string;
    latitude: number;
    longitude: number;
    address: string;
    ward: string;
    beat: string | null;
    riskScore: number;
    riskLevel: string;
    status: string;
    openComplaints: number;
    lastInspectionAt: string | null;
    lastInspectionResult: string | null;
    inspectionDue: boolean;
    locationMismatch: boolean;
    distanceM: number | null;
  }>;
  assignments: Complaint[];
  myInspections: Inspection[];
  counts: { nearby: number; assigned: number; inspectionsDue: number; highRisk: number };
};
