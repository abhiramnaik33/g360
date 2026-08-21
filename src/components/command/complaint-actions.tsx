"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Select, Textarea } from "@/components/ui";
import { RESOLUTION_CATEGORY_LABELS } from "@/lib/constants/domain";

type Officer = { id: string; name: string; rank: string | null; beat: string | null };

/**
 * The officer's control panel for one complaint. Which controls appear is
 * driven by the complaint's current status, so the workflow can only advance
 * in a valid order — the server enforces the same rules independently.
 */
export function ComplaintActions({
  complaintId,
  status,
  officers,
  canAssign,
  canClose,
}: {
  complaintId: string;
  status: string;
  officers: Officer[];
  canAssign: boolean;
  canClose: boolean;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [assignee, setAssignee] = useState(officers[0]?.id ?? "");
  const [assignNote, setAssignNote] = useState("");
  const [resolution, setResolution] = useState("ACTION_TAKEN");
  const [summary, setSummary] = useState("");
  const [showResolve, setShowResolve] = useState(false);

  async function call(path: string, body?: unknown, key?: string) {
    setBusy(key ?? path);
    setError(null);
    const response = await fetch(`/api/complaints/${complaintId}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(null);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Action failed");
      return false;
    }
    startTransition(() => router.refresh());
    return true;
  }

  const closed = ["RESOLVED", "CLOSED"].includes(status);
  const disabled = busy !== null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {status === "NEW" ? (
          <Button
            variant="primary"
            size="sm"
            disabled={disabled}
            onClick={() => call("acknowledge")}
          >
            {busy === "acknowledge" ? "Acknowledging…" : "Acknowledge"}
          </Button>
        ) : null}

        {!closed && ["ASSIGNED", "ESCALATED"].includes(status) ? (
          <Button
            variant="primary"
            size="sm"
            disabled={disabled}
            onClick={() => call("respond")}
          >
            {busy === "respond" ? "Updating…" : "Mark On Site"}
          </Button>
        ) : null}

        {!closed ? (
          <Button
            variant="success"
            size="sm"
            disabled={disabled}
            onClick={() => setShowResolve((v) => !v)}
          >
            Resolve
          </Button>
        ) : null}

        {canAssign && !closed ? (
          <Button
            variant="danger"
            size="sm"
            disabled={disabled}
            onClick={() => {
              const reason = window.prompt("Reason for escalation?");
              if (reason) call("escalate", { reason });
            }}
          >
            Escalate
          </Button>
        ) : null}

        {canClose && status === "RESOLVED" ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => call("close", { note: "Verified and closed" })}
          >
            {busy === "close" ? "Closing…" : "Close Complaint"}
          </Button>
        ) : null}
      </div>

      {/* Resolve form */}
      {showResolve && !closed ? (
        <div className="space-y-2.5 rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
          <Field label="Resolution type" required>
            <Select
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
            >
              {Object.entries(RESOLUTION_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Action taken"
            required
            hint="This text is shown to the citizen who reported the issue."
          >
            <Textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe what was found and what action was taken on site."
              minLength={10}
            />
          </Field>
          <Button
            variant="success"
            size="sm"
            disabled={disabled || summary.trim().length < 10}
            onClick={async () => {
              const done = await call(
                "resolve",
                { summary, category: resolution },
                "resolve",
              );
              if (done) {
                setShowResolve(false);
                setSummary("");
              }
            }}
          >
            {busy === "resolve" ? "Saving…" : "Confirm Resolution"}
          </Button>
        </div>
      ) : null}

      {/* Assignment */}
      {canAssign && !closed ? (
        <div className="space-y-2.5 rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
          <div className="label-caps">Assign to officer</div>
          <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            {officers.map((officer) => (
              <option key={officer.id} value={officer.id}>
                {officer.name}
                {officer.rank ? ` · ${officer.rank}` : ""}
                {officer.beat ? ` · Beat ${officer.beat}` : ""}
              </option>
            ))}
          </Select>
          <Textarea
            value={assignNote}
            onChange={(e) => setAssignNote(e.target.value)}
            placeholder="Instruction for the officer (optional)"
            className="min-h-16"
          />
          <Button
            variant="primary"
            size="sm"
            disabled={disabled || !assignee}
            onClick={async () => {
              const done = await call(
                "assign",
                { assignedToUserId: assignee, note: assignNote || undefined },
                "assign",
              );
              if (done) setAssignNote("");
            }}
          >
            {busy === "assign" ? "Assigning…" : "Assign"}
          </Button>
        </div>
      ) : null}

      {error ? <p className="text-xs text-status-crit">{error}</p> : null}
    </div>
  );
}
