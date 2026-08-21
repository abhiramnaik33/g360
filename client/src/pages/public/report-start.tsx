import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, MapPin, Phone, Search } from "lucide-react";
import { PublicCard, PublicShell } from "@/components/public/shell";
import { PageLoading } from "@/components/page-state";
import { useApi, useTitle } from "@/lib/hooks";
import { query as toQuery } from "@/lib/api";
import { CITIES } from "@/lib/constants";

/**
 * Reporting without a QR code.
 *
 * The framework routes citizens through the QR on the pandal, and that stays
 * the fastest path. But a code can be missing, damaged or too crowded to reach,
 * and the landing page offers complaint tracking, so there has to be a way in
 * for someone who never scanned anything. This picks the pandal first, then
 * hands off to the same report form the QR opens.
 */

type VisitorPandal = {
  code: string;
  name: string;
  organisation: string;
  city: string;
  ward: string;
  landmark: string | null;
};

type Directory = { pandals: VisitorPandal[]; cities: Array<{ city: string; count: number }> };

export default function ReportStartPage() {
  useTitle("Report an Issue");
  const [params, setParams] = useSearchParams();
  const city = params.get("city") ?? "Shivamogga";
  const search = (params.get("q") ?? "").trim();

  const [cityDraft, setCityDraft] = useState(city);
  const [searchDraft, setSearchDraft] = useState(search);

  const { data, loading } = useApi<Directory>(
    `/public/pandals${toQuery({ city, q: search || undefined })}`,
  );

  const pandals = data?.pandals ?? [];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setParams(
      Object.fromEntries(
        Object.entries({ city: cityDraft, q: searchDraft.trim() }).filter(([, v]) => v),
      ),
    );
  }

  return (
    <PublicShell title="Report an Issue" back={{ href: "/", label: "Back to home" }}>
      {/* An emergency must not be routed through a web form. */}
      <div className="mb-4 flex items-start gap-3 rounded-lg border-2 border-red-300 bg-red-50 p-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="min-w-0">
          <p className="text-sm font-bold text-red-900">
            If someone is in danger, call 112 first
          </p>
          <p className="mt-0.5 text-xs text-red-800">
            Fire, a collapse, a crush or a missing child needs an emergency call,
            not a form. Report it here afterwards so it is on the record.
          </p>
          <a
            href="tel:112"
            className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
          >
            <Phone className="h-3.5 w-3.5" />
            Call 112
          </a>
        </div>
      </div>

      <PublicCard>
        <h1 className="text-lg font-semibold text-slate-900">
          Which pandal is this about?
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Pick the pandal and we will take you to the report form. If you are
          standing at the pandal, scanning its QR code is quicker.
        </p>

        <form onSubmit={submit} className="mt-4 flex flex-col gap-2">
          <label className="flex items-center gap-2 rounded-md border border-slate-300 px-3">
            <MapPin className="h-4 w-4 shrink-0 text-amber-600" />
            <select
              value={cityDraft}
              onChange={(event) => setCityDraft(event.target.value)}
              className="w-full bg-transparent py-2.5 text-sm font-medium text-slate-900 focus:outline-none"
            >
              {CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
              <option value="ALL">All cities</option>
            </select>
          </label>

          <div className="flex gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-slate-300 px-3">
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Search by pandal or area"
                className="w-full bg-transparent py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="shrink-0 rounded-md bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800"
            >
              Search
            </button>
          </div>
        </form>
      </PublicCard>

      {loading ? (
        <PageLoading />
      ) : pandals.length ? (
        <ul className="mt-3 space-y-2">
          {pandals.map((pandal) => (
            <li key={pandal.code}>
              <Link
                to={`/report/${pandal.code}`}
                className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm hover:border-amber-400 hover:shadow-md"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{pandal.name}</p>
                  <p className="truncate text-xs text-slate-500">
                    {pandal.landmark ? `${pandal.landmark}, ` : ""}
                    {pandal.ward}, {pandal.city}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-900">
                  Report
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <PublicCard className="mt-3 text-center">
          <p className="text-sm font-medium text-slate-700">No pandal found here</p>
          <p className="mt-1 text-xs text-slate-500">
            Try another city, or search by a different name. If the pandal is not
            registered at all, that is itself worth telling the police station.
          </p>
        </PublicCard>
      )}
    </PublicShell>
  );
}
