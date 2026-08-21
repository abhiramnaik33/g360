import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  Flame,
  MapPin,
  Megaphone,
  Trash2,
  TrafficCone,
  UserSearch,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { PublicCard } from "@/components/public/shell";
import { COMPLAINT_CATEGORY_LABELS, type ComplaintCategory } from "@/lib/constants";
import { postEnvelope } from "@/lib/api";

/**
 * Citizen reporting flow: choose issue → describe → photo → location → submit.
 * Everything happens on one scrollable page so a person standing in a crowd can
 * finish in a few taps without navigating between screens.
 */

const CATEGORIES: Array<{
  key: ComplaintCategory;
  icon: LucideIcon;
  tone: string;
  hint: string;
}> = [
  { key: "EMERGENCY", icon: AlertOctagon, tone: "border-red-400 bg-red-50 text-red-800", hint: "Immediate danger to life" },
  { key: "TRAFFIC", icon: TrafficCone, tone: "border-slate-300 bg-white text-slate-800", hint: "Jam, parking, blocked road" },
  { key: "NOISE", icon: Megaphone, tone: "border-slate-300 bg-white text-slate-800", hint: "Loudspeaker, timing violation" },
  { key: "FIRE_SAFETY", icon: Flame, tone: "border-slate-300 bg-white text-slate-800", hint: "Fire hazard, blocked exit" },
  { key: "ELECTRICAL", icon: Zap, tone: "border-slate-300 bg-white text-slate-800", hint: "Open wires, sparking" },
  { key: "MISSING_PERSON", icon: UserSearch, tone: "border-red-400 bg-red-50 text-red-800", hint: "Someone is lost" },
  { key: "SANITATION", icon: Trash2, tone: "border-slate-300 bg-white text-slate-800", hint: "Garbage, toilets, water" },
  { key: "OTHER", icon: AlertOctagon, tone: "border-slate-300 bg-white text-slate-800", hint: "Anything else" },
];

const FIELD =
  "w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none";

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={className}>
      <span className="block text-[11px] font-semibold text-slate-700">{label}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

type Submitted = {
  complaintCode: string;
  trackingToken: string;
  slaMinutes: number;
  priority: string;
};

export function ReportForm({
  pandalCode,
  pandalName,
}: {
  pandalCode: string;
  pandalName: string;
}) {
  const [category, setCategory] = useState<ComplaintCategory | null>(null);
  const [description, setDescription] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [anonymous, setAnonymous] = useState(true);
  const [photo, setPhoto] = useState<{ dataUrl: string; fileName: string } | null>(null);
  const [missing, setMissing] = useState({
    name: "",
    age: "",
    gender: "",
    clothing: "",
    lastSeenPlace: "",
    lastSeenAt: "",
    identifyingMarks: "",
    contactName: "",
    contactPhone: "",
  });
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Submitted | null>(null);

  function shareLocation() {
    if (!navigator.geolocation) {
      setLocationError("This browser cannot share location.");
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setLocationError(
          "Could not read your location. You can still submit — the pandal location will be used.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function pickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    // Video runs larger than a photo by its nature, so the two carry different
    // ceilings. These mirror the server's, to fail here rather than after an
    // upload the citizen waited through.
    const isVideo = file.type.startsWith("video/");
    const limitMb = isVideo ? 20 : 5;
    if (file.size > limitMb * 1024 * 1024) {
      setError(`${isVideo ? "Video" : "Photo"} must be ${limitMb} MB or smaller.`);
      return;
    }

    setError(null);
    const reader = new FileReader();
    reader.onload = () =>
      setPhoto({ dataUrl: String(reader.result), fileName: file.name });
    reader.readAsDataURL(file);
  }

  const attachmentIsVideo = photo?.dataUrl.startsWith("data:video/") ?? false;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!category) {
      setError("Please choose the type of issue.");
      return;
    }
    setPending(true);
    setError(null);

    const payload = await postEnvelope<Submitted>("/public/report", {
        pandalCode,
        category,
        description,
        citizenName: anonymous ? "" : name,
        citizenPhone: anonymous ? "" : phone,
        isAnonymous: anonymous,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        photo,
        missingPerson:
          category === "MISSING_PERSON"
            ? {
                ...missing,
                age: missing.age.trim() ? Number(missing.age) : null,
              }
            : null,
      });
    setPending(false);

    if (!payload.ok) {
      setError(payload.error ?? "Could not submit your report. Please try again.");
      return;
    }
    setResult(payload.data);
  }

  // ---- Confirmation ------------------------------------------------------
  if (result) {
    return (
      <PublicCard>
        <div className="flex flex-col items-center py-4 text-center">
          <CheckCircle2 className="h-14 w-14 text-emerald-600" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">
            Report received
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Your complaint has been sent to the control room and will be assigned
            to an officer.
          </p>

          <div className="mt-4 w-full rounded-lg border-2 border-amber-300 bg-amber-50 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Your Complaint ID
            </div>
            <div className="mt-0.5 font-mono text-xl font-bold text-slate-900">
              {result.complaintCode}
            </div>
          </div>

          <p className="mt-3 text-sm text-slate-700">
            Priority <span className="font-semibold">{result.priority}</span> ·
            target response within{" "}
            <span className="font-semibold">{result.slaMinutes} minutes</span>.
          </p>

          <Link
            to={`/track/${result.trackingToken}`}
            className="mt-4 w-full rounded-lg bg-slate-900 px-4 py-3 text-center text-sm font-bold text-white"
          >
            Track this complaint
          </Link>
          <Link
            to={`/pandal/${pandalCode}`}
            className="mt-2 text-sm text-slate-600 underline"
          >
            Back to pandal
          </Link>
        </div>
      </PublicCard>
    );
  }

  // ---- Form --------------------------------------------------------------
  return (
    <form onSubmit={submit} className="space-y-4">
      <PublicCard>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Reporting an issue at
        </div>
        <div className="mt-0.5 text-base font-semibold text-slate-900">
          {pandalName}
        </div>
        <div className="font-mono text-xs text-slate-500">{pandalCode}</div>
      </PublicCard>

      {/* STEP 1 — category */}
      <PublicCard>
        <h2 className="text-sm font-semibold text-slate-900">
          1. What is the issue?
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {CATEGORIES.map((item) => {
            const Icon = item.icon;
            const active = category === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setCategory(item.key)}
                className={`flex flex-col items-start gap-1 rounded-lg border-2 p-3 text-left transition-colors ${
                  active
                    ? "border-amber-500 bg-amber-50 text-slate-900"
                    : item.tone
                } hover:border-amber-400`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-sm font-semibold leading-tight">
                  {COMPLAINT_CATEGORY_LABELS[item.key]}
                </span>
                <span className="text-[11px] text-slate-500">{item.hint}</span>
              </button>
            );
          })}
        </div>
      </PublicCard>

      {/* STEP 2 — description */}
      <PublicCard>
        <h2 className="text-sm font-semibold text-slate-900">
          2. Describe what you are seeing
        </h2>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          minLength={10}
          maxLength={2000}
          rows={4}
          placeholder="For example: loudspeakers are still running at full volume after 11 PM."
          className="mt-2 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
        />
        <div className="mt-1 text-right text-[11px] text-slate-400">
          {description.length}/2000
        </div>
      </PublicCard>

      {/* A description written in a panic tends to omit exactly what a
          searching officer needs first, so for a missing person the form asks
          rather than hopes. Section 13 also restricts this information, so
          none of it is returned by the public tracking endpoint. */}
      {category === "MISSING_PERSON" ? (
        <PublicCard className="border-red-300 bg-red-50">
          <h2 className="text-sm font-semibold text-red-900">
            Details of the missing person
          </h2>
          <p className="mt-1 text-xs text-red-800">
            If they are a child, or in danger, call 112 now. These details go
            straight to the officers searching and are not shown publicly.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Field label="Name" className="col-span-2">
              <input
                value={missing.name}
                onChange={(e) => setMissing({ ...missing, name: e.target.value })}
                className={FIELD}
                placeholder="Full name if known"
              />
            </Field>

            <Field label="Age">
              <input
                value={missing.age}
                onChange={(e) => setMissing({ ...missing, age: e.target.value })}
                inputMode="numeric"
                className={FIELD}
                placeholder="Years"
              />
            </Field>

            <Field label="Gender">
              <select
                value={missing.gender}
                onChange={(e) => setMissing({ ...missing, gender: e.target.value })}
                className={FIELD}
              >
                <option value="">Not stated</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </Field>

            <Field label="What are they wearing?" className="col-span-2">
              <input
                value={missing.clothing}
                onChange={(e) => setMissing({ ...missing, clothing: e.target.value })}
                className={FIELD}
                placeholder="Colour and type of clothes, footwear"
              />
            </Field>

            <Field label="Last seen where?" className="col-span-2">
              <input
                value={missing.lastSeenPlace}
                onChange={(e) =>
                  setMissing({ ...missing, lastSeenPlace: e.target.value })
                }
                className={FIELD}
                placeholder="Near the stage, by the east gate"
              />
            </Field>

            <Field label="Last seen when?" className="col-span-2">
              <input
                type="datetime-local"
                value={missing.lastSeenAt}
                onChange={(e) => setMissing({ ...missing, lastSeenAt: e.target.value })}
                className={FIELD}
              />
            </Field>

            <Field label="Anything that helps identify them" className="col-span-2">
              <input
                value={missing.identifyingMarks}
                onChange={(e) =>
                  setMissing({ ...missing, identifyingMarks: e.target.value })
                }
                className={FIELD}
                placeholder="Height, spectacles, a birthmark"
              />
            </Field>

            <Field label="Who should the officer call?">
              <input
                value={missing.contactName}
                onChange={(e) => setMissing({ ...missing, contactName: e.target.value })}
                className={FIELD}
                placeholder="Your name"
              />
            </Field>

            <Field label="Contact number">
              <input
                value={missing.contactPhone}
                onChange={(e) =>
                  setMissing({ ...missing, contactPhone: e.target.value })
                }
                inputMode="tel"
                className={FIELD}
                placeholder="Mobile"
              />
            </Field>
          </div>

          <p className="mt-3 text-[11px] text-red-800">
            A recent photograph helps more than anything else. Add one in the
            next step if you have it.
          </p>
        </PublicCard>
      ) : null}

      {/* STEP 3 — photo */}
      <PublicCard>
        <h2 className="text-sm font-semibold text-slate-900">
          3. Add a photo or video{" "}
          <span className="font-normal text-slate-500">(optional)</span>
        </h2>
        {photo ? (
          <div className="mt-2">
            {attachmentIsVideo ? (
              <video
                src={photo.dataUrl}
                controls
                playsInline
                className="max-h-56 w-full rounded-md bg-black"
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={photo.dataUrl}
                alt="Selected evidence"
                className="max-h-56 w-full rounded-md object-cover"
              />
            )}
            <button
              type="button"
              onClick={() => setPhoto(null)}
              className="mt-2 text-sm text-red-600 underline"
            >
              Remove {attachmentIsVideo ? "video" : "photo"}
            </button>
          </div>
        ) : (
          <label className="mt-2 flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 py-6 text-sm font-medium text-slate-600 hover:border-amber-400">
            <Camera className="h-5 w-5" />
            Take or choose a photo or video
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
              capture="environment"
              onChange={pickPhoto}
              className="hidden"
            />
          </label>
        )}
        <p className="mt-2 text-[11px] text-slate-500">
          Photo up to 5 MB, video up to 20 MB.
        </p>
      </PublicCard>

      {/* STEP 4 — location */}
      <PublicCard>
        <h2 className="text-sm font-semibold text-slate-900">
          4. Share your location
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          This helps the officer reach the exact spot.
        </p>
        {coords ? (
          <p className="mt-2 flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <MapPin className="h-4 w-4" />
            Location captured ({coords.lat.toFixed(5)}, {coords.lng.toFixed(5)})
          </p>
        ) : (
          <button
            type="button"
            onClick={shareLocation}
            disabled={locating}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-slate-300 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <MapPin className="h-4 w-4" />
            {locating ? "Getting location…" : "Use my current location"}
          </button>
        )}
        {locationError ? (
          <p className="mt-2 text-xs text-amber-700">{locationError}</p>
        ) : null}
      </PublicCard>

      {/* STEP 5 — identity */}
      <PublicCard>
        <h2 className="text-sm font-semibold text-slate-900">
          5. Your details
        </h2>
        <label className="mt-2 flex items-center gap-2 text-sm text-slate-800">
          <input
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
            className="h-4 w-4 accent-amber-500"
          />
          Report anonymously
        </label>
        {!anonymous ? (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile number"
              inputMode="tel"
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">
            You can still track the complaint with the ID shown after
            submission.
          </p>
        )}
      </PublicCard>

      {error ? (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending || !category || description.trim().length < 10}
        className="w-full rounded-lg bg-amber-500 px-4 py-4 text-base font-bold text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Submitting…" : "Submit Report"}
      </button>
    </form>
  );
}
