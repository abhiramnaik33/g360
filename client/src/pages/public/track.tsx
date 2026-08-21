import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Circle, Clock } from "lucide-react";
import { PublicCard, PublicField, PublicShell } from "@/components/public/shell";
import { PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import {
  COMPLAINT_CATEGORY_LABELS,
  RESOLUTION_CATEGORY_LABELS,
  type ComplaintCategory,
} from "@/lib/constants";
import { formatDateTime, relativeTime } from "@/lib/utils";

/** Citizen-visible closure — the concept requires the reporter to see the end. */
const STAGES = [
  { key: "reportedAt", label: "Report received", detail: "Your complaint reached the control room" },
  { key: "acknowledgedAt", label: "Acknowledged", detail: "Control room has reviewed it" },
  { key: "assignedAt", label: "Officer assigned", detail: "A police officer is responsible for it" },
  { key: "firstResponseAt", label: "Officer responding", detail: "The officer is at the location" },
  { key: "resolvedAt", label: "Resolved", detail: "Action has been taken" },
  { key: "closedAt", label: "Closed", detail: "The complaint is formally closed" },
] as const;

type TrackedComplaint = {
  complaintCode: string;
  category: string;
  description: string;
  priority: string;
  status: string;
  slaMinutes: number;
  reportedAt: string;
  resolvedAt: string | null;
  resolutionSummary: string | null;
  resolutionCategory: string | null;
  pandal: { name: string; pandalCode: string } | null;
};

export default function TrackPage() {
  useTitle("Track Complaint");
  const { complaintId = "" } = useParams();
  const { data: complaint, loading, error } = useApi<TrackedComplaint>(
    `/public/track/${encodeURIComponent(complaintId)}`,
  );

  if (loading) {
    return (
      <PublicShell title="Track Complaint">
        <PageLoading />
      </PublicShell>
    );
  }

  if (error || !complaint) {
    return (
      <PublicShell title="Track Complaint">
        <PublicCard>
          <h1 className="text-lg font-semibold text-slate-900">
            No complaint matches that reference
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Check the Complaint ID from your acknowledgement and try again.
          </p>
          <Link
            to="/track"
            className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white"
          >
            Look up another complaint
          </Link>
        </PublicCard>
      </PublicShell>
    );
  }

  const timestamps = complaint as unknown as Record<string, string | null>;
  const reachedIndex = STAGES.reduce(
    (last, stage, index) => (timestamps[stage.key] ? index : last),
    0,
  );

  const isClosed = !!complaint.resolvedAt;

  return (
    <PublicShell title="Track Complaint">
      <PublicCard>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Complaint ID
        </div>
        <div className="font-mono text-xl font-bold text-slate-900">
          {complaint.complaintCode}
        </div>

        <div
          className={`mt-3 rounded-md px-3 py-2 text-sm font-semibold ${
            isClosed ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
          }`}
        >
          {isClosed
            ? "Resolved — thank you for reporting"
            : `In progress · reported ${relativeTime(complaint.reportedAt)}`}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4">
          <PublicField
            label="Issue Type"
            value={
              COMPLAINT_CATEGORY_LABELS[complaint.category as ComplaintCategory] ??
              complaint.category
            }
          />
          <PublicField label="Priority" value={complaint.priority} />
          <PublicField label="Pandal" value={complaint.pandal?.name ?? "—"} />
          <PublicField label="Target Response" value={`${complaint.slaMinutes} minutes`} />
        </div>

        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            What you reported
          </div>
          <p className="mt-1 text-sm text-slate-800">{complaint.description}</p>
        </div>
      </PublicCard>

      {/* Progress */}
      <PublicCard className="mt-4">
        <h2 className="text-sm font-semibold text-slate-900">Progress</h2>
        <ol className="mt-3 space-y-0">
          {STAGES.map((stage, index) => {
            const at = timestamps[stage.key];
            const done = !!at;
            const current = !done && index === reachedIndex + 1;
            return (
              <li key={stage.key} className="flex gap-3 pb-4 last:pb-0">
                <div className="relative flex flex-col items-center">
                  {done ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                  ) : current ? (
                    <Clock className="h-5 w-5 shrink-0 text-amber-500" />
                  ) : (
                    <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                  )}
                  {index < STAGES.length - 1 ? (
                    <span
                      className={`mt-1 w-px flex-1 ${done ? "bg-emerald-300" : "bg-slate-200"}`}
                    />
                  ) : null}
                </div>
                <div className="pb-1">
                  <div
                    className={`text-sm font-medium ${
                      done ? "text-slate-900" : current ? "text-amber-800" : "text-slate-400"
                    }`}
                  >
                    {stage.label}
                  </div>
                  <div className="text-xs text-slate-500">{stage.detail}</div>
                  {at ? (
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {formatDateTime(at)}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </PublicCard>

      {complaint.resolutionSummary ? (
        <PublicCard className="mt-4">
          <h2 className="text-sm font-semibold text-slate-900">Action taken</h2>
          <p className="mt-1.5 text-sm text-slate-800">{complaint.resolutionSummary}</p>
          {complaint.resolutionCategory ? (
            <p className="mt-2 inline-block rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              {RESOLUTION_CATEGORY_LABELS[complaint.resolutionCategory] ??
                complaint.resolutionCategory}
            </p>
          ) : null}
        </PublicCard>
      ) : null}

      <p className="mt-4 text-center text-xs text-slate-500">
        Keep this page bookmarked to check progress, or{" "}
        <Link to="/track" className="font-semibold text-amber-700 underline">
          look up another complaint
        </Link>
        .
      </p>
    </PublicShell>
  );
}
