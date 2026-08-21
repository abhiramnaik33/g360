import "server-only";
import { redirect } from "next/navigation";
import { getSession, type SessionUser } from "@/lib/auth/session";
import { ROLES, type Role } from "@/lib/constants/domain";

/**
 * Capability-based authorisation. Screens and API routes ask for a capability,
 * never for a role directly, so the role matrix can change in one place.
 */
export const CAPABILITIES = {
  // Command centre
  VIEW_COMMAND_CENTRE: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.TRAFFIC_OFFICER,
    ROLES.DEPARTMENT_OFFICER,
  ],
  VIEW_ANALYTICS: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.TRAFFIC_OFFICER,
  ],
  VIEW_AUDIT_LOG: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  MANAGE_USERS: [ROLES.SUPER_ADMIN],

  // Pandals
  VIEW_ALL_PANDALS: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.TRAFFIC_OFFICER,
    ROLES.DEPARTMENT_OFFICER,
    ROLES.BEAT_OFFICER,
  ],
  ACTIVATE_PANDAL: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  SUSPEND_PANDAL: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  ARCHIVE_PANDAL: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],

  // Applications & approvals
  SUBMIT_APPLICATION: [ROLES.ORGANISER],
  REVIEW_APPLICATION: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.TRAFFIC_OFFICER,
    ROLES.DEPARTMENT_OFFICER,
  ],
  DECIDE_DEPARTMENT_APPROVAL: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.TRAFFIC_OFFICER,
    ROLES.DEPARTMENT_OFFICER,
  ],

  // Complaints
  VIEW_COMPLAINTS: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.TRAFFIC_OFFICER,
    ROLES.BEAT_OFFICER,
  ],
  ASSIGN_COMPLAINT: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  RESPOND_COMPLAINT: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.BEAT_OFFICER,
    ROLES.TRAFFIC_OFFICER,
  ],
  CLOSE_COMPLAINT: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],

  // Inspections
  VIEW_INSPECTIONS: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.BEAT_OFFICER,
    ROLES.DEPARTMENT_OFFICER,
  ],
  CONDUCT_INSPECTION: [
    ROLES.SUPER_ADMIN,
    ROLES.POLICE_OFFICER,
    ROLES.BEAT_OFFICER,
    ROLES.DEPARTMENT_OFFICER,
  ],

  // Traffic & immersion
  MANAGE_TRAFFIC: [ROLES.SUPER_ADMIN, ROLES.TRAFFIC_OFFICER],
  VIEW_TRAFFIC: [
    ROLES.SUPER_ADMIN,
    ROLES.TRAFFIC_OFFICER,
    ROLES.POLICE_OFFICER,
    ROLES.BEAT_OFFICER,
  ],
  MANAGE_IMMERSION: [
    ROLES.SUPER_ADMIN,
    ROLES.TRAFFIC_OFFICER,
    ROLES.POLICE_OFFICER,
  ],
  REGISTER_IMMERSION: [ROLES.ORGANISER],

  // Field app
  USE_FIELD_APP: [ROLES.BEAT_OFFICER, ROLES.POLICE_OFFICER, ROLES.SUPER_ADMIN],

  // Organiser portal
  USE_ORGANISER_PORTAL: [ROLES.ORGANISER],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(
  user: Pick<SessionUser, "role"> | null | undefined,
  capability: Capability,
): boolean {
  if (!user) return false;
  return (CAPABILITIES[capability] as readonly Role[]).includes(user.role);
}

/** Server-component guard: redirects to /login when signed out. */
export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Server-component guard for a capability. */
export async function requireCapability(
  capability: Capability,
): Promise<SessionUser> {
  const session = await requireSession();
  if (!can(session, capability)) redirect("/denied");
  return session;
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/** Route-handler guard. Throws AuthError, which withApi() maps to a response. */
export async function requireApiSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new AuthError("Authentication required", 401);
  return session;
}

export async function requireApiCapability(
  capability: Capability,
): Promise<SessionUser> {
  const session = await requireApiSession();
  if (!can(session, capability)) {
    throw new AuthError(`Missing capability: ${capability}`, 403);
  }
  return session;
}

/**
 * Row-level scoping for pandals. Command roles see everything; a police or beat
 * officer sees their own station; organisers see only their own pandals.
 */
export function pandalScopeFilter(user: SessionUser) {
  switch (user.role) {
    case ROLES.SUPER_ADMIN:
    case ROLES.TRAFFIC_OFFICER:
    case ROLES.DEPARTMENT_OFFICER:
      return {};
    case ROLES.POLICE_OFFICER:
    case ROLES.BEAT_OFFICER:
      return user.policeStationId
        ? { policeStationId: user.policeStationId }
        : {};
    case ROLES.ORGANISER:
      return { organisation: { ownerUserId: user.id } };
    default:
      return { id: "__none__" };
  }
}
