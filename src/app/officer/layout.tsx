import Link from "next/link";
import { ClipboardCheck, Home, MapPin, MessageSquareWarning } from "lucide-react";
import { requireCapability } from "@/lib/auth/rbac";
import { prisma } from "@/lib/db";
import { Logo } from "@/components/brand";
import { FieldSignOut } from "@/components/field/sign-out";

/**
 * Beat officer surface — mobile-first by construction. A fixed bottom tab bar
 * keeps the four things a field officer needs one thumb-reach away, and the
 * layout stays usable on a phone held in one hand.
 */
export default async function OfficerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireCapability("USE_FIELD_APP");

  const openAssignments = await prisma.complaintAssignment.count({
    where: { assignedToUserId: user.id, status: "ACTIVE" },
  });

  const tabs = [
    { href: "/officer", label: "Home", icon: Home },
    { href: "/officer/nearby", label: "Nearby", icon: MapPin },
    {
      href: "/officer/complaints",
      label: "Tasks",
      icon: MessageSquareWarning,
      badge: openAssignments,
    },
    { href: "/officer/inspections", label: "Inspect", icon: ClipboardCheck },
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
          href="/dashboard"
          className="ml-auto rounded border border-cmd-border px-2 py-1 text-[10px] text-cmd-muted hover:text-cmd-text"
        >
          Console
        </Link>
        <FieldSignOut />
      </header>

      <main className="flex-1 px-3 py-3 pb-24">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-cmd-border bg-cmd-surface">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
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
