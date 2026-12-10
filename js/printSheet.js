// Print & iPhone / iOS WebView Fallback Module for HK CoP Steel 2011 Designer
// Detects blocked window.print() (e.g. iOS WKWebView / in-app browsers) and falls back to
// an in-app Print Preview modal with Native iOS Share & Standalone .html Calculation Sheet Download.

import { I18N } from './i18n.js';

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeFilenamePart(str, fallback = 'Member') {
  const cleaned = String(str || '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

export function buildCalcSheetFilename(section, state, dateStr) {
  const date = dateStr || new Date().toISOString().slice(0, 10);
  const ref = sanitizeFilenamePart(state?.projectRef, 'Member');
  const sec = sanitizeFilenamePart(`${section?.family || 'STEEL'}_${section?.name || 'SEC'}`, 'Section');
  return `CoP_Steel_2011_${ref}_${sec}_${date}.html`;
}

/**
 * Detects iPhone / iPad / iOS WebView / PWA environments where window.print() is often blocked or no-op.
 */
export function detectPrintEnvironment(nav = (typeof navigator !== 'undefined' ? navigator : {}), win = (typeof window !== 'undefined' ? window : {})) {
  const ua = String(nav?.userAgent || '');
  const platform = String(nav?.platform || '');
  const maxTouchPoints = Number(nav?.maxTouchPoints || 0);

  const isIOS = /iP(hone|ad|od)/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isStandalonePWA = Boolean(nav?.standalone === true) ||
    Boolean(typeof win?.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches);

  const inAppPattern = /FBAN|FBAV|Instagram|MicroMessenger|Line\/|WhatsApp|LinkedInApp|Twitter|TikTok|BytedanceWebview|GSA\/|WebView|; wv\)/i;
  const isInAppBrowser = inAppPattern.test(ua);
  const hasSafariToken = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  const isIOSWebView = isIOS && (isStandalonePWA || isInAppBrowser || !hasSafariToken);
  const isAndroidWebView = isAndroid && (isInAppBrowser || /; wv\)/i.test(ua));
  const hasPrintFn = typeof win?.print === 'function';

  return {
    isIOS,
    isAndroid,
    isMobile: isIOS || isAndroid,
    isStandalonePWA,
    isInAppBrowser,
    isIOSWebView,
    isAndroidWebView,
    hasPrintFn
  };
}

/**
 * Attempts native window.print() while monitoring print lifecycle signals.
 * If window.print() is unavailable, throws, or silently no-ops (common in iPhone/iOS WKWebView),
 * invokes onBlockedFallback() to display the in-app Print Preview modal.
 */
export function triggerPrintWithFallback({
  onBlockedFallback,
  win = window,
  nav = navigator,
  doc = document
}) {
  const env = detectPrintEnvironment(nav, win);

  if (!env.hasPrintFn) {
    onBlockedFallback('unavailable', env);
    return;
  }

  let printObserved = false;
  let cleanedUp = false;
  let timerId = null;

  const markObserved = () => {
    printObserved = true;
    cleanup();
  };

  let mql = null;
  const onMqlChange = (e) => {
    if (e && e.matches) markObserved();
  };
  const onVisChange = () => {
    if (doc && doc.hidden) markObserved();
  };

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (timerId !== null) {
      win.clearTimeout(timerId);
      timerId = null;
    }
    win.removeEventListener('beforeprint', markObserved);
    win.removeEventListener('afterprint', markObserved);
    win.removeEventListener('blur', markObserved);
    win.removeEventListener('pagehide', markObserved);
    if (doc) doc.removeEventListener('visibilitychange', onVisChange);
    if (mql) {
      if (typeof mql.removeEventListener === 'function') mql.removeEventListener('change', onMqlChange);
      else if (typeof mql.removeListener === 'function') mql.removeListener(onMqlChange);
    }
  };

  win.addEventListener('beforeprint', markObserved, { once: true });
  win.addEventListener('afterprint', markObserved, { once: true });
  win.addEventListener('blur', markObserved, { once: true });
  win.addEventListener('pagehide', markObserved, { once: true });
  if (doc) doc.addEventListener('visibilitychange', onVisChange);

  if (typeof win.matchMedia === 'function') {
    try {
      mql = win.matchMedia('print');
      if (typeof mql.addEventListener === 'function') mql.addEventListener('change', onMqlChange);
      else if (typeof mql.addListener === 'function') mql.addListener(onMqlChange);
    } catch (_) { /* ignore */ }
  }

  const t0 = typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

  try {
    win.print();
  } catch (_) {
    cleanup();
    onBlockedFallback('error', env);
    return;
  }

  const dt = (typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()) - t0;

  // Synchronous blocking print dialog (desktop Chrome/Safari/Firefox/Edge)
  if (dt >= 250) {
    markObserved();
    return;
  }

  // Known blocked iOS/Android WebView or iOS device where window.print() may be a silent no-op:
  // wait briefly for asynchronous AirPrint/beforeprint/blur; if nothing happens, open in-app Print Preview.
  const shouldFallbackIfSilent = env.isIOSWebView || env.isAndroidWebView || env.isIOS || !('onbeforeprint' in win);
  const waitMs = (env.isIOSWebView || env.isAndroidWebView) ? 260 : 600;

  if (shouldFallbackIfSilent) {
    timerId = win.setTimeout(() => {
      const triggered = printObserved;
      cleanup();
      if (!triggered) {
        onBlockedFallback('blocked', env);
      }
    }, waitMs);
  } else {
    // Non-iOS desktop: clean up listeners after short grace window
    timerId = win.setTimeout(cleanup, 1500);
  }
}

/**
 * Renders a compact summary table of the design inputs so the standalone calc sheet & preview are self-contained.
 */
export function buildInputsSummaryHtml(section, state, lang = 'en') {
  const dict = I18N[lang] || I18N.en;
  const axialLabel = state.axialType === 'compression' ? 'Fc' : 'Ft';
  const isHollow = ['SHS', 'RHS', 'CHS'].includes(section.family);
  const formingTxt = isHollow ? ` (${state.forming})` : '';
  const items = [
    ['Section', `${section.family} ${section.name}${formingTxt}`],
    ['Steel Grade', `${state.grade}`],
    [`Axial ${axialLabel}`, `${state.F_kN} kN`],
    ['Mx / My', `${state.Mx_kNm} / ${state.My_kNm} kNm`],
    ['Vy / Vx', `${state.Vy_kN} / ${state.Vx_kN} kN`],
    ['Torsion T', `${state.T_kNm || 0} kNm`],
    ['Length L', `${state.L_m} m`],
    ['kx / ky / kLT', `${state.kx} / ${state.ky} / ${state.kLT}`],
    ['mLT / mx / my', `${state.mLT} / ${state.mx} / ${state.my}`],
    ['SLS Load / Limit', `${state.slsLoad} / L÷${state.slsLimitDiv}`]
  ];
  return `
    <div class="calc-inputs-summary">
      <div class="calc-inputs-title">${escHtml(dict.printInputsSummary)}</div>
      <div class="calc-inputs-grid">
        ${items.map(([k, v]) => `
          <div class="calc-input-item">
            <span class="ci-k">${escHtml(k)}</span>
            <span class="ci-v">${escHtml(v)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/**
 * Builds the inner calculation sheet HTML used inside both the In-App Print Preview Modal
 * and the downloaded/shared standalone .html file.
 */
export function buildPreviewSheetBodyHtml({
  section,
  state,
  headerHtml,
  statusHtml,
  svgTitle,
  svgClassTag,
  svgHtml,
  propStandardTag,
  propsHtml,
  checksHtml,
  lang = 'en'
}) {
  const dict = I18N[lang] || I18N.en;
  return `
    <div class="sheet-header">${headerHtml}</div>
    ${buildInputsSummaryHtml(section, state, lang)}
    <div class="sheet-status">${statusHtml}</div>
    <div class="overview-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${escHtml(svgTitle)}</h2>
          <span class="clause-tag">${escHtml(svgClassTag)}</span>
        </div>
        <div>${svgHtml}</div>
      </div>
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${escHtml(dict.propSummary)}</h2>
          <span class="clause-tag">${escHtml(propStandardTag)}</span>
        </div>
        <div class="props-grid">${propsHtml}</div>
      </div>
    </div>
    <div class="checks-grid">${checksHtml}</div>
  `;
}

const STANDALONE_SHEET_CSS = `
:root {
  --bg-page: #f4f6f9;
  --bg-surface: #ffffff;
  --bg-subtle: #f8fafc;
  --border: #e2e8f0;
  --border-strong: #cbd5e1;
  --ink-primary: #0f172a;
  --ink-secondary: #475569;
  --ink-muted: #64748b;
  --brand: #1d4ed8;
  --brand-soft: #eff6ff;
  --brand-border: #bfdbfe;
  --pass: #15803d;
  --pass-bg: #f0fdf4;
  --pass-border: #86efac;
  --warn: #b45309;
  --warn-bg: #fffbeb;
  --warn-border: #fcd34d;
  --fail: #b91c1c;
  --fail-bg: #fef2f2;
  --fail-border: #fca5a5;
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 16px;
  background: var(--bg-page);
  color: var(--ink-primary);
  font-family: var(--font-sans);
  font-size: 13px;
  line-height: 1.45;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.sheet-toolbar {
  max-width: 1020px;
  margin: 0 auto 14px;
  padding: 10px 14px;
  background: #0f172a;
  color: #f8fafc;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.sheet-toolbar-tip { font-size: 12px; color: #cbd5e1; }
.sheet-toolbar-btn {
  border: 1px solid #3b82f6;
  background: #2563eb;
  color: #ffffff;
  font-weight: 700;
  font-size: 12.5px;
  padding: 7px 14px;
  border-radius: 7px;
  cursor: pointer;
}
.sheet-paper {
  max-width: 1020px;
  margin: 0 auto;
  background: #ffffff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 20px 24px;
}
.sheet-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  border-bottom: 2px solid #0f172a;
  padding-bottom: 8px;
  margin-bottom: 12px;
}
.calc-inputs-summary {
  background: var(--bg-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
}
.calc-inputs-title {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--ink-secondary);
  margin-bottom: 6px;
}
.calc-inputs-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px 10px;
}
.calc-input-item { display: flex; flex-direction: column; }
.ci-k { font-size: 10px; color: var(--ink-muted); font-weight: 600; }
.ci-v { font-family: var(--font-mono); font-size: 11.5px; font-weight: 700; color: var(--ink-primary); }
.status-banner {
  border-radius: 10px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  margin-bottom: 14px;
  border: 1px solid var(--pass-border);
  background: linear-gradient(135deg, #f0fdf4 0%, #ffffff 65%);
}
.status-banner.fail {
  border-color: var(--fail-border);
  background: linear-gradient(135deg, #fef2f2 0%, #ffffff 65%);
}
.status-left { display: flex; align-items: center; gap: 12px; }
.status-pill {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 800;
  padding: 5px 10px;
  border-radius: 6px;
  background: var(--pass);
  color: #fff;
}
.status-banner.fail .status-pill { background: var(--fail); }
.status-section-title { font-size: 16px; font-weight: 800; }
.status-meta-sub { font-size: 11.5px; color: var(--ink-secondary); }
.kpi-strip { display: flex; gap: 14px; flex-wrap: wrap; }
.kpi-item { text-align: right; }
.kpi-label { font-size: 10px; text-transform: uppercase; color: var(--ink-muted); font-weight: 700; }
.kpi-val { font-family: var(--font-mono); font-size: 14px; font-weight: 800; }
.kpi-val.pass { color: var(--pass); }
.kpi-val.warn { color: var(--warn); }
.kpi-val.fail { color: var(--fail); }
.overview-grid {
  display: grid;
  grid-template-columns: 290px 1fr;
  gap: 14px;
  margin-bottom: 14px;
}
.card, .check-card {
  background: #ffffff;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px 14px;
}
.check-card { display: flex; flex-direction: column; gap: 8px; }
.check-card.fail-card { border-color: var(--fail-border); }
.card-header, .check-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.check-top { margin-bottom: 0; }
.card-title, .check-title-wrap h3 { margin: 0; font-size: 13px; font-weight: 700; }
.check-clause { font-family: var(--font-mono); font-size: 10.5px; color: var(--ink-muted); }
.clause-tag {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-soft);
  border: 1px solid var(--brand-border);
  padding: 2px 6px;
  border-radius: 4px;
  white-space: nowrap;
}
.section-svg { width: 100%; height: auto; display: block; }
.props-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.prop-box { background: var(--bg-subtle); border: 1px solid var(--border); border-radius: 6px; padding: 6px 8px; }
.prop-name { font-size: 10px; color: var(--ink-muted); font-weight: 600; }
.prop-val { font-family: var(--font-mono); font-size: 12px; font-weight: 700; }
.prop-unit { font-size: 9.5px; font-weight: 500; color: var(--ink-muted); }
.checks-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.badge { font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
.badge-pass { background: var(--pass-bg); color: var(--pass); border: 1px solid var(--pass-border); }
.badge-fail { background: var(--fail-bg); color: var(--fail); border: 1px solid var(--fail-border); }
.badge-warn { background: var(--warn-bg); color: var(--warn); border: 1px solid var(--warn-border); }
.badge-info { background: var(--brand-soft); color: var(--brand); border: 1px solid var(--brand-border); }
.ur-row { display: flex; align-items: center; gap: 8px; }
.ur-track { flex: 1; height: 7px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
.ur-fill { height: 100%; border-radius: 999px; }
.ur-fill.pass { background: var(--pass); }
.ur-fill.warn { background: var(--warn); }
.ur-fill.fail { background: var(--fail); }
.ur-num { font-family: var(--font-mono); font-size: 12px; font-weight: 800; min-width: 48px; text-align: right; }
.calc-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.calc-table td { padding: 3.5px 0; border-bottom: 1px dashed #e2e8f0; vertical-align: top; }
.calc-table tr:last-child td { border-bottom: none; }
.calc-table td:first-child { color: var(--ink-secondary); }
.calc-table td:last-child { text-align: right; font-family: var(--font-mono); font-weight: 600; color: var(--ink-primary); }
.calc-note {
  font-size: 11px;
  color: var(--ink-secondary);
  background: var(--bg-subtle);
  border-left: 3px solid var(--brand);
  padding: 5px 8px;
  border-radius: 0 4px 4px 0;
}
.calc-note.warn { border-left-color: var(--warn); background: var(--warn-bg); color: #92400e; }

/* Responsive mobile view BEFORE @media print so print rules always take precedence */
@media (max-width: 760px) {
  body { padding: 8px; }
  .sheet-paper { padding: 14px; }
  .sheet-header { flex-direction: column; align-items: flex-start; }
  .calc-inputs-grid { grid-template-columns: repeat(2, 1fr); }
  .overview-grid, .checks-grid { grid-template-columns: 1fr; }
  .props-grid { grid-template-columns: repeat(2, 1fr); }
}

/* @media print MUST stay after responsive media queries */
@media print {
  @page { size: A4 portrait; margin: 10mm; }
  body { background: #ffffff; padding: 0; font-size: 10.5px; }
  .no-print { display: none !important; }
  .sheet-paper { max-width: 100%; border: none; border-radius: 0; padding: 0; }
  .sheet-header { flex-direction: row; align-items: flex-end; }
  .calc-inputs-grid { grid-template-columns: repeat(5, 1fr); }
  .overview-grid { grid-template-columns: 250px 1fr; gap: 10px; }
  .props-grid { grid-template-columns: repeat(4, 1fr); gap: 5px; }
  .checks-grid { grid-template-columns: 1fr 1fr; gap: 9px; }
  .card, .check-card, .status-banner, .calc-inputs-summary { break-inside: avoid; page-break-inside: avoid; }
}
`;

/**
 * Generates a self-contained, zero-dependency standalone HTML calculation sheet.
 */
export function buildStandaloneCalcSheetHtml(opts) {
  const { section, state, lang = 'en' } = opts;
  const dict = I18N[lang] || I18N.en;
  const docTitle = `CoP Steel 2011 — ${state?.projectRef || 'Member'} — ${section?.family || ''} ${section?.name || ''}`.trim();
  const bodyHtml = buildPreviewSheetBodyHtml(opts);

  return `<!DOCTYPE html>
<html lang="${lang === 'zh' ? 'zh-Hant' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(docTitle)}</title>
  <style>${STANDALONE_SHEET_CSS}</style>
</head>
<body>
  <div class="sheet-toolbar no-print">
    <div class="sheet-toolbar-tip">${escHtml(dict.printPreviewTip)}</div>
    <button type="button" class="sheet-toolbar-btn" onclick="window.print()">${escHtml(dict.btnPrint)}</button>
  </div>
  <main class="sheet-paper">
    ${bodyHtml}
  </main>
</body>
</html>`;
}

/**
 * Downloads the standalone .html calculation sheet using Blob URL (with data-URI fallback).
 */
export function downloadCalcSheetHtml(html, filename) {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Keep Blob URL alive long enough for iOS Safari / WebView download handoff
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Shares the standalone .html calculation sheet via Native iOS/Web Share API (files),
 * falling back cleanly to standalone .html download if file sharing is unsupported.
 */
export async function shareCalcSheetHtml({ html, filename, title, text }) {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      if (typeof File === 'function') {
        const file = new File([html], filename, { type: 'text/html' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title, text });
          return { status: 'shared' };
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { status: 'cancelled' };
      }
      // Fall through to standalone .html download if WebView rejects file share
    }
  }
  downloadCalcSheetHtml(html, filename);
  return { status: 'fallback_download' };
}
