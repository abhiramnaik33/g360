import { useState } from "react";
import { Download, Printer } from "lucide-react";

/**
 * Download and print for a pandal's QR identity.
 *
 * An organiser has to physically put this code on a board at the pandal, so a
 * QR they can only look at on screen is not much use. Two ways out: the raw
 * PNG for a print shop, and a ready-made A4 display sheet for an ordinary
 * office printer.
 *
 * The sheet is deliberately more than the code alone. A bare QR on a wall
 * tells a visitor nothing about whether scanning it is worth their time, so it
 * carries the pandal name, the Pandal ID and a line saying what scanning does.
 * The ID is printed as text as well, because a code that will not scan in
 * poor light still needs to be checkable by someone reading it out.
 */

type Props = {
  qrDataUrl: string;
  pandalCode: string;
  pandalName: string;
  /** Rendered small beside a card, or full width under one. */
  compact?: boolean;
};

/** Turns the data URL into a file the browser saves. */
function downloadQr(qrDataUrl: string, pandalCode: string) {
  const link = document.createElement("a");
  link.href = qrDataUrl;
  link.download = `${pandalCode}-qr.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Opens a print-ready sheet in its own window.
 *
 * A separate document rather than a print stylesheet over the console: the
 * organiser portal is a dark-themed dashboard, and coaxing it into an A4 sheet
 * with @media print would fight every colour on the page. This owns its markup,
 * so what is previewed is exactly what comes out of the printer.
 */
function printQr(qrDataUrl: string, pandalCode: string, pandalName: string) {
  const sheet = window.open("", "_blank", "width=820,height=1000");
  if (!sheet) return false;

  // Escaped rather than interpolated raw: a pandal name is user-supplied.
  const escape = (value: string) =>
    value.replace(/[&<>"']/g, (c) =>
      c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
    );

  sheet.document.write(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escape(pandalCode)} QR</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    color: #0f172a;
    text-align: center;
  }
  .sheet {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    padding: 12mm 8mm;
  }
  .authority { font-size: 12pt; letter-spacing: .18em; text-transform: uppercase; color: #64748b; }
  .portal { margin-top: 2mm; font-size: 15pt; font-weight: 700; }
  .portal span { color: #d97706; }
  .name { margin: 8mm 0 1mm; font-size: 26pt; font-weight: 800; line-height: 1.15; }
  .code { font-family: ui-monospace, "Courier New", monospace; font-size: 15pt; color: #475569; letter-spacing: .06em; }
  .qr { width: 92mm; height: 92mm; margin: 8mm 0 6mm; border: 1.5mm solid #0f172a; border-radius: 3mm; padding: 3mm; }
  .qr img { width: 100%; height: 100%; display: block; }
  .scan { font-size: 17pt; font-weight: 700; }
  .does { margin-top: 3mm; font-size: 12pt; color: #334155; line-height: 1.5; }
  .emergency { margin-top: 7mm; padding: 3mm 6mm; border: 0.8mm solid #dc2626; border-radius: 2mm; color: #991b1b; font-size: 12pt; font-weight: 700; }
  .foot { margin-top: 7mm; font-size: 9pt; color: #94a3b8; }
  @media print { .hint { display: none; } }
  .hint { margin-top: 6mm; font-size: 10pt; color: #64748b; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="authority">Karnataka State Police</div>
    <div class="portal">G-PANDAL <span>360</span></div>

    <div class="name">${escape(pandalName)}</div>
    <div class="code">${escape(pandalCode)}</div>

    <div class="qr"><img src="${qrDataUrl}" alt="QR code for ${escape(pandalCode)}" /></div>

    <div class="scan">Scan to verify this pandal</div>
    <div class="does">
      Check that the permission is genuine and current.<br />
      Report a problem, or leave feedback about your visit.<br />
      No app needed. Your phone camera is enough.
    </div>

    <div class="emergency">In an emergency, call 112 first</div>

    <div class="foot">
      Government of Karnataka &middot; Shivamogga District Administration
    </div>

    <div class="hint">Press Ctrl+P to print, or close this tab to go back.</div>
  </div>
</body>
</html>`);
  sheet.document.close();

  // Waiting on load matters: printing before the QR image decodes produces a
  // sheet with an empty box where the code should be.
  sheet.onload = () => {
    sheet.focus();
    sheet.print();
  };
  return true;
}

export function QrActions({ qrDataUrl, pandalCode, pandalName, compact }: Props) {
  const [blocked, setBlocked] = useState(false);

  const base = compact
    ? "flex items-center justify-center gap-1 rounded-card border border-cmd-border px-2 py-1 text-[10px] font-semibold text-cmd-muted hover:border-brand hover:text-brand"
    : "flex items-center justify-center gap-1.5 rounded-card border border-cmd-border px-3 py-1.5 text-xs font-semibold text-cmd-muted hover:border-brand hover:text-brand";

  const icon = compact ? "h-3 w-3" : "h-3.5 w-3.5";

  return (
    <div className="no-print">
      <div className={compact ? "mt-1.5 flex gap-1" : "flex gap-2"}>
        <button
          type="button"
          onClick={() => downloadQr(qrDataUrl, pandalCode)}
          className={base}
          title="Download the QR code as a PNG image"
        >
          <Download className={icon} />
          Download
        </button>
        <button
          type="button"
          onClick={() => {
            const opened = printQr(qrDataUrl, pandalCode, pandalName);
            setBlocked(!opened);
          }}
          className={base}
          title="Print a ready-made display sheet"
        >
          <Printer className={icon} />
          Print
        </button>
      </div>

      {blocked ? (
        <p className="mt-1 text-[10px] leading-snug text-status-warn">
          Your browser blocked the print window. Allow pop-ups for this site,
          or use Download and print the image.
        </p>
      ) : null}
    </div>
  );
}
