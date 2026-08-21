import { useEffect } from "react";
import { Languages } from "lucide-react";

/**
 * Google Website Translator, mounted once above every header.
 *
 * The widget is script-driven: it looks for `#google_translate_element` and
 * replaces it with its own <select>, so the div below is deliberately empty.
 * The callback name is fixed by the `cb=` query parameter and has to live on
 * `window` before the script evaluates.
 *
 * Kannada leads the list — it is the state language and the reason this bar
 * exists; the rest cover the languages most commonly spoken by visitors to a
 * Shivamogga pandal.
 */
const SCRIPT_ID = "google-translate-script";
const INCLUDED_LANGUAGES = "en,kn,hi,ur,mr,ta,te,ml";

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement?: {
          new (options: Record<string, unknown>, container: string): unknown;
        };
      };
    };
  }
}

export function TranslateBar() {
  useEffect(() => {
    // React 18 StrictMode runs effects twice in dev; a second <script> would
    // make Google render a second dropdown into the same container.
    if (document.getElementById(SCRIPT_ID)) return;

    window.googleTranslateElementInit = () => {
      const TranslateElement = window.google?.translate?.TranslateElement;
      if (!TranslateElement) return;
      new TranslateElement(
        {
          pageLanguage: "en",
          includedLanguages: INCLUDED_LANGUAGES,
          // The floating "translate this page?" bar duplicates this control.
          autoDisplay: false,
        },
        "google_translate_element",
      );
    };

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src =
      "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    script.async = true;
    document.body.appendChild(script);
  }, []);

  return (
    <div className="no-print border-b border-slate-800 bg-slate-900 text-slate-300">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-1.5">
        {/* `notranslate` keeps the widget from translating its own chrome. */}
        <span className="notranslate hidden text-[11px] tracking-wide sm:block">
          Government of Karnataka · ಕರ್ನಾಟಕ ಸರ್ಕಾರ
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Languages className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="notranslate text-[11px] font-medium">Language</span>
          <div id="google_translate_element" className="notranslate" />
        </div>
      </div>
    </div>
  );
}
