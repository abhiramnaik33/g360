"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, MessageSquare, Send, X } from "lucide-react";
import { Button, Textarea } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";
import { ROLE_LABELS, type Role } from "@/lib/constants/domain";

type Message = {
  id: string;
  senderName: string;
  senderRole: string;
  body: string;
  createdAt: string;
};

/**
 * The police portal's decision bar: approve the whole request, deny it, or talk
 * to the host. This is the primary path; the per-department cards below the
 * page remain for departments that want to record their own clearance.
 */
export function HostDecision({
  applicationId,
  status,
  pendingDepartments,
  hostName,
  hostPhone,
  hostEmail,
  messages,
}: {
  applicationId: string;
  status: string;
  pendingDepartments: string[];
  hostName: string;
  hostPhone: string;
  hostEmail: string | null;
  messages: Message[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const [showDeny, setShowDeny] = useState(false);
  const [reason, setReason] = useState("");
  const [remarks, setRemarks] = useState("");
  const [showApprove, setShowApprove] = useState(false);
  const [draft, setDraft] = useState("");

  const decided = status === "APPROVED" || status === "REJECTED";

  async function decide(decision: "APPROVE" | "DENY", text: string) {
    setBusy(decision);
    setError(null);
    const response = await fetch(`/api/applications/${applicationId}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, remarks: text || undefined }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(null);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Could not record the decision");
      return;
    }
    if (decision === "APPROVE") {
      setResult(
        `Approved. Pandal ID ${payload.data.pandalCode} is active and its QR code has been issued.`,
      );
    } else {
      setResult("Request denied. The host has been notified.");
    }
    setShowApprove(false);
    setShowDeny(false);
    startTransition(() => router.refresh());
  }

  async function send() {
    if (draft.trim().length < 2) return;
    setBusy("message");
    setError(null);
    const response = await fetch(`/api/applications/${applicationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: draft }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(null);
    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Could not send the message");
      return;
    }
    setDraft("");
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-3">
      {result ? (
        <p className="rounded-card border border-status-ok/40 bg-status-ok-soft px-3 py-2 text-xs text-status-ok">
          {result}
        </p>
      ) : null}

      {/* ---- Decision ---- */}
      {!decided ? (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="success"
              disabled={busy !== null}
              onClick={() => setShowApprove((v) => !v)}
            >
              <Check className="h-4 w-4" />
              Approve Request
            </Button>
            <Button
              variant="danger"
              disabled={busy !== null}
              onClick={() => setShowDeny((v) => !v)}
            >
              <X className="h-4 w-4" />
              Deny Request
            </Button>
          </div>

          {showApprove ? (
            <div className="space-y-2 rounded-card border border-status-ok/40 bg-status-ok-soft/30 p-3">
              {pendingDepartments.length ? (
                <p className="text-xs text-status-warn">
                  {pendingDepartments.join(", ")}{" "}
                  {pendingDepartments.length === 1 ? "has" : "have"} not recorded a
                  decision. Approving now records{" "}
                  {pendingDepartments.length === 1 ? "it" : "them"} on your
                  authority, and the audit trail will say so.
                </p>
              ) : (
                <p className="text-xs text-status-ok">
                  All five departments have already cleared this request.
                </p>
              )}
              <Textarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Conditions or remarks for the host (optional)"
                className="min-h-16"
              />
              <Button
                variant="success"
                size="sm"
                disabled={busy !== null}
                onClick={() => decide("APPROVE", remarks)}
              >
                {busy === "APPROVE" ? "Approving…" : "Confirm Approval"}
              </Button>
            </div>
          ) : null}

          {showDeny ? (
            <div className="space-y-2 rounded-card border border-status-crit/40 bg-status-crit-soft/30 p-3">
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why is this request being denied? The host sees this text."
                className="min-h-16"
              />
              <Button
                variant="danger"
                size="sm"
                disabled={busy !== null || reason.trim().length < 5}
                onClick={() => decide("DENY", reason)}
              >
                {busy === "DENY" ? "Denying…" : "Confirm Denial"}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p className="rounded-card border border-cmd-border bg-cmd-surface-2 px-3 py-2 text-xs text-cmd-muted">
          This request has been {status === "APPROVED" ? "approved" : "denied"}.
        </p>
      )}

      {/* ---- Talk to the host ---- */}
      <div className="rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
        <div className="mb-2 flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-cmd-dim" />
          <span className="text-sm font-semibold text-cmd-text">
            Talk to the host
          </span>
        </div>

        <div className="mb-2 flex flex-wrap gap-2">
          <a
            href={`tel:${hostPhone}`}
            className="rounded-card border border-cmd-border-strong px-2.5 py-1 text-[11px] font-medium text-cmd-text hover:bg-cmd-surface-3"
          >
            Call {hostName} · {hostPhone}
          </a>
          {hostEmail ? (
            <a
              href={`mailto:${hostEmail}`}
              className="rounded-card border border-cmd-border-strong px-2.5 py-1 text-[11px] font-medium text-cmd-text hover:bg-cmd-surface-3"
            >
              Email
            </a>
          ) : null}
        </div>

        {messages.length ? (
          <ul className="mb-2 max-h-64 space-y-2 overflow-y-auto">
            {messages.map((message) => {
              const fromHost = message.senderRole === "ORGANISER";
              return (
                <li
                  key={message.id}
                  className={`rounded-card border px-2.5 py-2 ${
                    fromHost
                      ? "border-cmd-border bg-cmd-surface"
                      : "border-brand/30 bg-brand-soft/20"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] font-semibold text-cmd-text">
                      {message.senderName}
                      <span className="ml-1 font-normal text-cmd-dim">
                        {ROLE_LABELS[message.senderRole as Role] ?? message.senderRole}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] text-cmd-dim">
                      {formatDateTime(message.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-cmd-muted">{message.body}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mb-2 text-[11px] text-cmd-dim">
            No messages yet. Ask the host a question instead of denying the
            request outright.
          </p>
        )}

        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message the host — they see it in their portal and get notified."
          className="min-h-16"
        />
        <Button
          size="sm"
          variant="primary"
          className="mt-2"
          disabled={busy !== null || draft.trim().length < 2}
          onClick={send}
        >
          <Send className="h-3.5 w-3.5" />
          {busy === "message" ? "Sending…" : "Send Message"}
        </Button>
      </div>

      {error ? <p className="text-xs text-status-crit">{error}</p> : null}
    </div>
  );
}
