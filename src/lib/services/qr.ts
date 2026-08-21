import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { QR_STATUS } from "@/lib/constants/domain";

/**
 * Dynamic QR identity.
 *
 * The printed QR encodes a stable public URL plus an authenticity token. The
 * page it opens always re-reads permission status from the database, so a
 * revoked or expired permission is visible the instant it changes — the code
 * itself carries no status.
 */

export function appUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
}

export function publicPandalPath(pandalCode: string, token: string): string {
  return `/pandal/${encodeURIComponent(pandalCode)}?k=${token}`;
}

export async function generateQrIdentity(pandalId: string) {
  const pandal = await prisma.pandal.findUnique({
    where: { id: pandalId },
    select: { pandalCode: true },
  });
  if (!pandal) throw new Error(`Pandal ${pandalId} not found`);

  const existing = await prisma.qRIdentity.findUnique({ where: { pandalId } });
  const token = randomBytes(16).toString("hex");
  const path = publicPandalPath(pandal.pandalCode, token);
  const dataUrl = await QRCode.toDataURL(`${appUrl()}${path}`, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 512,
    color: { dark: "#0b1220", light: "#ffffff" },
  });

  if (existing) {
    return prisma.qRIdentity.update({
      where: { pandalId },
      data: {
        token,
        publicPath: path,
        qrDataUrl: dataUrl,
        version: existing.version + 1,
        status: QR_STATUS.ACTIVE,
        issuedAt: new Date(),
        revokedAt: null,
      },
    });
  }

  return prisma.qRIdentity.create({
    data: {
      pandalId,
      token,
      publicPath: path,
      qrDataUrl: dataUrl,
      status: QR_STATUS.ACTIVE,
    },
  });
}

export async function revokeQrIdentity(pandalId: string) {
  return prisma.qRIdentity.update({
    where: { pandalId },
    data: { status: QR_STATUS.REVOKED, revokedAt: new Date() },
  });
}

/** Records a scan. Fire-and-forget from the public page. */
export async function registerScan(pandalId: string) {
  await prisma.qRIdentity
    .update({
      where: { pandalId },
      data: { scanCount: { increment: 1 }, lastScannedAt: new Date() },
    })
    .catch(() => {
      /* a missing QR identity must never break the public page */
    });
}
