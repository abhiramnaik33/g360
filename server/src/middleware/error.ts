import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../lib/errors.js";

/** Wraps an async handler so a rejected promise reaches the error middleware. */
export const asyncHandler =
  <T extends Request>(fn: (req: T, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: T, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ ok: false, error: "Not found" });
}

/** Every failure mode returns a predictable shape and never leaks a stack. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(422).json({ ok: false, error: "Validation failed", details: err.issues });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ ok: false, error: err.message, details: err.details });
  }
  if (err && typeof err === "object" && "code" in err && (err as { code: number }).code === 11000) {
    return res.status(409).json({ ok: false, error: "That record already exists" });
  }
  console.error("[api] unhandled error", err);
  return res.status(500).json({ ok: false, error: "Internal server error" });
}
