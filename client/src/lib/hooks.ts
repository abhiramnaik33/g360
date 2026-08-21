import * as React from "react";
import { api, ApiError } from "@/lib/api";

type Query<T> = {
  data: T | null;
  error: string | null;
  status: number | null;
  loading: boolean;
  /** Refetch after a mutation — the screen stays on the data it already has. */
  reload: () => void;
};

/**
 * One GET, one screen. The Next build fetched page data on the server; here the
 * same payloads arrive through the API, so every screen shares this hook rather
 * than growing its own effect.
 */
export function useApi<T>(path: string | null): Query<T> {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<number | null>(null);
  const [loading, setLoading] = React.useState(path !== null);
  const [nonce, setNonce] = React.useState(0);

  React.useEffect(() => {
    if (path === null) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .get<T>(path)
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setStatus(200);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "Something went wrong");
        setStatus(cause instanceof ApiError ? cause.status : null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [path, nonce]);

  const reload = React.useCallback(() => setNonce((n) => n + 1), []);

  return { data, error, status, loading, reload };
}

/**
 * A mutation with the two pieces of state every action button needs: whether it
 * is in flight, and what went wrong if it failed.
 */
export function useAction<Args extends unknown[], Result>(
  run: (...args: Args) => Promise<Result>,
) {
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const execute = React.useCallback(
    async (...args: Args): Promise<Result | null> => {
      setPending(true);
      setError(null);
      try {
        return await run(...args);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Something went wrong");
        return null;
      } finally {
        setPending(false);
      }
    },
    [run],
  );

  return { execute, pending, error, setError };
}

/** The browser's position, requested once. Null until the user allows it. */
export function useGeolocation() {
  const [position, setPosition] = React.useState<{ lat: number; lng: number } | null>(null);
  const [denied, setDenied] = React.useState(false);

  React.useEffect(() => {
    if (!navigator.geolocation) {
      setDenied(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => setPosition({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setDenied(true),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  return { position, denied };
}

/** Sets the document title the way the Next `metadata` export used to. */
export function useTitle(title: string) {
  React.useEffect(() => {
    document.title = title === "G-PANDAL 360" ? title : `${title} · G-PANDAL 360`;
  }, [title]);
}
