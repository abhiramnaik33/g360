"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, FileText, Trash2, Upload } from "lucide-react";
import { LocationPicker } from "@/components/forms/location-picker";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui";
import {
  APPLICATION_STEPS,
  CITY,
  DOCUMENT_TYPE_LABELS,
  DOCUMENT_TYPES,
  REQUIRED_DOCUMENT_TYPES,
  ROAD_TYPE_LABELS,
  VEHICLE_TYPE_LABELS,
  WARDS,
  type DocumentType,
} from "@/lib/constants/domain";
import { cn } from "@/lib/utils";

type Station = { id: string; name: string; ward: string };

type DocumentEntry = {
  type: string;
  fileName: string;
  dataUrl: string;
  sizeBytes: number;
};

type FormState = {
  organisation: {
    name: string;
    type: string;
    registrationNumber: string;
    establishedYear: string;
    address: string;
    presidentName: string;
    presidentPhone: string;
    secretaryName: string;
    secretaryPhone: string;
    email: string;
  };
  location: {
    latitude: number;
    longitude: number;
    address: string;
    landmark: string;
    ward: string;
    beat: string;
    policeStationId: string;
    roadType: string;
    accessWidthM: string;
    nearSensitiveLocation: boolean;
    sensitiveLocationNote: string;
  };
  festival: {
    pandalName: string;
    festivalStartDate: string;
    festivalEndDate: string;
    expectedDailyFootfall: string;
    peakHoursStart: string;
    peakHoursEnd: string;
    soundSystemUsed: boolean;
    soundStartTime: string;
    soundEndTime: string;
    volunteerCount: string;
    pandalSizeSqm: string;
    idolHeightFt: string;
  };
  safety: {
    fireExtinguishers: string;
    fireNocNumber: string;
    electricalLoadKw: string;
    electricalContractor: string;
    emergencyExits: string;
    cctvCameras: string;
    firstAidAvailable: boolean;
    drinkingWaterAvailable: boolean;
    toiletsAvailable: boolean;
  };
  immersion: {
    requestedDate: string;
    vehicleType: string;
    vehicleNumber: string;
    personCount: string;
  };
};

const today = new Date();
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function ApplicationWizard({
  stations,
  defaults,
  existingApplicationId,
  existingPayload,
}: {
  stations: Station[];
  defaults: {
    organisationName: string;
    presidentName: string;
    presidentPhone: string;
    address: string;
    email: string;
  };
  existingApplicationId?: string;
  existingPayload?: Partial<FormState> | null;
}) {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [applicationId, setApplicationId] = useState(existingApplicationId);
  const [documents, setDocuments] = useState<DocumentEntry[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    applicationCode: string;
    pandalCode: string;
    pandalId: string;
  } | null>(null);

  const [form, setForm] = useState<FormState>(() => ({
    organisation: {
      name: defaults.organisationName,
      type: "MANDAL",
      registrationNumber: "",
      establishedYear: "",
      address: defaults.address,
      presidentName: defaults.presidentName,
      presidentPhone: defaults.presidentPhone,
      secretaryName: "",
      secretaryPhone: "",
      email: defaults.email,
      ...(existingPayload?.organisation ?? {}),
    },
    location: {
      latitude: CITY.centre.lat,
      longitude: CITY.centre.lng,
      address: "",
      landmark: "",
      ward: WARDS[0],
      beat: "",
      policeStationId: stations[0]?.id ?? "",
      roadType: "INTERNAL_ROAD",
      accessWidthM: "",
      nearSensitiveLocation: false,
      sensitiveLocationNote: "",
      ...(existingPayload?.location ?? {}),
    },
    festival: {
      pandalName: "",
      festivalStartDate: iso(today),
      festivalEndDate: iso(new Date(today.getTime() + 10 * 86_400_000)),
      expectedDailyFootfall: "",
      peakHoursStart: "18:00",
      peakHoursEnd: "22:00",
      soundSystemUsed: true,
      soundStartTime: "09:00",
      soundEndTime: "22:00",
      volunteerCount: "",
      pandalSizeSqm: "",
      idolHeightFt: "",
      ...(existingPayload?.festival ?? {}),
    },
    safety: {
      fireExtinguishers: "",
      fireNocNumber: "",
      electricalLoadKw: "",
      electricalContractor: "",
      emergencyExits: "",
      cctvCameras: "",
      firstAidAvailable: false,
      drinkingWaterAvailable: false,
      toiletsAvailable: false,
      ...(existingPayload?.safety ?? {}),
    },
    immersion: {
      requestedDate: iso(new Date(today.getTime() + 11 * 86_400_000)),
      vehicleType: "TEMPO",
      vehicleNumber: "",
      personCount: "",
      ...(existingPayload?.immersion ?? {}),
    },
  }));

  function patch<K extends keyof FormState>(
    section: K,
    values: Partial<FormState[K]>,
  ) {
    setForm((prev) => ({ ...prev, [section]: { ...prev[section], ...values } }));
  }

  // ---- Per-step validation, so the organiser is stopped at the step that is
  // ---- wrong rather than at the end.
  function validateStep(target: number): string | null {
    if (target === 1) {
      const o = form.organisation;
      if (o.name.trim().length < 3) return "Enter the organisation name.";
      if (o.presidentName.trim().length < 3) return "Enter the president's name.";
      if (!/^[+]?[0-9\s-]{10,15}$/.test(o.presidentPhone))
        return "Enter a valid president phone number.";
      if (o.address.trim().length < 6) return "Enter the organisation address.";
    }
    if (target === 2) {
      const l = form.location;
      if (!l.policeStationId) return "Select the jurisdictional police station.";
      if (l.address.trim().length < 6) return "Enter the site address.";
      if (!Number.isFinite(l.latitude) || !Number.isFinite(l.longitude))
        return "Set the pandal location on the map.";
    }
    if (target === 3) {
      const f = form.festival;
      if (f.pandalName.trim().length < 3) return "Enter the pandal name.";
      if (!f.expectedDailyFootfall) return "Enter the expected daily footfall.";
      if (new Date(f.festivalEndDate) < new Date(f.festivalStartDate))
        return "The end date cannot be before the start date.";
    }
    if (target === 4) {
      const s = form.safety;
      if (s.fireExtinguishers === "") return "Enter the number of fire extinguishers.";
      if (s.emergencyExits === "") return "Enter the number of emergency exits.";
    }
    if (target === 5) {
      const provided = new Set(documents.map((d) => d.type));
      const missing = REQUIRED_DOCUMENT_TYPES.filter((t) => !provided.has(t));
      if (missing.length) {
        return `Attach: ${missing.map((t) => DOCUMENT_TYPE_LABELS[t]).join(", ")}`;
      }
    }
    return null;
  }

  async function saveAndAdvance(next: number) {
    if (next > step) {
      const problem = validateStep(step);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setError(null);

    // Documents are held in memory until submission; the draft records the rest.
    const response = await fetch("/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        step: next,
        applicationId,
        payload: {
          organisation: form.organisation,
          location: form.location,
          festival: form.festival,
          safety: form.safety,
          immersion: form.immersion,
        },
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (payload?.ok && !applicationId) setApplicationId(payload.data.id);

    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addDocument(type: string, file: File) {
    if (file.size > 5 * 1024 * 1024) {
      setError("Each document must be 5 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDocuments((prev) => [
        ...prev.filter((d) => d.type !== type),
        {
          type,
          fileName: file.name,
          dataUrl: String(reader.result),
          sizeBytes: file.size,
        },
      ]);
      setError(null);
    };
    reader.readAsDataURL(file);
  }

  async function submit() {
    if (!applicationId) {
      setError("The draft could not be saved. Please try again.");
      return;
    }
    setPending(true);
    setError(null);

    const response = await fetch(`/api/applications/${applicationId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organisation: {
          ...form.organisation,
          registrationNumber: form.organisation.registrationNumber || null,
          establishedYear: form.organisation.establishedYear
            ? Number(form.organisation.establishedYear)
            : null,
          secretaryName: form.organisation.secretaryName || null,
          secretaryPhone: form.organisation.secretaryPhone || null,
          email: form.organisation.email || null,
        },
        location: {
          ...form.location,
          landmark: form.location.landmark || null,
          beat: form.location.beat || null,
          accessWidthM: form.location.accessWidthM
            ? Number(form.location.accessWidthM)
            : null,
          sensitiveLocationNote: form.location.sensitiveLocationNote || null,
        },
        festival: {
          ...form.festival,
          expectedDailyFootfall: Number(form.festival.expectedDailyFootfall || 0),
          volunteerCount: Number(form.festival.volunteerCount || 0),
          pandalSizeSqm: form.festival.pandalSizeSqm
            ? Number(form.festival.pandalSizeSqm)
            : null,
          idolHeightFt: form.festival.idolHeightFt
            ? Number(form.festival.idolHeightFt)
            : null,
          soundStartTime: form.festival.soundSystemUsed
            ? form.festival.soundStartTime
            : null,
          soundEndTime: form.festival.soundSystemUsed
            ? form.festival.soundEndTime
            : null,
        },
        safety: {
          fireExtinguishers: Number(form.safety.fireExtinguishers || 0),
          fireNocNumber: form.safety.fireNocNumber || null,
          electricalLoadKw: form.safety.electricalLoadKw
            ? Number(form.safety.electricalLoadKw)
            : null,
          electricalContractor: form.safety.electricalContractor || null,
          emergencyExits: Number(form.safety.emergencyExits || 0),
          cctvCameras: Number(form.safety.cctvCameras || 0),
          firstAidAvailable: form.safety.firstAidAvailable,
          drinkingWaterAvailable: form.safety.drinkingWaterAvailable,
          toiletsAvailable: form.safety.toiletsAvailable,
        },
        documents: documents.map((d) => ({
          type: d.type,
          fileName: d.fileName,
          dataUrl: d.dataUrl,
        })),
        immersion: form.immersion.requestedDate
          ? {
              requestedDate: form.immersion.requestedDate,
              vehicleType: form.immersion.vehicleType,
              vehicleNumber: form.immersion.vehicleNumber || null,
              personCount: Number(form.immersion.personCount || 0),
            }
          : null,
      }),
    });
    const payload = await response.json().catch(() => ({}));
    setPending(false);

    if (!response.ok || !payload.ok) {
      setError(
        payload.error ??
          "Submission failed. Check that every required field is filled.",
      );
      return;
    }
    setResult(payload.data);
    router.refresh();
  }

  // ---- Confirmation ------------------------------------------------------
  if (result) {
    return (
      <Card>
        <CardBody className="flex flex-col items-center py-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-status-ok-soft">
            <Check className="h-7 w-7 text-status-ok" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-cmd-text">
            Application submitted
          </h2>
          <p className="mt-1 max-w-md text-sm text-cmd-muted">
            Your application has been sent to the police station and to all five
            departments for clearance. You will be notified as each department
            records its decision.
          </p>

          <div className="mt-5 grid w-full max-w-md grid-cols-2 gap-3">
            <div className="rounded-card border border-cmd-border bg-cmd-surface-2 px-3 py-2.5">
              <div className="label-caps">Application ID</div>
              <div className="code-id mt-0.5 text-sm font-semibold text-brand">
                {result.applicationCode}
              </div>
            </div>
            <div className="rounded-card border border-cmd-border bg-cmd-surface-2 px-3 py-2.5">
              <div className="label-caps">Pandal ID</div>
              <div className="code-id mt-0.5 text-sm font-semibold text-cmd-text">
                {result.pandalCode}
              </div>
            </div>
          </div>

          <Link
            href="/organiser/pandals"
            className="mt-5 rounded-card bg-brand px-4 py-2 text-sm font-semibold text-cmd-bg hover:bg-brand-strong"
          >
            View my pandals
          </Link>
        </CardBody>
      </Card>
    );
  }

  const current = APPLICATION_STEPS[step - 1];

  return (
    <div className="space-y-4">
      {/* Stepper */}
      <ol className="flex flex-wrap gap-1.5">
        {APPLICATION_STEPS.map((entry) => {
          const state =
            entry.step < step ? "done" : entry.step === step ? "current" : "todo";
          return (
            <li key={entry.step}>
              <button
                type="button"
                onClick={() => entry.step < step && saveAndAdvance(entry.step)}
                disabled={entry.step > step}
                className={cn(
                  "flex items-center gap-1.5 rounded-card border px-2.5 py-1.5 text-[11px] transition-colors",
                  state === "done" &&
                    "border-status-ok/40 bg-status-ok-soft text-status-ok hover:brightness-125",
                  state === "current" &&
                    "border-brand bg-brand-soft/40 font-semibold text-brand",
                  state === "todo" && "border-cmd-border text-cmd-dim",
                )}
              >
                <span className="tabular">{entry.step}</span>
                {entry.title}
              </button>
            </li>
          );
        })}
      </ol>

      <Card>
        <CardHeader
          title={`Step ${step} · ${current.title}`}
          subtitle={
            applicationId
              ? "Draft saved automatically as you move between steps"
              : "Your draft is saved when you continue to the next step"
          }
        />
        <CardBody className="space-y-4">
          {/* ---------------- STEP 1 — ORGANISATION ---------------- */}
          {step === 1 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Organisation name" required>
                <Input
                  value={form.organisation.name}
                  onChange={(e) => patch("organisation", { name: e.target.value })}
                />
              </Field>
              <Field label="Type" required>
                <Select
                  value={form.organisation.type}
                  onChange={(e) => patch("organisation", { type: e.target.value })}
                >
                  <option value="MANDAL">Utsav Mandal</option>
                  <option value="TRUST">Trust</option>
                  <option value="SOCIETY">Registered Society</option>
                  <option value="RESIDENT_ASSOCIATION">Resident Association</option>
                  <option value="OTHER">Other</option>
                </Select>
              </Field>
              <Field label="Registration number">
                <Input
                  value={form.organisation.registrationNumber}
                  onChange={(e) =>
                    patch("organisation", { registrationNumber: e.target.value })
                  }
                  placeholder="SHM/REG/2015/1042"
                />
              </Field>
              <Field label="Established year">
                <Input
                  type="number"
                  value={form.organisation.establishedYear}
                  onChange={(e) =>
                    patch("organisation", { establishedYear: e.target.value })
                  }
                  placeholder="1998"
                />
              </Field>
              <Field label="Office address" required className="md:col-span-2">
                <Textarea
                  value={form.organisation.address}
                  onChange={(e) => patch("organisation", { address: e.target.value })}
                  className="min-h-16"
                />
              </Field>
              <Field label="President name" required>
                <Input
                  value={form.organisation.presidentName}
                  onChange={(e) =>
                    patch("organisation", { presidentName: e.target.value })
                  }
                />
              </Field>
              <Field label="President phone" required>
                <Input
                  value={form.organisation.presidentPhone}
                  onChange={(e) =>
                    patch("organisation", { presidentPhone: e.target.value })
                  }
                  placeholder="+919845012345"
                />
              </Field>
              <Field label="Secretary name">
                <Input
                  value={form.organisation.secretaryName}
                  onChange={(e) =>
                    patch("organisation", { secretaryName: e.target.value })
                  }
                />
              </Field>
              <Field label="Secretary phone">
                <Input
                  value={form.organisation.secretaryPhone}
                  onChange={(e) =>
                    patch("organisation", { secretaryPhone: e.target.value })
                  }
                />
              </Field>
              <Field label="Email" className="md:col-span-2">
                <Input
                  type="email"
                  value={form.organisation.email}
                  onChange={(e) => patch("organisation", { email: e.target.value })}
                />
              </Field>
            </div>
          ) : null}

          {/* ---------------- STEP 2 — LOCATION ---------------- */}
          {step === 2 ? (
            <div className="space-y-4">
              <LocationPicker
                latitude={form.location.latitude}
                longitude={form.location.longitude}
                onChange={(position) =>
                  patch("location", { latitude: position.lat, longitude: position.lng })
                }
              />

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Field label="Latitude" required>
                  <Input
                    type="number"
                    step="0.000001"
                    value={form.location.latitude}
                    onChange={(e) =>
                      patch("location", { latitude: Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label="Longitude" required>
                  <Input
                    type="number"
                    step="0.000001"
                    value={form.location.longitude}
                    onChange={(e) =>
                      patch("location", { longitude: Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label="Site address" required className="md:col-span-2">
                  <Textarea
                    value={form.location.address}
                    onChange={(e) => patch("location", { address: e.target.value })}
                    placeholder="Street, area and pin code where the pandal will stand"
                    className="min-h-16"
                  />
                </Field>
                <Field label="Landmark">
                  <Input
                    value={form.location.landmark}
                    onChange={(e) => patch("location", { landmark: e.target.value })}
                    placeholder="Opposite Clock Tower"
                  />
                </Field>
                <Field label="Ward" required>
                  <Select
                    value={form.location.ward}
                    onChange={(e) => patch("location", { ward: e.target.value })}
                  >
                    {WARDS.map((ward) => (
                      <option key={ward} value={ward}>
                        {ward}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Police station" required>
                  <Select
                    value={form.location.policeStationId}
                    onChange={(e) =>
                      patch("location", { policeStationId: e.target.value })
                    }
                  >
                    {stations.map((station) => (
                      <option key={station.id} value={station.id}>
                        {station.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Beat (if known)">
                  <Input
                    value={form.location.beat}
                    onChange={(e) => patch("location", { beat: e.target.value })}
                    placeholder="GB-01"
                  />
                </Field>
                <Field
                  label="Road type"
                  required
                  hint="Used by the risk engine to judge access and crowd spill"
                >
                  <Select
                    value={form.location.roadType}
                    onChange={(e) => patch("location", { roadType: e.target.value })}
                  >
                    {Object.entries(ROAD_TYPE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field
                  label="Access width (m)"
                  hint="A fire tender needs at least 4 m"
                >
                  <Input
                    type="number"
                    step="0.1"
                    value={form.location.accessWidthM}
                    onChange={(e) =>
                      patch("location", { accessWidthM: e.target.value })
                    }
                  />
                </Field>
                <div className="md:col-span-2">
                  <Checkbox
                    label="Near a sensitive location (place of worship, hospital, school)"
                    checked={form.location.nearSensitiveLocation}
                    onChange={(e) =>
                      patch("location", { nearSensitiveLocation: e.target.checked })
                    }
                  />
                  {form.location.nearSensitiveLocation ? (
                    <Field label="Details" className="mt-2">
                      <Input
                        value={form.location.sensitiveLocationNote}
                        onChange={(e) =>
                          patch("location", {
                            sensitiveLocationNote: e.target.value,
                          })
                        }
                        placeholder="Adjacent to the Durgamba temple"
                      />
                    </Field>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {/* ---------------- STEP 3 — FESTIVAL ---------------- */}
          {step === 3 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Pandal name" required className="md:col-span-2">
                <Input
                  value={form.festival.pandalName}
                  onChange={(e) => patch("festival", { pandalName: e.target.value })}
                  placeholder="Shri Ganesh Utsav Mandal, Gandhi Bazaar"
                />
              </Field>
              <Field label="Festival start" required>
                <Input
                  type="date"
                  value={form.festival.festivalStartDate}
                  onChange={(e) =>
                    patch("festival", { festivalStartDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Festival end" required>
                <Input
                  type="date"
                  value={form.festival.festivalEndDate}
                  onChange={(e) =>
                    patch("festival", { festivalEndDate: e.target.value })
                  }
                />
              </Field>
              <Field
                label="Expected daily footfall"
                required
                hint="Be realistic — this drives the crowd risk factor and the bandobast"
              >
                <Input
                  type="number"
                  value={form.festival.expectedDailyFootfall}
                  onChange={(e) =>
                    patch("festival", { expectedDailyFootfall: e.target.value })
                  }
                  placeholder="5000"
                />
              </Field>
              <Field label="Volunteers" required>
                <Input
                  type="number"
                  value={form.festival.volunteerCount}
                  onChange={(e) =>
                    patch("festival", { volunteerCount: e.target.value })
                  }
                  placeholder="20"
                />
              </Field>
              <Field label="Peak hours from" required>
                <Input
                  type="time"
                  value={form.festival.peakHoursStart}
                  onChange={(e) =>
                    patch("festival", { peakHoursStart: e.target.value })
                  }
                />
              </Field>
              <Field label="Peak hours to" required>
                <Input
                  type="time"
                  value={form.festival.peakHoursEnd}
                  onChange={(e) => patch("festival", { peakHoursEnd: e.target.value })}
                />
              </Field>
              <Field label="Pandal size (m²)">
                <Input
                  type="number"
                  value={form.festival.pandalSizeSqm}
                  onChange={(e) =>
                    patch("festival", { pandalSizeSqm: e.target.value })
                  }
                />
              </Field>
              <Field label="Idol height (ft)">
                <Input
                  type="number"
                  step="0.5"
                  value={form.festival.idolHeightFt}
                  onChange={(e) => patch("festival", { idolHeightFt: e.target.value })}
                />
              </Field>
              <div className="md:col-span-2">
                <Checkbox
                  label="Sound system will be used"
                  checked={form.festival.soundSystemUsed}
                  onChange={(e) =>
                    patch("festival", { soundSystemUsed: e.target.checked })
                  }
                />
              </div>
              {form.festival.soundSystemUsed ? (
                <>
                  <Field label="Sound from" hint="Permitted window is 09:00–22:00">
                    <Input
                      type="time"
                      value={form.festival.soundStartTime}
                      onChange={(e) =>
                        patch("festival", { soundStartTime: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Sound until">
                    <Input
                      type="time"
                      value={form.festival.soundEndTime}
                      onChange={(e) =>
                        patch("festival", { soundEndTime: e.target.value })
                      }
                    />
                  </Field>
                </>
              ) : null}
            </div>
          ) : null}

          {/* ---------------- STEP 4 — SAFETY ---------------- */}
          {step === 4 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field
                label="Fire extinguishers"
                required
                hint="At least one per 100 m², minimum two"
              >
                <Input
                  type="number"
                  value={form.safety.fireExtinguishers}
                  onChange={(e) =>
                    patch("safety", { fireExtinguishers: e.target.value })
                  }
                />
              </Field>
              <Field label="Fire NOC number">
                <Input
                  value={form.safety.fireNocNumber}
                  onChange={(e) => patch("safety", { fireNocNumber: e.target.value })}
                  placeholder="FIRE/NOC/2026/2011"
                />
              </Field>
              <Field label="Electrical load (kW)">
                <Input
                  type="number"
                  step="0.5"
                  value={form.safety.electricalLoadKw}
                  onChange={(e) =>
                    patch("safety", { electricalLoadKw: e.target.value })
                  }
                />
              </Field>
              <Field
                label="Licensed electrical contractor"
                hint="Required above 25 kW"
              >
                <Input
                  value={form.safety.electricalContractor}
                  onChange={(e) =>
                    patch("safety", { electricalContractor: e.target.value })
                  }
                  placeholder="M/s Tunga Electricals (Lic. 1042)"
                />
              </Field>
              <Field label="Emergency exits" required hint="Minimum two">
                <Input
                  type="number"
                  value={form.safety.emergencyExits}
                  onChange={(e) => patch("safety", { emergencyExits: e.target.value })}
                />
              </Field>
              <Field label="CCTV cameras">
                <Input
                  type="number"
                  value={form.safety.cctvCameras}
                  onChange={(e) => patch("safety", { cctvCameras: e.target.value })}
                />
              </Field>
              <div className="space-y-2 md:col-span-2">
                <Checkbox
                  label="First-aid arrangement available"
                  checked={form.safety.firstAidAvailable}
                  onChange={(e) =>
                    patch("safety", { firstAidAvailable: e.target.checked })
                  }
                />
                <Checkbox
                  label="Drinking water available"
                  checked={form.safety.drinkingWaterAvailable}
                  onChange={(e) =>
                    patch("safety", { drinkingWaterAvailable: e.target.checked })
                  }
                />
                <Checkbox
                  label="Toilet facility available"
                  checked={form.safety.toiletsAvailable}
                  onChange={(e) =>
                    patch("safety", { toiletsAvailable: e.target.checked })
                  }
                />
              </div>
            </div>
          ) : null}

          {/* ---------------- STEP 5 — DOCUMENTS ---------------- */}
          {step === 5 ? (
            <div className="space-y-2.5">
              <p className="text-xs text-cmd-muted">
                PDF, JPEG, PNG or WebP, up to 5 MB each. Items marked required
                must be attached before you can continue.
              </p>
              {Object.values(DOCUMENT_TYPES).map((type) => {
                const attached = documents.find((d) => d.type === type);
                const required = REQUIRED_DOCUMENT_TYPES.includes(type);
                return (
                  <div
                    key={type}
                    className="flex flex-wrap items-center gap-3 rounded-card border border-cmd-border bg-cmd-surface-2 px-3 py-2.5"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-cmd-dim" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-cmd-text">
                        {DOCUMENT_TYPE_LABELS[type as DocumentType]}
                        {required ? (
                          <span className="ml-1 text-status-crit">*</span>
                        ) : null}
                      </div>
                      {attached ? (
                        <div className="truncate text-[11px] text-cmd-dim">
                          {attached.fileName} ·{" "}
                          {Math.round(attached.sizeBytes / 1024)} KB
                        </div>
                      ) : null}
                    </div>

                    {attached ? (
                      <>
                        <Badge tone="ok" dot>
                          Attached
                        </Badge>
                        <button
                          type="button"
                          onClick={() =>
                            setDocuments((prev) =>
                              prev.filter((d) => d.type !== type),
                            )
                          }
                          className="rounded p-1.5 text-cmd-dim hover:text-status-crit"
                          aria-label="Remove document"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-card border border-cmd-border-strong px-2.5 py-1.5 text-[11px] font-medium text-cmd-text hover:bg-cmd-surface-3">
                        <Upload className="h-3.5 w-3.5" />
                        Attach
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) addDocument(type, file);
                          }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* ---------------- STEP 6 — IMMERSION ---------------- */}
          {step === 6 ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <p className="text-xs text-cmd-muted md:col-span-2">
                Declaring your immersion plan now lets the traffic unit allocate a
                slot and a route in advance. You can revise it later from the
                immersion screen.
              </p>
              <Field label="Preferred immersion date">
                <Input
                  type="date"
                  value={form.immersion.requestedDate}
                  onChange={(e) =>
                    patch("immersion", { requestedDate: e.target.value })
                  }
                />
              </Field>
              <Field label="Vehicle type">
                <Select
                  value={form.immersion.vehicleType}
                  onChange={(e) =>
                    patch("immersion", { vehicleType: e.target.value })
                  }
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
                  value={form.immersion.vehicleNumber}
                  onChange={(e) =>
                    patch("immersion", { vehicleNumber: e.target.value })
                  }
                  placeholder="KA-14-AB-1234"
                />
              </Field>
              <Field label="Persons accompanying">
                <Input
                  type="number"
                  value={form.immersion.personCount}
                  onChange={(e) =>
                    patch("immersion", { personCount: e.target.value })
                  }
                  placeholder="30"
                />
              </Field>
            </div>
          ) : null}

          {/* ---------------- STEP 7 — REVIEW ---------------- */}
          {step === 7 ? (
            <div className="space-y-3">
              <ReviewBlock
                title="Organisation"
                onEdit={() => setStep(1)}
                rows={[
                  ["Name", form.organisation.name],
                  ["Type", form.organisation.type.replace(/_/g, " ")],
                  ["President", `${form.organisation.presidentName} · ${form.organisation.presidentPhone}`],
                  ["Address", form.organisation.address],
                ]}
              />
              <ReviewBlock
                title="Location"
                onEdit={() => setStep(2)}
                rows={[
                  ["Coordinates", `${form.location.latitude.toFixed(6)}, ${form.location.longitude.toFixed(6)}`],
                  ["Address", form.location.address],
                  ["Ward", form.location.ward],
                  ["Station", stations.find((s) => s.id === form.location.policeStationId)?.name ?? "—"],
                  ["Road type", ROAD_TYPE_LABELS[form.location.roadType as keyof typeof ROAD_TYPE_LABELS] ?? form.location.roadType],
                ]}
              />
              <ReviewBlock
                title="Festival"
                onEdit={() => setStep(3)}
                rows={[
                  ["Pandal", form.festival.pandalName],
                  ["Dates", `${form.festival.festivalStartDate} → ${form.festival.festivalEndDate}`],
                  ["Expected crowd", `${form.festival.expectedDailyFootfall} / day`],
                  ["Volunteers", form.festival.volunteerCount],
                  ["Sound", form.festival.soundSystemUsed ? `${form.festival.soundStartTime}–${form.festival.soundEndTime}` : "Not used"],
                ]}
              />
              <ReviewBlock
                title="Safety"
                onEdit={() => setStep(4)}
                rows={[
                  ["Fire extinguishers", form.safety.fireExtinguishers],
                  ["Fire NOC", form.safety.fireNocNumber || "Not provided"],
                  ["Emergency exits", form.safety.emergencyExits],
                  ["CCTV", form.safety.cctvCameras || "0"],
                  ["First aid", form.safety.firstAidAvailable ? "Yes" : "No"],
                ]}
              />
              <ReviewBlock
                title="Documents"
                onEdit={() => setStep(5)}
                rows={documents.map((d) => [
                  DOCUMENT_TYPE_LABELS[d.type as DocumentType],
                  d.fileName,
                ])}
              />
              <ReviewBlock
                title="Immersion"
                onEdit={() => setStep(6)}
                rows={[
                  ["Date", form.immersion.requestedDate || "Not declared"],
                  ["Vehicle", VEHICLE_TYPE_LABELS[form.immersion.vehicleType] ?? form.immersion.vehicleType],
                  ["Persons", form.immersion.personCount || "—"],
                ]}
              />
            </div>
          ) : null}

          {/* ---------------- STEP 8 — SUBMIT ---------------- */}
          {step === 8 ? (
            <div className="space-y-3">
              <div className="rounded-card border border-brand/40 bg-brand-soft/10 p-4">
                <h3 className="text-sm font-semibold text-brand">
                  Declaration
                </h3>
                <p className="mt-1.5 text-xs text-cmd-muted">
                  I confirm that the particulars above are true, that the pandal
                  will be erected only at the declared location, and that the
                  organisation will comply with every condition imposed by the
                  police, fire, electrical, traffic and municipal authorities.
                  I understand that the permission can be suspended if the
                  declaration is found to be false.
                </p>
              </div>

              <p className="text-xs text-cmd-muted">
                On submission the system creates your Pandal ID and routes the
                application to all five departments. You will receive a QR code
                once every clearance is recorded.
              </p>

              <Button
                variant="primary"
                size="lg"
                className="w-full"
                onClick={submit}
                disabled={pending}
              >
                {pending ? "Submitting…" : "Submit Application"}
              </Button>
            </div>
          ) : null}

          {error ? (
            <p className="rounded-card border border-status-crit/40 bg-status-crit-soft px-3 py-2 text-xs text-status-crit">
              {error}
            </p>
          ) : null}
        </CardBody>
      </Card>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <Button
          variant="secondary"
          onClick={() => saveAndAdvance(Math.max(1, step - 1))}
          disabled={step === 1 || pending}
        >
          ← Back
        </Button>
        {step < 8 ? (
          <Button variant="primary" onClick={() => saveAndAdvance(step + 1)}>
            Continue →
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function ReviewBlock({
  title,
  rows,
  onEdit,
}: {
  title: string;
  rows: Array<[string, React.ReactNode]>;
  onEdit: () => void;
}) {
  return (
    <div className="rounded-card border border-cmd-border bg-cmd-surface-2 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-cmd-text">{title}</span>
        <button
          type="button"
          onClick={onEdit}
          className="text-[11px] font-medium text-brand hover:underline"
        >
          Edit
        </button>
      </div>
      {rows.length ? (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="text-[11px] text-cmd-dim">{label}</dt>
              <dd className="truncate text-xs text-cmd-text">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-[11px] text-cmd-dim">Nothing recorded.</p>
      )}
    </div>
  );
}
