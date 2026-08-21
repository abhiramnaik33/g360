import { useState, useTransition } from "react";
import { useRouter } from "@/lib/router";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";
import { postEnvelope } from "@/lib/api";

type SweepResult = {
  checked: number;
  breached: number;
  escalated: number;
  permissionsExpired: number;
};

/**
 * Runs the SLA sweep on demand. In production this is a scheduled job; exposing
 * it here makes breach detection and escalation observable during a demo.
 */
export function SlaSweepButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function sweep() {
    setBusy(true);
    setResult(null);
    const payload = await postEnvelope<SweepResult>("/admin/sla/sweep");
    setBusy(false);

    if (payload.ok) {
      const { checked, breached, escalated, permissionsExpired } = payload.data;
      setResult(
        `${checked} overdue · ${breached} newly breached · ${escalated} escalated · ${permissionsExpired} permission(s) expired`,
      );
      startTransition(() => router.refresh());
    } else {
      setResult(payload.error ?? "Sweep failed");
    }
  }

  return (
    <div className="flex items-center gap-2">
      {result ? (
        <span className="text-[11px] text-cmd-dim">{result}</span>
      ) : null}
      <Button size="sm" variant="secondary" onClick={sweep} disabled={busy || pending}>
        <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
        {busy ? "Running…" : "Run SLA Sweep"}
      </Button>
    </div>
  );
}
