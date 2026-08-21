import { useState, useTransition } from "react";
import { useRouter } from "@/lib/router";
import { Button, CardBody, Field, Input, Select, Textarea } from "@/components/ui";
import {
  CITY,
  TRAFFIC_PLAN_TYPE_LABELS,
  WARDS,
} from "@/lib/constants";
import { postEnvelope } from "@/lib/api";

/**
 * Creates a traffic control. Coordinates default to the city centre and can be
 * replaced by the officer's own position, which is how a point is dropped
 * accurately while standing at the junction.
 */
export function TrafficPlanForm() {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [type, setType] = useState("HOTSPOT");
  const [ward, setWard] = useState<string>(WARDS[0]);
  const [severity, setSeverity] = useState("MEDIUM");
  const [description, setDescription] = useState("");
  const [lat, setLat] = useState(String(CITY.centre.lat));
  const [lng, setLng] = useState(String(CITY.centre.lng));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function useMyPosition() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLat(position.coords.latitude.toFixed(6));
        setLng(position.coords.longitude.toFixed(6));
      },
      () => setError("Could not read your location."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setDone(false);

    const payload = await postEnvelope("/traffic", {
        title,
        type,
        ward,
        severity,
        description: description || undefined,
        latitude: Number(lat),
        longitude: Number(lng),
      });
    setBusy(false);

    if (!payload.ok) {
      setError(payload.error ?? "Could not create the traffic control");
      return;
    }
    setTitle("");
    setDescription("");
    setDone(true);
    startTransition(() => router.refresh());
  }

  return (
    <CardBody>
      <form
        onSubmit={submit}
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        <Field label="Title" required className="md:col-span-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Kote Circle — Evening Diversion"
            required
            minLength={4}
          />
        </Field>

        <Field label="Type" required>
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            {Object.entries(TRAFFIC_PLAN_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Ward">
          <Select value={ward} onChange={(e) => setWard(e.target.value)}>
            {WARDS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Severity">
          <Select value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </Select>
        </Field>

        <Field label="Coordinates" hint="Latitude, longitude">
          <div className="flex gap-2">
            <Input value={lat} onChange={(e) => setLat(e.target.value)} />
            <Input value={lng} onChange={(e) => setLng(e.target.value)} />
          </div>
        </Field>

        <Field label="Description" className="md:col-span-3">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is being controlled, when, and for which vehicles?"
            className="min-h-16"
          />
        </Field>

        <div className="flex items-center gap-2 md:col-span-3">
          <Button type="submit" variant="primary" size="sm" disabled={busy}>
            {busy ? "Creating…" : "Create Control"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={useMyPosition}
          >
            Use my position
          </Button>
          {done ? (
            <span className="text-xs text-status-ok">
              Created and plotted on the map.
            </span>
          ) : null}
          {error ? <span className="text-xs text-status-crit">{error}</span> : null}
        </div>
      </form>
    </CardBody>
  );
}
