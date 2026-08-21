import * as React from "react";
import { AUDIT_ACTION_LABELS } from "@/lib/constants/domain";
import { formatDateTime, relativeTime } from "@/lib/utils";
import { cn } from "@/lib/utils";

/**
 * The Pandal 360 activity timeline, rendered straight from the audit log.
 * Every workflow step writes an audit row, so this view is complete by
 * construction rather than by a parallel event table that can drift.
 */

export type TimelineEntry = {
  id: string;
  action: string;
  summary: string;
  actorName: string;
  actorRole: string | null;
  departmentCode: string | null;
  createdAt: Date | string;
};

/** Milestone actions get a filled marker; routine ones stay hollow. */
const MILESTONES = new Set([
  "APPLICATION_SUBMITTED",
  "APPLICATION_APPROVED",
  "APPLICATION_REJECTED",
  "PERMISSION_ACTIVATED",
  "QR_GENERATED",
  "COMPLAINT_RESOLVED",
  "INSPECTION_COMPLETED",
  "IMMERSION_COMPLETED",
  "PANDAL_ARCHIVED",
]);

const CRITICAL = new Set([
  "APPLICATION_REJECTED",
  "DEPARTMENT_REJECTED",
  "COMPLAINT_CREATED",
  "COMPLAINT_ESCALATED",
  "PERMISSION_SUSPENDED",
  "LOCATION_MISMATCH_FLAGGED",
]);

function markerClass(action: string): string {
  if (CRITICAL.has(action)) return "border-status-crit bg-status-crit";
  if (MILESTONES.has(action)) return "border-status-ok bg-status-ok";
  return "border-cmd-border-strong bg-cmd-surface";
}

export function Timeline({
  entries,
  className,
  emptyMessage = "No activity recorded yet.",
}: {
  entries: TimelineEntry[];
  className?: string;
  emptyMessage?: string;
}) {
  if (!entries.length) {
    return (
      <p className={cn("px-4 py-6 text-center text-xs text-cmd-dim", className)}>
        {emptyMessage}
      </p>
    );
  }

  return (
    <ol className={cn("relative space-y-0", className)}>
      {entries.map((entry, index) => (
        <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
          {/* Connector */}
          {index < entries.length - 1 ? (
            <span
              aria-hidden
              className="absolute left-[5px] top-4 h-full w-px bg-cmd-border"
            />
          ) : null}

          <span
            aria-hidden
            className={cn(
              "relative z-10 mt-1 h-[11px] w-[11px] shrink-0 rounded-full border-2",
              markerClass(entry.action),
            )}
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-medium text-cmd-text">
                {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
              </span>
              <span
                className="text-[11px] text-cmd-dim"
                title={formatDateTime(entry.createdAt)}
              >
                {relativeTime(entry.createdAt)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-cmd-muted">{entry.summary}</p>
            <p className="mt-0.5 text-[11px] text-cmd-dim">
              {entry.actorName}
              {entry.departmentCode ? ` · ${entry.departmentCode}` : ""}
              {" · "}
              {formatDateTime(entry.createdAt)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
