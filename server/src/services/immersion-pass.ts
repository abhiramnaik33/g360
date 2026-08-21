import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { ImmersionPlan } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { recordAudit } from "./audit.js";
import { appUrl } from "./qr.js";
import { AUDIT_ACTIONS } from "../lib/constants.js";

/**
 * Immersion vehicle pass, section 14 of the framework.
 *
 * A procession vehicle is stopped at checkpoints along an allotted route, and
 * the officer there needs to answer one question in a few seconds under a
 * streetlight: is this vehicle supposed to be here, now, on this road.
 *
 * Like the pandal QR, the printed pass carries only an identifier and a token.
 * Everything else is read live, so a cancelled slot or a rerouted procession is
 * visible the moment it changes rather than at the next reprint.
 */

export function passPath(passCode: string, token: string): string {
  return `/immersion/pass/${encodeURIComponent(passCode)}?k=${token}`;
}

/** Issues, or reissues, the pass for a plan that has been allotted a slot. */
export async function issueVehiclePass(planId: string, user?: SessionUser | null) {
  const plan = await ImmersionPlan.findById(planId);
  if (!plan) throw new HttpError("Immersion plan not found", 404);
  if (!plan.slot) {
    throw new HttpError("Allot a slot before issuing the vehicle pass", 409);
  }

  const passCode = plan.passCode ?? `IMP-${randomBytes(4).toString("hex").toUpperCase()}`;
  const token = randomBytes(16).toString("hex");

  const qrDataUrl = await QRCode.toDataURL(`${appUrl()}${passPath(passCode, token)}`, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 512,
    color: { dark: "#0b1220", light: "#ffffff" },
  });

  plan.set({
    passCode,
    passToken: token,
    passQrDataUrl: qrDataUrl,
    passIssuedAt: new Date(),
    passVersion: (plan.passVersion ?? 0) + 1,
  });
  await plan.save();

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_PASS_ISSUED,
    entityType: "ImmersionPlan",
    entityId: String(plan._id),
    pandalId: plan.pandal ? String(plan.pandal) : null,
    summary: `Vehicle pass ${passCode} issued for ${plan.immersionCode}`,
    actor: user ?? null,
  });

  return plan;
}

export type PassVerification = {
  valid: boolean;
  reason: string;
  pass: {
    passCode: string;
    immersionCode: string;
    status: string;
    pandalName: string | null;
    pandalCode: string | null;
    vehicleType: string | null;
    vehicleNumber: string | null;
    driverName: string | null;
    personCount: number;
    slot: {
      date: string | null;
      startTime: string | null;
      endTime: string | null;
      immersionPointName: string | null;
    } | null;
    holdingAreaName: string | null;
    routeDistanceKm: number | null;
    escortRequired: boolean;
    scans: Array<{ checkpoint: string; scannedAt: string; officerName: string | null }>;
  } | null;
};

/**
 * Reads a pass for the officer at a checkpoint.
 *
 * The token must match, so a guessed pass code reveals nothing. Validity is
 * judged live against the allotted slot rather than stored on the pass: a
 * vehicle arriving hours early is a thing the officer needs told.
 */
export async function verifyVehiclePass(
  passCode: string,
  token: string,
): Promise<PassVerification> {
  // passToken is select:false on the schema, so it must be asked for by name;
  // without this the comparison below reads undefined and every scan fails.
  const plan = await ImmersionPlan.findOne({ passCode })
    .select("+passToken")
    .populate("pandal", "name pandalCode")
    .populate("slot")
    .populate("passScans.officer", "name")
    .lean();

  if (!plan || !plan.passToken || plan.passToken !== token) {
    return { valid: false, reason: "This pass could not be verified", pass: null };
  }

  const pandal = plan.pandal as unknown as { name?: string; pandalCode?: string } | null;
  const slot = plan.slot as unknown as {
    date?: Date;
    startTime?: string;
    endTime?: string;
    immersionPointName?: string;
  } | null;

  let valid = true;
  let reason = "Valid for the allotted slot";

  if (plan.status === "CANCELLED") {
    valid = false;
    reason = "This immersion was cancelled";
  } else if (plan.status === "COMPLETED") {
    valid = false;
    reason = "This immersion is already recorded as completed";
  } else if (slot?.date) {
    // Compared by calendar day: an officer checking at 23:50 for a slot that
    // began at 23:00 should not be told the pass is invalid.
    const slotDay = new Date(slot.date);
    const today = new Date();
    const sameDay =
      slotDay.getFullYear() === today.getFullYear() &&
      slotDay.getMonth() === today.getMonth() &&
      slotDay.getDate() === today.getDate();
    if (!sameDay) {
      valid = false;
      reason = `This pass is for ${slotDay.toDateString()}, not today`;
    }
  }

  return {
    valid,
    reason,
    pass: {
      passCode: String(plan.passCode),
      immersionCode: String(plan.immersionCode),
      status: String(plan.status ?? "REGISTERED"),
      pandalName: pandal?.name ?? null,
      pandalCode: pandal?.pandalCode ?? null,
      vehicleType: plan.vehicleType ?? null,
      vehicleNumber: plan.vehicleNumber ?? null,
      driverName: plan.driverName ?? null,
      personCount: plan.personCount ?? 0,
      slot: slot
        ? {
            date: slot.date ? new Date(slot.date).toISOString() : null,
            startTime: slot.startTime ?? null,
            endTime: slot.endTime ?? null,
            immersionPointName: slot.immersionPointName ?? null,
          }
        : null,
      holdingAreaName: plan.holdingAreaName ?? null,
      routeDistanceKm: plan.routeDistanceKm ?? null,
      escortRequired: Boolean(plan.escortRequired),
      scans: ((plan.passScans ?? []) as unknown as Array<{
        checkpoint?: string;
        scannedAt?: Date;
        officer?: { name?: string } | null;
      }>).map((scan) => ({
        checkpoint: String(scan.checkpoint ?? ""),
        scannedAt: new Date(scan.scannedAt ?? Date.now()).toISOString(),
        officerName: scan.officer?.name ?? null,
      })),
    },
  };
}

/** Records that the vehicle passed a checkpoint. */
export async function recordPassScan(
  passCode: string,
  input: { checkpoint: string; latitude?: number | null; longitude?: number | null },
  user: SessionUser,
) {
  const plan = await ImmersionPlan.findOne({ passCode });
  if (!plan) throw new HttpError("Pass not found", 404);

  plan.passScans.push({
    checkpoint: input.checkpoint,
    scannedAt: new Date(),
    officer: user.id,
    latitude: input.latitude ?? undefined,
    longitude: input.longitude ?? undefined,
  });
  await plan.save();

  await recordAudit({
    action: AUDIT_ACTIONS.IMMERSION_PASS_SCANNED,
    entityType: "ImmersionPlan",
    entityId: String(plan._id),
    pandalId: plan.pandal ? String(plan.pandal) : null,
    summary: `${plan.passCode} scanned at ${input.checkpoint}`,
    actor: user,
  });

  return plan;
}
