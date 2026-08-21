import { Badge, Card, CardHeader, PageHeader, Table, Td, Th, Tr } from "@/components/ui";
import { StatTile } from "@/components/command/kpi";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { CAPABILITIES } from "@/lib/rbac";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/constants";
import { formatDateTime } from "@/lib/utils";
import type { OfficerUser } from "@/lib/types";

type UsersBoard = {
  users: OfficerUser[];
  roleCounts: Array<{ role: string; count: number }>;
};

export default function UsersPage() {
  useTitle("Users & Roles");
  const { data, loading, error, reload } = useApi<UsersBoard>("/admin/users");

  if (loading) return <PageLoading />;
  if (error || !data) {
    return <PageError message={error ?? "User directory unavailable"} onRetry={reload} />;
  }

  const countFor = (role: string) => data.roleCounts.find((r) => r.role === role)?.count ?? 0;

  const officers = data.users.filter((u) => u.role !== ROLES.ORGANISER);
  const organisers = data.users.filter((u) => u.role === ROLES.ORGANISER);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Users & Roles"
        subtitle="Accounts, role assignment and the capability matrix"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {Object.values(ROLES).map((role) => (
          <StatTile key={role} label={ROLE_LABELS[role as Role]} value={countFor(role)} />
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
                <Td className="text-cmd-muted">{ROLE_LABELS[user.role as Role] ?? user.role}</Td>
                <Td className="text-cmd-muted">{user.rank ?? "—"}</Td>
                <Td className="code-id text-cmd-dim">{user.badgeNumber ?? "—"}</Td>
                <Td className="text-cmd-muted">
                  {user.policeStation?.name ?? user.department?.code ?? "—"}
                </Td>
                <Td className="text-cmd-muted">{user.beat ?? "—"}</Td>
                <Td className="text-[11px] text-cmd-dim">
                  {user.assignmentsReceived} complaints · {user.inspectionCount} inspections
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
