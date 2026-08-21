import { prisma } from "@/lib/db";
import type { Role } from "@/lib/constants/domain";

/**
 * In-app notification fan-out. The channel field is already in the schema so an
 * SMS/push provider can be attached later without a migration; for the MVP every
 * notification is delivered in-app.
 */

export type NotificationInput = {
  title: string;
  body: string;
  type?: "INFO" | "WARNING" | "CRITICAL";
  userId?: string | null;
  targetRole?: Role | null;
  entityType?: string;
  entityId?: string;
  pandalId?: string | null;
  complaintId?: string | null;
};

export async function notify(input: NotificationInput) {
  return prisma.notification.create({
    data: {
      title: input.title,
      body: input.body,
      type: input.type ?? "INFO",
      channel: "IN_APP",
      userId: input.userId ?? null,
      targetRole: input.targetRole ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      pandalId: input.pandalId ?? null,
      complaintId: input.complaintId ?? null,
    },
  });
}

export async function notifyMany(inputs: NotificationInput[]) {
  if (!inputs.length) return;
  await prisma.notification.createMany({
    data: inputs.map((input) => ({
      title: input.title,
      body: input.body,
      type: input.type ?? "INFO",
      channel: "IN_APP",
      userId: input.userId ?? null,
      targetRole: input.targetRole ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      pandalId: input.pandalId ?? null,
      complaintId: input.complaintId ?? null,
    })),
  });
}

/** Notifications visible to a user: personally addressed plus role broadcasts. */
export async function inboxFor(userId: string, role: Role, limit = 20) {
  return prisma.notification.findMany({
    where: { OR: [{ userId }, { targetRole: role }] },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function unreadCountFor(userId: string, role: Role) {
  return prisma.notification.count({
    where: { OR: [{ userId }, { targetRole: role }], readAt: null },
  });
}
