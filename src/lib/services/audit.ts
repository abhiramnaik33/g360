import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";
import type { AuditAction } from "@/lib/constants/domain";

type Db = typeof prisma;

export type AuditInput = {
  action: AuditAction;
  entityType: string;
  entityId: string;
  summary: string;
  pandalId?: string | null;
  complaintId?: string | null;
  departmentCode?: string | null;
  actor?: SessionUser | null;
  /** Use when the actor is not a signed-in user (citizen QR report, cron job). */
  actorName?: string;
  /** Role to attribute the action to when there is no session — e.g. a host
   *  registering through the public form before their account can sign in. */
  actorRole?: string;
  meta?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
};

/**
 * Single write path for the audit trail. The Pandal 360 activity timeline and
 * the /audit-logs screen both read from this table, so every workflow step must
 * record here rather than logging ad hoc.
 */
export async function recordAudit(
  input: AuditInput,
  client: Db | Parameters<Parameters<Db["$transaction"]>[0]>[0] = prisma,
) {
  return client.auditLog.create({
    data: {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      pandalId: input.pandalId ?? null,
      complaintId: input.complaintId ?? null,
      actorUserId: input.actor?.id ?? null,
      actorName: input.actor?.name ?? input.actorName ?? "SYSTEM",
      actorRole: input.actor?.role ?? input.actorRole ?? null,
      departmentCode: input.departmentCode ?? input.actor?.departmentCode ?? null,
      summary: input.summary,
      metaJson: input.meta ? JSON.stringify(input.meta) : null,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}

/** Request metadata for audit rows written from route handlers. */
export function requestMeta(request: Request) {
  return {
    ipAddress:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: request.headers.get("user-agent"),
  };
}
