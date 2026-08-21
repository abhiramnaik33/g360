import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSession } from "@/lib/session";
import { can, homeFor, type Capability } from "@/lib/rbac";
import { ROLES } from "@/lib/constants";

/**
 * Route guards.
 *
 * These replace the edge proxy of the Next build: they answer "may this user
 * reach this screen at all?" and leave the fine-grained checks to the API,
 * which is still the only authority. A guard therefore never grants access —
 * it only avoids rendering a screen whose data the API would refuse.
 */

function Waiting() {
  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-cmd-dim">
      Checking your session…
    </div>
  );
}

/** Requires any session; sends a signed-out visitor to /login with a return path. */
export function RequireSession({ children }: { children?: React.ReactNode }) {
  const { user, loading } = useSession();
  const location = useLocation();

  if (loading) return <Waiting />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children ?? <Outlet />}</>;
}

/** Requires a capability; anyone else lands on /denied. */
export function RequireCapability({
  capability,
  children,
}: {
  capability: Capability;
  children?: React.ReactNode;
}) {
  const { user, loading } = useSession();
  const location = useLocation();

  if (loading) return <Waiting />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (!can(user, capability)) return <Navigate to="/denied" replace />;
  return <>{children ?? <Outlet />}</>;
}

/**
 * Organisers never reach officer surfaces, and officers never reach the
 * organiser portal — the same separation the proxy used to enforce.
 */
export function RequireOfficer({ children }: { children?: React.ReactNode }) {
  const { user, loading } = useSession();
  if (loading) return <Waiting />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === ROLES.ORGANISER) return <Navigate to="/organiser" replace />;
  return <>{children ?? <Outlet />}</>;
}

/** Sends a signed-in user to their own home surface. */
export function HomeRedirect() {
  const { user, loading } = useSession();
  if (loading) return <Waiting />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homeFor(user.role)} replace />;
}
