"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, MapPin, Tent } from "lucide-react";
import { LocationPicker } from "@/components/forms/location-picker";
import {
  CITIES,
  ROAD_TYPE_LABELS,
  cityByName,
} from "@/lib/constants/domain";

/**
 * HOST REGISTRATION — one form, not a wizard.
 *
 * The order is the order the user asked for: Sangha name, then Adhyaksha name,
 * then everything else grouped so it reads like a paper application. One
 * submission creates the account, the organisation and the request.
 */

type Result = {
  applicationCode: string;
  pandalCode: string;
  email: string;
  stationName: string;
};

export function HostForm({ defaultDates }: { defaultDates: { start: string; end: string } }) {
  const [form, setForm] = useState({
    // Who is hosting
    organisationName: "",
    presidentName: "",
    presidentPhone: "",
    email: "",
    password: "",
    organisationType: "MANDAL",
    registrationNumber: "",
    establishedYear: "",
    secretaryName: "",
    secretaryPhone: "",
    organisationAddress: "",

    // The pandal
    pandalName: "",
    city: "Shivamogga",
    ward: "",
    address: "",
    landmark: "",
    latitude: CITIES[0].lat as number,
    longitude: CITIES[0].lng as number,
    roadType: "INTERNAL_ROAD",
    accessWidthM: "",
    nearSensitiveLocation: false,

    // The celebration
    festivalStartDate: defaultDates.start,
    festivalEndDate: defaultDates.end,
    expectedDailyFootfall: "",
    peakHoursStart: "18:00",
    peakHoursEnd: "22:00",
    soundSystemUsed: true,
    soundStartTime: "09:00",
    soundEndTime: "22:00",
    volunteerCount: "",
    idolHeightFt: "",
    pandalSizeSqm: "",

    // Safety
    fireExtinguishers: "",
    fireNocNumber: "",
    emergencyExits: "",
    electricalLoadKw: "",
    electricalContractor: "",
    cctvCameras: "",
    firstAidAvailable: false,
    drinkingWaterAvailable: false,
    toiletsAvailable: false,

    declaration: false,
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const set = (patch: Partial<typeof form>) =>
    setForm((prev) => ({ ...prev, ...patch }));

  /** Moving the city recentres the map, unless a pin has already been placed. */
  function changeCity(name: string) {
    const c = cityByName(name);
    set({ city: name, latitude: c.lat, longitude: c.lng });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const num = (v: string) => (v === "" ? null : Number(v));

    const response = await fetch("/api/public/host", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        registrationNumber: form.registrationNumber || null,
        establishedYear: num(form.establishedYear),
        secretaryName: form.secretaryName || null,
        secretaryPhone: form.secretaryPhone || null,
        landmark: form.landmark || null,
        accessWidthM: num(form.accessWidthM),
        expectedDailyFootfall: Number(form.expectedDailyFootfall || 0),
        volunteerCount: Number(form.volunteerCount || 0),
        idolHeightFt: num(form.idolHeightFt),
        pandalSizeSqm: num(form.pandalSizeSqm),
        fireExtinguishers: Number(form.fireExtinguishers || 0),
        fireNocNumber: form.fireNocNumber || null,
        emergencyExits: Number(form.emergencyExits || 0),
        electricalLoadKw: num(form.electricalLoadKw),
        electricalContractor: form.electricalContractor || null,
        cctvCameras: Number(form.cctvCameras || 0),
        soundStartTime: form.soundSystemUsed ? form.soundStartTime : null,
        soundEndTime: form.soundSystemUsed ? form.soundEndTime : null,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setBusy(false);

    if (!response.ok || !payload.ok) {
      const detail = Array.isArray(payload.details)
        ? payload.details[0]?.message
        : null;
      setError(detail || payload.error || "Could not submit your registration.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setResult(payload.data);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---- Confirmation ------------------------------------------------------
  if (result) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
        <h2 className="mt-3 text-xl font-bold text-slate-900">
          Registration received
        </h2>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
          Your request has gone to <strong>{result.stationName}</strong> for
          review. The police may message you with a query before deciding. Once
          approved, your QR code becomes available to print.
        </p>

        <div className="mx-auto mt-5 grid max-w-lg grid-cols-2 gap-3">
          <div className="rounded-lg border-2 border-amber-300 bg-amber-50 px-3 py-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-800">
              Application ID
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
              {result.applicationCode}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 px-3 py-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Pandal ID
            </div>
            <div className="mt-0.5 font-mono text-base font-bold text-slate-900">
              {result.pandalCode}
            </div>
          </div>
        </div>

        <p className="mt-4 text-sm text-slate-600">
          Sign in with <strong>{result.email}</strong> to track it.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-md bg-slate-900 px-5 py-3 text-sm font-bold text-white"
        >
          Go to login
        </Link>
      </div>
    );
  }

  // ---- Form --------------------------------------------------------------
  return (
    <form onSubmit={submit} className="space-y-4">
      {error ? (
        <p className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </p>
      ) : null}

      {/* ---------- 1. WHO IS HOSTING ---------- */}
      <Section
        step="1"
        title="Who is hosting"
        note="The Sangha or organisation putting up the pandal."
      >
        <Field label="Sangha / Organisation name" required className="sm:col-span-2">
          <Input
            value={form.organisationName}
            onChange={(v) => set({ organisationName: v })}
            placeholder="Shri Ganesh Utsav Mandal, Gandhi Bazaar"
            required
          />
        </Field>

        <Field label="Adhyaksha (President) name" required>
          <Input
            value={form.presidentName}
            onChange={(v) => set({ presidentName: v })}
            placeholder="Sri Basavaraj Patil"
            required
          />
        </Field>
        <Field label="President mobile number" required>
          <Input
            value={form.presidentPhone}
            onChange={(v) => set({ presidentPhone: v })}
            placeholder="9845012345"
            inputMode="tel"
            required
          />
        </Field>

        <Field label="Organisation type" required>
          <Select
            value={form.organisationType}
            onChange={(v) => set({ organisationType: v })}
            options={[
              ["MANDAL", "Utsav Mandal"],
              ["TRUST", "Trust"],
              ["SOCIETY", "Registered Society"],
              ["RESIDENT_ASSOCIATION", "Resident Association"],
              ["OTHER", "Other"],
            ]}
          />
        </Field>
        <Field label="Registration number" hint="If your Sangha is registered">
          <Input
            value={form.registrationNumber}
            onChange={(v) => set({ registrationNumber: v })}
            placeholder="SHM/REG/2011/1042"
          />
        </Field>

        <Field label="Established year">
          <Input
            type="number"
            value={form.establishedYear}
            onChange={(v) => set({ establishedYear: v })}
            placeholder="1998"
          />
        </Field>
        <Field label="Secretary name">
          <Input
            value={form.secretaryName}
            onChange={(v) => set({ secretaryName: v })}
          />
        </Field>
        <Field label="Secretary mobile">
          <Input
            value={form.secretaryPhone}
            onChange={(v) => set({ secretaryPhone: v })}
            inputMode="tel"
          />
        </Field>

        <Field label="Organisation address" required className="sm:col-span-2">
          <Textarea
            value={form.organisationAddress}
            onChange={(v) => set({ organisationAddress: v })}
            placeholder="Office or correspondence address"
            required
          />
        </Field>
      </Section>

      {/* ---------- 2. LOGIN ---------- */}
      <Section
        step="2"
        title="Your login"
        note="Used to track this request and, once approved, to print your QR code."
      >
        <Field label="Email address" required>
          <Input
            type="email"
            value={form.email}
            onChange={(v) => set({ email: v })}
            placeholder="you@example.com"
            required
          />
        </Field>
        <Field label="Create a password" required hint="At least 8 characters">
          <Input
            type="password"
            value={form.password}
            onChange={(v) => set({ password: v })}
            required
          />
        </Field>
      </Section>

      {/* ---------- 3. THE PANDAL ---------- */}
      <Section
        step="3"
        title="The pandal and where it will stand"
        note="Place the pin exactly where the pandal will be erected — the police verify this on site."
      >
        <Field label="Pandal name" required className="sm:col-span-2">
          <Input
            value={form.pandalName}
            onChange={(v) => set({ pandalName: v })}
            placeholder="Gandhi Bazaar Sarvajanika Ganeshotsava"
            required
          />
        </Field>

        <Field label="City" required>
          <Select
            value={form.city}
            onChange={changeCity}
            options={CITIES.map((c) => [c.name, c.name] as [string, string])}
          />
        </Field>
        <Field label="Ward / locality" required>
          <Input
            value={form.ward}
            onChange={(v) => set({ ward: v })}
            placeholder="Gandhi Bazaar"
            required
          />
        </Field>

        <Field label="Site address" required className="sm:col-span-2">
          <Textarea
            value={form.address}
            onChange={(v) => set({ address: v })}
            placeholder="Street and area where the pandal will be erected"
            required
          />
        </Field>
        <Field label="Landmark" className="sm:col-span-2">
          <Input
            value={form.landmark}
            onChange={(v) => set({ landmark: v })}
            placeholder="Opposite the Clock Tower"
          />
        </Field>

        <div className="sm:col-span-2">
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <MapPin className="h-3.5 w-3.5 text-amber-600" />
            Mark the exact location
            <span className="text-red-600">*</span>
          </p>
          <LocationPicker
            latitude={form.latitude}
            longitude={form.longitude}
            onChange={(p) => set({ latitude: p.lat, longitude: p.lng })}
          />
          <p className="mt-1 font-mono text-[11px] text-slate-500">
            {form.latitude.toFixed(6)}, {form.longitude.toFixed(6)}
          </p>
        </div>

        <Field label="Road type" required hint="Affects crowd and access safety">
          <Select
            value={form.roadType}
            onChange={(v) => set({ roadType: v })}
            options={Object.entries(ROAD_TYPE_LABELS) as [string, string][]}
          />
        </Field>
        <Field label="Access width (metres)" hint="A fire tender needs at least 4 m">
          <Input
            type="number"
            step="0.1"
            value={form.accessWidthM}
            onChange={(v) => set({ accessWidthM: v })}
          />
        </Field>

        <Check
          className="sm:col-span-2"
          label="The site is next to a place of worship, hospital or school"
          checked={form.nearSensitiveLocation}
          onChange={(v) => set({ nearSensitiveLocation: v })}
        />
      </Section>

      {/* ---------- 4. THE CELEBRATION ---------- */}
      <Section step="4" title="The celebration">
        <Field label="From date" required>
          <Input
            type="date"
            value={form.festivalStartDate}
            onChange={(v) => set({ festivalStartDate: v })}
            required
          />
        </Field>
        <Field label="To date" required>
          <Input
            type="date"
            value={form.festivalEndDate}
            onChange={(v) => set({ festivalEndDate: v })}
            required
          />
        </Field>

        <Field
          label="Expected visitors per day"
          required
          hint="Be realistic — this decides the police bandobast"
        >
          <Input
            type="number"
            value={form.expectedDailyFootfall}
            onChange={(v) => set({ expectedDailyFootfall: v })}
            placeholder="5000"
            required
          />
        </Field>
        <Field label="Number of volunteers" required>
          <Input
            type="number"
            value={form.volunteerCount}
            onChange={(v) => set({ volunteerCount: v })}
            placeholder="20"
            required
          />
        </Field>

        <Field label="Busiest from" required>
          <Input
            type="time"
            value={form.peakHoursStart}
            onChange={(v) => set({ peakHoursStart: v })}
            required
          />
        </Field>
        <Field label="Busiest until" required>
          <Input
            type="time"
            value={form.peakHoursEnd}
            onChange={(v) => set({ peakHoursEnd: v })}
            required
          />
        </Field>

        <Field label="Idol height (feet)">
          <Input
            type="number"
            step="0.5"
            value={form.idolHeightFt}
            onChange={(v) => set({ idolHeightFt: v })}
          />
        </Field>
        <Field label="Pandal size (sq. m)">
          <Input
            type="number"
            value={form.pandalSizeSqm}
            onChange={(v) => set({ pandalSizeSqm: v })}
          />
        </Field>

        <Check
          className="sm:col-span-2"
          label="A sound system / loudspeaker will be used"
          checked={form.soundSystemUsed}
          onChange={(v) => set({ soundSystemUsed: v })}
        />
        {form.soundSystemUsed ? (
          <>
            <Field label="Sound from" hint="Permitted window is 09:00–22:00">
              <Input
                type="time"
                value={form.soundStartTime}
                onChange={(v) => set({ soundStartTime: v })}
              />
            </Field>
            <Field label="Sound until">
              <Input
                type="time"
                value={form.soundEndTime}
                onChange={(v) => set({ soundEndTime: v })}
              />
            </Field>
          </>
        ) : null}
      </Section>

      {/* ---------- 5. SAFETY ---------- */}
      <Section
        step="5"
        title="Safety arrangements"
        note="The fire, electrical and municipal departments read this section."
      >
        <Field
          label="Fire extinguishers"
          required
          hint="One per 100 sq. m, minimum two"
        >
          <Input
            type="number"
            value={form.fireExtinguishers}
            onChange={(v) => set({ fireExtinguishers: v })}
            required
          />
        </Field>
        <Field label="Fire NOC number" hint="If already obtained">
          <Input
            value={form.fireNocNumber}
            onChange={(v) => set({ fireNocNumber: v })}
          />
        </Field>

        <Field label="Emergency exits" required hint="Minimum two">
          <Input
            type="number"
            value={form.emergencyExits}
            onChange={(v) => set({ emergencyExits: v })}
            required
          />
        </Field>
        <Field label="CCTV cameras">
          <Input
            type="number"
            value={form.cctvCameras}
            onChange={(v) => set({ cctvCameras: v })}
          />
        </Field>

        <Field label="Electrical load (kW)">
          <Input
            type="number"
            step="0.5"
            value={form.electricalLoadKw}
            onChange={(v) => set({ electricalLoadKw: v })}
          />
        </Field>
        <Field
          label="Licensed electrical contractor"
          hint="Required above 25 kW"
        >
          <Input
            value={form.electricalContractor}
            onChange={(v) => set({ electricalContractor: v })}
            placeholder="M/s Tunga Electricals (Lic. 1042)"
          />
        </Field>

        <div className="space-y-2 sm:col-span-2">
          <Check
            label="First-aid arrangement will be available"
            checked={form.firstAidAvailable}
            onChange={(v) => set({ firstAidAvailable: v })}
          />
          <Check
            label="Drinking water will be available"
            checked={form.drinkingWaterAvailable}
            onChange={(v) => set({ drinkingWaterAvailable: v })}
          />
          <Check
            label="Toilet facility will be available"
            checked={form.toiletsAvailable}
            onChange={(v) => set({ toiletsAvailable: v })}
          />
        </div>
      </Section>

      {/* ---------- DECLARATION ---------- */}
      <div className="rounded-lg border-2 border-amber-300 bg-amber-50 p-4">
        <h3 className="text-sm font-bold text-amber-900">Declaration</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-amber-900/80">
          I confirm that the particulars given above are true, that the pandal
          will be erected only at the marked location, and that the organisation
          will comply with every condition imposed by the police, fire,
          electrical, traffic and municipal authorities. I understand that the
          permission can be suspended if this declaration is found to be false.
        </p>
        <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm font-medium text-amber-900">
          <input
            type="checkbox"
            checked={form.declaration}
            onChange={(e) => set({ declaration: e.target.checked })}
            className="mt-0.5 h-4 w-4 accent-amber-600"
            required
          />
          I accept the declaration above.
        </label>
      </div>

      <button
        type="submit"
        disabled={busy || !form.declaration}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-4 text-base font-bold text-slate-900 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Tent className="h-5 w-5" />
        {busy ? "Submitting…" : "Submit Host Registration"}
      </button>

      <p className="pb-4 text-center text-xs text-slate-500">
        Already registered?{" "}
        <Link href="/login" className="font-semibold text-amber-700 underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Light-surface form primitives — the citizen surface, not the console.       */
/* -------------------------------------------------------------------------- */

function Section({
  step,
  title,
  note,
  children,
}: {
  step: string;
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
          {step}
        </span>
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          {note ? <p className="mt-0.5 text-xs text-slate-500">{note}</p> : null}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  required,
  className,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 block text-xs font-semibold text-slate-700">
        {label}
        {required ? <span className="ml-0.5 text-red-600">*</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-slate-500">{hint}</span> : null}
    </label>
  );
}

const FIELD_CLASS =
  "w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none";

function Input({
  value,
  onChange,
  ...props
}: {
  value: string | number;
  onChange: (value: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={FIELD_CLASS}
      {...props}
    />
  );
}

function Textarea({
  value,
  onChange,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={2}
      className={FIELD_CLASS}
      {...props}
    />
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={FIELD_CLASS}
    >
      {options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

function Check({
  label,
  checked,
  onChange,
  className,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  className?: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-2 text-sm text-slate-800 ${className ?? ""}`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 accent-amber-600"
      />
      {label}
    </label>
  );
}
