import * as React from "react";
import { api } from "@/lib/api";
import type { Role } from "@/lib/constants";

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

type SessionState = {
  user: SessionUser | null;
  /** True until the first /auth/me has resolved — routes wait for this. */
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ user: SessionUser; redirectTo: string }>;
  signOut: () => Promise<void>;
};

const SessionContext = React.createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<SessionUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  // The cookie is httpOnly, so the only way to know who is signed in is to ask.
  React.useEffect(() => {
    let cancelled = false;
    api
      .get<{ user: SessionUser | null }>("/auth/me")
      .then((data) => {
        if (!cancelled) setUser(data.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = React.useCallback(async (email: string, password: string) => {
    const data = await api.post<{ user: SessionUser; redirectTo: string }>("/auth/login", {
      email,
      password,
    });
    setUser(data.user);
    return data;
  }, []);

  const signOut = React.useCallback(async () => {
    await api.post("/auth/logout").catch(() => undefined);
    setUser(null);
  }, []);

  const value = React.useMemo(
    () => ({ user, loading, signIn, signOut }),
    [user, loading, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const context = React.useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside <SessionProvider>");
  return context;
}

/** The signed-in user, for screens that a guard has already gated. */
export function useUser(): SessionUser {
  const { user } = useSession();
  if (!user) throw new Error("useUser called on a surface with no session");
  return user;
}
