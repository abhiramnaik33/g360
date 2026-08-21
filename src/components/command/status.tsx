import * as React from "react";
import { Badge, type BadgeTone } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  APPLICATION_STATUS_LABELS,
  COMPLAINT_STATUS_LABELS,
  IMMERSION_STATUS_LABELS,
  PANDAL_STATUS_LABELS,
  type ApplicationStatus,
  type ComplaintStatus,
  type ImmersionStatus,
  type PandalStatus,
} from "@/lib/constants/domain";

/* -------------------------------------------------------------------------- */
/* Status → tone mappings. One place, so colour always means the same thing.   */
/* -------------------------------------------------------------------------- */

const PANDAL_TONES: Record<PandalStatus, BadgeTone> = {
  DRAFT: "idle",
  PENDING: "warn",
  APPROVED: "ok",
  ACTIVE: "ok",
  REJECTED: "crit",
  SUSPENDED: "crit",
  EXPIRED: "crit",
  ARCHIVED: "neutral",
};

export function PandalStatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const key = status as PandalStatus;
  return (
    <Badge tone={PANDAL_TONES[key] ?? "neutral"} dot className={className}>
      {PANDAL_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}

const APPLICATION_TONES: Record<ApplicationStatus, BadgeTone> = {
  DRAFT: "idle",
  SUBMITTED: "info",
  UNDER_REVIEW: "info",
  CHANGES_REQUESTED: "warn",
  APPROVED: "ok",
  REJECTED: "crit",
  ACTIVATED: "ok",
};

export function ApplicationStatusBadge({ status }: { status: string }) {
  const key = status as ApplicationStatus;
  return (
    <Badge tone={APPLICATION_TONES[key] ?? "neutral"} dot>
      {APPLICATION_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}

const COMPLAINT_TONES: Record<ComplaintStatus, BadgeTone> = {
  NEW: "crit",
  ACKNOWLEDGED: "warn",
  ASSIGNED: "info",
  IN_PROGRESS: "info",
  ESCALATED: "crit",
  RESOLVED: "ok",
  CLOSED: "neutral",
};

export function ComplaintStatusBadge({ status }: { status: string }) {
  const key = status as ComplaintStatus;
  return (
    <Badge tone={COMPLAINT_TONES[key] ?? "neutral"} dot>
      {COMPLAINT_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}

const PRIORITY_TONES: Record<string, BadgeTone> = {
  EMERGENCY: "crit",
  HIGH: "warn",
  MEDIUM: "info",
  LOW: "idle",
};

export function PriorityBadge({ priority }: { priority: string }) {
  return (
    <Badge tone={PRIORITY_TONES[priority] ?? "neutral"}>
      {priority === "EMERGENCY" ? "EMERGENCY" : priority}
    </Badge>
  );
}

const APPROVAL_TONES: Record<string, BadgeTone> = {
  PENDING: "warn",
  APPROVED: "ok",
  REJECTED: "crit",
  CHANGES_REQUESTED: "warn",
};

const APPROVAL_LABELS: Record<string, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  CHANGES_REQUESTED: "Changes Requested",
};

export function ApprovalStatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={APPROVAL_TONES[status] ?? "neutral"} dot>
      {APPROVAL_LABELS[status] ?? status}
    </Badge>
  );
}

const INSPECTION_RESULT_TONES: Record<string, BadgeTone> = {
  PASS: "ok",
  PASS_WITH_OBSERVATIONS: "warn",
  FAIL: "crit",
};

const INSPECTION_RESULT_LABELS: Record<string, string> = {
  PASS: "Pass",
  PASS_WITH_OBSERVATIONS: "Pass with observations",
  FAIL: "Fail",
};

export function InspectionResultBadge({ result }: { result: string | null }) {
  if (!result) return <Badge tone="idle">Not completed</Badge>;
  return (
    <Badge tone={INSPECTION_RESULT_TONES[result] ?? "neutral"} dot>
      {INSPECTION_RESULT_LABELS[result] ?? result}
    </Badge>
  );
}

export function ImmersionStatusBadge({ status }: { status: string }) {
  const tones: Record<ImmersionStatus, BadgeTone> = {
    REGISTERED: "idle",
    SLOT_ALLOCATED: "info",
    ROUTE_ASSIGNED: "info",
    VERIFIED: "brand",
    IN_PROGRESS: "warn",
    COMPLETED: "ok",
    CANCELLED: "crit",
  };
  const key = status as ImmersionStatus;
  return (
    <Badge tone={tones[key] ?? "neutral"} dot>
      {IMMERSION_STATUS_LABELS[key] ?? status}
    </Badge>
  );
}

/* -------------------------------------------------------------------------- */
/* Risk                                                                        */
/* -------------------------------------------------------------------------- */

export function riskTone(level: string): BadgeTone {
  if (level === "HIGH") return "crit";
  if (level === "MEDIUM") return "warn";
  return "ok";
}

export function riskHex(level: string): string {
  if (level === "HIGH") return "#ef4444";
  if (level === "MEDIUM") return "#f59e0b";
  return "#22c55e";
}

/** Compact score chip used in tables and map popups. */
export function RiskBadge({
  score,
  level,
  className,
}: {
  score: number;
  level: string;
  className?: string;
}) {
  return (
    <Badge tone={riskTone(level)} className={cn("tabular", className)}>
      <span className="font-semibold">{score}</span>
      <span className="opacity-70">{level}</span>
    </Badge>
  );
}

/** Large risk readout for the Pandal 360 header. */
export function RiskMeter({
  score,
  level,
  className,
}: {
  score: number;
  level: string;
  className?: string;
}) {
  const colour = riskHex(level);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-4 text-lg font-bold tabular"
        style={{ borderColor: colour, color: colour }}
      >
        {score}
      </div>
      <div>
        <div className="label-caps">Risk Score</div>
        <div className="text-sm font-semibold" style={{ color: colour }}>
          {level}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* SLA                                                                         */
/* -------------------------------------------------------------------------- */

export function SlaBadge({
  dueAt,
  resolvedAt,
  breached,
}: {
  dueAt: Date | string;
  resolvedAt?: Date | string | null;
  breached?: boolean;
}) {
  const due = typeof dueAt === "string" ? new Date(dueAt) : dueAt;

  if (resolvedAt) {
    const resolved =
      typeof resolvedAt === "string" ? new Date(resolvedAt) : resolvedAt;
    const withinSla = resolved.getTime() <= due.getTime();
    return (
      <Badge tone={withinSla ? "ok" : "crit"}>
        {withinSla ? "Within SLA" : "SLA breached"}
      </Badge>
    );
  }

  // An SLA countdown is time-dependent by definition; the badge is rendered
  // per request from a server component, so it reflects the request instant.
  // eslint-disable-next-line react-hooks/purity
  const remainingMs = due.getTime() - Date.now();
  if (breached || remainingMs < 0) {
    const overdueMin = Math.round(Math.abs(remainingMs) / 60_000);
    return <Badge tone="crit" dot>{`Overdue ${overdueMin}m`}</Badge>;
  }
  const leftMin = Math.round(remainingMs / 60_000);
  return (
    <Badge tone={leftMin <= 5 ? "warn" : "info"}>{`${leftMin}m left`}</Badge>
  );
}
