-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "level" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isApprovalAuthority" BOOLEAN NOT NULL DEFAULT true,
    "contactPhone" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PoliceStation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ward" TEXT NOT NULL,
    "zone" TEXT,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "contactPhone" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "departmentId" TEXT,
    "policeStationId" TEXT,
    "badgeNumber" TEXT,
    "rank" TEXT,
    "beat" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "User_policeStationId_fkey" FOREIGN KEY ("policeStationId") REFERENCES "PoliceStation" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Organisation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "registrationNumber" TEXT,
    "type" TEXT NOT NULL,
    "establishedYear" INTEGER,
    "address" TEXT NOT NULL,
    "ward" TEXT,
    "presidentName" TEXT NOT NULL,
    "presidentPhone" TEXT NOT NULL,
    "secretaryName" TEXT,
    "secretaryPhone" TEXT,
    "email" TEXT,
    "ownerUserId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Organisation_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Pandal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organisationId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "year" INTEGER NOT NULL,
    "festivalStartDate" DATETIME,
    "festivalEndDate" DATETIME,
    "permissionValidFrom" DATETIME,
    "permissionValidTo" DATETIME,
    "expectedDailyFootfall" INTEGER NOT NULL DEFAULT 0,
    "peakHoursStart" TEXT,
    "peakHoursEnd" TEXT,
    "soundSystemUsed" BOOLEAN NOT NULL DEFAULT false,
    "soundStartTime" TEXT,
    "soundEndTime" TEXT,
    "volunteerCount" INTEGER NOT NULL DEFAULT 0,
    "pandalSizeSqm" REAL,
    "idolHeightFt" REAL,
    "fireExtinguishers" INTEGER NOT NULL DEFAULT 0,
    "fireNocNumber" TEXT,
    "electricalLoadKw" REAL,
    "electricalContractor" TEXT,
    "emergencyExits" INTEGER NOT NULL DEFAULT 0,
    "cctvCameras" INTEGER NOT NULL DEFAULT 0,
    "firstAidAvailable" BOOLEAN NOT NULL DEFAULT false,
    "drinkingWaterAvailable" BOOLEAN NOT NULL DEFAULT false,
    "toiletsAvailable" BOOLEAN NOT NULL DEFAULT false,
    "policeStationId" TEXT,
    "currentRiskScore" INTEGER NOT NULL DEFAULT 0,
    "currentRiskLevel" TEXT NOT NULL DEFAULT 'LOW',
    "locationMismatch" BOOLEAN NOT NULL DEFAULT false,
    "activatedAt" DATETIME,
    "suspendedAt" DATETIME,
    "archivedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Pandal_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Pandal_policeStationId_fkey" FOREIGN KEY ("policeStationId") REFERENCES "PoliceStation" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PandalLocation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalId" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "address" TEXT NOT NULL,
    "landmark" TEXT,
    "ward" TEXT NOT NULL,
    "zone" TEXT,
    "policeStationName" TEXT,
    "beat" TEXT,
    "roadType" TEXT NOT NULL DEFAULT 'INTERNAL_ROAD',
    "accessWidthM" REAL,
    "nearSensitiveLocation" BOOLEAN NOT NULL DEFAULT false,
    "sensitiveLocationNote" TEXT,
    "verifiedLatitude" REAL,
    "verifiedLongitude" REAL,
    "verifiedAt" DATETIME,
    "mismatchDistanceM" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PandalLocation_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Application" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "applicationCode" TEXT NOT NULL,
    "pandalId" TEXT,
    "organisationId" TEXT NOT NULL,
    "submittedByUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "currentStep" INTEGER NOT NULL DEFAULT 1,
    "formData" TEXT NOT NULL DEFAULT '{}',
    "submittedAt" DATETIME,
    "reviewStartedAt" DATETIME,
    "decidedAt" DATETIME,
    "decisionRemarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Application_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Application_organisationId_fkey" FOREIGN KEY ("organisationId") REFERENCES "Organisation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Application_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "applicationId" TEXT,
    "pandalId" TEXT,
    "type" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "uploadedByUserId" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "verifiedByUserId" TEXT,
    "verifiedAt" DATETIME,
    "remarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Document_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Document_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Document_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Document_verifiedByUserId_fkey" FOREIGN KEY ("verifiedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DepartmentApproval" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalId" TEXT,
    "applicationId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "officerUserId" TEXT,
    "remarks" TEXT,
    "conditions" TEXT,
    "slaDueAt" DATETIME,
    "decidedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DepartmentApproval_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "DepartmentApproval_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DepartmentApproval_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DepartmentApproval_officerUserId_fkey" FOREIGN KEY ("officerUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SafetyInspection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "inspectionCode" TEXT NOT NULL,
    "pandalId" TEXT NOT NULL,
    "officerUserId" TEXT NOT NULL,
    "complaintId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'ROUTINE',
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "scheduledAt" DATETIME,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "latitude" REAL,
    "longitude" REAL,
    "locationVerified" BOOLEAN NOT NULL DEFAULT false,
    "locationMismatchM" REAL,
    "overallResult" TEXT,
    "score" INTEGER NOT NULL DEFAULT 0,
    "criticalIssues" INTEGER NOT NULL DEFAULT 0,
    "remarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SafetyInspection_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SafetyInspection_officerUserId_fkey" FOREIGN KEY ("officerUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SafetyInspection_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InspectionItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "inspectionId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "result" TEXT NOT NULL DEFAULT 'NA',
    "severity" TEXT NOT NULL DEFAULT 'NONE',
    "remarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InspectionItem_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "SafetyInspection" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InspectionEvidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "inspectionId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'image/jpeg',
    "caption" TEXT,
    "latitude" REAL,
    "longitude" REAL,
    "capturedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploadedByUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InspectionEvidence_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "SafetyInspection" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InspectionEvidence_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Complaint" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "complaintCode" TEXT NOT NULL,
    "pandalId" TEXT,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "source" TEXT NOT NULL DEFAULT 'QR',
    "citizenName" TEXT,
    "citizenPhone" TEXT,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT true,
    "latitude" REAL,
    "longitude" REAL,
    "address" TEXT,
    "reportedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" DATETIME,
    "assignedAt" DATETIME,
    "firstResponseAt" DATETIME,
    "resolvedAt" DATETIME,
    "closedAt" DATETIME,
    "slaMinutes" INTEGER NOT NULL DEFAULT 30,
    "slaDueAt" DATETIME NOT NULL,
    "slaBreached" BOOLEAN NOT NULL DEFAULT false,
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "escalatedAt" DATETIME,
    "resolutionSummary" TEXT,
    "resolutionCategory" TEXT,
    "citizenTrackingToken" TEXT NOT NULL,
    "aiSuggestedCategory" TEXT,
    "aiConfidence" REAL,
    "duplicateOfId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Complaint_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ComplaintAssignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "complaintId" TEXT NOT NULL,
    "assignedToUserId" TEXT NOT NULL,
    "assignedByUserId" TEXT,
    "level" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,
    "assignedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" DATETIME,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ComplaintAssignment_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ComplaintAssignment_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ComplaintAssignment_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ComplaintEvidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "complaintId" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'CITIZEN',
    "filePath" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'image/jpeg',
    "caption" TEXT,
    "latitude" REAL,
    "longitude" REAL,
    "uploadedByUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ComplaintEvidence_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ComplaintEvidence_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ComplaintAction" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "complaintId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ComplaintAction_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ComplaintAction_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SlaPolicy" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "priority" TEXT NOT NULL,
    "responseMinutes" INTEGER NOT NULL,
    "escalationMinutes" INTEGER NOT NULL,
    "description" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "RiskScore" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "level" TEXT NOT NULL,
    "factorsJson" TEXT NOT NULL DEFAULT '[]',
    "triggerEvent" TEXT NOT NULL DEFAULT 'MANUAL',
    "computedBy" TEXT NOT NULL DEFAULT 'SYSTEM',
    "computedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RiskScore_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TrafficPlan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalId" TEXT,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "description" TEXT,
    "ward" TEXT,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "geometryJson" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "activeFrom" DATETIME,
    "activeTo" DATETIME,
    "createdByUserId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TrafficPlan_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "TrafficPlan_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TrafficIncident" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "incidentCode" TEXT NOT NULL,
    "trafficPlanId" TEXT,
    "pandalId" TEXT,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "description" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "reportedByUserId" TEXT,
    "reportedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clearedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TrafficIncident_trafficPlanId_fkey" FOREIGN KEY ("trafficPlanId") REFERENCES "TrafficPlan" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "TrafficIncident_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "TrafficIncident_reportedByUserId_fkey" FOREIGN KEY ("reportedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ImmersionSlot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slotCode" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "immersionPointName" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 10,
    "allocated" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ImmersionPlan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "immersionCode" TEXT NOT NULL,
    "pandalId" TEXT NOT NULL,
    "slotId" TEXT,
    "requestedDate" DATETIME NOT NULL,
    "vehicleType" TEXT NOT NULL,
    "vehicleNumber" TEXT,
    "driverName" TEXT,
    "driverPhone" TEXT,
    "personCount" INTEGER NOT NULL DEFAULT 0,
    "holdingAreaName" TEXT,
    "routeJson" TEXT,
    "routeDistanceKm" REAL,
    "trafficControls" TEXT,
    "escortRequired" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'REGISTERED',
    "policeStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "departedAt" DATETIME,
    "arrivedAt" DATETIME,
    "completedAt" DATETIME,
    "remarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ImmersionPlan_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ImmersionPlan_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "ImmersionSlot" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EmergencyResource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "ward" TEXT,
    "contactPhone" TEXT,
    "capacity" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "QRIdentity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "publicPath" TEXT NOT NULL,
    "qrDataUrl" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "issuedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" DATETIME,
    "scanCount" INTEGER NOT NULL DEFAULT 0,
    "lastScannedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "QRIdentity_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "targetRole" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'INFO',
    "channel" TEXT NOT NULL DEFAULT 'IN_APP',
    "entityType" TEXT,
    "entityId" TEXT,
    "pandalId" TEXT,
    "complaintId" TEXT,
    "readAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Notification_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Notification_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "pandalId" TEXT,
    "complaintId" TEXT,
    "actorUserId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT 'SYSTEM',
    "actorRole" TEXT,
    "departmentCode" TEXT,
    "summary" TEXT NOT NULL,
    "metaJson" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditLog_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_code_key" ON "Role"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PoliceStation_code_key" ON "PoliceStation"("code");

-- CreateIndex
CREATE INDEX "PoliceStation_ward_idx" ON "PoliceStation"("ward");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_role_idx" ON "User"("role");

-- CreateIndex
CREATE INDEX "User_policeStationId_idx" ON "User"("policeStationId");

-- CreateIndex
CREATE INDEX "User_departmentId_idx" ON "User"("departmentId");

-- CreateIndex
CREATE INDEX "Organisation_ownerUserId_idx" ON "Organisation"("ownerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Pandal_pandalCode_key" ON "Pandal"("pandalCode");

-- CreateIndex
CREATE INDEX "Pandal_status_idx" ON "Pandal"("status");

-- CreateIndex
CREATE INDEX "Pandal_currentRiskLevel_idx" ON "Pandal"("currentRiskLevel");

-- CreateIndex
CREATE INDEX "Pandal_policeStationId_idx" ON "Pandal"("policeStationId");

-- CreateIndex
CREATE INDEX "Pandal_year_idx" ON "Pandal"("year");

-- CreateIndex
CREATE UNIQUE INDEX "PandalLocation_pandalId_key" ON "PandalLocation"("pandalId");

-- CreateIndex
CREATE INDEX "PandalLocation_ward_idx" ON "PandalLocation"("ward");

-- CreateIndex
CREATE UNIQUE INDEX "Application_applicationCode_key" ON "Application"("applicationCode");

-- CreateIndex
CREATE UNIQUE INDEX "Application_pandalId_key" ON "Application"("pandalId");

-- CreateIndex
CREATE INDEX "Application_status_idx" ON "Application"("status");

-- CreateIndex
CREATE INDEX "Application_organisationId_idx" ON "Application"("organisationId");

-- CreateIndex
CREATE INDEX "Document_applicationId_idx" ON "Document"("applicationId");

-- CreateIndex
CREATE INDEX "Document_pandalId_idx" ON "Document"("pandalId");

-- CreateIndex
CREATE INDEX "DepartmentApproval_status_idx" ON "DepartmentApproval"("status");

-- CreateIndex
CREATE INDEX "DepartmentApproval_pandalId_idx" ON "DepartmentApproval"("pandalId");

-- CreateIndex
CREATE UNIQUE INDEX "DepartmentApproval_applicationId_departmentId_key" ON "DepartmentApproval"("applicationId", "departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "SafetyInspection_inspectionCode_key" ON "SafetyInspection"("inspectionCode");

-- CreateIndex
CREATE INDEX "SafetyInspection_pandalId_idx" ON "SafetyInspection"("pandalId");

-- CreateIndex
CREATE INDEX "SafetyInspection_status_idx" ON "SafetyInspection"("status");

-- CreateIndex
CREATE INDEX "SafetyInspection_officerUserId_idx" ON "SafetyInspection"("officerUserId");

-- CreateIndex
CREATE INDEX "InspectionItem_inspectionId_idx" ON "InspectionItem"("inspectionId");

-- CreateIndex
CREATE INDEX "InspectionEvidence_inspectionId_idx" ON "InspectionEvidence"("inspectionId");

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_complaintCode_key" ON "Complaint"("complaintCode");

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_citizenTrackingToken_key" ON "Complaint"("citizenTrackingToken");

-- CreateIndex
CREATE INDEX "Complaint_status_idx" ON "Complaint"("status");

-- CreateIndex
CREATE INDEX "Complaint_priority_idx" ON "Complaint"("priority");

-- CreateIndex
CREATE INDEX "Complaint_pandalId_idx" ON "Complaint"("pandalId");

-- CreateIndex
CREATE INDEX "Complaint_category_idx" ON "Complaint"("category");

-- CreateIndex
CREATE INDEX "Complaint_reportedAt_idx" ON "Complaint"("reportedAt");

-- CreateIndex
CREATE INDEX "ComplaintAssignment_complaintId_idx" ON "ComplaintAssignment"("complaintId");

-- CreateIndex
CREATE INDEX "ComplaintAssignment_assignedToUserId_idx" ON "ComplaintAssignment"("assignedToUserId");

-- CreateIndex
CREATE INDEX "ComplaintAssignment_status_idx" ON "ComplaintAssignment"("status");

-- CreateIndex
CREATE INDEX "ComplaintEvidence_complaintId_idx" ON "ComplaintEvidence"("complaintId");

-- CreateIndex
CREATE INDEX "ComplaintAction_complaintId_idx" ON "ComplaintAction"("complaintId");

-- CreateIndex
CREATE UNIQUE INDEX "SlaPolicy_priority_key" ON "SlaPolicy"("priority");

-- CreateIndex
CREATE INDEX "RiskScore_pandalId_computedAt_idx" ON "RiskScore"("pandalId", "computedAt");

-- CreateIndex
CREATE INDEX "RiskScore_level_idx" ON "RiskScore"("level");

-- CreateIndex
CREATE INDEX "TrafficPlan_type_idx" ON "TrafficPlan"("type");

-- CreateIndex
CREATE INDEX "TrafficPlan_status_idx" ON "TrafficPlan"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TrafficIncident_incidentCode_key" ON "TrafficIncident"("incidentCode");

-- CreateIndex
CREATE INDEX "TrafficIncident_status_idx" ON "TrafficIncident"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ImmersionSlot_slotCode_key" ON "ImmersionSlot"("slotCode");

-- CreateIndex
CREATE INDEX "ImmersionSlot_date_idx" ON "ImmersionSlot"("date");

-- CreateIndex
CREATE UNIQUE INDEX "ImmersionPlan_immersionCode_key" ON "ImmersionPlan"("immersionCode");

-- CreateIndex
CREATE UNIQUE INDEX "ImmersionPlan_pandalId_key" ON "ImmersionPlan"("pandalId");

-- CreateIndex
CREATE INDEX "ImmersionPlan_status_idx" ON "ImmersionPlan"("status");

-- CreateIndex
CREATE INDEX "ImmersionPlan_slotId_idx" ON "ImmersionPlan"("slotId");

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyResource_code_key" ON "EmergencyResource"("code");

-- CreateIndex
CREATE INDEX "EmergencyResource_type_idx" ON "EmergencyResource"("type");

-- CreateIndex
CREATE UNIQUE INDEX "QRIdentity_pandalId_key" ON "QRIdentity"("pandalId");

-- CreateIndex
CREATE UNIQUE INDEX "QRIdentity_token_key" ON "QRIdentity"("token");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_targetRole_idx" ON "Notification"("targetRole");

-- CreateIndex
CREATE INDEX "AuditLog_pandalId_createdAt_idx" ON "AuditLog"("pandalId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_idx" ON "AuditLog"("actorUserId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");
