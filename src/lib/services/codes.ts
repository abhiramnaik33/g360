import { prisma } from "@/lib/db";
import { CITY } from "@/lib/constants/domain";

/**
 * Human-readable, year-scoped reference numbers.
 *
 * These are derived from a count of existing rows inside the caller's
 * transaction, so a concurrent submission cannot mint the same code twice —
 * the unique index on each code column is the final guard.
 */

type Tx = Pick<typeof prisma, "application" | "pandal" | "complaint" | "safetyInspection" | "immersionPlan" | "trafficIncident">;

function pad(n: number, width = 4): string {
  return String(n).padStart(width, "0");
}

/** APP-SHM-2026-0001 */
export async function nextApplicationCode(tx: Tx, year: number): Promise<string> {
  const prefix = `APP-${CITY.code}-${year}-`;
  const count = await tx.application.count({
    where: { applicationCode: { startsWith: prefix } },
  });
  return `${prefix}${pad(count + 1)}`;
}

/** PND-SHM-2026-0001 */
export async function nextPandalCode(tx: Tx, year: number): Promise<string> {
  const prefix = `PND-${CITY.code}-${year}-`;
  const count = await tx.pandal.count({
    where: { pandalCode: { startsWith: prefix } },
  });
  return `${prefix}${pad(count + 1)}`;
}

/** CMP-2026-000123 */
export async function nextComplaintCode(tx: Tx, year: number): Promise<string> {
  const prefix = `CMP-${year}-`;
  const count = await tx.complaint.count({
    where: { complaintCode: { startsWith: prefix } },
  });
  return `${prefix}${pad(count + 1, 6)}`;
}

/** INS-2026-000012 */
export async function nextInspectionCode(tx: Tx, year: number): Promise<string> {
  const prefix = `INS-${year}-`;
  const count = await tx.safetyInspection.count({
    where: { inspectionCode: { startsWith: prefix } },
  });
  return `${prefix}${pad(count + 1, 6)}`;
}

/** IMM-2026-0001 */
export async function nextImmersionCode(tx: Tx, year: number): Promise<string> {
  const prefix = `IMM-${year}-`;
  const count = await tx.immersionPlan.count({
    where: { immersionCode: { startsWith: prefix } },
  });
  return `${prefix}${pad(count + 1)}`;
}

/** INC-2026-0001 */
export async function nextIncidentCode(tx: Tx, year: number): Promise<string> {
  const prefix = `INC-${year}-`;
  const count = await tx.trafficIncident.count({
    where: { incidentCode: { startsWith: prefix } },
  });
  return `${prefix}${pad(count + 1)}`;
}
