import { Link, useLocation } from "react-router-dom";
import { useState } from "react";
import { useRouter } from "@/lib/router";
import { useSession } from "@/lib/session";
import {
  AlertTriangle,
  BarChart3,
  ClipboardCheck,
  FileCheck2,
  Gauge,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquareWarning,
  Radio,
  ScrollText,
  ShieldCheck,
  Truck,
  Users,
  Waves,
  X,
} from "lucide-react";
import { Wordmark } from "@/components/brand";
import { cn, initials } from "@/lib/utils";
import { ROLE_LABELS, type Role } from "@/lib/constants";

export type NavItem = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  badge?: number;
};

const ICONS = {
  dashboard: LayoutGrid,
  pandals: ShieldCheck,
  approvals: FileCheck2,
  complaints: MessageSquareWarning,
  inspections: ClipboardCheck,
  map: MapIcon,
  risk: Gauge,
  traffic: Truck,
  immersion: Waves,
  analytics: BarChart3,
  audit: ScrollText,
  users: Users,
  field: Radio,
  alert: AlertTriangle,
};

export function CommandNav({
  items,
  user,
}: {
  items: NavItem[];
  user: { name: string; role: Role; rank: string | null; station: string | null };
}) {
  const pathname = useLocation().pathname;
  const router = useRouter();
  const { signOut: endSession } = useSession();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await endSession();
    router.push("/login");
  }

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            to={item.href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-2.5 rounded-card px-2.5 py-2 text-sm transition-colors",
              active
                ? "bg-cmd-surface-3 font-medium text-cmd-text"
                : "text-cmd-muted hover:bg-cmd-surface-2 hover:text-cmd-text",
            )}
          >
            <Icon
              className={cn("h-4 w-4 shrink-0", active && "text-brand")}
              strokeWidth={active ? 2.4 : 1.9}
            />
            <span className="truncate">{item.label}</span>
            {item.badge ? (
              <span className="ml-auto rounded bg-status-crit px-1.5 py-0.5 text-[10px] font-semibold tabular text-white">
                {item.badge > 99 ? "99+" : item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  const identity = (
    <div className="border-t border-cmd-border p-3">
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cmd-surface-3 text-xs font-semibold text-brand">
          {initials(user.name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-cmd-text">
            {user.name}
          </div>
          <div className="truncate text-[11px] text-cmd-dim">
            {user.rank ?? ROLE_LABELS[user.role]}
            {user.station ? ` · ${user.station}` : ""}
          </div>
        </div>
        <button
          onClick={signOut}
          title="Sign out"
          className="shrink-0 rounded p-1.5 text-cmd-dim hover:bg-cmd-surface-2 hover:text-status-crit"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-cmd-border bg-cmd-surface px-3 py-2 lg:hidden">
        <Wordmark to="/dashboard" />
        <button
          onClick={() => setOpen((v) => !v)}
          className="rounded p-2 text-cmd-muted hover:bg-cmd-surface-2"
          aria-label="Toggle navigation"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setOpen(false)}
          />
          <aside className="relative flex h-full w-64 flex-col border-r border-cmd-border bg-cmd-surface">
            <div className="flex items-center justify-between border-b border-cmd-border p-3">
              <Wordmark to="/dashboard" subtitle="Command" />
              <button
                onClick={() => setOpen(false)}
                className="rounded p-1.5 text-cmd-muted hover:bg-cmd-surface-2"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {nav}
            {identity}
          </aside>
        </div>
      ) : null}

      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-cmd-border bg-cmd-surface lg:flex">
        <div className="border-b border-cmd-border p-3">
          <Wordmark to="/dashboard" subtitle="Command Centre" />
        </div>
        {nav}
        {identity}
      </aside>
    </>
  );
}
