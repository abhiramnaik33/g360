"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Select, Textarea } from "@/components/ui";
import { RESOLUTION_CATEGORY_LABELS } from "@/lib/constants/domain";

/**
 * Field response controls: reach the spot, then close the loop. Large targets,
 * one decision at a time — this is used standing up, on a phone, in a crowd.
 */
export function FieldComplaintActions({
  complaintId,
  status,
}: {
  complaintId: string;
  status: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showResolve, setShowResolve] = useState(false);
  const [resolution, setResolution] = useState("ACTION_TAKEN");
  const [summary, setSummary] = useState("");

  async function call(path: string, body?: unknown) {
    setBusy(path);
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

  if (closed) {
    return (
      <p className="rounded-card border border-status-ok/40 bg-status-ok-soft px-3 py-2 text-xs text-status-ok">
        This complaint is {status.toLowerCase()}. The citizen can see the
        outcome on their tracking page.
      </p>
    );
  }

  return (
    <div className="space-y-2.5">
      {["ASSIGNED", "ESCALATED", "ACKNOWLEDGED", "NEW"].includes(status) ? (
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={busy !== null}
          onClick={() => call("respond")}
        >
          {busy === "respond" ? "Recording…" : "I Am On Site"}
        </Button>
      ) : null}

      {!showResolve ? (
        <Button
          variant="success"
          size="lg"
          className="w-full"
          onClick={() => setShowResolve(true)}
        >
          Resolve Complaint
        </Button>
      ) : (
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
            hint="The citizen who reported this will read exactly this text."
          >
            <Textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="What you found and what you did about it."
            />
          </Field>
          <div className="flex gap-2">
            <Button
              variant="success"
              size="sm"
              disabled={busy !== null || summary.trim().length < 10}
              onClick={async () => {
                const done = await call("resolve", {
                  summary,
                  category: resolution,
                });
                if (done) setShowResolve(false);
              }}
            >
              {busy === "resolve" ? "Saving…" : "Confirm"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowResolve(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {error ? <p className="text-xs text-status-crit">{error}</p> : null}
    </div>
  );
}
