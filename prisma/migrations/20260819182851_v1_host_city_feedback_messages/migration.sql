-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "visitorName" TEXT,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Feedback_pandalId_fkey" FOREIGN KEY ("pandalId") REFERENCES "Pandal" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ApplicationMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "applicationId" TEXT NOT NULL,
    "senderUserId" TEXT,
    "senderName" TEXT NOT NULL,
    "senderRole" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "readAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApplicationMessage_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ApplicationMessage_senderUserId_fkey" FOREIGN KEY ("senderUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PandalLocation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pandalId" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "address" TEXT NOT NULL,
    "landmark" TEXT,
    "city" TEXT NOT NULL DEFAULT 'Shivamogga',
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
INSERT INTO "new_PandalLocation" ("accessWidthM", "address", "beat", "createdAt", "id", "landmark", "latitude", "longitude", "mismatchDistanceM", "nearSensitiveLocation", "pandalId", "policeStationName", "roadType", "sensitiveLocationNote", "updatedAt", "verifiedAt", "verifiedLatitude", "verifiedLongitude", "ward", "zone") SELECT "accessWidthM", "address", "beat", "createdAt", "id", "landmark", "latitude", "longitude", "mismatchDistanceM", "nearSensitiveLocation", "pandalId", "policeStationName", "roadType", "sensitiveLocationNote", "updatedAt", "verifiedAt", "verifiedLatitude", "verifiedLongitude", "ward", "zone" FROM "PandalLocation";
DROP TABLE "PandalLocation";
ALTER TABLE "new_PandalLocation" RENAME TO "PandalLocation";
CREATE UNIQUE INDEX "PandalLocation_pandalId_key" ON "PandalLocation"("pandalId");
CREATE INDEX "PandalLocation_ward_idx" ON "PandalLocation"("ward");
CREATE INDEX "PandalLocation_city_idx" ON "PandalLocation"("city");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Feedback_pandalId_createdAt_idx" ON "Feedback"("pandalId", "createdAt");

-- CreateIndex
CREATE INDEX "Feedback_rating_idx" ON "Feedback"("rating");

-- CreateIndex
CREATE INDEX "ApplicationMessage_applicationId_createdAt_idx" ON "ApplicationMessage"("applicationId", "createdAt");
