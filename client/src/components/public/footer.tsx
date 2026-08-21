import { Link } from "react-router-dom";
import {
  Flame,
  LifeBuoy,
  LogIn,
  MapPin,
  MessageSquareWarning,
  Phone,
  QrCode,
  Search,
  Stethoscope,
  Tent,
} from "lucide-react";
import { Logo } from "@/components/brand";

/**
 * The citizen-facing footer.
 *
 * Dark, to bookend the government strip at the top of the page. The emergency
 * column carries the official national numbers only — the framework is explicit
 * that this portal must route people to the real emergency service rather than
 * stand up a competing one, so these are tel: links and nothing here promises
 * that reporting through the site is faster than calling.
 *
 * Reporting and feedback are reached by scanning the QR on a specific pandal,
 * so they are described rather than linked: there is no meaningful destination
 * without a pandal id.
 */

const EMERGENCY = [
  { number: "112", label: "Police and all emergencies", icon: Phone },
  { number: "101", label: "Fire and rescue", icon: Flame },
  { number: "108", label: "Ambulance", icon: Stethoscope },
];

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-400">
        {title}
      </h3>
      <ul className="mt-3 space-y-2 text-sm text-slate-400">{children}</ul>
    </div>
  );
}

function FooterLink({ to, icon: Icon, children }: {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Link to={to} className="flex items-center gap-2 hover:text-amber-300">
        <Icon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        {children}
      </Link>
    </li>
  );
}

export function PublicFooter() {
  return (
    <footer className="no-print border-t border-slate-800 bg-slate-900">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        {/* ---- Identity ---- */}
        <div className="lg:col-span-1">
          <Link to="/" aria-label="G-PANDAL 360 home" className="flex items-center gap-2.5 hover:opacity-90">
            <Logo className="h-7 w-7 text-amber-500" />
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight text-white">
                G-PANDAL <span className="text-amber-500">360</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                Ganeshotsava Portal
              </div>
            </div>
          </Link>

          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            One pandal, one geo-tag, one permission, one QR code. Registered,
            inspected and answerable.
          </p>

          <div className="mt-4 flex items-center gap-3">
            <img
              src="/images/karnataka-state-police.png"
              alt="Karnataka State Police"
              width={161}
              height={160}
              className="h-11 w-auto"
            />
            <p className="text-[11px] leading-snug text-slate-500">
              Government of Karnataka
              <br />
              Shivamogga District Administration
            </p>
          </div>
        </div>

        {/* ---- Citizens ---- */}
        <Column title="For citizens">
          <FooterLink to="/" icon={Search}>
            Find a pandal near you
          </FooterLink>
          <FooterLink to="/help" icon={LifeBuoy}>
            Find help nearby
          </FooterLink>
          <FooterLink to="/report" icon={MessageSquareWarning}>
            Report an issue
          </FooterLink>
          <FooterLink to="/track" icon={MapPin}>
            Track your complaint
          </FooterLink>
          <li className="flex items-start gap-2">
            <QrCode className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              Scan the QR at any pandal to verify its permission, report a
              problem or leave feedback. No app, no account.
            </span>
          </li>
        </Column>

        {/* ---- Organisers ---- */}
        <Column title="For organisers">
          <FooterLink to="/host" icon={Tent}>
            Host a pandal
          </FooterLink>
          <FooterLink to="/login" icon={LogIn}>
            Officer and organiser sign in
          </FooterLink>
          <li className="text-slate-500">
            Police, Traffic, Fire, Electrical and Municipality each clear the
            application before a Pandal ID is issued.
          </li>
        </Column>

        {/* ---- Emergency ---- */}
        <Column title="Emergency">
          {EMERGENCY.map(({ number, label, icon: Icon }) => (
            <li key={number}>
              <a
                href={`tel:${number}`}
                className="flex items-center gap-2.5 hover:text-amber-300"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-red-400" />
                <span className="text-base font-bold tabular-nums text-white">
                  {number}
                </span>
                <span className="text-xs text-slate-500">{label}</span>
              </a>
            </li>
          ))}
          <li className="pt-1 text-xs leading-snug text-slate-500">
            In an emergency call 112 first. A report on this portal is recorded
            and tracked, but it does not replace an emergency call.
          </li>
        </Column>
      </div>

      {/* ---- Bottom bar ----
           The extra bottom padding keeps the floating assistant launcher off
           the image credit, which the CC BY-SA licence requires to stay
           legible. */}
      <div className="border-t border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pb-24 pt-4 text-[11px] leading-relaxed text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:pb-16">
          <p>
            Government of Karnataka, District Administration. Restricted system
            for official festival administration.
          </p>
          {/* CC BY-SA requires the credit to travel with the image. */}
          <p>
            Hero photograph{" "}
            <a
              href="https://commons.wikimedia.org/wiki/File:Ganesha_Idol_during_Festival_in_Maharashtra.jpg"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-300"
            >
              Ganesha Idol during Festival in Maharashtra
            </a>{" "}
            by DNW.. Photos,{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-300"
            >
              CC BY-SA 4.0
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
