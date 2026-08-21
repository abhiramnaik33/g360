import type { NextFunction, Request, Response } from "express";
import { readSession, SESSION_COOKIE, type SessionUser } from "../lib/auth.js";
import { HttpError } from "../lib/errors.js";
import { ROLES, type Role } from "../lib/constants.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

/**
 * Capability-based authorisation. Routes ask for a capability, never a role
 * directly, so the matrix can change in exactly one place.
 */
export const CAPABILITIES = {
  VIEW_COMMAND_CENTRE: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER, ROLES.DEPARTMENT_OFFICER],
  VIEW_ANALYTICS: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER],
  VIEW_AUDIT_LOG: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  MANAGE_USERS: [ROLES.SUPER_ADMIN],
  VIEW_ALL_PANDALS: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER, ROLES.DEPARTMENT_OFFICER, ROLES.BEAT_OFFICER],
  ACTIVATE_PANDAL: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  SUSPEND_PANDAL: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  ARCHIVE_PANDAL: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  SUBMIT_APPLICATION: [ROLES.ORGANISER],
  REVIEW_APPLICATION: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER, ROLES.DEPARTMENT_OFFICER],
  DECIDE_DEPARTMENT_APPROVAL: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER, ROLES.DEPARTMENT_OFFICER],
  VIEW_COMPLAINTS: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.TRAFFIC_OFFICER, ROLES.BEAT_OFFICER],
  ASSIGN_COMPLAINT: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  RESPOND_COMPLAINT: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.BEAT_OFFICER, ROLES.TRAFFIC_OFFICER],
  CLOSE_COMPLAINT: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER],
  VIEW_INSPECTIONS: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.BEAT_OFFICER, ROLES.DEPARTMENT_OFFICER],
  CONDUCT_INSPECTION: [ROLES.SUPER_ADMIN, ROLES.POLICE_OFFICER, ROLES.BEAT_OFFICER, ROLES.DEPARTMENT_OFFICER],
  MANAGE_TRAFFIC: [ROLES.SUPER_ADMIN, ROLES.TRAFFIC_OFFICER],
  VIEW_TRAFFIC: [ROLES.SUPER_ADMIN, ROLES.TRAFFIC_OFFICER, ROLES.POLICE_OFFICER, ROLES.BEAT_OFFICER],
  MANAGE_IMMERSION: [ROLES.SUPER_ADMIN, ROLES.TRAFFIC_OFFICER, ROLES.POLICE_OFFICER],
  REGISTER_IMMERSION: [ROLES.ORGANISER],
  USE_FIELD_APP: [ROLES.BEAT_OFFICER, ROLES.POLICE_OFFICER, ROLES.SUPER_ADMIN],
  USE_ORGANISER_PORTAL: [ROLES.ORGANISER],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(user: { role: string } | undefined, capability: Capability): boolean {
  if (!user) return false;
  return (CAPABILITIES[capability] as readonly string[]).includes(user.role);
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
export function attachUser(req: Request, _res: Response, next: NextFunction) {
  req.user = readSession(req.cookies?.[SESSION_COOKIE]) ?? undefined;
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError("Authentication required", 401));
  next();
}

export function requireCapability(capability: Capability) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new HttpError("Authentication required", 401));
    if (!can(req.user, capability)) {
      return next(new HttpError(`Missing capability: ${capability}`, 403));
    }
    next();
  };
}

/**
 * Row-level scoping. Command roles see the district; a police or beat officer
 * sees their own station; an organiser sees only their own pandals.
 */
export function pandalScope(user: SessionUser): Record<string, unknown> {
  switch (user.role) {
    case ROLES.SUPER_ADMIN:
    case ROLES.TRAFFIC_OFFICER:
    case ROLES.DEPARTMENT_OFFICER:
      return {};
    case ROLES.POLICE_OFFICER:
    case ROLES.BEAT_OFFICER:
      return user.policeStationId ? { policeStation: user.policeStationId } : {};
    default:
      return { _id: null };
  }
}
