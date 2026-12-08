// Universal print/PDF documents (v1.29.0, 13 Nov 2026): moved here from
// hakiqa-connect src/framework/printDocument.ts so every Hakiqa app and
// vertical prints Receipts, Invoices, Quotes, Delivery notes, Statements and
// Goods received notes with ONE layout. Framework-free (no React). Fonts and
// load from the host app's own origin (`${assetBase}/fonts/google-sans/*.ttf`),
// so each app ships those files in its public/ folder.
//
// Original note (Connect Phase 7): the shared print/PDF mechanism behind Receipt, Job Close Report, and
// every other document generator. Mechanism ported from Blackpaw's own
// production reference (firstlight/HakiqaDuka's Sell.jsx
// buildTillReportWithSessionExpenses print path) -- a hidden iframe filled
// with a fully self-contained print-only HTML document, then
// iframe.contentWindow.print(). No PDF library dependency: the browser's
// own print dialog ("Save as PDF") does the actual PDF generation.
//
// Visual structure (accent stripe, two-tone document title, Billed
// From/To card, accent-colored table header, big accent total) follows
// blackpaw-admin's own invoicePrintTemplate.ts/receiptPrintTemplate.ts
// literally -- but that reference hardcodes Blackpaw's own business and
// four fixed brand colors (it only ever bills one company). This can't
// hardcode anything: every car_parts tenant has a different name/logo/
// address, and the accent is a single tenant-configurable color (a
// paid-plan perk -- see useDocumentBranding.ts), not four fixed hues.
// Branding is resolved once via getBranding() (src/api/carPartsLiveAdapter.ts)
// and passed in per-document; this file only renders whatever it's given.
//
// This does not attempt: a server-rendered PDF, a portal URL, deterministic
// numbering beyond what the individual generators already do, or eTIMS --
// same scope note as the Quote/Invoice generators built earlier.

// One configured accent, not two -- a gradient's second stop is derived
// here (HSL, ~14% darker, same angle every time) rather than asking a
// tenant to pick a matching pair. Falls back to the input unchanged for
// a non-hex accent (e.g. a CSS keyword) rather than throwing.
export function darkenHex(hex: string, amount = 0.14): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const n = parseInt(match[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0, s = 0;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r / 255) h = ((g / 255 - b / 255) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g / 255) h = ((b / 255 - r / 255) / d + 2) / 6;
    else h = ((r / 255 - g / 255) / d + 4) / 6;
  }
  const l2 = Math.max(0, l - amount);
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let r2: number, g2: number, b2: number;
  if (s === 0) { r2 = g2 = b2 = l2; }
  else {
    const q = l2 < 0.5 ? l2 * (1 + s) : l2 + s - l2 * s;
    const p = 2 * l2 - q;
    r2 = hue2rgb(p, q, h + 1 / 3); g2 = hue2rgb(p, q, h); b2 = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${toHex(r2)}${toHex(g2)}${toHex(b2)}`;
}

/** WCAG relative luminance of a #rrggbb colour (null when it isn't one). */
function luminance(hex: string): number | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
const onWhite = (hex: string) => { const l = luminance(hex); return l === null ? 21 : 1.05 / (l + 0.05); };

/** Keeps any tenant colour readable: text on a filled accent bar turns dark when white would fall under 4.5:1, and the
 * accent used as text on white paper is darkened until it reaches 3:1 (large title text). One colour in, never a second. */
export function readableAccent(accent: string): { fill: string; ink: "#ffffff" | "#111827"; text: string } {
  const l = luminance(accent);
  const ink = l !== null && 1.05 / (l + 0.05) < 4.5 ? "#111827" : "#ffffff"; // allow-raw-color: print output is theme-invariant by design
  let text = accent;
  for (let i = 0; i < 12 && onWhite(text) < 3; i++) text = darkenHex(text, 0.06);
  return { fill: accent, ink, text };
}

export function escapeDoc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

export interface DocumentBranding {
  name: string;
  legalName?: string;
  logo?: string | null;
  address?: string;
  phone?: string;
  email?: string;
  footer?: string;
  accent?: string;
  /** The "Generated with Hakiqa · hakiqa.com" promo line (text only: a linked image prints as an empty box when the asset path is off) --
   * on by default (every tenant's document carries this as marketing),
   * removable only as a paid premium toggle. Undefined/true = shown. */
  showPromo?: boolean;
  /** Ink saver: brand colour on lines and headings only, no filled bars. */
  inkSaver?: boolean;
  /** The business's KRA PIN, printed under its name on every document. */
  kraPin?: string;
  /** True once the business sends sales to KRA eTIMS. Until then receipts and invoices say they are not tax invoices. */
  etimsConnected?: boolean;
}

export interface DocumentParty { name: string; lines?: string[] }
export type DocumentStatusTone = "success" | "warning" | "neutral";

// Google Sans is self-hosted (public/fonts/google-sans/*.ttf, OFL-licensed
// -- see that folder's OFL.txt) rather than linked from Google Fonts'
// CDN: a print iframe/popup has no guaranteed network access delay
// budget, and a font that hasn't finished loading when window.print()
// fires just silently falls back to the browser default -- same-origin
// files load deterministically and waitForFonts() below can actually
// wait on them.
const fontFaces = (base: string) => `
  @font-face { font-family: 'Google Sans'; src: url('${base}/fonts/google-sans/GoogleSans-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
  @font-face { font-family: 'Google Sans'; src: url('${base}/fonts/google-sans/GoogleSans-Medium.ttf') format('truetype'); font-weight: 500; font-style: normal; font-display: block; }
  @font-face { font-family: 'Google Sans'; src: url('${base}/fonts/google-sans/GoogleSans-SemiBold.ttf') format('truetype'); font-weight: 600; font-style: normal; font-display: block; }
  @font-face { font-family: 'Google Sans'; src: url('${base}/fonts/google-sans/GoogleSans-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: block; }
  /* Manrope, self-hosted for the same reason Google Sans is (a print
     iframe has no guaranteed network budget) -- numerics only (money,
     quantities, reference/account numbers), body text stays Google Sans. */
  @font-face { font-family: 'Manrope'; src: url('${base}/fonts/manrope/Manrope-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
  @font-face { font-family: 'Manrope'; src: url('${base}/fonts/manrope/Manrope-Medium.ttf') format('truetype'); font-weight: 500; font-style: normal; font-display: block; }
  @font-face { font-family: 'Manrope'; src: url('${base}/fonts/manrope/Manrope-SemiBold.ttf') format('truetype'); font-weight: 600; font-style: normal; font-display: block; }
  @font-face { font-family: 'Manrope'; src: url('${base}/fonts/manrope/Manrope-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: block; }
  @font-face { font-family: 'Manrope'; src: url('${base}/fonts/manrope/Manrope-ExtraBold.ttf') format('truetype'); font-weight: 800; font-style: normal; font-display: block; }
`;

const STATUS_TONE_COLORS: Record<DocumentStatusTone, { bg: string; fg: string }> = {
  success: { bg: "#ecfdf5", fg: "#059669" }, // allow-raw-color: print output is theme-invariant by design (see the doc comment on documentStyle() below) -- black-on-white regardless of the app's own theme
  warning: { bg: "#fffbeb", fg: "#b45309" }, // allow-raw-color: print output is theme-invariant by design (see the doc comment on documentStyle() below) -- black-on-white regardless of the app's own theme
  neutral: { bg: "#f3f4f6", fg: "#4b5563" }, // allow-raw-color: print output is theme-invariant by design (see the doc comment on documentStyle() below) -- black-on-white regardless of the app's own theme
};

// Standard business-document paper margin (A4), used consistently across
// @page (actual print inset), .page's screen-mode padding, and the
// accent stripe's bleed -- one constant so the three stay in lock-step
// instead of three copies of "14mm" that could quietly drift apart.
const PAGE_MARGIN = "14mm";

/** Shared A4 print stylesheet -- print output is deliberately black-on-white
 * regardless of the app's own theme (light or dark): a printer or a saved
 * PDF has no "dark mode", and print-color-adjust:exact only helps if the
 * source colors themselves are print-safe to begin with. The accent color
 * is the one exception, driven by the tenant's own branding.
 *
 * This is the ONE canonical ruleset for every Hakiqa Connect document
 * (Receipt, Purchase Order, Warranty Certificate, Shipment Manifest, Job
 * Close Report, Report, and whatever's added next) -- a new document type
 * calls buildDocumentHtml() with its own docType/meta/bodyHtml and gets
 * this styling for free. Extend it here, don't fork a per-document copy:
 * a table, a totals card, a party block should look identical no matter
 * which document it appears on. */
/** Paper the document is laid out for. Default A4 portrait. */
export type DocumentPaper = "a4" | "a4-landscape" | "roll80";

/** Overrides appended after the A4 rules, so A4 output is unchanged.
 * roll80 = 80 mm thermal till roll: one column, no card chrome. */
function paperStyle(paper: DocumentPaper = "a4") {
  if (paper === "a4-landscape") return `
  @page { size: A4 landscape; }
  .page { max-width: 1120px; }`;
  if (paper === "roll80") return `
  @page { size: 80mm 297mm; margin: 0; } /* fallback only: fitRollPaper() measures the slip and sets the real height (Chrome ignores "auto") */
  body { font-size: 11px; padding: 12px 8px; }
  .page { max-width: 302px; padding: 4mm; }
  .doc-accent-stripe { display: none; }
  .doc-header { flex-direction: column; gap: 6px; margin-bottom: 10px; text-align: center; align-items: center; }
  .doc-brand-row { flex-direction: column; gap: 4px; }
  .doc-logo { height: 32px; }
  .doc-title, .doc-title-meta { text-align: center; font-size: 15px; }
  .doc-title-meta { font-size: 10.5px; line-height: 1.5; margin-top: 4px; }
  .doc-parties { grid-template-columns: 1fr; gap: 8px; padding: 8px 0; border-width: 1px 0; border-radius: 0; margin-bottom: 10px; }
  .doc-meta { grid-template-columns: 1fr 1fr; gap: 6px 10px; margin-bottom: 10px; }
  .doc-meta-item { border-top-width: 1px; padding-top: 3px; }
  .doc-value { font-size: 11.5px; }
  h2 { margin: 10px 0 4px; font-size: 10.5px; }
  table { font-size: 10.5px; }
  th { color: #111827; background: none; border-bottom: 1px solid #111827; padding: 4px 5px; } /* allow-raw-color: thermal printers are black only */
  td { padding: 4px 5px; }
  th:first-child, td:first-child { padding-left: 0; }
  th:last-child, td:last-child { padding-right: 0; }
  .doc-totals { max-width: none; background: none; color: #111827; border-top: 1px dashed #111827; border-radius: 0; padding: 6px 0; } /* allow-raw-color: thermal printers are black only */
  .doc-totals-row, .doc-grand, .doc-totals-row span:last-child, .doc-grand .amount { color: #111827; } /* allow-raw-color: thermal printers are black only */
  .doc-grand { border-top-color: #111827; font-size: 13px; } /* allow-raw-color: thermal printers are black only */
  .doc-grand .amount { font-size: 15px; }
  .doc-sign { grid-template-columns: 1fr; gap: 10px; margin-top: 14px; }
  .doc-footer { margin-top: 14px; padding-top: 8px; font-size: 10px; }
  /* A till roll is one continuous slip: the footer ends it, it doesn't repeat. 4 mm inset on every side. */
  @media print { .page { padding: 0 4mm !important; } .doc-frame-space, .doc-frame-foot { height: 4mm; } .doc-footer { position: static; height: auto; margin-top: 14px; padding-top: 8px; } }`;
  return "";
}

function documentStyle(accent: string, base = '', paper?: DocumentPaper, inkSaver = false, footerMm = 12) {
  const accentDark = darkenHex(accent);
  const { ink, text: accentText } = readableAccent(accent);
  const dark = ink !== "#ffffff";
  const inkSoft = dark ? "rgba(17,24,39,.72)" : "rgba(255,255,255,.75)"; // allow-raw-color: print output is theme-invariant by design
  const inkStrong = dark ? "#111827" : "rgba(255,255,255,.9)"; // allow-raw-color: print output is theme-invariant by design
  const inkLine = dark ? "rgba(17,24,39,.2)" : "rgba(255,255,255,.25)"; // allow-raw-color: print output is theme-invariant by design
  return `
  ${fontFaces(base)}
  /* Margin 0 on the paper; the document carries its own margin (.page side padding + .doc-frame-space rows that repeat on every
     printed page), so the print dialog's Margins setting (Chrome remembers "None"), Safari and PDF printers can't push it to the edge.
     Zero page margin also stops Chrome stamping date/URL headers into the margins. */
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: auto; overflow-y: auto; } /* the old hidden-iframe flow never needed to scroll on screen -- the visible popup window this now opens does */
  body { color: #111827; font-family: 'Google Sans', Arial, Helvetica, sans-serif; font-size: 12px; background: #eef0f2; padding: 24px 16px 48px; -webkit-print-color-adjust: exact; print-color-adjust: exact; } /* allow-raw-color: screen-only backdrop behind the white page card, matches blackpaw-admin's printWindow.ts reference; @media print below strips this back to a plain white page */
  .page { width: 100%; max-width: 800px; margin: 0 auto; background: #fff; padding: ${PAGE_MARGIN}; border-radius: 12px; box-shadow: 0 4px 24px -8px rgba(17,24,39,.18); } /* allow-raw-color: screen-only card chrome, stripped under @media print */
  .doc-accent-stripe { height: 6px; background: ${accent}; margin: -${PAGE_MARGIN} -${PAGE_MARGIN} 22px; border-radius: 12px 12px 0 0; }
  /* Paper: one ${PAGE_MARGIN} margin on all four sides. The footer is pinned to the bottom margin of EVERY printed page
     (position: fixed repeats per page in print) and the frame's repeating tfoot row reserves exactly its height, so
     content never runs under it, a short report doesn't leave it floating mid-page, and it never spills onto a page of
     its own. No page numbers: Chrome can't count pages outside @page margin boxes, and a typed page count lies. */
  @media print {
    body { background: #fff !important; padding: 0 !important; }
    .page { max-width: 100% !important; margin: 0 !important; padding: 0 ${PAGE_MARGIN} !important; border-radius: 0 !important; box-shadow: none !important; }
    .doc-frame-space { height: ${PAGE_MARGIN}; }
    .doc-frame-foot { height: calc(${PAGE_MARGIN} + ${footerMm}mm); }
    .doc-footer { position: fixed; left: ${PAGE_MARGIN}; right: ${PAGE_MARGIN}; bottom: ${PAGE_MARGIN}; height: ${footerMm}mm; margin: 0; padding-top: 3mm; overflow: hidden; background: #fff; }
    .doc-promo { margin-top: 2mm; }
    .doc-accent-stripe { margin: 0 0 22px !important; border-radius: 0 !important; }
  }
  .doc-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 20px; }
  .doc-brand-row { display: flex; align-items: center; gap: 12px; }
  .doc-logo { height: 40px; max-width: 160px; object-fit: contain; }
  .doc-brand { font-size: 17px; font-weight: 700; line-height: 1.15; }
  .doc-brand-legal { font-size: 10px; font-weight: 400; color: #6b7280; margin-top: 1px; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-sub { font-size: 11px; color: #4b5563; margin-top: 6px; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-title { font-size: 26px; font-weight: 700; line-height: 1.1; text-align: right; }
  .doc-title .accent { color: ${accentText}; }
  .doc-title-meta { margin-top: 8px; font-size: 11.5px; color: #6b7280; text-align: right; line-height: 1.75; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-title-meta strong { color: #111827; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-variant-numeric: tabular-nums; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-status { display: inline-block; margin-top: 8px; padding: 4px 12px; border-radius: 6px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
  .doc-parties { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; border: 1px solid #e5e7eb; border-radius: 12px; padding: 18px 20px; margin-bottom: 20px; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-party-label { font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; margin-bottom: 6px; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-party-name { font-size: 13.5px; font-weight: 700; margin-bottom: 2px; overflow-wrap: break-word; }
  .doc-party-line { font-size: 11.5px; color: #4b5563; line-height: 1.6; overflow-wrap: break-word; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) -- overflow-wrap: a long address/email/PIN never overflows its 1fr column, even as one unbroken word */
  .doc-meta { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 20px; margin-bottom: 18px; }
  .doc-meta-item { border-top: 2px solid #111827; padding-top: 6px; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #6b7280; letter-spacing: 0.07em; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-value { font-size: 13px; font-weight: 700; margin-top: 3px; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-variant-numeric: tabular-nums; }
  h2 { font-size: 12.5px; font-weight: 700; margin: 16px 0 8px; text-transform: uppercase; letter-spacing: 0.05em; color: #6b7280; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  /* One table treatment for every line-item table across every document
     type: accent header bar, flat body rows with a hairline divider, no
     border on the closing row so the table ends cleanly rather than
     trailing a line into whatever follows it. */
  table { width: 100%; border-collapse: collapse; border-spacing: 0; font-size: 11.5px; margin-bottom: 4px; }
  /* A section heading never ends a page: it moves over with its table's header and first row; rows never split. */
  h2 { break-after: avoid; } thead { display: table-header-group; break-inside: avoid; } tr { break-inside: avoid; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: ${ink}; background: ${accent}; padding: 9px 10px; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  th.right, td.right { text-align: right; }
  td.right { font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-variant-numeric: tabular-nums; }
  /* Square table heads on paper. Corners: 12px for cards, 6px for anything inside one, nothing else. */
  th.nowrap, td.nowrap { white-space: nowrap; }
  td { border-bottom: 1px solid #e5e7eb; padding: 9px 10px; vertical-align: top; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  tbody tr:last-child td { border-bottom: none; }
  .right { text-align: right; }
  /* Accent-derived gradient card, same 135deg angle and ~14% darker
     second stop as blackpaw-admin's payment-details card -- one
     configured colour in, no second colour for the tenant to pick. */
  .doc-totals { padding: 16px 18px; margin-top: 10px; max-width: 320px; margin-left: auto; background: linear-gradient(135deg, ${accent} 0%, ${accentDark} 100%); border-radius: 12px; color: ${ink}; }
  .doc-totals-row { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; font-size: 12px; color: ${inkSoft}; }
  .doc-totals-row .amount, .doc-totals-row span:last-child { color: ${ink}; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-variant-numeric: tabular-nums; }
  .doc-grand { display: flex; justify-content: space-between; gap: 12px; margin-top: 8px; padding-top: 10px; border-top: 1px solid ${inkLine}; font-size: 15px; font-weight: 700; color: ${inkStrong}; }
  .doc-grand .amount { color: ${ink}; font-size: 19px; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-variant-numeric: tabular-nums; font-weight: 800; }
  /* Same gradient-card treatment, reusable for STATIC payment-reference
     info (where to pay: a bank account, a paybill/till number a tenant
     has actually configured) -- deliberately NOT a payment-collection
     widget (P0.1 stays deferred). A caller only reaches for this once it
     has real static payment details to show; nothing calls it today. */
  .doc-payment-card { padding: 16px 18px; margin-top: 14px; background: linear-gradient(135deg, ${accent} 0%, ${accentDark} 100%); border-radius: 12px; color: ${ink}; }
  .doc-payment-label { font-size: 10px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; opacity: .75; margin-bottom: 10px; }
  .doc-payment-row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; font-size: 11px; }
  .doc-payment-row span:first-child { opacity: .8; }
  .doc-payment-row span:last-child { font-weight: 800; font-size: 14px; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-variant-numeric: tabular-nums; }
  .doc-note { margin-top: 16px; font-size: 10.5px; color: #6b7280; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #e5e7eb; font-size: 10px; color: #6b7280; text-align: center; line-height: 1.7; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-promo { margin-top: 16px; display: flex; align-items: center; justify-content: center; gap: 8px; }
  .doc-promo span { font-size: 10.5px; color: #9ca3af; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-promo strong { color: #6b7280; } /* allow-raw-color: print output is theme-invariant by design (isolated iframe stylesheet, no access to the app's CSS custom properties) */
  .doc-sign { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 24px; margin-top: 28px; break-inside: avoid; break-before: avoid; }
  .doc-sign-space { height: 48px; }
  .doc-sign-img { height: 48px; max-width: 200px; object-fit: contain; display: block; }
  .doc-sign-line { border-top: 1px solid #111827; margin-top: 6px; padding-top: 6px; font-size: 11.5px; font-weight: 700; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-sign-sub { font-size: 10.5px; color: #6b7280; line-height: 1.6; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-promo a { text-decoration: none; } /* allow-raw-color: inherits .doc-promo strong's colour, print output is theme-invariant by design */
  .doc-frame { width: 100%; border-collapse: collapse; font-size: inherit; margin: 0; }
  .doc-frame > thead > tr > td, .doc-frame > tfoot > tr > td, .doc-frame > tbody > tr > td { padding: 0; border: 0; background: none; border-radius: 0; }
  @media screen { .doc-frame-space, .doc-frame-foot { height: 0; } }
  .doc-tax { font-size: 10.5px; font-weight: 700; margin-top: 10px; }
  /* Dotted leaders (Adrian, Duka #166): label ..... figure. Discount lines sit under the item they reduce. */
  .doc-ld { display: flex; align-items: baseline; gap: 4px; padding: 2px 0; }
  .doc-ld > span:first-child { min-width: 0; overflow-wrap: anywhere; }
  .doc-ld i { flex: 1; min-width: 12px; border-bottom: 1px dotted #111827; transform: translateY(-3px); } /* allow-raw-color: print output is theme-invariant by design */
  .doc-ld b { flex-shrink: 0; white-space: nowrap; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-variant-numeric: tabular-nums; }
  .doc-ld small { font-size: .88em; color: #4b5563; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-ld.disc { padding-left: 12px; font-size: .92em; font-style: italic; }
  .doc-ld.strong { font-weight: 800; }
  .doc-ld.eq { border-top: 1px solid #111827; margin-top: 3px; padding-top: 4px; font-weight: 800; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-ld em { font-style: normal; font-weight: 800; display: inline-block; width: 12px; }
  .doc-items { margin: 4px 0 6px; }
  .doc-saved { text-align: center; margin: 8px 0 4px; }
  .doc-saved span { display: inline-block; border: 1px dashed #111827; border-radius: 6px; padding: 2px 10px; font-weight: 700; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-barcode svg { display: block; width: 100%; height: 12mm; margin-top: 10px; }
  .doc-barcode div { text-align: center; font-size: 10px; margin-top: 2px; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; }
  /* Day (Z) report: rules and heavy type, never a solid black block (fills fade and curl thermal paper). */
  .doc-z-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
  .doc-z-pair div { border: 1px solid #111827; border-radius: 6px; padding: 6px; text-align: center; min-width: 0; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-z-pair span, .doc-z-stamp span, .doc-z-net span { display: block; font-size: 9.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
  .doc-z-pair b { font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-weight: 800; font-size: 15px; }
  .doc-z-stamp { margin: 10px auto 0; width: fit-content; max-width: 100%; border: 2px solid #111827; border-radius: 6px; padding: 4px 14px; text-align: center; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-z-stamp b { font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-weight: 800; font-size: 18px; }
  .doc-z-net { border-top: 2px solid #111827; border-bottom: 2px solid #111827; padding: 6px 0; margin: 6px 0; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-z-net b { display: block; font-family: 'Manrope', 'Google Sans', Arial, sans-serif; font-weight: 800; font-size: 22px; line-height: 1.1; }
  .doc-z-net small { display: block; font-size: 10.5px; margin-top: 2px; }
  .doc-z-closed { text-align: center; font-weight: 800; letter-spacing: .14em; margin: 12px 0 0; }
  ${inkSaver ? `
  /* Ink saver: the brand colour on lines and headings only, no filled bars (office printers, thermal rolls). */
  th { background: none; color: ${accentText}; border-bottom: 2px solid ${accent}; padding-left: 4px; padding-right: 4px; }
  .doc-totals, .doc-payment-card { background: none; color: #111827; border-top: 2px solid ${accent}; border-radius: 0; padding: 10px 0 0; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-totals-row { color: #4b5563; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-totals-row .amount, .doc-totals-row span:last-child, .doc-grand, .doc-grand .amount { color: #111827; } /* allow-raw-color: print output is theme-invariant by design */
  .doc-grand { border-top-color: #e5e7eb; } /* allow-raw-color: print output is theme-invariant by design */` : ""}
  ${paperStyle(paper)}`;
}

export interface DocumentField { label: string; value: string }

export function buildDocumentHtml(opts: {
  title: string;
  branding: DocumentBranding;
  docType: string;
  docNumber?: string;
  issuedDate?: string;
  dueDate?: string;
  status?: string;
  statusTone?: DocumentStatusTone;
  billedTo?: DocumentParty;
  /** Overrides the "Billed From"/"Billed To" party labels -- e.g. a
   * Purchase Order isn't billing anyone, it's ordering from a vendor.
   * Defaults preserve the billing wording every existing caller relies on. */
  partyLabels?: { from?: string; to?: string };
  meta?: DocumentField[];
  bodyHtml: string;
  generatedNote?: string;
  /** Prefix for the font and promo-icon URLs. Default '' (same origin root). */
  assetBase?: string;
  /** Default A4 portrait. */
  paper?: DocumentPaper;
  /** Print "Not a tax invoice" until branding.etimsConnected (receipts and invoices). */
  taxNote?: boolean;
}) {
  const accent = opts.branding.accent || "#1E3A7A"; // allow-raw-color: print output is theme-invariant by design (see the doc comment on documentStyle() below) -- black-on-white regardless of the app's own theme
  const titleWords = opts.docType.trim().split(/\s+/);
  const titleLast = titleWords.pop() ?? opts.docType;
  const titleRest = titleWords.join(" ");

  const meta = (opts.meta ?? [])
    .map((m) => `<div class="doc-meta-item"><div class="doc-label">${escapeDoc(m.label)}</div><div class="doc-value">${escapeDoc(m.value)}</div></div>`)
    .join("");

  const parties = opts.billedTo ? `<div class="doc-parties">
    <div>
      <div class="doc-party-label">${escapeDoc(opts.partyLabels?.from || "Billed From")}</div>
      <div class="doc-party-name">${escapeDoc(opts.branding.name)}</div>
      ${opts.branding.address ? `<div class="doc-party-line">${escapeDoc(opts.branding.address)}</div>` : ""}
      ${opts.branding.phone || opts.branding.email ? `<div class="doc-party-line">${escapeDoc([opts.branding.phone, opts.branding.email].filter(Boolean).join(" · "))}</div>` : ""}
    </div>
    <div>
      <div class="doc-party-label">${escapeDoc(opts.partyLabels?.to || "Billed To")}</div>
      <div class="doc-party-name">${escapeDoc(opts.billedTo.name)}</div>
      ${(opts.billedTo.lines ?? []).map((l) => `<div class="doc-party-line">${escapeDoc(l)}</div>`).join("")}
    </div>
  </div>` : "";

  const tone = STATUS_TONE_COLORS[opts.statusTone ?? "neutral"];
  const statusHtml = opts.status
    ? `<div class="doc-status" style="background:${tone.bg};color:${tone.fg}">${escapeDoc(opts.status)}</div>`
    : "";

  const titleMetaLines = [
    opts.docNumber ? `Ref: <strong>${escapeDoc(opts.docNumber)}</strong>` : "",
    opts.issuedDate ? `Issued: <strong>${escapeDoc(opts.issuedDate)}</strong>` : "",
    opts.dueDate ? `Due: <strong>${escapeDoc(opts.dueDate)}</strong>` : "",
  ].filter(Boolean).join("<br/>");

  const footerLines = [
    !opts.billedTo && opts.branding.address ? opts.branding.address : "",
    !opts.billedTo ? [opts.branding.phone, opts.branding.email].filter(Boolean).join(" · ") : "",
    opts.branding.footer,
    opts.generatedNote ?? `Generated ${documentStamp()}`,
  ].filter(Boolean).map((line) => escapeDoc(line));
  // Height the repeating footer needs on paper: 3 mm rule gap, 4.5 mm per 10px line, 8 mm for the promo row, 1 mm slack.
  const footerMm = Math.ceil(3 + footerLines.length * 4.5 + (opts.branding.showPromo === false ? 0 : 8) + 1);
  const taxNote = opts.taxNote && !opts.branding.etimsConnected
    ? `<p class="doc-tax">Not a tax invoice. The KRA tax invoice (eTIMS) is not connected yet.</p>`
    : "";

  return `<!DOCTYPE html><html data-paper="${opts.paper ?? "a4"}"><head><meta charset="utf-8"><title>${escapeDoc(opts.title)}</title><style>${documentStyle(accent, opts.assetBase ?? '', opts.paper, opts.branding.inkSaver, footerMm)}</style></head><body><table class="doc-frame"><thead><tr><td><div class="doc-frame-space"></div></td></tr></thead><tfoot><tr><td><div class="doc-frame-foot"></div></td></tr></tfoot><tbody><tr><td><div class="page">
    <div class="doc-accent-stripe"></div>
    <div class="doc-header">
      <div>
        <div class="doc-brand-row">
          ${opts.branding.logo ? `<img class="doc-logo" src="${/^(data:|https?:|\/)/.test(opts.branding.logo) ? escapeDoc(opts.branding.logo) : `data:image/png;base64,${opts.branding.logo}`}" alt="" />` : ""}
          <div>
            <div class="doc-brand">${escapeDoc(opts.branding.name)}</div>
            ${opts.branding.legalName ? `<div class="doc-brand-legal">Trading as · ${escapeDoc(opts.branding.legalName)}</div>` : ""}
            ${opts.branding.kraPin ? `<div class="doc-brand-legal">KRA PIN ${escapeDoc(opts.branding.kraPin)}</div>` : ""}
          </div>
        </div>
        ${opts.title.trim().toLowerCase() === opts.docType.trim().toLowerCase() ? "" : `<div class="doc-sub">${escapeDoc(opts.title)}</div>`}
      </div>
      <div>
        <div class="doc-title">${titleRest ? `${escapeDoc(titleRest)} ` : ""}<span class="accent">${escapeDoc(titleLast)}</span></div>
        ${titleMetaLines ? `<div class="doc-title-meta">${titleMetaLines}</div>` : ""}
        ${statusHtml}
      </div>
    </div>
    ${parties}
    ${meta ? `<div class="doc-meta">${meta}</div>` : ""}
    ${opts.bodyHtml}
    ${taxNote}
    <div class="doc-footer">
      ${footerLines.join("<br/>")}
      ${opts.branding.showPromo === false ? "" : `<div class="doc-promo">
        <span>Generated with <a href="https://hakiqa.com/" target="_blank" rel="noopener noreferrer"><strong>Hakiqa</strong></a> · hakiqa.com</span>
      </div>`}
    </div>
  </div></td></tr></tbody></table></body></html>`;
}

/** Thermal slips: sizes the paper to the printed content, so an 80 mm receipt is not followed by blank roll. Call it on
 * the print window's document (after fonts load) before print(). It runs as the app's own script on purpose: an inline
 * script in the document is blocked by the apps' CSP (script-src 'self'), which the about:blank print window inherits.
 * Measured as the .page box (302 px = 80 mm on screen and paper, footer inside it) plus the two 4 mm frame spaces, less
 * the ~2 mm the screen box runs taller than print. No-op for A4. */
export function fitRollPaper(doc: Document): void {
  const page = doc.querySelector(".page");
  if (doc.documentElement.dataset.paper !== "roll80" || !page) return;
  const mm = Math.ceil((page.getBoundingClientRect().height * 25.4) / 96) + 6;
  const style = doc.getElementById("roll-fit") ?? doc.head.appendChild(doc.createElement("style"));
  style.id = "roll-fit";
  style.textContent = `@page{size:80mm ${mm}mm;margin:0}`;
}

/** Waits for the print document's own fonts to finish loading (bounded to
 * 1.5s so a font-loading hiccup degrades to the system-font fallback
 * instead of hanging the print dialog forever). */
function waitForFonts(doc: Document): Promise<void> {
  const fonts = (doc as unknown as { fonts?: { ready: Promise<unknown> } }).fonts;
  if (!fonts) return Promise.resolve();
  return Promise.race([
    fonts.ready.then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, 1500)),
  ]);
}

/** Opens a real, visible, resizable browser window with the document --
 * the user can read and scroll it before deciding to print, exactly like
 * blackpaw-admin's own printWindow.ts (the actual reference this was
 * meant to match). A hidden 0x0 iframe that jumps straight to the print
 * dialog with nothing to look at first was a regression from that, not
 * "the same mechanism" the old comment here claimed. "Save as PDF" in the
 * print dialog is how the user actually gets a PDF file out of this. */
/** One date-time style on every document and export, always Kenya time: "2 Dec 2026, 10:00". */
export function documentStamp(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

export function printDocument(input: string | DocumentSpec, title?: string) {
  const html = typeof input === "string" ? input : renderDocument(input);
  title = title ?? (typeof input === "string" ? "Hakiqa Document" : input.title);
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) {
    window.alert("Pop-up blocked. Please allow pop-ups for this site and try again.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.title = title;
  win.document.close();
  waitForFonts(win.document).then(() => {
    fitRollPaper(win.document);
    win.focus();
    win.print();
    win.onafterprint = () => win.close();
  });
}

// ---- Structured API: data in, the one house layout out -------------------

/** The document types every app shares. Any other string still works. */
export type DocumentKind = "Receipt" | "Invoice" | "Quote" | "Delivery Note" | "Statement" | "Goods Received Note" | "Purchase Order";

/** A table column. `nowrap` keeps times, refs and tags on one line; a column whose values are all short (≤ 16
 * characters) gets it automatically, so "10:42 am", "RCP-00123" and "Paid" never break across two lines. */
export interface DocumentColumn { key: string; label: string; align?: "left" | "right"; nowrap?: boolean }
export type DocumentLine = Record<string, string | number | null | undefined>;
export interface DocumentSignature { label: string; name?: string; lines?: string[]; image?: string | null }

/** One sold item on a receipt. `amount` is what the customer pays for the line (after its discount). */
export interface ReceiptItem {
  name: string;
  qty?: number;
  unitPrice?: number;
  amount: number;
  /** Money taken off this line, already out of `amount`. */
  discount?: number;
  /** How it was given, e.g. "10%". Printed as "Discount 10%". */
  discountLabel?: string;
}

export interface DocumentSpec {
  kind: DocumentKind | (string & {});
  title: string;
  branding: DocumentBranding;
  number?: string;
  issuedDate?: string;
  dueDate?: string;
  status?: string;
  statusTone?: DocumentStatusTone;
  party?: DocumentParty;
  partyLabels?: { from?: string; to?: string };
  meta?: DocumentField[];
  linesHeading?: string;
  columns?: DocumentColumn[];
  lines?: DocumentLine[];
  /** Receipt lines with dotted leaders: full price, then a "Discount" line under any discounted item. */
  items?: ReceiptItem[];
  /** Discount on the whole cart, on top of item discounts: prints Subtotal, Cart discount, then "You saved". */
  cartDiscount?: number;
  /** Currency for `items` figures. Default KES. */
  currency?: string;
  totals?: DocumentField[];
  /** Filled in from `items` when left out. */
  grandTotal?: DocumentField;
  /** How it was paid, one leader row each (e.g. "M-Pesa QKX12AB34 · Till 123456"), after the total. */
  payments?: DocumentField[];
  /** Encodes this value as a scannable Code 128 barcode at the foot (e.g. the receipt number). */
  barcode?: string;
  notes?: string[];
  signatures?: DocumentSignature[];
  generatedNote?: string;
  assetBase?: string;
  paper?: DocumentPaper;
}

const isBlank = (v: unknown) => v === null || v === undefined || String(v).trim() === "";
// Same output as format.ts formatMoney ("KES 1,250", cents only when there are some), kept local so node scripts can
// import this file directly (no extensionless imports under node's type stripping).
const figure = (n: number) => { const a = Math.abs(Number(n) || 0); const d = Math.round(a * 100) % 100 ? 2 : 0; return `${n < 0 && a >= 0.005 ? "−" : ""}${a.toLocaleString("en-KE", { minimumFractionDigits: d, maximumFractionDigits: d })}`; };
const formatMoney = (n: number, currency?: string) => { const f = figure(n); const c = (currency ?? "KES").trim().toUpperCase().replace(/^KSHS?$/, "KES"); return f.startsWith("−") ? `−${c} ${f.slice(1)}` : `${c} ${f}`; };

/** One dotted-leader row: label ....... value. Both are escaped. */
export function leader(label: string, value: string, className = ""): string {
  // No value (a note, a heading line): just the text, no dots running to nothing.
  if (!String(value ?? "").trim()) return `<div class="doc-ld${className ? ` ${className}` : ""}"><span>${escapeDoc(label)}</span></div>`;
  return `<div class="doc-ld${className ? ` ${className}` : ""}"><span>${escapeDoc(label)}</span><i></i><b>${escapeDoc(value)}</b></div>`;
}

/** Line table. A column with no value in any row is dropped (no empty columns). */
export function documentTable(columns: DocumentColumn[], lines: DocumentLine[], heading = "Items"): string {
  const cols = columns.filter((c) => lines.some((l) => !isBlank(l[c.key])));
  if (!cols.length || !lines.length) return "";
  const cls = (c: DocumentColumn) => {
    const nowrap = c.nowrap ?? lines.every((l) => String(l[c.key] ?? "").length <= 16);
    const names = [c.align === "right" ? "right" : "", nowrap ? "nowrap" : ""].filter(Boolean).join(" ");
    return names ? ` class="${names}"` : "";
  };
  return `<h2>${escapeDoc(heading)}</h2><table><thead><tr>${cols.map((c) => `<th${cls(c)}>${escapeDoc(c.label)}</th>`).join("")}</tr></thead>
    <tbody>${lines.map((l) => `<tr>${cols.map((c) => `<td${cls(c)}>${escapeDoc(l[c.key])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

/** Receipt item rows (Adrian's pattern, Duka #166): each line at full price, its discount under it, then the cart
 * discount and "You saved", so the figures on paper add up. Returns the html and the amount to pay. */
export function receiptItems(items: ReceiptItem[], cartDiscount = 0, currency?: string): { html: string; total: number } {
  const cart = cartDiscount > 0 ? cartDiscount : 0;
  const subtotal = items.reduce((a, i) => a + (Number(i.amount) || 0), 0);
  const saved = items.reduce((a, i) => a + (Number(i.discount) || 0), 0) + cart;
  const rows = items.map((i) => {
    const qty = Number(i.qty ?? 1);
    const name = qty !== 1 ? `${qty}× ${i.name}` : i.name;
    const each = qty !== 1 && i.unitPrice != null ? ` <small>@${escapeDoc(figure(i.unitPrice))}</small>` : "";
    const off = Number(i.discount) || 0;
    const row = `<div class="doc-ld"><span>${escapeDoc(name)}${each}</span><i></i><b>${escapeDoc(figure(i.amount + off))}</b></div>`;
    return off > 0 ? row + leader(`Discount${i.discountLabel ? ` ${i.discountLabel}` : ""}`, `−${figure(off)}`, "disc") : row;
  }).join("");
  const cartRows = cart > 0 ? leader("Subtotal", figure(subtotal)) + leader("Cart discount", `−${figure(cart)}`, "disc") : "";
  const savedRow = saved > 0 ? `<div class="doc-saved"><span>You saved ${escapeDoc(formatMoney(saved, currency))}</span></div>` : "";
  return { html: `<div class="doc-items">${rows}${cartRows}</div>${savedRow}`, total: subtotal - cart };
}

export function renderDocument(spec: DocumentSpec): string {
  const items = spec.items?.length ? receiptItems(spec.items, spec.cartDiscount, spec.currency) : null;
  const grandTotal = spec.grandTotal ?? (items ? { label: "Total", value: formatMoney(items.total, spec.currency) } : undefined);
  const totals = spec.totals?.length || grandTotal
    ? `<div class="doc-totals">${(spec.totals ?? []).map((t) => `<div class="doc-totals-row"><span>${escapeDoc(t.label)}</span><span>${escapeDoc(t.value)}</span></div>`).join("")}${
        grandTotal ? `<div class="doc-grand"><span>${escapeDoc(grandTotal.label)}</span><span class="amount">${escapeDoc(grandTotal.value)}</span></div>` : ""}</div>`
    : "";
  const payments = (spec.payments ?? []).filter((p) => !isBlank(p.value)).map((p) => leader(p.label, p.value)).join("");
  const svg = spec.barcode ? barcodeSvg(spec.barcode) : "";
  const barcode = svg ? `<div class="doc-barcode">${svg}<div>${escapeDoc(spec.barcode)}</div></div>` : "";
  const signatures = spec.signatures?.length
    ? `<div class="doc-sign">${spec.signatures.map((s) => `<div><div class="doc-sign-space">${s.image ? `<img class="doc-sign-img" src="${escapeDoc(s.image)}" alt="" />` : ""}</div><div class="doc-sign-line">${escapeDoc(s.label)}${s.name ? ` · ${escapeDoc(s.name)}` : ""}</div>${(s.lines ?? []).filter(Boolean).map((l) => `<div class="doc-sign-sub">${escapeDoc(l)}</div>`).join("")}</div>`).join("")}</div>`
    : "";
  const notes = (spec.notes ?? []).filter(Boolean).map((n) => `<p class="doc-note">${escapeDoc(n)}</p>`).join("");
  return buildDocumentHtml({
    title: spec.title,
    branding: spec.branding,
    docType: spec.kind,
    docNumber: spec.number,
    issuedDate: spec.issuedDate,
    dueDate: spec.dueDate,
    status: spec.status,
    statusTone: spec.statusTone,
    billedTo: spec.party,
    partyLabels: spec.partyLabels,
    meta: spec.meta?.filter((m) => !isBlank(m.value)),
    bodyHtml: documentTable(spec.columns ?? [], spec.lines ?? [], spec.linesHeading) + (items?.html ?? "") + totals + payments + barcode + notes + signatures,
    generatedNote: spec.generatedNote,
    assetBase: spec.assetBase,
    paper: spec.paper,
    taxNote: spec.paper === "roll80" || /^(receipt|invoice)$/i.test(String(spec.kind).trim()),
  });
}

// ---- Day (Z) report (Adrian's Duka #166 layout, on the shared engine) ------

export interface ZReportSpec {
  branding: DocumentBranding;
  /** Z number (the till session id). */
  number: string;
  /** Branch or shop name. */
  shop?: string;
  /** Already formatted, e.g. "2 Dec 2026". */
  date?: string;
  /** Already formatted times, e.g. "8:02 am". Leave `closedAt` out while the day is open. */
  openedAt?: string;
  closedAt?: string;
  openedBy?: string;
  closedBy?: string;
  expectedCash: number;
  /** Cash counted at close; null or left out while the day is open. */
  countedCash?: number | null;
  /** How the drawer got to the expected figure, in order (Opening cash, + Cash sales, − Banked...). */
  cashFlow: { sign?: "+" | "−" | ""; label: string; amount: number }[];
  sales: { gross: number; discounts?: number; refunds?: number; refundCount?: number; net: number; count?: number; average?: number };
  /** Takings per payment method (Cash, M-Pesa, Card...). */
  byMethod?: { label: string; amount: number }[];
  /** Extra leader sections: Banked, Expenses, Top today... Empty sections are skipped. */
  sections?: { title: string; rows: DocumentField[] }[];
  currency?: string;
  assetBase?: string;
  /** Default roll80; "a4" prints the same report on an office printer. */
  paper?: DocumentPaper;
}

/** The Day (Z) report: Expected next to Counted, a Short / Extra / Balanced stamp, how the drawer got there, the
 * day's sales, signature lines and "Day still open" until the count is in. */
export function renderZReport(z: ZReportSpec): string {
  const closed = z.countedCash != null && z.closedAt != null;
  const variance = closed ? Number(z.countedCash) - z.expectedCash : 0;
  const money = (n: number) => formatMoney(n, z.currency);
  const verdict = !closed ? ["Not counted yet", ""] : Math.abs(variance) < 0.005 ? ["Balanced", money(0)] : [variance < 0 ? "Short" : "Extra", money(Math.abs(variance))];
  const flow = z.cashFlow.map((f) => `<div class="doc-ld"><span><em>${escapeDoc(f.sign ?? "")}</em>${escapeDoc(f.label)}</span><i></i><b>${escapeDoc(figure(f.amount))}</b></div>`).join("")
    + `<div class="doc-ld eq"><span><em>=</em>Expected</span><i></i><b>${escapeDoc(figure(z.expectedCash))}</b></div>`;
  const s = z.sales;
  const salesRows = [
    leader("Gross sales", figure(s.gross)),
    leader("Discounts", s.discounts ? `−${figure(s.discounts)}` : "0"),
    leader(`Refunds${s.refundCount ? ` (${s.refundCount})` : ""}`, s.refunds ? `−${figure(s.refunds)}` : "0"),
    leader("Net sales", figure(s.net), "strong"),
  ].join("");
  const methods = (z.byMethod ?? []).map((m) => leader(m.label, figure(m.amount))).join("");
  const sections = (z.sections ?? []).filter((x) => x.rows.length)
    .map((x) => `<h2>${escapeDoc(x.title)}</h2>${x.rows.map((r) => leader(r.label, r.value)).join("")}`).join("");
  const countLine = [s.count != null ? `${s.count} sales` : "", s.average != null ? `average ${money(s.average)}` : ""].filter(Boolean).join(", ");
  const body = `
    <div class="doc-z-pair"><div><span>Expected</span><b>${escapeDoc(figure(z.expectedCash))}</b></div><div><span>Counted</span><b>${closed ? escapeDoc(figure(Number(z.countedCash))) : "—"}</b></div></div>
    <div class="doc-z-stamp"><span>${escapeDoc(verdict[0])}</span>${verdict[1] ? `<b>${escapeDoc(verdict[1])}</b>` : ""}</div>
    <h2>How the drawer got to ${escapeDoc(figure(z.expectedCash))}</h2>${flow}
    <h2>Sales</h2>
    <div class="doc-z-net"><span>Net sales</span><b>${escapeDoc(money(s.net))}</b>${countLine ? `<small>${escapeDoc(countLine)}</small>` : ""}</div>
    ${methods}${salesRows}${sections}
    <div class="doc-sign"><div><div class="doc-sign-space"></div><div class="doc-sign-line">Cashier</div></div><div><div class="doc-sign-space"></div><div class="doc-sign-line">Manager or owner</div></div></div>
    <div class="doc-z-closed">*** ${closed ? "DAY CLOSED" : "DAY STILL OPEN"} ***</div>`;
  return buildDocumentHtml({
    title: `Day report ${z.number}`,
    branding: z.branding,
    docType: "Day Report (Z)",
    docNumber: z.number,
    issuedDate: z.date,
    meta: [
      { label: "Shop", value: z.shop ?? "" },
      { label: "Open", value: [z.openedAt, closed ? z.closedAt : "still open"].filter(Boolean).join(" – ") },
      { label: "Opened by", value: z.openedBy ?? "" },
      { label: "Closed by", value: closed ? z.closedBy ?? "" : "" },
    ].filter((m) => !isBlank(m.value)),
    bodyHtml: body,
    assetBase: z.assetBase,
    paper: z.paper ?? "roll80",
  });
}

// ---- Code 128 barcode, no dependency ---------------------------------------

// Bar/space widths for Code 128 values 0..105 (6 elements, 11 modules each); stop is 2331112.
const C128 = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232".split(" ");

/** Code 128 (set B) as an inline <svg> string, or "" when the value has characters outside printable ASCII.
 * Scales to whatever width CSS gives it; black bars only, 10-module quiet zone each side. */
export function barcodeSvg(value: string, opts: { height?: number } = {}): string {
  const text = String(value ?? "").trim();
  if (!text || /[^\x20-\x7e]/.test(text)) return "";
  // ponytail: set B only (no set C digit-pair packing); long all-digit codes print ~2x wider than they need to.
  const codes = [104, ...[...text].map((ch) => ch.charCodeAt(0) - 32)];
  codes.push(codes.reduce((sum, c, i) => sum + c * (i || 1), 0) % 103);
  const widths = codes.map((c) => C128[c]).join("") + "2331112";
  let x = 10, bars = "";
  [...widths].forEach((w, i) => {
    const n = Number(w);
    if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${n}" height="1"/>`;
    x += n;
  });
  const h = opts.height ?? 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 10} 1" preserveAspectRatio="none" height="${h}" shape-rendering="crispEdges" role="img" aria-label="${escapeDoc(text)}"><g fill="#000">${bars}</g></svg>`;
}
