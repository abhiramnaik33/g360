import { Link, Outlet } from "react-router-dom";
import {
  ClipboardCheck,
  FileText,
  Home,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
  Waves,
} from "lucide-react";
import { CommandNav, type NavItem } from "@/components/command/nav";
import { FieldSignOut } from "@/components/field/sign-out";
import { Logo, Wordmark } from "@/components/brand";
import { useApi } from "@/lib/hooks";
import { useUser } from "@/lib/session";
import { can } from "@/lib/rbac";
import type { Role } from "@/lib/constants";

type NavBadges = {
  openComplaints: number;
  pendingApprovals: number;
  myAssignments: number;
};

/**
 * The command-centre shell. Navigation is assembled from the signed-in user's
 * capabilities, so an officer never sees a link they cannot open.
 */
export function CommandLayout() {
  const user = useUser();
  const { data: badges } = useApi<NavBadges>("/command/nav-badges");

  const items: NavItem[] = [];
  const push = (item: NavItem) => items.push(item);

  if (can(user, "VIEW_COMMAND_CENTRE")) {
    push({ href: "/dashboard", label: "Command Centre", icon: "dashboard" });
  }
  if (can(user, "VIEW_ALL_PANDALS")) {
    push({ href: "/map", label: "Live GIS Map", icon: "map" });
    push({ href: "/pandals", label: "Pandals", icon: "pandals" });
  }
  if (can(user, "REVIEW_APPLICATION")) {
    push({
      href: "/approvals",
      label: "Host Requests",
      icon: "approvals",
      badge: badges?.pendingApprovals || undefined,
    });
  }
  if (can(user, "VIEW_COMPLAINTS")) {
    push({
      href: "/complaints",
      label: "Complaints",
      icon: "complaints",
      badge: badges?.openComplaints || undefined,
    });
  }
  if (can(user, "VIEW_INSPECTIONS")) {
    push({ href: "/inspections", label: "Inspections", icon: "inspections" });
  }
  if (can(user, "VIEW_ALL_PANDALS")) {
    push({ href: "/risk", label: "Risk Register", icon: "risk" });
  }
  if (can(user, "VIEW_TRAFFIC")) {
    push({ href: "/traffic", label: "Traffic", icon: "traffic" });
  }
  if (can(user, "MANAGE_IMMERSION")) {
    push({ href: "/immersion", label: "Immersion", icon: "immersion" });
  }
  if (can(user, "USE_FIELD_APP")) {
    push({ href: "/officer", label: "Field App", icon: "field" });
  }
  if (can(user, "VIEW_ANALYTICS")) {
    push({ href: "/analytics", label: "Analytics", icon: "analytics" });
  }
  if (can(user, "VIEW_AUDIT_LOG")) {
    push({ href: "/audit-logs", label: "Audit Log", icon: "audit" });
  }
  if (can(user, "MANAGE_USERS")) {
    push({ href: "/users", label: "Users", icon: "users" });
  }

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <CommandNav
        items={items}
        user={{
          name: user.name,
          role: user.role as Role,
          rank: user.rank,
          station: user.policeStationName,
        }}
      />
      <main className="min-w-0 flex-1 p-4 lg:p-6">
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Beat officer surface — mobile-first by construction. A fixed bottom tab bar
 * keeps the four things a field officer needs one thumb-reach away, and the
 * layout stays usable on a phone held in one hand.
 */
export function OfficerLayout() {
  const user = useUser();
  const { data: badges } = useApi<NavBadges>("/command/nav-badges");

  const tabs = [
    { href: "/officer", label: "Home", icon: Home, badge: 0 },
    { href: "/officer/nearby", label: "Nearby", icon: MapPin, badge: 0 },
    {
      href: "/officer/complaints",
      label: "Tasks",
      icon: MessageSquareWarning,
      badge: badges?.myAssignments ?? 0,
    },
    { href: "/officer/inspections", label: "Inspect", icon: ClipboardCheck, badge: 0 },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 flex items-center gap-2.5 border-b border-cmd-border bg-cmd-surface px-4 py-2.5">
        <Logo className="h-6 w-6 text-brand" />
        <div className="min-w-0 leading-tight">
          <div className="truncate text-xs font-bold tracking-wide text-cmd-text">
            FIELD APP
          </div>
          <div className="truncate text-[10px] text-cmd-dim">
            {user.name}
            {user.beat ? ` · Beat ${user.beat}` : ""}
          </div>
        </div>
        <Link
          to="/dashboard"
          className="ml-auto rounded border border-cmd-border px-2 py-1 text-[10px] text-cmd-muted hover:text-cmd-text"
        >
          Console
        </Link>
        <FieldSignOut />
      </header>

      <main className="flex-1 px-3 py-3 pb-24">
        <Outlet />
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-cmd-border bg-cmd-surface">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              to={tab.href}
              className="relative flex flex-col items-center gap-0.5 py-2.5 text-[10px] text-cmd-muted hover:text-brand"
            >
              <Icon className="h-5 w-5" />
              {tab.label}
              {tab.badge ? (
                <span className="absolute right-1/4 top-1.5 rounded-full bg-status-crit px-1.5 text-[9px] font-bold text-white">
                  {tab.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Organiser surface — deliberately narrow: their own pandal and nothing else. */
export function OrganiserLayout() {
  const user = useUser();

  const tabs = [
    { href: "/organiser", label: "Home", icon: Home },
    { href: "/organiser/pandals", label: "My Pandals", icon: ShieldCheck },
    { href: "/organiser/application", label: "New Application", icon: FileText },
    { href: "/organiser/immersion", label: "Immersion", icon: Waves },
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-cmd-border bg-cmd-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <Wordmark to="/organiser" subtitle="Organiser Portal" />
          <span className="ml-auto hidden text-xs text-cmd-dim sm:block">{user.name}</span>
          <FieldSignOut />
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                to={tab.href}
                className="flex shrink-0 items-center gap-1.5 rounded-card px-2.5 py-1.5 text-xs text-cmd-muted hover:bg-cmd-surface-2 hover:text-cmd-text"
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5">
        <Outlet />
      </main>
    </div>
  );
}
