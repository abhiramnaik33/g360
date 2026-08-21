"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Button, Textarea } from "@/components/ui";
import { formatDateTime } from "@/lib/utils";

type Message = {
  id: string;
  senderName: string;
  senderRole: string;
  body: string;
  createdAt: string;
};

/** The host's side of the conversation with the reviewing officer. */
export function HostThread({
  applicationId,
  applicationCode,
  messages,
}: {
  applicationId: string;
  applicationCode: string;
  messages: Message[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (draft.trim().length < 2) return;
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/applications/${applicationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: draft }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Could not send the message");
      return;
    }
    setDraft("");
    startTransition(() => router.refresh());
  }

  return (
    <div>
      <div className="label-caps mb-2">
        Conversation with the reviewing officer · {applicationCode}
      </div>

      {messages.length ? (
        <ul className="mb-2 max-h-72 space-y-2 overflow-y-auto">
          {messages.map((message) => {
            const mine = message.senderRole === "ORGANISER";
            return (
              <li
                key={message.id}
                className={`rounded-card border px-3 py-2 ${
                  mine
                    ? "border-brand/30 bg-brand-soft/20"
                    : "border-cmd-border bg-cmd-surface-2"
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] font-semibold text-cmd-text">
                    {mine ? "You" : message.senderName}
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
          No messages yet. If the police have a question about your request, it
          will appear here.
        </p>
      )}

      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Reply to the officer reviewing your request…"
        className="min-h-16"
      />
      <Button
        size="sm"
        variant="primary"
        className="mt-2"
        disabled={busy || draft.trim().length < 2}
        onClick={send}
      >
        <Send className="h-3.5 w-3.5" />
        {busy ? "Sending…" : "Send"}
      </Button>
      {error ? (
        <p className="mt-1 text-xs text-status-crit">{error}</p>
      ) : null}
    </div>
  );
}
