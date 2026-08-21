"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { Button, Input } from "@/components/ui";

/**
 * Officer evidence capture. On a phone this opens the rear camera directly;
 * the officer's GPS position is attached where the browser allows it, so the
 * photograph is anchored to a place as well as a time.
 */
export function EvidenceUploader({ complaintId }: { complaintId: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [file, setFile] = useState<{ dataUrl: string; name: string } | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    if (selected.size > 5 * 1024 * 1024) {
      setError("Photo must be 5 MB or smaller.");
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () =>
      setFile({ dataUrl: String(reader.result), name: selected.name });
    reader.readAsDataURL(selected);
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError(null);

    const position = await new Promise<GeolocationPosition | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        resolve,
        () => resolve(null),
        { timeout: 6000 },
      );
    });

    const response = await fetch(`/api/complaints/${complaintId}/evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        files: [
          {
            dataUrl: file.dataUrl,
            caption: caption || undefined,
            latitude: position?.coords.latitude ?? null,
            longitude: position?.coords.longitude ?? null,
          },
        ],
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(false);

    if (!response.ok || !payload.ok) {
      setError(payload.error ?? "Upload failed");
      return;
    }
    setFile(null);
    setCaption("");
    startTransition(() => router.refresh());
  }

  return (
    <div className="space-y-2 border-t border-cmd-border pt-3">
      <div className="label-caps">Upload evidence</div>

      {file ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={file.dataUrl}
            alt="Selected evidence"
            className="max-h-44 w-full rounded-card object-cover"
          />
          <Input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Caption (optional)"
          />
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={upload} disabled={busy}>
              {busy ? "Uploading…" : "Attach Evidence"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setFile(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-card border border-dashed border-cmd-border-strong py-4 text-xs font-medium text-cmd-muted hover:border-brand hover:text-cmd-text">
          <Camera className="h-4 w-4" />
          Take or choose a photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={pick}
            className="hidden"
          />
        </label>
      )}

      {error ? <p className="text-xs text-status-crit">{error}</p> : null}
    </div>
  );
}
