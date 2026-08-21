"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Select } from "@/components/ui";
import { VEHICLE_TYPE_LABELS } from "@/lib/constants/domain";

/** Organiser-side immersion registration; revisable until the slot is verified. */
export function OrganiserImmersionForm({
  pandalId,
  existing,
  defaultDate,
}: {
  pandalId: string;
  /** Computed on the server so this component stays pure across renders. */
  defaultDate: string;
  existing: {
    requestedDate: string;
    vehicleType: string;
    vehicleNumber: string;
    driverName: string;
    driverPhone: string;
    personCount: string;
  } | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [form, setForm] = useState(
    existing ?? {
      requestedDate: defaultDate,
      vehicleType: "TEMPO",
      vehicleNumber: "",
      driverName: "",
      driverPhone: "",
      personCount: "20",
    },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);

    const response = await fetch("/api/immersion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pandalId,
        requestedDate: form.requestedDate,
        vehicleType: form.vehicleType,
        vehicleNumber: form.vehicleNumber || null,
        driverName: form.driverName || null,
        driverPhone: form.driverPhone || null,
        personCount: Number(form.personCount || 0),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(false);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Could not register the immersion");
      return;
    }
    setSaved(true);
    startTransition(() => router.refresh());
  }

  return (
    <form
      onSubmit={submit}
      className="grid grid-cols-1 gap-3 border-t border-cmd-border pt-4 md:grid-cols-3"
    >
      <Field label="Preferred date" required>
        <Input
          type="date"
          value={form.requestedDate}
          onChange={(e) => setForm({ ...form, requestedDate: e.target.value })}
          required
        />
      </Field>
      <Field label="Vehicle type" required>
        <Select
          value={form.vehicleType}
          onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
        >
          {Object.entries(VEHICLE_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Vehicle number">
        <Input
          value={form.vehicleNumber}
          onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
          placeholder="KA-14-AB-1234"
        />
      </Field>
      <Field label="Driver name">
        <Input
          value={form.driverName}
          onChange={(e) => setForm({ ...form, driverName: e.target.value })}
        />
      </Field>
      <Field label="Driver phone">
        <Input
          value={form.driverPhone}
          onChange={(e) => setForm({ ...form, driverPhone: e.target.value })}
        />
      </Field>
      <Field label="Persons accompanying" required>
        <Input
          type="number"
          value={form.personCount}
          onChange={(e) => setForm({ ...form, personCount: e.target.value })}
          required
        />
      </Field>

      <div className="flex items-center gap-3 md:col-span-3">
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {busy ? "Saving…" : existing ? "Update Registration" : "Register Immersion"}
        </Button>
        {saved ? (
          <span className="text-xs text-status-ok">
            Sent to the traffic unit for slot allocation.
          </span>
        ) : null}
        {error ? <span className="text-xs text-status-crit">{error}</span> : null}
      </div>
    </form>
  );
}
