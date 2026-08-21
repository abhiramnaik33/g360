import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requireCapability } from "@/lib/auth/rbac";
import { CAPABILITIES } from "@/lib/auth/rbac";
import {
  Badge,
  Card,
  CardHeader,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { StatTile } from "@/components/command/kpi";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/constants/domain";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Users & Roles" };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  await requireCapability("MANAGE_USERS");

  const [users, roleCounts] = await Promise.all([
    prisma.user.findMany({
      include: {
        department: { select: { code: true } },
        policeStation: { select: { name: true } },
        _count: {
          select: {
            assignmentsReceived: true,
            inspections: true,
            approvalsGiven: true,
          },
        },
      },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
    prisma.user.groupBy({ by: ["role"], _count: true }),
  ]);

  const countFor = (role: string) =>
    roleCounts.find((r) => r.role === role)?._count ?? 0;

  const officers = users.filter((u) => u.role !== ROLES.ORGANISER);
  const organisers = users.filter((u) => u.role === ROLES.ORGANISER);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Users & Roles"
        subtitle="Accounts, role assignment and the capability matrix"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {Object.values(ROLES).map((role) => (
          <StatTile
            key={role}
            label={ROLE_LABELS[role as Role]}
            value={countFor(role)}
          />
        ))}
      </div>

      <Card>
        <CardHeader
          title="Officers"
          subtitle={`${officers.length} accounts across stations and departments`}
        />
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Rank</Th>
              <Th>Badge</Th>
              <Th>Station / Dept</Th>
              <Th>Beat</Th>
              <Th>Workload</Th>
              <Th>Last Sign-In</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {officers.map((user) => (
              <Tr key={user.id}>
                <Td>
                  <div className="font-medium text-cmd-text">{user.name}</div>
                  <div className="text-[11px] text-cmd-dim">{user.email}</div>
                </Td>
                <Td className="text-cmd-muted">
                  {ROLE_LABELS[user.role as Role] ?? user.role}
                </Td>
                <Td className="text-cmd-muted">{user.rank ?? "—"}</Td>
                <Td className="code-id text-cmd-dim">{user.badgeNumber ?? "—"}</Td>
                <Td className="text-cmd-muted">
                  {user.policeStation?.name ?? user.department?.code ?? "—"}
                </Td>
                <Td className="text-cmd-muted">{user.beat ?? "—"}</Td>
                <Td className="text-[11px] text-cmd-dim">
                  {user._count.assignmentsReceived} complaints ·{" "}
                  {user._count.inspections} inspections ·{" "}
                  {user._count.approvalsGiven} approvals
                </Td>
                <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                  {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Never"}
                </Td>
                <Td>
                  <Badge tone={user.isActive ? "ok" : "idle"} dot>
                    {user.isActive ? "Active" : "Disabled"}
                  </Badge>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>

      <Card>
        <CardHeader
          title="Organisers"
          subtitle={`${organisers.length} registered organiser accounts`}
        />
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Email</Th>
              <Th>Phone</Th>
              <Th>Last Sign-In</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody>
            {organisers.map((user) => (
              <Tr key={user.id}>
                <Td className="text-cmd-text">{user.name}</Td>
                <Td className="text-cmd-muted">{user.email}</Td>
                <Td className="text-cmd-muted">{user.phone ?? "—"}</Td>
                <Td className="whitespace-nowrap text-[11px] text-cmd-dim">
                  {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Never"}
                </Td>
                <Td>
                  <Badge tone={user.isActive ? "ok" : "idle"} dot>
                    {user.isActive ? "Active" : "Disabled"}
                  </Badge>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {/* The capability matrix is the authorisation model, shown as data. */}
      <Card>
        <CardHeader
          title="Capability Matrix"
          subtitle="Screens and API routes ask for a capability, never for a role directly"
        />
        <Table>
          <thead>
            <tr>
              <Th>Capability</Th>
              {Object.values(ROLES).map((role) => (
                <Th key={role} className="text-center">
                  {ROLE_LABELS[role as Role].split(" ")[0]}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(CAPABILITIES).map(([capability, allowed]) => (
              <Tr key={capability}>
                <Td className="text-xs text-cmd-text">
                  {capability.replace(/_/g, " ").toLowerCase()}
                </Td>
                {Object.values(ROLES).map((role) => (
                  <Td key={role} className="text-center">
                    {(allowed as readonly string[]).includes(role) ? (
                      <span className="text-status-ok">●</span>
                    ) : (
                      <span className="text-cmd-border-strong">·</span>
                    )}
                  </Td>
                ))}
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
