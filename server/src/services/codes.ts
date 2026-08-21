import { Application, Complaint, ImmersionPlan, Inspection, Pandal, TrafficIncident } from "../models/index.js";
import { CITY } from "../lib/constants.js";
import { pad } from "../lib/utils.js";

/**
 * Human-readable, year-scoped reference numbers.
 *
 * The count gives the next number; the unique index on each code field is what
 * actually prevents a duplicate if two submissions race.
 */

export async function nextApplicationCode(year: number) {
  const prefix = `APP-${CITY.code}-${year}-`;
  const n = await Application.countDocuments({ applicationCode: { $regex: `^${prefix}` } });
  return `${prefix}${pad(n + 1)}`;
}

export async function nextPandalCode(year: number) {
  const prefix = `PND-${CITY.code}-${year}-`;
  const n = await Pandal.countDocuments({ pandalCode: { $regex: `^${prefix}` } });
  return `${prefix}${pad(n + 1)}`;
}

export async function nextComplaintCode(year: number) {
  const prefix = `CMP-${year}-`;
  const n = await Complaint.countDocuments({ complaintCode: { $regex: `^${prefix}` } });
  return `${prefix}${pad(n + 1, 6)}`;
}

export async function nextInspectionCode(year: number) {
  const prefix = `INS-${year}-`;
  const n = await Inspection.countDocuments({ inspectionCode: { $regex: `^${prefix}` } });
  return `${prefix}${pad(n + 1, 6)}`;
}

export async function nextImmersionCode(year: number) {
  const prefix = `IMM-${year}-`;
  const n = await ImmersionPlan.countDocuments({ immersionCode: { $regex: `^${prefix}` } });
  return `${prefix}${pad(n + 1)}`;
}

export async function nextIncidentCode(year: number) {
  const prefix = `INC-${year}-`;
  const n = await TrafficIncident.countDocuments({ incidentCode: { $regex: `^${prefix}` } });
  return `${prefix}${pad(n + 1)}`;
}
