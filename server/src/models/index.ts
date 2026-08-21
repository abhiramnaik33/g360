import mongoose, { Schema, model, Types } from "mongoose";

/**
 * G-PANDAL 360 — Mongoose data model.
 *
 * PANDAL IS THE CENTRAL ENTITY. Location, permission, departmental approvals,
 * inspections, complaints, risk, QR identity, traffic and immersion all
 * reference a single Pandal document, and the Pandal 360 screen reads them all.
 *
 * Two modelling decisions worth stating:
 *
 *  - Things that are only ever read *with* their parent are embedded
 *    (PandalLocation, inspection checklist items, evidence). Things that are
 *    queried on their own — complaints, approvals, audit rows — are separate
 *    collections with an ObjectId reference, so they can be listed, filtered
 *    and counted without loading the pandal.
 *  - Every human-facing reference number (PND-…, CMP-…) carries a unique index.
 *    That index, not the code that generates it, is what actually guarantees
 *    two concurrent submissions cannot share a number.
 */

const opts = { timestamps: true };
const ref = (name: string) => ({ type: Schema.Types.ObjectId, ref: name });

// ---------------------------------------------------------------------------
// Identity & organisation structure
// ---------------------------------------------------------------------------

const departmentSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    description: String,
    contactPhone: String,
    isApprovalAuthority: { type: Boolean, default: true },
  },
  opts,
);

const policeStationSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    city: { type: String, default: "Shivamogga", index: true },
    ward: { type: String, index: true },
    zone: String,
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    contactPhone: String,
  },
  opts,
);

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, sparse: true },
    name: { type: String, required: true },
    // Never selected by default — an accidental `find()` cannot leak hashes.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, index: true },
    department: ref("Department"),
    policeStation: { ...ref("PoliceStation"), index: true },
    badgeNumber: String,
    rank: String,
    beat: String,
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  opts,
);

const organisationSchema = new Schema(
  {
    name: { type: String, required: true },
    registrationNumber: String,
    type: { type: String, required: true },
    establishedYear: Number,
    address: { type: String, required: true },
    city: String,
    ward: String,
    presidentName: { type: String, required: true },
    presidentPhone: { type: String, required: true },
    secretaryName: String,
    secretaryPhone: String,
    email: String,
    owner: { ...ref("User"), required: true, index: true },
  },
  opts,
);

// ---------------------------------------------------------------------------
// Pandal — the centre of the model
// ---------------------------------------------------------------------------

/** Embedded: the location is never read without its pandal. */
const locationSchema = new Schema(
  {
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    address: { type: String, required: true },
    landmark: String,
    city: { type: String, default: "Shivamogga", index: true },
    ward: { type: String, index: true },
    zone: String,
    policeStationName: String,
    beat: String,
    roadType: { type: String, default: "INTERNAL_ROAD" },
    accessWidthM: Number,
    nearSensitiveLocation: { type: Boolean, default: false },
    sensitiveLocationNote: String,
    // Filled in when an officer verifies the site from the field.
    verifiedLatitude: Number,
    verifiedLongitude: Number,
    verifiedAt: Date,
    mismatchDistanceM: Number,
  },
  { _id: false },
);

const pandalSchema = new Schema(
  {
    pandalCode: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    organisation: { ...ref("Organisation"), required: true, index: true },
    status: { type: String, default: "DRAFT", index: true },
    year: { type: Number, index: true },

    festivalStartDate: Date,
    festivalEndDate: Date,
    permissionValidFrom: Date,
    permissionValidTo: Date,

    expectedDailyFootfall: { type: Number, default: 0 },
    // Derived from expectedDailyFootfall on write; stored so the command centre
    // can filter and count by band without recomputing across the district.
    crowdCategory: { type: String, default: "SMALL", index: true },
    peakHoursStart: String,
    peakHoursEnd: String,
    soundSystemUsed: { type: Boolean, default: false },
    soundStartTime: String,
    soundEndTime: String,
    volunteerCount: { type: Number, default: 0 },
    pandalSizeSqm: Number,
    idolHeightFt: Number,

    fireExtinguishers: { type: Number, default: 0 },
    fireNocNumber: String,
    electricalLoadKw: Number,
    electricalContractor: String,
    emergencyExits: { type: Number, default: 0 },
    cctvCameras: { type: Number, default: 0 },
    firstAidAvailable: { type: Boolean, default: false },
    drinkingWaterAvailable: { type: Boolean, default: false },
    toiletsAvailable: { type: Boolean, default: false },

    policeStation: { ...ref("PoliceStation"), index: true },
    location: locationSchema,

    currentRiskScore: { type: Number, default: 0, index: true },
    currentRiskLevel: { type: String, default: "LOW", index: true },
    locationMismatch: { type: Boolean, default: false },

    activatedAt: Date,
    suspendedAt: Date,
    archivedAt: Date,
  },
  opts,
);

// ---------------------------------------------------------------------------
// Application & approvals
// ---------------------------------------------------------------------------

const documentSchema = new Schema(
  {
    type: { type: String, required: true },
    fileName: String,
    filePath: String,
    mimeType: String,
    sizeBytes: { type: Number, default: 0 },
    uploadedBy: ref("User"),
    verified: { type: Boolean, default: false },
    verifiedBy: ref("User"),
    verifiedAt: Date,
    remarks: String,
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const messageSchema = new Schema(
  {
    sender: ref("User"),
    senderName: { type: String, required: true },
    senderRole: { type: String, required: true },
    body: { type: String, required: true },
    readAt: Date,
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const applicationSchema = new Schema(
  {
    applicationCode: { type: String, required: true, unique: true, index: true },
    pandal: { ...ref("Pandal"), index: true },
    organisation: { ...ref("Organisation"), required: true, index: true },
    submittedBy: { ...ref("User"), required: true },
    status: { type: String, default: "DRAFT", index: true },
    currentStep: { type: Number, default: 1 },
    formData: { type: Schema.Types.Mixed, default: {} },
    submittedAt: Date,
    reviewStartedAt: Date,
    decidedAt: Date,
    decisionRemarks: String,
    // Embedded because both are always read with the application itself.
    documents: [documentSchema],
    messages: [messageSchema],
  },
  opts,
);

const departmentApprovalSchema = new Schema(
  {
    application: { ...ref("Application"), required: true, index: true },
    pandal: { ...ref("Pandal"), index: true },
    department: { ...ref("Department"), required: true, index: true },
    status: { type: String, default: "PENDING", index: true },
    officer: ref("User"),
    remarks: String,
    conditions: String,
    slaDueAt: Date,
    decidedAt: Date,
  },
  opts,
);
// One decision per department per application — enforced by the database.
departmentApprovalSchema.index({ application: 1, department: 1 }, { unique: true });

// ---------------------------------------------------------------------------
// Inspections
// ---------------------------------------------------------------------------

const inspectionItemSchema = new Schema(
  {
    category: String,
    code: String,
    label: String,
    result: { type: String, default: "NA" },
    severity: { type: String, default: "NONE" },
    remarks: String,
  },
  { _id: false },
);

const evidenceSchema = new Schema(
  {
    filePath: String,
    fileName: String,
    mimeType: { type: String, default: "image/jpeg" },
    caption: String,
    source: { type: String, default: "OFFICER" },
    latitude: Number,
    longitude: Number,
    uploadedBy: ref("User"),
    capturedAt: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const inspectionSchema = new Schema(
  {
    inspectionCode: { type: String, required: true, unique: true, index: true },
    pandal: { ...ref("Pandal"), required: true, index: true },
    officer: { ...ref("User"), required: true, index: true },
    complaint: ref("Complaint"),
    type: { type: String, default: "ROUTINE" },
    status: { type: String, default: "SCHEDULED", index: true },
    scheduledAt: Date,
    startedAt: Date,
    completedAt: Date,
    latitude: Number,
    longitude: Number,
    locationVerified: { type: Boolean, default: false },
    locationMismatchM: Number,
    overallResult: String,
    score: { type: Number, default: 0 },
    criticalIssues: { type: Number, default: 0 },
    remarks: String,
    items: [inspectionItemSchema],
    evidence: [evidenceSchema],
  },
  opts,
);

// ---------------------------------------------------------------------------
// Complaints
// ---------------------------------------------------------------------------

const assignmentSchema = new Schema(
  {
    assignedTo: { ...ref("User"), required: true },
    assignedBy: ref("User"),
    assignedToName: String,
    assignedByName: String,
    level: { type: Number, default: 1 },
    status: { type: String, default: "ACTIVE" },
    note: String,
    assignedAt: { type: Date, default: Date.now },
    acceptedAt: Date,
    completedAt: Date,
  },
  { _id: true },
);

const actionSchema = new Schema(
  {
    actor: ref("User"),
    actorName: String,
    actionType: String,
    note: String,
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

/**
 * Missing-person details, section 13.
 *
 * The framework is explicit that this is restricted information: it is routed
 * to authorised personnel and minimised in public disclosure. Nothing here is
 * returned by the citizen-facing tracking endpoint.
 */
const missingPersonSchema = new Schema(
  {
    name: String,
    age: Number,
    gender: String,
    clothing: String,
    lastSeenAt: Date,
    lastSeenPlace: String,
    identifyingMarks: String,
    contactName: String,
    contactPhone: String,
    photoPath: String,
    foundAt: Date,
  },
  { _id: false },
);

const complaintSchema = new Schema(
  {
    complaintCode: { type: String, required: true, unique: true, index: true },
    pandal: { ...ref("Pandal"), index: true },
    category: { type: String, required: true, index: true },
    description: { type: String, required: true },
    priority: { type: String, default: "MEDIUM", index: true },
    status: { type: String, default: "NEW", index: true },
    source: { type: String, default: "QR" },

    citizenName: String,
    citizenPhone: String,
    isAnonymous: { type: Boolean, default: true },

    latitude: Number,
    longitude: Number,
    address: String,

    reportedAt: { type: Date, default: Date.now, index: true },
    acknowledgedAt: Date,
    assignedAt: Date,
    firstResponseAt: Date,
    resolvedAt: Date,
    closedAt: Date,

    slaMinutes: { type: Number, default: 30 },
    slaDueAt: { type: Date, index: true },
    slaBreached: { type: Boolean, default: false },
    escalationLevel: { type: Number, default: 1 },
    escalatedAt: Date,

    resolutionSummary: String,
    resolutionCategory: String,

    trackingToken: { type: String, required: true, unique: true, index: true },

    // Written by the phase-2 classifier. Advisory only: the citizen's own
    // category is never overwritten, so both are kept side by side and an
    // officer decides which is right.
    aiSuggestedCategory: String,
    aiSuggestedPriority: String,
    aiConfidence: Number,
    aiRationale: String,

    // A suspected duplicate still gets its own record and tracking token; the
    // link only lets the control room see one incident instead of ten.
    duplicateOf: ref("Complaint"),
    duplicateScore: Number,
    duplicateReason: String,

    // Section 13. Held on the complaint rather than a separate collection so
    // it inherits the same SLA, assignment and audit trail as any other
    // emergency, and so it disappears with the complaint on retention.
    missingPerson: missingPersonSchema,

    assignments: [assignmentSchema],
    actions: [actionSchema],
    evidence: [evidenceSchema],
  },
  opts,
);

// ---------------------------------------------------------------------------
// Risk, traffic, immersion, resources
// ---------------------------------------------------------------------------

const riskScoreSchema = new Schema(
  {
    pandal: { ...ref("Pandal"), required: true, index: true },
    score: { type: Number, required: true },
    level: { type: String, required: true, index: true },
    factors: { type: Array, default: [] },
    triggerEvent: { type: String, default: "MANUAL" },
    computedBy: { type: String, default: "SYSTEM" },
    computedAt: { type: Date, default: Date.now, index: true },
  },
  opts,
);

const trafficPlanSchema = new Schema(
  {
    pandal: ref("Pandal"),
    title: { type: String, required: true },
    type: { type: String, required: true, index: true },
    description: String,
    city: { type: String, default: "Shivamogga" },
    ward: String,
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    geometry: Schema.Types.Mixed,
    severity: { type: String, default: "MEDIUM" },
    status: { type: String, default: "PLANNED", index: true },
    activeFrom: Date,
    activeTo: Date,
    createdBy: ref("User"),
  },
  opts,
);

/**
 * A camera in the district's existing CCTV estate, section 18.
 *
 * The portal holds the registry and the stream URL only. Frames are never
 * proxied through this server, so the existing video infrastructure remains
 * the system of record and no footage is stored here.
 */
const cctvFeedSchema = new Schema(
  {
    feedCode: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    provider: { type: String, default: "DISTRICT_CCTV" },
    streamUrl: String,
    snapshotUrl: String,
    latitude: Number,
    longitude: Number,
    ward: { type: String, index: true },
    pandal: ref("Pandal"),
    status: { type: String, default: "UNKNOWN", index: true },
    lastHeartbeatAt: Date,
    notes: String,
  },
  opts,
);

const trafficIncidentSchema = new Schema(
  {
    incidentCode: { type: String, required: true, unique: true },
    // Set when the incident arrived from the traffic system rather than an
    // officer. externalRef makes ingest idempotent across ITMS retries.
    source: { type: String, default: "OFFICER", index: true },
    externalRef: { type: String, index: true, sparse: true, unique: true },
    feedCode: String,
    trafficPlan: ref("TrafficPlan"),
    pandal: ref("Pandal"),
    type: { type: String, required: true },
    severity: { type: String, default: "MEDIUM" },
    description: String,
    latitude: Number,
    longitude: Number,
    status: { type: String, default: "OPEN", index: true },
    reportedBy: ref("User"),
    reportedAt: { type: Date, default: Date.now },
    clearedAt: Date,
  },
  opts,
);

const immersionSlotSchema = new Schema(
  {
    slotCode: { type: String, required: true, unique: true },
    date: { type: Date, required: true, index: true },
    startTime: String,
    endTime: String,
    immersionPointName: String,
    latitude: Number,
    longitude: Number,
    capacity: { type: Number, default: 10 },
    allocated: { type: Number, default: 0 },
    status: { type: String, default: "OPEN" },
  },
  opts,
);

/** One checkpoint stop along the immersion route. */
const passScanSchema = new Schema(
  {
    checkpoint: { type: String, required: true },
    scannedAt: { type: Date, default: Date.now },
    officer: ref("User"),
    latitude: Number,
    longitude: Number,
  },
  { _id: true },
);

const immersionPlanSchema = new Schema(
  {
    immersionCode: { type: String, required: true, unique: true, index: true },
    pandal: { ...ref("Pandal"), required: true, unique: true },
    slot: ref("ImmersionSlot"),
    requestedDate: Date,
    vehicleType: String,
    vehicleNumber: String,
    driverName: String,
    driverPhone: String,
    personCount: { type: Number, default: 0 },
    holdingAreaName: String,
    route: Schema.Types.Mixed,
    routeDistanceKm: Number,
    trafficControls: String,
    escortRequired: { type: Boolean, default: false },
    status: { type: String, default: "REGISTERED", index: true },
    policeStatus: { type: String, default: "PENDING" },
    departedAt: Date,
    arrivedAt: Date,
    completedAt: Date,
    remarks: String,

    // Section 14 vehicle pass. Like the pandal QR, the printed copy carries
    // only the code and a token; slot, route and status are read live, so a
    // cancelled immersion is visible at the checkpoint immediately.
    passCode: { type: String, index: true, sparse: true, unique: true },
    passToken: { type: String, select: false },
    passQrDataUrl: String,
    passIssuedAt: Date,
    passVersion: { type: Number, default: 0 },
    passScans: [passScanSchema],
  },
  opts,
);

const emergencyResourceSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    type: { type: String, required: true, index: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    city: { type: String, default: "Shivamogga" },
    ward: String,
    contactPhone: String,
    capacity: Number,
    status: { type: String, default: "AVAILABLE" },
    notes: String,
  },
  opts,
);

// ---------------------------------------------------------------------------
// QR, feedback, notifications, audit
// ---------------------------------------------------------------------------

const qrIdentitySchema = new Schema(
  {
    pandal: { ...ref("Pandal"), required: true, unique: true },
    token: { type: String, required: true, unique: true },
    version: { type: Number, default: 1 },
    publicPath: String,
    qrDataUrl: String,
    status: { type: String, default: "ACTIVE" },
    issuedAt: { type: Date, default: Date.now },
    revokedAt: Date,
    scanCount: { type: Number, default: 0 },
    lastScannedAt: Date,
  },
  opts,
);

const feedbackSchema = new Schema(
  {
    pandal: { ...ref("Pandal"), required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5, index: true },
    comment: String,
    visitorName: String,
    isAnonymous: { type: Boolean, default: true },
  },
  opts,
);

const notificationSchema = new Schema(
  {
    user: { ...ref("User"), index: true },
    targetRole: { type: String, index: true },
    title: { type: String, required: true },
    body: String,
    type: { type: String, default: "INFO" },
    channel: { type: String, default: "IN_APP" },
    entityType: String,
    entityId: String,
    pandal: ref("Pandal"),
    complaint: ref("Complaint"),
    readAt: Date,
  },
  opts,
);

const auditLogSchema = new Schema(
  {
    action: { type: String, required: true, index: true },
    entityType: String,
    entityId: String,
    pandal: { ...ref("Pandal"), index: true },
    complaint: ref("Complaint"),
    actor: { ...ref("User"), index: true },
    actorName: { type: String, default: "SYSTEM" },
    actorRole: String,
    departmentCode: String,
    summary: { type: String, required: true },
    meta: Schema.Types.Mixed,
    ipAddress: String,
    userAgent: String,
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false },
);
auditLogSchema.index({ pandal: 1, createdAt: -1 });

const slaPolicySchema = new Schema(
  {
    priority: { type: String, required: true, unique: true },
    responseMinutes: { type: Number, required: true },
    escalationMinutes: { type: Number, required: true },
    description: String,
  },
  opts,
);

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export const Department = model("Department", departmentSchema);
export const PoliceStation = model("PoliceStation", policeStationSchema);
export const User = model("User", userSchema);
export const Organisation = model("Organisation", organisationSchema);
export const Pandal = model("Pandal", pandalSchema);
export const Application = model("Application", applicationSchema);
export const DepartmentApproval = model("DepartmentApproval", departmentApprovalSchema);
export const Inspection = model("Inspection", inspectionSchema);
export const Complaint = model("Complaint", complaintSchema);
export const RiskScore = model("RiskScore", riskScoreSchema);
export const TrafficPlan = model("TrafficPlan", trafficPlanSchema);
export const TrafficIncident = model("TrafficIncident", trafficIncidentSchema);
export const ImmersionSlot = model("ImmersionSlot", immersionSlotSchema);
export const ImmersionPlan = model("ImmersionPlan", immersionPlanSchema);
export const EmergencyResource = model("EmergencyResource", emergencyResourceSchema);
export const CctvFeed = model("CctvFeed", cctvFeedSchema);
export const QRIdentity = model("QRIdentity", qrIdentitySchema);
export const Feedback = model("Feedback", feedbackSchema);
export const Notification = model("Notification", notificationSchema);
export const AuditLog = model("AuditLog", auditLogSchema);
export const SlaPolicy = model("SlaPolicy", slaPolicySchema);

export type ObjectId = Types.ObjectId;

export async function connectDb(uri: string) {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  return mongoose.connection;
}
