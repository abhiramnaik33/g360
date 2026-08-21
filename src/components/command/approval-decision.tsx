"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Textarea } from "@/components/ui";

/**
 * One department's decision control. Rendered only for the department the
 * signed-in officer is entitled to decide; the API re-checks that entitlement
 * independently.
 */
export function ApprovalDecision({
  approvalId,
  departmentCode,
}: {
  approvalId: string;
  departmentCode: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [remarks, setRemarks] = useState("");
  const [conditions, setConditions] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED") {
    if (remarks.trim().length < 5) {
      setError("Record a remark before submitting a decision.");
      return;
    }
    if (
      decision === "REJECTED" &&
      !window.confirm(
        "Rejecting on behalf of this department rejects the whole application. Continue?",
      )
    ) {
      return;
    }

    setBusy(decision);
    setError(null);

    const response = await fetch(`/api/approvals/${approvalId}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        remarks,
        conditions: decision === "APPROVED" ? conditions || null : null,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(null);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Could not record the decision");
      return;
    }
    setRemarks("");
    setConditions("");
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-2.5 rounded-card border border-brand/40 bg-brand-soft/10 p-3">
      <div className="label-caps text-brand">
        Record {departmentCode} decision
      </div>

      <Field label="Remarks" required>
        <Textarea
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="What did you verify, and what is your finding?"
          className="min-h-16"
        />
      </Field>

      <Field
        label="Conditions"
        hint="Attached to the permission if you approve. Shown on the Pandal 360 record."
      >
        <Textarea
          value={conditions}
          onChange={(e) => setConditions(e.target.value)}
          placeholder="e.g. Two additional 9 kg ABC extinguishers before peak days."
          className="min-h-14"
        />
      </Field>

      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="success"
          disabled={busy !== null}
          onClick={() => decide("APPROVED")}
        >
          {busy === "APPROVED" ? "Recording…" : "Approve"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={busy !== null}
          onClick={() => decide("CHANGES_REQUESTED")}
        >
          {busy === "CHANGES_REQUESTED" ? "Recording…" : "Request Changes"}
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={busy !== null}
          onClick={() => decide("REJECTED")}
        >
          {busy === "REJECTED" ? "Recording…" : "Reject"}
        </Button>
      </div>

      {error ? <p className="text-xs text-status-crit">{error}</p> : null}
    </div>
  );
}
