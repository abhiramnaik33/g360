import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LogIn, MapPin, Search, Star, Tent } from "lucide-react";
import {
  listCitiesWithPandals,
  listPandalsForVisitors,
} from "@/lib/services/host";
import { Logo } from "@/components/brand";
import { CITIES } from "@/lib/constants/domain";

export const metadata: Metadata = {
  title: "G-PANDAL 360 — Find a Ganesha pandal near you",
};
export const dynamic = "force-dynamic";

export default async function HomePage(props: PageProps<"/">) {
  const search = await props.searchParams;
  const city = typeof search.city === "string" ? search.city : "Shivamogga";
  const query = typeof search.q === "string" ? search.q.trim() : "";

  const [pandals, cityCounts] = await Promise.all([
    listPandalsForVisitors(city, query || undefined),
    listCitiesWithPandals(),
  ]);

  const countFor = (name: string) =>
    cityCounts.find((c) => c.city === name)?.count ?? 0;

  return (
    <div className="surface-public min-h-screen">
      {/* ================= HEADER ================= */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Logo className="h-7 w-7 text-amber-600" />
          <div className="leading-tight">
            <div className="text-base font-bold tracking-tight text-slate-900">
              G-PANDAL <span className="text-amber-600">360</span>
            </div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
              Ganeshotsava Portal
            </div>
          </div>

          {/* Issuing authority, beside the portal wordmark. */}
          <span className="flex shrink-0 items-center border-l border-slate-200 pl-3">
            <Image
              src="/images/karnataka-state-police.png"
              alt="Karnataka State Police"
              width={161}
              height={160}
              className="h-10 w-auto"
            />
          </span>

          <nav className="ml-auto flex items-center gap-2">
            <Link
              href="/host"
              className="flex items-center gap-1.5 rounded-md border-2 border-amber-500 px-3 py-2 text-sm font-bold text-amber-700 hover:bg-amber-50"
            >
              <Tent className="h-4 w-4" />
              Host
            </Link>
            <Link
              href="/login"
              className="flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-sm font-bold text-white hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4" />
              Login
            </Link>
          </nav>
        </div>
      </header>

      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden bg-slate-900">
        <Image
          src="/images/ganesha-hero.jpg"
          alt="An ornately decorated Ganesha idol installed for the festival"
          fill
          priority
          sizes="100vw"
          className="object-cover object-top opacity-45"
        />
        {/* Gradient keeps the headline legible over the photograph. */}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-900/85 to-slate-900/30" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 sm:py-20 lg:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">
              Ganesha Chaturthi
            </p>
            <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              Find a Ganesha pandal near you.
            </h1>
            <p className="mt-3 text-base leading-relaxed text-slate-300">
              Choose your city and see every registered pandal you can visit —
              with its address, visiting hours and what other visitors thought of
              it. Hosting one? Register it here and get your official permission
              and QR code.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="#find"
                className="flex items-center gap-2 rounded-md bg-amber-500 px-5 py-3 text-sm font-bold text-slate-900 hover:bg-amber-400"
              >
                <Search className="h-4 w-4" />
                Find pandals to visit
              </Link>
              <Link
                href="/host"
                className="flex items-center gap-2 rounded-md border-2 border-white/40 px-5 py-3 text-sm font-bold text-white hover:bg-white/10"
              >
                <Tent className="h-4 w-4" />
                Host a pandal
              </Link>
            </div>
          </div>

          {/* Festival portrait. Its own white backdrop reads as deliberate on
              a light card, rather than washing out over the dark hero photo. */}
          <div className="mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-amber-300/50 bg-white shadow-2xl shadow-black/50">
            <Image
              src="/images/ganesha-blessing.png"
              alt="Lord Ganesha seated on a lotus, with oil lamps, modaks and marigolds arranged for the puja"
              width={1074}
              height={680}
              priority
              sizes="(min-width: 1024px) 26rem, 100vw"
              className="h-auto w-full"
            />
          </div>
        </div>
      </section>

      {/* ================= CITY SEARCH ================= */}
      <main id="find" className="mx-auto max-w-6xl px-4 py-8">
        <h2 className="text-lg font-bold text-slate-900">
          Pandals to visit
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Select your city to see the pandals registered there.
        </p>

        {/* The search bar: city selector + optional name search */}
        <form
          action="/"
          className="mt-4 flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:flex-row"
        >
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-slate-300 px-3">
            <MapPin className="h-4 w-4 shrink-0 text-amber-600" />
            <select
              name="city"
              defaultValue={city}
              className="w-full bg-transparent py-3 text-sm font-medium text-slate-900 focus:outline-none"
            >
              {CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({countFor(c.name)})
                </option>
              ))}
              <option value="ALL">All cities</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-[2] items-center gap-2 rounded-md border border-slate-300 px-3">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              name="q"
              defaultValue={query}
              placeholder="Search by pandal, area or organisation (optional)"
              className="w-full bg-transparent py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </label>

          <button
            type="submit"
            className="shrink-0 rounded-md bg-slate-900 px-6 py-3 text-sm font-bold text-white hover:bg-slate-800"
          >
            Search
          </button>
        </form>

        {/* Results */}
        <p className="mt-4 text-sm text-slate-600">
          <span className="font-semibold text-slate-900">{pandals.length}</span>{" "}
          pandal{pandals.length === 1 ? "" : "s"}
          {city !== "ALL" ? ` in ${city}` : " across all cities"}
          {query ? ` matching “${query}”` : ""}
        </p>

        {pandals.length ? (
          <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pandals.map((pandal) => (
              <li
                key={pandal.id}
                className="flex flex-col rounded-lg border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold leading-snug text-slate-900">
                    {pandal.name}
                  </h3>
                  {pandal.averageRating != null ? (
                    <span className="flex shrink-0 items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-800">
                      <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                      {pandal.averageRating}
                    </span>
                  ) : null}
                </div>

                <p className="mt-0.5 text-xs text-slate-500">
                  {pandal.organisation}
                </p>

                <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>
                    {pandal.landmark ? `${pandal.landmark}, ` : ""}
                    {pandal.ward}, {pandal.city}
                  </span>
                </p>

                {pandal.visitingHours ? (
                  <p className="mt-1 text-xs text-slate-600">
                    Busiest {pandal.visitingHours}
                  </p>
                ) : null}

                {pandal.reviewCount > 0 ? (
                  <p className="mt-1 text-[11px] text-slate-400">
                    {pandal.reviewCount} visitor review
                    {pandal.reviewCount === 1 ? "" : "s"}
                  </p>
                ) : null}

                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                  <Link
                    href={`/pandal/${pandal.code}`}
                    className="flex-1 rounded-md bg-slate-900 px-3 py-2 text-center text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Details
                  </Link>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${pandal.latitude},${pandal.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-center text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Directions
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              No pandal is registered here yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Try another city, or register yours.
            </p>
            <Link
              href="/host"
              className="mt-4 inline-block rounded-md bg-amber-500 px-4 py-2 text-sm font-bold text-slate-900"
            >
              Host a pandal
            </Link>
          </div>
        )}

        {/* How it works */}
        <section className="mt-10 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">How it works</h2>
          <ol className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              {
                n: "1",
                t: "Register as a host",
                d: "Give your Sangha details, the site and your safety arrangements. It takes one form.",
              },
              {
                n: "2",
                t: "Police review",
                d: "Officers check the details, may message you with a query, then approve or deny.",
              },
              {
                n: "3",
                t: "Get your ID and QR",
                d: "Once approved you get a Pandal ID and a QR code to display. Visitors scan it to verify the pandal and leave feedback.",
              },
            ].map((step) => (
              <li key={step.n} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-slate-900">
                  {step.n}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900">
                    {step.t}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-600">
                    {step.d}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <p className="mt-6 text-center text-xs text-slate-500">
          Already have a Complaint ID?{" "}
          <Link href="/track" className="font-semibold text-amber-700 underline">
            Track your complaint
          </Link>
        </p>
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-center text-[11px] leading-relaxed text-slate-500">
          Government of Karnataka · District Administration
          <br />
          Hero photograph:{" "}
          <a
            href="https://commons.wikimedia.org/wiki/File:Ganesha_Idol_during_Festival_in_Maharashtra.jpg"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            “Ganesha Idol during Festival in Maharashtra”
          </a>{" "}
          by DNW.. Photos, licensed{" "}
          <a
            href="https://creativecommons.org/licenses/by-sa/4.0"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            CC BY-SA 4.0
          </a>
          .
        </div>
      </footer>
    </div>
  );
}
