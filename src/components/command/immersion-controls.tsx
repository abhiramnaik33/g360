"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";

type Slot = {
  id: string;
  slotCode: string;
  date: string;
  startTime: string;
  endTime: string;
  immersionPointName: string;
  capacity: number;
  allocated: number;
};

/**
 * Traffic/police controls for one immersion plan. The stage buttons follow the
 * lifecycle order; the server rejects any attempt to skip a step.
 */
export function ImmersionControls({
  planId,
  status,
  slots,
  currentSlotId,
  holdingArea,
  trafficControls,
  routeDistanceKm,
}: {
  planId: string;
  status: string;
  slots: Slot[];
  currentSlotId: string | null;
  holdingArea: string | null;
  trafficControls: string | null;
  routeDistanceKm: number | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [slotId, setSlotId] = useState(currentSlotId ?? slots[0]?.id ?? "");
  const [area, setArea] = useState(holdingArea ?? "");
  const [controls, setControls] = useState(trafficControls ?? "");
  const [distance, setDistance] = useState(String(routeDistanceKm ?? ""));

  async function call(path: string, body?: unknown, key?: string) {
    setBusy(key ?? path);
    setError(null);
    const response = await fetch(`/api/immersion/${planId}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(null);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Action failed");
      return;
    }
    startTransition(() => router.refresh());
  }

  const disabled = busy !== null;

  return (
    <div className="space-y-4">
      {/* Slot allocation */}
      <div className="space-y-2 rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
        <div className="label-caps">1 · Allocate slot</div>
        <Select value={slotId} onChange={(e) => setSlotId(e.target.value)}>
          {slots.map((slot) => {
            const full = slot.allocated >= slot.capacity;
            return (
              <option key={slot.id} value={slot.id} disabled={full && slot.id !== currentSlotId}>
                {slot.date} · {slot.startTime}–{slot.endTime} ·{" "}
                {slot.immersionPointName} ({slot.allocated}/{slot.capacity})
                {full ? " — FULL" : ""}
              </option>
            );
          })}
        </Select>
        <Button
          size="sm"
          variant="primary"
          disabled={disabled || !slotId}
          onClick={() => call("slot", { slotId }, "slot")}
        >
          {busy === "slot" ? "Allocating…" : currentSlotId ? "Change Slot" : "Allocate Slot"}
        </Button>
      </div>

      {/* Route */}
      <div className="space-y-2 rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
        <div className="label-caps">2 · Assign route &amp; controls</div>
        <Field label="Holding area" required>
          <Input
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="e.g. Holding Area B — Gandhi Bazaar Ghat"
          />
        </Field>
        <Field label="Route distance (km)">
          <Input
            type="number"
            step="0.1"
            value={distance}
            onChange={(e) => setDistance(e.target.value)}
            placeholder="4.2"
          />
        </Field>
        <Field label="Traffic controls" required>
          <Textarea
            value={controls}
            onChange={(e) => setControls(e.target.value)}
            placeholder="Rolling block on the main road; two traffic points and one pilot vehicle."
            className="min-h-16"
          />
        </Field>
        <Button
          size="sm"
          variant="primary"
          disabled={disabled || area.trim().length < 3 || controls.trim().length < 5}
          onClick={() =>
            call(
              "route-assign",
              {
                holdingAreaName: area,
                trafficControls: controls,
                routeDistanceKm: distance ? Number(distance) : null,
              },
              "route",
            )
          }
        >
          {busy === "route" ? "Saving…" : "Assign Route"}
        </Button>
      </div>

      {/* Stage advance */}
      <div className="space-y-2 rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
        <div className="label-caps">3 · Verify, monitor and close</div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled || status !== "ROUTE_ASSIGNED"}
            onClick={() => call("advance", { stage: "VERIFIED" }, "verify")}
          >
            {busy === "verify" ? "…" : "Verify at Holding Area"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={disabled || !["VERIFIED", "ROUTE_ASSIGNED"].includes(status)}
            onClick={() => call("advance", { stage: "IN_PROGRESS" }, "start")}
          >
            {busy === "start" ? "…" : "Mark Departed"}
          </Button>
          <Button
            size="sm"
            variant="success"
            disabled={disabled || status === "COMPLETED" || status === "REGISTERED"}
            onClick={() => call("advance", { stage: "COMPLETED" }, "complete")}
          >
            {busy === "complete" ? "…" : "Mark Completed"}
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={disabled || status === "COMPLETED"}
            onClick={() => {
              const remarks = window.prompt("Reason for cancellation?");
              if (remarks) call("advance", { stage: "CANCELLED", remarks }, "cancel");
            }}
          >
            Cancel
          </Button>
        </div>

        {status === "COMPLETED" ? (
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              if (
                window.confirm(
                  "Archive this pandal for the season? The QR expires and the record closes.",
                )
              ) {
                call("archive", undefined, "archive");
              }
            }}
          >
            {busy === "archive" ? "Archiving…" : "Archive Pandal"}
          </Button>
        ) : null}
      </div>

      {error ? <p className="text-xs text-status-crit">{error}</p> : null}
    </div>
  );
}
