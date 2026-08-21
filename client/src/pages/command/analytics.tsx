import {
  ProfileArea,
  RankedBar,
  SERIES,
  STATUS,
  StackedBar,
  StatusBar,
  TrendLine,
} from "@/components/command/charts";
import { StatTile } from "@/components/command/kpi";
import { RiskInsightPanel } from "@/components/command/risk-insight";
import {
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { PageError, PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { formatMinutes } from "@/lib/utils";
import type { Analytics } from "@/lib/types";

export default function AnalyticsPage() {
  useTitle("Analytics");
  const { data, loading, error, reload } = useApi<Analytics>("/command/analytics");

  if (loading) return <PageLoading label="Crunching the season’s numbers…" />;
  if (error || !data) {
    return <PageError message={error ?? "Analytics unavailable"} onRetry={reload} />;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Analytics"
        subtitle="Derived live from operational records — every figure moves as the festival does"
      />

      <RiskInsightPanel />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatTile label="Complaints" value={data.totals.complaints} />
        <StatTile label="Resolved" value={data.totals.resolved} tone="ok" />
        <StatTile
          label="SLA Compliance"
          value={`${data.totals.slaCompliance}%`}
          tone={
            data.totals.slaCompliance >= 80
              ? "ok"
              : data.totals.slaCompliance >= 60
                ? "warn"
                : "crit"
          }
        />
        <StatTile
          label="Avg Response"
          value={formatMinutes(data.totals.avgResponseMinutes)}
        />
        <StatTile
          label="Inspection Coverage"
          value={`${data.totals.inspectionCoverage}%`}
          tone={data.totals.inspectionCoverage >= 80 ? "ok" : "warn"}
          hint={`${data.totals.inspections} inspections`}
        />
        <StatTile
          label="Avg Inspection Score"
          value={`${data.totals.avgInspectionScore}%`}
        />
        <StatTile
          label="Immersion Completion"
          value={`${data.totals.immersionCompletion}%`}
          tone={data.totals.immersionCompletion >= 50 ? "ok" : "warn"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Complaints by Category"
            subtitle="Which problems citizens actually report"
          />
          <CardBody>
            {data.byCategory.length ? (
              <RankedBar
                data={data.byCategory}
                dataKey="value"
                labelKey="label"
                height={280}
              />
            ) : (
              <EmptyState title="No complaints recorded" />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Complaints by Ward"
            subtitle="Open versus closed, by ward"
          />
          <CardBody>
            {data.byWard.length ? (
              <StackedBar
                data={data.byWard}
                labelKey="ward"
                height={280}
                series={[
                  { key: "open", name: "Open", colour: SERIES.s2 },
                  { key: "resolved", name: "Resolved", colour: SERIES.s3 },
                ]}
              />
            ) : (
              <EmptyState title="No ward data" />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Complaint Volume by Hour"
            subtitle="Where the evening peak actually falls"
          />
          <CardBody>
            <ProfileArea
              data={data.hourly}
              labelKey="hour"
              dataKey="complaints"
              name="Complaints"
              height={230}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Reported vs Resolved"
            subtitle="Daily flow over the last two weeks"
          />
          <CardBody>
            {data.daily.length ? (
              <TrendLine
                data={data.daily}
                labelKey="date"
                height={230}
                series={[
                  { key: "reported", name: "Reported", colour: SERIES.s1 },
                  { key: "resolved", name: "Resolved", colour: SERIES.s3 },
                ]}
              />
            ) : (
              <EmptyState title="Not enough history yet" />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Average Response Time by Priority"
            subtitle="Minutes from report to resolution"
          />
          <CardBody>
            <StatusBar
              data={data.responseByPriority}
              labelKey="priority"
              dataKey="avgMinutes"
              unit="m"
              height={230}
              colours={[STATUS.crit, STATUS.warn, SERIES.s1, STATUS.idle]}
            />
            <p className="mt-2 text-[11px] text-cmd-dim">
              Targets: Emergency 5 min · High 15 min · Medium 30 min · Low 60 min
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Risk Distribution"
            subtitle="Live pandals by risk band"
          />
          <CardBody>
            <StatusBar
              data={data.riskDistribution}
              labelKey="level"
              dataKey="count"
              height={230}
              colours={[STATUS.ok, STATUS.warn, STATUS.crit]}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Highest Risk Pandals"
            subtitle="Ranked by current score"
          />
          <CardBody>
            <RankedBar
              data={data.topRisk}
              dataKey="score"
              labelKey="name"
              height={300}
              colour={SERIES.s2}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Inspection Outcomes"
            subtitle="Results of every completed inspection"
          />
          <CardBody>
            <StatusBar
              data={data.inspectionOutcomes}
              labelKey="result"
              dataKey="count"
              height={230}
              colours={[STATUS.ok, STATUS.warn, STATUS.crit]}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Traffic Controls by Ward"
            subtitle="Where the road network is under management"
          />
          <CardBody>
            <RankedBar
              data={data.trafficByWard}
              dataKey="count"
              labelKey="ward"
              height={240}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Immersion Progress"
            subtitle="Registered vehicles by lifecycle stage"
          />
          <CardBody>
            {data.immersionByStatus.length ? (
              <RankedBar
                data={data.immersionByStatus}
                dataKey="count"
                labelKey="status"
                height={240}
                colour={SERIES.s3}
              />
            ) : (
              <EmptyState title="No immersion registered" />
            )}
          </CardBody>
        </Card>
      </div>

      {/* Table view — the accessible equivalent of the charts above. */}
      <Card>
        <CardHeader
          title="Ward Table"
          subtitle="The same data in text, for screen readers and export"
        />
        <Table>
          <thead>
            <tr>
              <Th>Ward</Th>
              <Th>Total Complaints</Th>
              <Th>Open</Th>
              <Th>Closed</Th>
              <Th>Closure Rate</Th>
            </tr>
          </thead>
          <tbody>
            {data.byWard.map((row) => (
              <Tr key={row.ward}>
                <Td className="text-cmd-text">{row.ward}</Td>
                <Td className="tabular text-cmd-muted">{row.total}</Td>
                <Td className="tabular text-status-warn">{row.open}</Td>
                <Td className="tabular text-status-ok">{row.resolved}</Td>
                <Td className="tabular text-cmd-muted">
                  {row.total ? Math.round((row.resolved / row.total) * 100) : 0}%
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}
