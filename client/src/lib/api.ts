/**
 * The single door to the API.
 *
 * Every call carries the session cookie (`credentials: "include"`), and every
 * failure arrives as an ApiError carrying the status and the server's own
 * message, so screens never have to unwrap an envelope themselves.
 */

const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Envelope<T> = { ok: true; data: T } | { ok: false; error: string; details?: unknown };

/**
 * Mongo documents arrive with `_id`; every screen in this console was written
 * against `id`. Rather than spelling `_id` through hundreds of JSX expressions,
 * the boundary adds `id` once, on the way in.
 */
function withIds(value: unknown, depth = 0): void {
  if (depth > 12 || value === null || typeof value !== "object") return;

  if (Array.isArray(value)) {
    for (const entry of value) withIds(entry, depth + 1);
    return;
  }

  const record = value as Record<string, unknown>;
  if (record._id !== undefined && record.id === undefined) {
    record.id = String(record._id);
  }
  for (const entry of Object.values(record)) withIds(entry, depth + 1);
}

type Request = Omit<RequestInit, "body"> & { body?: unknown };

async function request<T>(path: string, init: Request = {}): Promise<T> {
  const { body, headers, ...rest } = init;

  const response = await fetch(`${BASE}/api${path}`, {
    ...rest,
    credentials: "include",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let payload: Envelope<T> | null = null;
  try {
    payload = (await response.json()) as Envelope<T>;
  } catch {
    // A gateway error or a dropped connection has no JSON body.
  }

  if (payload && payload.ok === true) withIds(payload.data);

  if (!response.ok || !payload || payload.ok === false) {
    const message =
      payload && payload.ok === false ? payload.error : `Request failed (${response.status})`;
    throw new ApiError(
      message,
      response.status,
      payload && payload.ok === false ? payload.details : undefined,
    );
  }

  return payload.data;
}

/** Appends only the query params that actually carry a value. */
export function query(params: Record<string, string | number | boolean | undefined | null>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

/**
 * A POST that hands back the raw envelope instead of throwing.
 *
 * Action buttons want the failure message inline next to the button rather than
 * an exception, so they use this and read `payload.ok` themselves.
 */
export async function postEnvelope<T = unknown>(
  path: string,
  body?: unknown,
): Promise<Envelope<T>> {
  try {
    return { ok: true, data: await request<T>(path, { method: "POST", body }) };
  } catch (cause) {
    return {
      ok: false,
      error: cause instanceof Error ? cause.message : "Request failed",
      details: cause instanceof ApiError ? cause.details : undefined,
    };
  }
}

/** Reads a File into the data URL the upload endpoints accept. */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that file"));
    reader.readAsDataURL(file);
  });
}
