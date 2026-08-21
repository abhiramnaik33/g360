import { AuditLog, Notification } from "../models/index.js";
import type { AuditAction, Role } from "../lib/constants.js";

export type Actor = {
  id?: string;
  name?: string;
  role?: string;
  departmentCode?: string | null;
} | null;

/**
 * Single write path for the audit trail. The Pandal 360 timeline and the
 * /audit-logs screen both read these rows, so every workflow step records here
 * rather than logging ad hoc.
 */
export async function recordAudit(input: {
  action: AuditAction;
  entityType: string;
  entityId: string;
  summary: string;
  pandalId?: string | null;
  complaintId?: string | null;
  departmentCode?: string | null;
  actor?: Actor;
  actorName?: string;
  actorRole?: string;
  meta?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  return AuditLog.create({
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    pandal: input.pandalId ?? undefined,
    complaint: input.complaintId ?? undefined,
    actor: input.actor?.id ?? undefined,
    actorName: input.actor?.name ?? input.actorName ?? "SYSTEM",
    actorRole: input.actor?.role ?? input.actorRole ?? undefined,
    departmentCode: input.departmentCode ?? input.actor?.departmentCode ?? undefined,
    summary: input.summary,
    meta: input.meta,
    ipAddress: input.ipAddress ?? undefined,
    userAgent: input.userAgent ?? undefined,
  });
}

export async function notify(input: {
  title: string;
  body: string;
  type?: "INFO" | "WARNING" | "CRITICAL";
  userId?: string | null;
  targetRole?: Role | null;
  entityType?: string;
  entityId?: string;
  pandalId?: string | null;
  complaintId?: string | null;
}) {
  return Notification.create({
    title: input.title,
    body: input.body,
    type: input.type ?? "INFO",
    channel: "IN_APP",
    user: input.userId ?? undefined,
    targetRole: input.targetRole ?? undefined,
    entityType: input.entityType,
    entityId: input.entityId,
    pandal: input.pandalId ?? undefined,
    complaint: input.complaintId ?? undefined,
  });
}
