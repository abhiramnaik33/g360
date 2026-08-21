import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/auth/rbac";
import { can, pandalScopeFilter } from "@/lib/auth/rbac";
import { CommandNav, type NavItem } from "@/components/command/nav";
import { OPEN_COMPLAINT_STATUSES, type Role } from "@/lib/constants/domain";

/**
 * The command-centre shell. Navigation is assembled from the signed-in user's
 * capabilities, so an officer never sees a link they cannot open.
 */
export default async function CommandLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireSession();
  const scope = pandalScopeFilter(user);

  // Live counters shown as nav badges — these are the two queues officers work.
  const [openComplaints, pendingApprovals] = await Promise.all([
    prisma.complaint.count({
      where: {
        status: { in: [...OPEN_COMPLAINT_STATUSES] },
        ...(Object.keys(scope).length ? { pandal: scope } : {}),
      },
    }),
    prisma.departmentApproval.count({
      where: {
        status: "PENDING",
        ...(user.departmentCode ? { department: { code: user.departmentCode } } : {}),
      },
    }),
  ]);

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
      badge: pendingApprovals || undefined,
    });
  }
  if (can(user, "VIEW_COMPLAINTS")) {
    push({
      href: "/complaints",
      label: "Complaints",
      icon: "complaints",
      badge: openComplaints || undefined,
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
      <main className="min-w-0 flex-1 p-4 lg:p-6">{children}</main>
    </div>
  );
}
