"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, CheckCircle2, MapPin, XCircle } from "lucide-react";
import { Button, Card, Field, Textarea } from "@/components/ui";
import { cn, distanceMeters, formatDistance } from "@/lib/utils";
import { LOCATION_MISMATCH_THRESHOLD_M } from "@/lib/constants/domain";

type ChecklistItem = {
  category: string;
  code: string;
  label: string;
  critical: boolean;
};

type Category = { key: string; label: string };

type Answer = { result: "YES" | "NO" | "NA"; remarks: string };

/**
 * The digital inspection instrument.
 *
 * Every completed inspection carries GPS, a timestamp, checklist answers and
 * photographs, so it stands as a permanent record rather than a note. The
 * officer's live position is compared against the approved location while they
 * work, which is how a relocated pandal gets caught.
 */
export function InspectionForm({
  inspectionId,
  pandal,
  checklist,
  categories,
}: {
  inspectionId: string;
  pandal: {
    id: string;
    name: string;
    code: string;
    latitude: number | null;
    longitude: number | null;
    address: string;
  };
  checklist: ChecklistItem[];
  categories: Category[];
}) {
  const router = useRouter();

  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(
      checklist.map((item) => [item.code, { result: "YES", remarks: "" }]),
    ),
  );
  const [remarks, setRemarks] = useState("");
  const [photos, setPhotos] = useState<Array<{ dataUrl: string; caption: string }>>([]);
  const [position, setPosition] = useState<GeolocationCoordinates | null>(null);
  const [locating, setLocating] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      // Clear on the next tick rather than synchronously inside the effect.
      const timer = setTimeout(() => setLocating(false), 0);
      return () => clearTimeout(timer);
    }
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        setPosition(p.coords);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, []);

  const gpsDistance = useMemo(() => {
    if (!position || pandal.latitude == null || pandal.longitude == null) return null;
    return distanceMeters(
      pandal.latitude,
      pandal.longitude,
      position.latitude,
      position.longitude,
    );
  }, [position, pandal.latitude, pandal.longitude]);

  const mismatch =
    gpsDistance != null && gpsDistance > LOCATION_MISMATCH_THRESHOLD_M;

  const failures = checklist.filter((item) => answers[item.code]?.result === "NO");
  const criticalFailures = failures.filter((item) => item.critical);
  const answered = checklist.filter((item) => answers[item.code]?.result !== "NA");
  const projectedScore = answered.length
    ? Math.round(((answered.length - failures.length) / answered.length) * 100)
    : 0;
  const projectedResult =
    criticalFailures.length > 0
      ? "FAIL"
      : failures.length > 0
        ? "PASS WITH OBSERVATIONS"
        : "PASS";

  function setAnswer(code: string, patch: Partial<Answer>) {
    setAnswers((prev) => ({ ...prev, [code]: { ...prev[code], ...patch } }));
  }

  function addPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Each photo must be 5 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      setPhotos((prev) => [
        ...prev,
        { dataUrl: String(reader.result), caption: "" },
      ]);
    reader.readAsDataURL(file);
  }

  async function submit() {
    setBusy(true);
    setError(null);

    const response = await fetch(`/api/inspections/${inspectionId}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        answers: checklist.map((item) => ({
          code: item.code,
          result: answers[item.code].result,
          remarks: answers[item.code].remarks || null,
        })),
        remarks: remarks || null,
        latitude: position?.latitude ?? null,
        longitude: position?.longitude ?? null,
        evidence: photos.map((photo) => ({
          dataUrl: photo.dataUrl,
          caption: photo.caption || null,
        })),
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(false);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Could not save the inspection");
      return;
    }
    router.push(`/inspections/${inspectionId}`);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {/* Context */}
      <Card className="p-3">
        <div className="text-sm font-semibold text-cmd-text">{pandal.name}</div>
        <div className="code-id text-[11px] text-cmd-dim">{pandal.code}</div>
        <div className="mt-1 text-[11px] text-cmd-muted">{pandal.address}</div>

        <div
          className={cn(
            "mt-2.5 flex items-start gap-2 rounded-card border px-2.5 py-2 text-[11px]",
            mismatch
              ? "border-status-crit/40 bg-status-crit-soft text-status-crit"
              : gpsDistance != null
                ? "border-status-ok/40 bg-status-ok-soft text-status-ok"
                : "border-cmd-border text-cmd-dim",
          )}
        >
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            {locating ? (
              "Acquiring GPS…"
            ) : gpsDistance == null ? (
              "GPS unavailable — the inspection will be recorded without location verification."
            ) : mismatch ? (
              <>
                <strong>Location mismatch.</strong> You are{" "}
                {formatDistance(gpsDistance)} from the approved point (threshold{" "}
                {LOCATION_MISMATCH_THRESHOLD_M} m). Submitting will flag this
                pandal.
              </>
            ) : (
              <>
                Location verified — {formatDistance(gpsDistance)} from the
                approved point.
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Checklist */}
      {categories.map((category) => {
        const items = checklist.filter((item) => item.category === category.key);
        return (
          <Card key={category.key}>
            <div className="border-b border-cmd-border px-3 py-2 text-sm font-semibold text-cmd-text">
              {category.label}
            </div>
            <ul className="divide-y divide-cmd-border">
              {items.map((item) => {
                const answer = answers[item.code];
                return (
                  <li key={item.code} className="px-3 py-2.5">
                    <div className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 text-xs text-cmd-text">
                        {item.label}
                        {item.critical ? (
                          <span className="ml-1 text-[9px] uppercase tracking-wider text-status-crit">
                            critical
                          </span>
                        ) : null}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {(["YES", "NO", "NA"] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setAnswer(item.code, { result: value })}
                          className={cn(
                            "rounded-card border py-1.5 text-[11px] font-semibold transition-colors",
                            answer.result === value
                              ? value === "YES"
                                ? "border-status-ok bg-status-ok-soft text-status-ok"
                                : value === "NO"
                                  ? "border-status-crit bg-status-crit-soft text-status-crit"
                                  : "border-cmd-border-strong bg-cmd-surface-3 text-cmd-muted"
                              : "border-cmd-border text-cmd-dim",
                          )}
                        >
                          {value === "NA" ? "N/A" : value}
                        </button>
                      ))}
                    </div>

                    {answer.result === "NO" ? (
                      <input
                        value={answer.remarks}
                        onChange={(e) =>
                          setAnswer(item.code, { remarks: e.target.value })
                        }
                        placeholder="What exactly is deficient?"
                        className="mt-2 w-full rounded-card border border-status-crit/40 bg-cmd-surface-2 px-2 py-1.5 text-xs text-cmd-text"
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}

      {/* Evidence */}
      <Card className="p-3">
        <div className="label-caps mb-2">Photographic Evidence</div>
        {photos.length ? (
          <div className="mb-2 grid grid-cols-3 gap-2">
            {photos.map((photo, index) => (
              <div key={index} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.dataUrl}
                  alt={`Evidence ${index + 1}`}
                  className="h-24 w-full rounded-card object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPhotos((prev) => prev.filter((_, i) => i !== index))
                  }
                  className="absolute right-1 top-1 rounded-full bg-black/70 px-1.5 text-xs text-white"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {photos.length < 6 ? (
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-card border border-dashed border-cmd-border-strong py-3 text-xs font-medium text-cmd-muted active:bg-cmd-surface-2">
            <Camera className="h-4 w-4" />
            Capture photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={addPhoto}
              className="hidden"
            />
          </label>
        ) : null}
      </Card>

      {/* Remarks */}
      <Card className="p-3">
        <Field label="Inspection remarks">
          <Textarea
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Overall observation and instruction given to the organiser."
          />
        </Field>
      </Card>

      {/* Result preview & submit */}
      <Card className="p-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="label-caps">Projected result</div>
            <div
              className={cn(
                "mt-0.5 text-lg font-bold",
                projectedResult === "FAIL"
                  ? "text-status-crit"
                  : projectedResult === "PASS"
                    ? "text-status-ok"
                    : "text-status-warn",
              )}
            >
              {projectedResult}
            </div>
          </div>
          <div className="text-right">
            <div className="label-caps">Score</div>
            <div className="text-2xl font-bold tabular text-cmd-text">
              {projectedScore}%
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1 text-status-ok">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {answered.length - failures.length} satisfactory
          </span>
          <span className="flex items-center gap-1 text-status-crit">
            <XCircle className="h-3.5 w-3.5" />
            {failures.length} deficient ({criticalFailures.length} critical)
          </span>
        </div>

        {error ? (
          <p className="mt-2 text-xs text-status-crit">{error}</p>
        ) : null}

        <Button
          variant="primary"
          size="lg"
          className="mt-3 w-full"
          disabled={busy}
          onClick={submit}
        >
          {busy ? "Filing inspection…" : "Complete Inspection"}
        </Button>
        <p className="mt-1.5 text-center text-[10px] text-cmd-dim">
          This creates a permanent record and updates the pandal&apos;s risk score.
        </p>
      </Card>
    </div>
  );
}
