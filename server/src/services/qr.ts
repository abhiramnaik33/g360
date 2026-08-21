import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { Pandal, QRIdentity } from "../models/index.js";
import { QR_STATUS } from "../lib/constants.js";

/**
 * Dynamic QR identity.
 *
 * The printed code encodes a stable public URL plus an authenticity token. The
 * page it opens always re-reads permission status from the database, so a
 * revoked or expired permission is visible the instant it changes — the code
 * itself carries no status.
 */

export function appUrl(): string {
  return (process.env.PUBLIC_APP_URL ?? "http://localhost:5173").replace(/\/$/, "");
}

export function publicPandalPath(pandalCode: string, token: string): string {
  return `/pandal/${encodeURIComponent(pandalCode)}?k=${token}`;
}

export async function generateQrIdentity(pandalId: string) {
  const pandal = await Pandal.findById(pandalId).select("pandalCode").lean();
  if (!pandal) throw new Error(`Pandal ${pandalId} not found`);

  const token = randomBytes(16).toString("hex");
  const path = publicPandalPath(pandal.pandalCode!, token);
  const qrDataUrl = await QRCode.toDataURL(`${appUrl()}${path}`, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 512,
    color: { dark: "#0b1220", light: "#ffffff" },
  });

  const existing = await QRIdentity.findOne({ pandal: pandalId });
  if (existing) {
    // Reissuing bumps the version, which invalidates every printed copy.
    existing.set({
      token,
      publicPath: path,
      qrDataUrl,
      version: (existing.version ?? 1) + 1,
      status: QR_STATUS.ACTIVE,
      issuedAt: new Date(),
      revokedAt: undefined,
    });
    await existing.save();
    return existing;
  }

  return QRIdentity.create({
    pandal: pandalId,
    token,
    publicPath: path,
    qrDataUrl,
    status: QR_STATUS.ACTIVE,
  });
}

export async function revokeQrIdentity(pandalId: string) {
  return QRIdentity.findOneAndUpdate(
    { pandal: pandalId },
    { status: QR_STATUS.REVOKED, revokedAt: new Date() },
    { new: true },
  );
}

/** Fire-and-forget from the public page; a missing QR must never break it. */
export async function registerScan(pandalId: string) {
  await QRIdentity.findOneAndUpdate(
    { pandal: pandalId },
    { $inc: { scanCount: 1 }, $set: { lastScannedAt: new Date() } },
  ).catch(() => undefined);
}
