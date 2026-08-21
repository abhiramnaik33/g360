import * as React from "react";
import { useNavigate } from "react-router-dom";

/**
 * A router shim shaped like the one the console was written against.
 *
 * `refresh()` is the interesting one: in the Next build it re-ran the server
 * component that produced the screen. Here it bumps a nonce that keys the
 * routed subtree, so the screen remounts and every `useApi` on it refetches —
 * the same observable behaviour without the server round trip.
 */

const RefreshContext = React.createContext<{ nonce: number; refresh: () => void }>({
  nonce: 0,
  refresh: () => undefined,
});

export function RefreshProvider({
  children,
}: {
  children: (nonce: number) => React.ReactNode;
}) {
  const [nonce, setNonce] = React.useState(0);
  const refresh = React.useCallback(() => setNonce((n) => n + 1), []);
  const value = React.useMemo(() => ({ nonce, refresh }), [nonce, refresh]);

  return (
    <RefreshContext.Provider value={value}>{children(nonce)}</RefreshContext.Provider>
  );
}

export function useRefresh() {
  return React.useContext(RefreshContext).refresh;
}

export function useRouter() {
  const navigate = useNavigate();
  const refresh = useRefresh();

  return React.useMemo(
    () => ({
      push: (to: string) => navigate(to),
      replace: (to: string) => navigate(to, { replace: true }),
      back: () => navigate(-1),
      refresh,
    }),
    [navigate, refresh],
  );
}
