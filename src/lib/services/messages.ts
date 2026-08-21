import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import { HttpError } from "@/lib/api";
import { recordAudit } from "@/lib/services/audit";
import { notify } from "@/lib/services/notifications";
import { AUDIT_ACTIONS, ROLES } from "@/lib/constants/domain";

/**
 * The conversation between the reviewing officer and the host.
 *
 * This exists so a query ("your site plan is unreadable", "which side of the
 * road exactly?") can be settled without rejecting the application. Both sides
 * write into the same thread; the other side is notified.
 */

export async function sendApplicationMessage(
  applicationId: string,
  body: string,
  sender: SessionUser,
) {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      organisation: { select: { name: true, ownerUserId: true } },
      pandal: { select: { id: true, name: true } },
    },
  });
  if (!application) throw new HttpError("Application not found", 404);

  const isHost = sender.id === application.organisation.ownerUserId;
  if (sender.role === ROLES.ORGANISER && !isHost) {
    throw new HttpError("This application does not belong to you", 403);
  }

  const message = await prisma.applicationMessage.create({
    data: {
      applicationId,
      senderUserId: sender.id,
      senderName: sender.name,
      senderRole: sender.role,
      body: body.trim(),
    },
  });

  await recordAudit({
    action: AUDIT_ACTIONS.MESSAGE_SENT,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandalId,
    summary: `${sender.name} messaged ${isHost ? "the reviewing officer" : "the host"} about ${application.applicationCode}`,
    actor: sender,
  });

  // Notify the other side of the conversation.
  if (isHost) {
    await notify({
      title: `Host replied — ${application.applicationCode}`,
      body: body.slice(0, 160),
      type: "INFO",
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "Application",
      entityId: applicationId,
      pandalId: application.pandalId,
    });
  } else {
    await notify({
      title: `Message from ${sender.name}`,
      body: body.slice(0, 160),
      type: "WARNING",
      userId: application.organisation.ownerUserId,
      entityType: "Application",
      entityId: applicationId,
      pandalId: application.pandalId,
    });
  }

  return message;
}

export async function getApplicationThread(applicationId: string) {
  return prisma.applicationMessage.findMany({
    where: { applicationId },
    orderBy: { createdAt: "asc" },
  });
}
