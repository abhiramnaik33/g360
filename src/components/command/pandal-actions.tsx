"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";

/**
 * Lifecycle actions on a pandal. Each one hits an API route that performs the
 * state change, writes the audit entry and recomputes risk server-side.
 */
export function PandalActions({
  pandalId,
  status,
  hasQr,
  canActivate,
}: {
  pandalId: string;
  status: string;
  hasQr: boolean;
  canActivate: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: string, confirmMessage?: string) {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setBusy(action);
    setError(null);

    const response = await fetch(`/api/pandals/${pandalId}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(null);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Action failed");
      return;
    }
    startTransition(() => router.refresh());
  }

  const disabled = pending || busy !== null;

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap justify-end gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled}
          onClick={() => run("recompute-risk")}
        >
          {busy === "recompute-risk" ? "Recomputing…" : "Recompute Risk"}
        </Button>

        {canActivate && hasQr ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled}
            onClick={() =>
              run(
                "regenerate-qr",
                "Regenerating the QR invalidates every printed copy of the current code. Continue?",
              )
            }
          >
            {busy === "regenerate-qr" ? "Issuing…" : "Reissue QR"}
          </Button>
        ) : null}

        {canActivate && status === "APPROVED" ? (
          <Button
            size="sm"
            variant="success"
            disabled={disabled}
            onClick={() => run("activate")}
          >
            {busy === "activate" ? "Activating…" : "Activate Permission"}
          </Button>
        ) : null}

        {canActivate && (status === "ACTIVE" || status === "APPROVED") ? (
          <Button
            size="sm"
            variant="danger"
            disabled={disabled}
            onClick={() =>
              run(
                "suspend",
                "Suspending revokes the QR and shows PERMISSION REVOKED to citizens. Continue?",
              )
            }
          >
            {busy === "suspend" ? "Suspending…" : "Suspend"}
          </Button>
        ) : null}

        {canActivate && status === "SUSPENDED" ? (
          <Button
            size="sm"
            variant="success"
            disabled={disabled}
            onClick={() => run("reinstate")}
          >
            {busy === "reinstate" ? "Reinstating…" : "Reinstate"}
          </Button>
        ) : null}

        {canActivate && ["ACTIVE", "EXPIRED"].includes(status) ? (
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() =>
              run("archive", "Archive this pandal for the season? This closes the record.")
            }
          >
            {busy === "archive" ? "Archiving…" : "Archive"}
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="text-[11px] text-status-crit">{error}</p>
      ) : null}
    </div>
  );
}
