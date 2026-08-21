import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/rbac";

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ ok: false, error: message, details }, { status });
}

/**
 * Wraps a route handler so every failure mode returns a predictable shape and
 * never leaks a stack trace to the client.
 */
export function withApi<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof AuthError) {
        return fail(error.message, error.status);
      }
      if (error instanceof ZodError) {
        return fail("Validation failed", 422, error.issues);
      }
      if (error instanceof HttpError) {
        return fail(error.message, error.status, error.details);
      }
      console.error("[api] unhandled error", error);
      return fail("Internal server error", 500);
    }
  };
}

/** Parses JSON body defensively — an empty or malformed body is a 400. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError("Request body must be valid JSON", 400);
  }
}
