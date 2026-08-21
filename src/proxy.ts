import { NextResponse, type NextRequest } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/lib/auth/session";
import { ROLES } from "@/lib/constants/domain";

/**
 * Edge gate for the console. It answers one question — "may this request reach
 * this path at all?" — and leaves fine-grained capability checks to the page and
 * route handlers, which have the data they need to make them.
 */

/** Reachable without a session: citizen-facing surfaces and the sign-in flow. */
const PUBLIC_EXACT = new Set(["/", "/login", "/denied", "/track", "/host"]);

// Prefixes keep their trailing slash deliberately: "/pandal/" must not also
// match the officer-only "/pandals" register.
const PUBLIC_PREFIXES = [
  "/pandal/",
  "/report/",
  "/track/",
  "/feedback/",
  "/api/auth/login",
  "/api/public/",
  "/uploads/",
];

function isPublic(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function securityHeaders(response: NextResponse): NextResponse {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), geolocation=(self), microphone=()",
  );
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await readSessionToken(token);

  // A signed-in user landing on /login goes to their home surface instead.
  if (pathname === "/login" && session) {
    const home =
      session.role === ROLES.ORGANISER
        ? "/organiser"
        : session.role === ROLES.BEAT_OFFICER
          ? "/officer"
          : "/dashboard";
    return securityHeaders(NextResponse.redirect(new URL(home, request.url)));
  }

  if (isPublic(pathname)) {
    return securityHeaders(NextResponse.next());
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return securityHeaders(
        NextResponse.json(
          { ok: false, error: "Authentication required" },
          { status: 401 },
        ),
      );
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return securityHeaders(NextResponse.redirect(loginUrl));
  }

  // Organisers never reach officer surfaces, and vice versa.
  const isOrganiser = session.role === ROLES.ORGANISER;
  if (isOrganiser && !pathname.startsWith("/organiser") && !pathname.startsWith("/api/")) {
    return securityHeaders(
      NextResponse.redirect(new URL("/organiser", request.url)),
    );
  }
  if (!isOrganiser && pathname.startsWith("/organiser")) {
    return securityHeaders(
      NextResponse.redirect(new URL("/dashboard", request.url)),
    );
  }

  return securityHeaders(NextResponse.next());
}

export const config = {
  matcher: [
    // Everything except Next internals and static assets.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico|css|js|map)$).*)",
  ],
};
