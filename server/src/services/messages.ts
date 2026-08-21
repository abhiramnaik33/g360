import { Application } from "../models/index.js";
import { HttpError } from "../lib/errors.js";
import type { SessionUser } from "../lib/auth.js";
import { notify, recordAudit } from "./audit.js";
import { AUDIT_ACTIONS, ROLES } from "../lib/constants.js";

/**
 * The conversation between the reviewing officer and the host.
 *
 * This exists so a query can be settled without rejecting the application.
 * Both sides write into the same thread; the other side is notified.
 */
export async function sendApplicationMessage(
  applicationId: string,
  body: string,
  sender: SessionUser,
) {
  const application = await Application.findById(applicationId).populate("organisation", "name owner");
  if (!application) throw new HttpError("Application not found", 404);

  const org = application.organisation as unknown as { name: string; owner: unknown } | null;
  const isHost = String(org?.owner) === sender.id;
  if (sender.role === ROLES.ORGANISER && !isHost) {
    throw new HttpError("This application does not belong to you", 403);
  }

  application.messages.push({
    sender: sender.id,
    senderName: sender.name,
    senderRole: sender.role,
    body: body.trim(),
    createdAt: new Date(),
  } as never);
  await application.save();

  await recordAudit({
    action: AUDIT_ACTIONS.MESSAGE_SENT,
    entityType: "Application",
    entityId: applicationId,
    pandalId: application.pandal ? String(application.pandal) : null,
    summary: `${sender.name} messaged ${isHost ? "the reviewing officer" : "the host"} about ${application.applicationCode}`,
    actor: { id: sender.id, name: sender.name, role: sender.role },
  });

  if (isHost) {
    await notify({
      title: `Host replied — ${application.applicationCode}`,
      body: body.slice(0, 160),
      targetRole: ROLES.POLICE_OFFICER,
      entityType: "Application",
      entityId: applicationId,
      pandalId: application.pandal ? String(application.pandal) : null,
    });
  } else if (org?.owner) {
    await notify({
      title: `Message from ${sender.name}`,
      body: body.slice(0, 160),
      type: "WARNING",
      userId: String(org.owner),
      entityType: "Application",
      entityId: applicationId,
      pandalId: application.pandal ? String(application.pandal) : null,
    });
  }

  return application.messages[application.messages.length - 1];
}
