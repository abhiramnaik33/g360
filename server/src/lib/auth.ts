import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type { Role } from "./constants.js";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  departmentCode: string | null;
  policeStationId: string | null;
  policeStationName: string | null;
  badgeNumber: string | null;
  rank: string | null;
  beat: string | null;
};

export const SESSION_COOKIE = "gp360_session";
const TTL_SECONDS = 60 * 60 * 12; // one shift

function secret(): string {
  const value = process.env.JWT_SECRET;
  if (!value || value.length < 32) {
    throw new Error("JWT_SECRET is missing or shorter than 32 characters. Set it in server/.env");
  }
  return value;
}

export const hashPassword = (plain: string) => bcrypt.hash(plain, 10);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

export function signSession(user: SessionUser): string {
  return jwt.sign({ user }, secret(), { expiresIn: TTL_SECONDS, issuer: "g-pandal-360" });
}

export function readSession(token?: string): SessionUser | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, secret(), { issuer: "g-pandal-360" }) as { user: SessionUser };
    return payload.user ?? null;
  } catch {
    return null;
  }
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: TTL_SECONDS * 1000,
};
