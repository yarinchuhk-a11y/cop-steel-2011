// Automated Verification Suite for HK CoP Steel 2011 Designer
import {
  SECTION_FAMILIES,
  getSectionsByFamily,
  getAllSections,
  buildWeldedIHSection,
  buildWeldedBoxSection
} from './js/sections.js';
import { checkMemberCoP2011, calcCompressiveStrength, calcBendingStrengthLTB, getDesignStrength } from './js/copSteel.js';
import { renderSectionSVG } from './js/sectionSvg.js';
import { renderCompressionCurvesSVG, renderLTBCurveSVG } from './js/chartsSvg.js';
import { I18N } from './js/i18n.js';
import { buildCalcSheetXlsx } from './js/exportExcel.js';
import { buildCalcSheetPdf } from './js/exportPdf.js';
import {
  detectPrintEnvironment,
  triggerPrintWithFallback,
  buildCalcSheetFilename,
  buildStandaloneCalcSheetHtml
} from './js/printSheet.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    print('FAIL:', msg);
  }
}

function approx(actual, expected, tolPct, label) {
  const errPct = Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-9) * 100;
  if (errPct <= tolPct) {
    passed++;
  } else {
    failed++;
    print(`FAIL: ${label} — actual=${actual}, expected=${expected}, err=${errPct.toFixed(2)}% > ${tolPct}%`);
  }
}

// 1. Catalogue completeness across all 9 families
const allHF = getAllSections('HF');
const allCF = getAllSections('CF');
print(`Total Standard Sections: ${allHF.length} across ${SECTION_FAMILIES.length} families`);
assert(allHF.length >= 200, 'Should have >= 200 standard sections');
for (const fam of SECTION_FAMILIES) {
  const list = getSectionsByFamily(fam, 'HF');
  assert(list.length >= 10, `Family ${fam} should have >= 10 sizes (got ${list.length})`);
}

// 2. Benchmark Section Properties against SCI Blue Book (BS 4-1 / EN 10210)
const ub305 = getSectionsByFamily('UKB').find(s => s.name === '305x165x40');
approx(ub305.mass, 40.3, 1.5, 'UKB 305x165x40 mass');
approx(ub305.A, 51.3, 1.5, 'UKB 305x165x40 Area');
approx(ub305.Ix, 8503, 1.5, 'UKB 305x165x40 Ix');
approx(ub305.Iy, 764, 1.5, 'UKB 305x165x40 Iy');
approx(ub305.Sx, 623, 1.5, 'UKB 305x165x40 Sx');
approx(ub305.Zx, 560, 1.5, 'UKB 305x165x40 Zx');
approx(ub305.rx, 12.9, 1.5, 'UKB 305x165x40 rx');
approx(ub305.ry, 3.86, 1.5, 'UKB 305x165x40 ry');
approx(ub305.u, 0.889, 2.0, 'UKB 305x165x40 u');

const uc254 = getSectionsByFamily('UKC').find(s => s.name === '254x254x89');
approx(uc254.mass, 88.9, 1.5, 'UKC 254x254x89 mass');
approx(uc254.A, 113, 1.5, 'UKC 254x254x89 Area');
approx(uc254.Ix, 14270, 1.5, 'UKC 254x254x89 Ix');
approx(uc254.Iy, 4857, 1.5, 'UKC 254x254x89 Iy');
approx(uc254.Sx, 1224, 1.5, 'UKC 254x254x89 Sx');

const shs150 = getSectionsByFamily('SHS', 'HF').find(s => s.name === '150x150x8.0');
approx(shs150.mass, 35.4, 1.0, 'SHS 150x150x8.0 HF mass');
approx(shs150.A, 45.1, 1.0, 'SHS 150x150x8.0 HF Area');
approx(shs150.Ix, 1491, 1.0, 'SHS 150x150x8.0 HF Ix');
approx(shs150.Sx, 236, 1.0, 'SHS 150x150x8.0 HF Sx');

const chs273 = getSectionsByFamily('CHS', 'HF').find(s => s.name === '273.0x10.0');
approx(chs273.mass, 64.9, 1.0, 'CHS 273.0x10.0 mass');
approx(chs273.A, 82.6, 1.0, 'CHS 273.0x10.0 Area');
approx(chs273.Ix, 7154, 1.0, 'CHS 273.0x10.0 Ix');
approx(chs273.Sx, 692, 1.0, 'CHS 273.0x10.0 Sx');

// 3. Benchmark HK CoP Steel 2011 Table 3.2 Design Strength py
assert(getDesignStrength('S275', 16) === 275, 'S275 t<=16 -> 275');
assert(getDesignStrength('S275', 25) === 265, 'S275 t<=40 -> 265');
assert(getDesignStrength('S355', 16) === 355, 'S355 t<=16 -> 355');
assert(getDesignStrength('S355', 25) === 345, 'S355 t<=40 -> 345');
assert(getDesignStrength('S460', 40) === 440, 'S460 t<=40 -> 440');

// 4. Benchmark HK CoP Steel 2011 Table 8.8 / BS 5950 Table 24 Compressive Strength pc (py=275, lambda=100, E=205GPa)
// Exact Table 8.8 values: Curve a=157, Curve b=141, Curve c=125, Curve d=111 MPa
approx(calcCompressiveStrength(100, 275, 'a').pc, 157, 0.6, 'Table 8.8 py=275 λ=100 Curve a');
approx(calcCompressiveStrength(100, 275, 'b').pc, 141, 0.6, 'Table 8.8 py=275 λ=100 Curve b');
approx(calcCompressiveStrength(100, 275, 'c').pc, 125, 0.6, 'Table 8.8 py=275 λ=100 Curve c');
approx(calcCompressiveStrength(100, 275, 'd').pc, 111, 0.6, 'Table 8.8 py=275 λ=100 Curve d');

// 5. Benchmark HK CoP Steel 2011 Table 8.3a LTB Bending Strength pb (py=275, lambda_LT=100 -> ~126 MPa)
approx(calcBendingStrengthLTB(100, 275).pb, 126, 2.0, 'Table 8.3a py=275 λ_LT=100 pb');
approx(calcBendingStrengthLTB(30, 275).pb, 275, 0.5, 'Table 8.3a py=275 λ_LT=30 plateau pb=py');

// 6. Run full member check + SVG generation across EVERY section in database (HF & CF)
let svgErrors = 0;
for (const sec of [...allHF, ...allCF]) {
  const res = checkMemberCoP2011(sec, {
    grade: 'S355',
    forming: sec.forming || 'HF',
    axialType: 'compression',
    F_kN: 150,
    Mx_kNm: 40,
    My_kNm: 10,
    Vy_kN: 45,
    Vx_kN: 10,
    L_m: 4.5,
    kx: 1.0, ky: 1.0, kLT: 0.7,
    mLT: 0.925, mx: 1.0, my: 1.0,
    slsType: 'simple_udl', slsLoad: 8, slsLimitDiv: 360
  });
  if (!Number.isFinite(res.summary.maxUR) || Number.isNaN(res.summary.maxUR)) {
    failed++;
    print(`NaN UR for ${sec.family} ${sec.name}`);
  }
  const svg = renderSectionSVG(sec, res);
  if (!svg.includes('<svg') || svg.includes('NaN')) {
    svgErrors++;
    print(`Bad SVG for ${sec.family} ${sec.name}`);
  }
}
assert(svgErrors === 0, `Zero SVG NaN/render errors across ${allHF.length + allCF.length} sections`);

// 7. Test Buckling Curve SVGs
const sampleRes = checkMemberCoP2011(uc254, {
  grade: 'S355', forming: 'HF', axialType: 'compression',
  F_kN: 1450, Mx_kNm: 110, My_kNm: 45, Vy_kN: 55, Vx_kN: 20,
  L_m: 4.5, kx: 0.85, ky: 0.85, kLT: 0.85, mLT: 0.85, mx: 0.85, my: 0.85
});
const compSvg = renderCompressionCurvesSVG(sampleRes);
const ltbSvg = renderLTBCurveSVG(sampleRes);
assert(compSvg.includes('<svg') && !compSvg.includes('NaN'), 'Compression curve SVG valid');
assert(ltbSvg.includes('<svg') && !ltbSvg.includes('NaN'), 'LTB curve SVG valid');

// 8. Welded Built-up I/H (WIH) & Welded Box (WBOX) Verification Tests
const wih900 = buildWeldedIHSection('900x350x14x30', 900, 350, 14, 30, 10);
// Hand calc: A = 2*350*30 + 840*14 = 21000 + 11760 = 32760 mm2 = 327.6 cm2
approx(wih900.A, 327.6, 0.2, 'WIH 900x350x14x30 Area');
approx(wih900.mass, 257.2, 0.5, 'WIH 900x350x14x30 Mass');
// Hand calc: Ix = 2*(350*30^3/12 + 350*30*435^2) + 14*840^3/12 = 466,772 cm4
approx(wih900.Ix, 466772, 0.5, 'WIH 900x350x14x30 Ix');

const wbox500 = buildWeldedBoxSection('500x500x25x25', 500, 500, 25, 25, 10);
// Hand calc: A = 500^2 - 450^2 = 47500 mm2 = 475.0 cm2
approx(wbox500.A, 475.0, 0.2, 'WBOX 500x500x25x25 Area');
// Hand calc: Ix = (500^4 - 450^4)/12 = 179,114.6 cm4
approx(wbox500.Ix, 179114.6, 0.5, 'WBOX 500x500x25x25 Ix');
// Bredt-Batho J = 2*(475^2)*(475^2) / (475/25 + 475/25) = 267,659.7 cm4
approx(wbox500.J, 267659.7, 0.5, 'WBOX 500x500x25x25 Torsion J');

// Verify Table 8.3b Welded pb < Table 8.3a Rolled pb in intermediate slenderness range (lambda_LT = 65, py=345)
const pbRolled65 = calcBendingStrengthLTB(65, 345, false).pb;
const pbWelded65 = calcBendingStrengthLTB(65, 345, true).pb;
assert(pbWelded65 < pbRolled65, `Welded Table 8.3b pb (${pbWelded65.toFixed(1)}) < Rolled Table 8.3a pb (${pbRolled65.toFixed(1)}) at λ_LT=65`);

// Verify WIH Plate Girder Preset & Welded Rules (62*eps shear buckling, Table 8.3b LTB, py-20 compression)
const wihRes = checkMemberCoP2011(wih900, {
  grade: 'S355', forming: 'HF', axialType: 'compression',
  F_kN: 0, Mx_kNm: 2450, My_kNm: 0, Vy_kN: 880, Vx_kN: 0,
  L_m: 14.0, kx: 1.0, ky: 1.0, kLT: 0.25, mLT: 0.925, mx: 1.0, my: 1.0,
  slsType: 'simple_udl', slsLoad: 32, slsLimitDiv: 360
});
assert(wihRes.shear.shearBucklingCoeff === 62, 'WIH uses 62*eps shear buckling threshold');
assert(wihRes.ltb.tableRef === 'Table 8.3b (Welded)', 'WIH uses Table 8.3b Welded LTB');
assert(wihRes.axial.weldedReduction === 20 && wihRes.axial.pyComp === 325, 'WIH reduces py by 20 MPa for compression buckling');
assert(wihRes.summary.pass, `WIH Plate Girder preset passes (UR=${wihRes.summary.maxUR})`);

// Verify WBOX Mega Column Preset (LTB exempt square box, Curve b/b, py-20)
const wboxRes = checkMemberCoP2011(wbox500, {
  grade: 'S355', forming: 'HF', axialType: 'compression',
  F_kN: 8200, Mx_kNm: 420, My_kNm: 260, Vy_kN: 180, Vx_kN: 95,
  L_m: 5.5, kx: 0.85, ky: 0.85, kLT: 0.85, mLT: 1.0, mx: 0.85, my: 0.85
});
assert(wboxRes.ltb.exempt === true, 'Square WBOX is LTB exempt');
assert(wboxRes.axial.curves.x === 'b' && wboxRes.axial.curves.y === 'b', 'WBOX T<=40 uses Curve b/b');
assert(wboxRes.axial.pyComp === 325, 'WBOX reduces py by 20 MPa for compression buckling');
assert(wboxRes.summary.pass, `WBOX Mega Column preset passes (UR=${wboxRes.summary.maxUR})`);

// 9. Check Bilingual i18n parity
const enKeys = Object.keys(I18N.en);
const zhKeys = Object.keys(I18N.zh);
assert(enKeys.length === zhKeys.length, `i18n EN (${enKeys.length}) and ZH (${zhKeys.length}) key parity`);
assert(enKeys.every(k => Object.prototype.hasOwnProperty.call(I18N.zh, k)), 'Every EN i18n key exists in ZH');
assert(zhKeys.every(k => Object.prototype.hasOwnProperty.call(I18N.en, k)), 'Every ZH i18n key exists in EN');

// 10. Verify Native Excel (.xlsx) Calculation Sheet Generation (EN, ZH, Welded, LTB-Exempt, Tension)
function decodeAscii(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

const excelCases = [
  {
    label: 'Rolled UKB (EN)',
    sec: ub305,
    state: {
      lang: 'en', projectRef: 'B1 — Floor Beam', grade: 'S355', forming: 'HF',
      axialType: 'compression', F_kN: 0, Mx_kNm: 180, My_kNm: 0, Vy_kN: 110, Vx_kN: 0,
      L_m: 6.0, kx: 1.0, ky: 1.0, kLT: 0.5, mLT: 0.925, mx: 1.0, my: 1.0,
      slsType: 'simple_udl', slsLoad: 15, slsLimitDiv: 360
    }
  },
  {
    label: 'Welded WIH (ZH)',
    sec: wih900,
    state: {
      lang: 'zh', projectRef: 'PG1 — 轉移桁架焊接梁', grade: 'S355', forming: 'HF',
      axialType: 'compression', F_kN: 0, Mx_kNm: 2450, My_kNm: 0, Vy_kN: 880, Vx_kN: 0,
      L_m: 14.0, kx: 1.0, ky: 1.0, kLT: 0.25, mLT: 0.925, mx: 1.0, my: 1.0,
      slsType: 'simple_udl', slsLoad: 32, slsLimitDiv: 360
    }
  },
  {
    label: 'Welded WBOX LTB-Exempt (EN)',
    sec: wbox500,
    state: {
      lang: 'en', projectRef: 'BC1 — Mega Box Col', grade: 'S355', forming: 'HF',
      axialType: 'compression', F_kN: 8200, Mx_kNm: 420, My_kNm: 260, Vy_kN: 180, Vx_kN: 95,
      L_m: 5.5, kx: 0.85, ky: 0.85, kLT: 0.85, mLT: 1.0, mx: 0.85, my: 0.85,
      slsType: 'simple_udl', slsLoad: 0, slsLimitDiv: 360
    }
  },
  {
    label: 'Tension Angle (EN)',
    sec: getSectionsByFamily('EA').find(s => s.name === '100x100x10'),
    state: {
      lang: 'en', projectRef: 'T1 — Tension Tie', grade: 'S275', forming: 'HF',
      axialType: 'tension', F_kN: 320, Mx_kNm: 5, My_kNm: 2, Vy_kN: 10, Vx_kN: 0,
      L_m: 3.5, kx: 1.0, ky: 1.0, kLT: 1.0, mLT: 1.0, mx: 1.0, my: 1.0,
      slsType: 'simple_udl', slsLoad: 0, slsLimitDiv: 200
    }
  }
];

for (const tc of excelCases) {
  const r = checkMemberCoP2011(tc.sec, tc.state);
  const { bytes, filename, sheetNames } = buildCalcSheetXlsx(tc.sec, r, tc.state);
  const isZip = bytes.length > 4000 && bytes[0] === 0x50 && bytes[1] === 0x4B && bytes[2] === 0x03 && bytes[3] === 0x04;
  const raw = decodeAscii(bytes);
  const formulaTags = (raw.match(/<f>/g) || []).length;
  assert(isZip, `XLSX valid ZIP header & size for ${tc.label} (${bytes.length} bytes)`);
  assert(filename.endsWith('.xlsx') && !/[\\/:*?"<>|]/.test(filename), `XLSX safe filename for ${tc.label}: ${filename}`);
  assert(sheetNames.length === 2 && raw.includes('xl/worksheets/sheet1.xml') && raw.includes('xl/styles.xml'), `XLSX OOXML structure complete for ${tc.label}`);
  assert(formulaTags >= 140, `XLSX full-formula coverage for ${tc.label} (${formulaTags} live formulas)`);
  assert(!raw.includes('NaN') && !raw.includes('undefined'), `XLSX contains zero NaN/undefined for ${tc.label}`);
}

// 11. Verify Torsion & Shear-Torsion Checks (Closed vs Open Sections)
// Hand calc WBOX 500x500x25x25 (S355 -> py=345, pv=207 MPa):
// Ak = (500-25)*(500-25) = 225,625 mm2; Wt = 2*225625*25 = 11,281,250 mm3 = 11,281.25 cm3
// Tc = 207 * 11.28125 = 2,335.2 kNm
const wboxTorRes = checkMemberCoP2011(wbox500, {
  grade: 'S355', forming: 'HF', axialType: 'compression',
  F_kN: 0, Mx_kNm: 0, My_kNm: 0, Vy_kN: 500, Vx_kN: 0, T_kNm: 1000,
  L_m: 6.0, kx: 1.0, ky: 1.0, kLT: 1.0, mLT: 1.0, mx: 1.0, my: 1.0
});
assert(wboxTorRes.torsion.active === true && wboxTorRes.torsion.isClosed === true, 'WBOX torsion active & closed');
approx(wboxTorRes.torsion.Ak_mm2, 225625, 0.2, 'WBOX 500x500x25x25 enclosed area Ak');
approx(wboxTorRes.torsion.Tc_kNm, 2335.2, 0.5, 'WBOX 500x500x25x25 pure torsion capacity Tc');
approx(wboxTorRes.torsion.urPure, 1000 / 2335.2, 1.0, 'WBOX pure torsion UR');
approx(wboxTorRes.torsion.urVT, wboxTorRes.shear.urVy + wboxTorRes.torsion.urPure, 1.0, 'WBOX closed linear shear+torsion interaction');

// Hand calc Open UKB 305x165x40 (S355, T=10.2 <= 16 -> py=355, pv=213 MPa):
// J = 14.7 cm4 -> Wt = J_mm4 / tMax; Tc = 0.6*py*Wt / 1e6
const ubTorRes = checkMemberCoP2011(ub305, {
  grade: 'S355', forming: 'HF', axialType: 'compression',
  F_kN: 0, Mx_kNm: 50, My_kNm: 0, Vy_kN: 80, Vx_kN: 0, T_kNm: 2.0,
  L_m: 6.0, kx: 1.0, ky: 1.0, kLT: 0.5, mLT: 0.925, mx: 1.0, my: 1.0
});
assert(ubTorRes.torsion.active === true && ubTorRes.torsion.isClosed === false && ubTorRes.torsion.hasWarping === true, 'UKB torsion active, open, hasWarping');
const expectedUbTc = (0.6 * 355 * (ub305.J * 1e4 / ub305.tMax)) / 1e6;
approx(ubTorRes.torsion.Tc_kNm, expectedUbTc, 1.0, 'UKB 305x165x40 St. Venant Tc');
assert(ubTorRes.torsion.aChar_mm > 500 && ubTorRes.torsion.L_over_a > 0, 'UKB warping characteristic length a & L/a computed');
assert(ubTorRes.summary.governingCheck.includes('Torsion'), `Torsion governs when T=2 kNm on open UKB (got ${ubTorRes.summary.governingCheck})`);

// Zero torsion -> N/A, does not affect governing check
assert(wihRes.torsion.active === false && wihRes.torsion.ur === 0, 'Zero torsion is inactive (UR=0)');

// 12. Verify iPhone / iOS WebView Print Fallback & Standalone HTML Calc Sheet
const envIosWv = detectPrintEnvironment({
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.48',
  platform: 'iPhone',
  maxTouchPoints: 5
}, { print: () => {} });
assert(envIosWv.isIOS && envIosWv.isIOSWebView && envIosWv.isInAppBrowser, 'Detects iPhone WeChat WKWebView');

const envIosRawWv = detectPrintEnvironment({
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  platform: 'iPhone',
  maxTouchPoints: 5
}, { print: () => {} });
assert(envIosRawWv.isIOS && envIosRawWv.isIOSWebView, 'Detects bare iOS WKWebView without Safari token');

const envIosSafari = detectPrintEnvironment({
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  platform: 'iPhone',
  maxTouchPoints: 5
}, { print: () => {} });
assert(envIosSafari.isIOS && !envIosSafari.isIOSWebView, 'Distinguishes iPhone Safari from iOS WebView');

// Test silent no-op window.print() fallback on iPhone WKWebView
let fallbackReason = null;
let scheduledCb = null;
const mockWinBlocked = {
  print: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  setTimeout: (fn) => { scheduledCb = fn; return 1; },
  clearTimeout: () => {}
};
triggerPrintWithFallback({
  onBlockedFallback: (reason) => { fallbackReason = reason; },
  win: mockWinBlocked,
  nav: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', platform: 'iPhone', maxTouchPoints: 5 },
  doc: { addEventListener: () => {}, removeEventListener: () => {}, hidden: false }
});
assert(typeof scheduledCb === 'function', 'Schedules fallback check on silent iOS WebView print');
if (scheduledCb) scheduledCb();
assert(fallbackReason === 'blocked', `Triggers blocked fallback on silent iOS WebView print (got ${fallbackReason})`);

// Test normal browser firing beforeprint does NOT trigger fallback
let normalFallback = false;
const listeners = {};
const mockWinOk = {
  print: () => { if (listeners.beforeprint) listeners.beforeprint(); },
  addEventListener: (ev, fn) => { listeners[ev] = fn; },
  removeEventListener: (ev) => { delete listeners[ev]; },
  setTimeout: (fn) => { fn(); return 1; },
  clearTimeout: () => {}
};
triggerPrintWithFallback({
  onBlockedFallback: () => { normalFallback = true; },
  win: mockWinOk,
  nav: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Version/17.4 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5 },
  doc: { addEventListener: () => {}, removeEventListener: () => {}, hidden: false }
});
assert(normalFallback === false, 'Does not trigger fallback when beforeprint fires normally');

// Test standalone HTML calc sheet generation (EN & ZH)
const htmlName = buildCalcSheetFilename(ub305, { projectRef: 'B1 / Floor Beam' }, '2026-12-11');
assert(htmlName === 'CoP_Steel_2011_B1_Floor_Beam_UKB_305x165x40_2026-12-11.html', `Safe standalone .html filename (${htmlName})`);

const standaloneZh = buildStandaloneCalcSheetHtml({
  section: ub305,
  state: excelCases[0].state,
  lang: 'zh',
  headerHtml: '<strong>HEADER</strong>',
  statusHtml: '<div class="status-banner">PASS</div>',
  svgTitle: 'UKB 305x165x40',
  svgClassTag: 'Class 1',
  svgHtml: '<svg></svg>',
  propStandardTag: 'BS EN 10365',
  propsHtml: '<div class="prop-box"></div>',
  checksHtml: '<div class="check-card"></div>'
});
assert(standaloneZh.startsWith('<!DOCTYPE html>') && standaloneZh.includes('lang="zh-Hant"'), 'Standalone HTML has valid ZH doctype/lang');
assert(standaloneZh.includes(I18N.zh.printInputsSummary) && standaloneZh.includes(I18N.zh.btnPrint), 'Standalone HTML uses ZH i18n strings');
assert(standaloneZh.indexOf('@media print {') > standaloneZh.indexOf('@media (max-width: 760px)'), 'Standalone HTML places @media print after responsive @media');
assert(!standaloneZh.includes('NaN') && !standaloneZh.includes('undefined'), 'Standalone HTML contains zero NaN/undefined');

// 13. Verify Native Vector PDF 1.4 Generation across All Key Section Types
for (const tc of excelCases) {
  const r = checkMemberCoP2011(tc.sec, tc.state);
  const { bytes, filename, pageCount } = buildCalcSheetPdf(tc.sec, r, tc.state);
  const rawPdf = decodeAscii(bytes);
  assert(bytes instanceof Uint8Array && bytes.length > 5000, `PDF generated with non-trivial size for ${tc.label} (${bytes.length} bytes)`);
  assert(rawPdf.startsWith('%PDF-1.4\n'), `PDF 1.4 header valid for ${tc.label}`);
  assert(rawPdf.includes('xref\n') && rawPdf.includes('trailer\n') && rawPdf.trimEnd().endsWith('%%EOF'), `PDF xref/trailer/EOF valid for ${tc.label}`);
  assert(filename.endsWith('.pdf') && !/[\\/:*?"<>|]/.test(filename), `PDF safe filename for ${tc.label}: ${filename}`);
  assert(pageCount >= 1 && pageCount <= 4, `PDF clean pagination (${pageCount} pages) for ${tc.label}`);
  if (tc.state.lang === 'zh') {
    assert(rawPdf.includes('/BaseFont /MHei-Medium') && rawPdf.includes('/Encoding /UniCNS-UTF16-H') && rawPdf.includes('/FC '), `ZH PDF uses native CJK CIDFont /FC for ${tc.label}`);
    assert(/<[0-9A-F]{16,}> Tj/.test(rawPdf), `ZH PDF contains UTF-16BE Traditional Chinese text for ${tc.label}`);
  } else {
    assert(rawPdf.includes('STRUCTURAL STEEL MEMBER DESIGN CALCULATION SHEET'), `PDF formal header present for ${tc.label}`);
  }
  assert(!rawPdf.includes('NaN') && !rawPdf.includes('undefined'), `PDF contains zero NaN/undefined for ${tc.label}`);
}

// 14. Audit Regression: Reject L <= 0 or NaN (no silent 100 mm clamp returning PASS!)
for (const badL of [0, -2, NaN]) {
  const badRes = checkMemberCoP2011(ub305, { ...excelCases[0].state, L_m: badL });
  assert(badRes.invalid === true && badRes.summary.pass === false, `Rejects invalid member length L=${badL} without silent clamping`);
}

print(`\n=== VERIFICATION COMPLETE: ${passed} passed, ${failed} failed ===`);
print(`Sample WIH 900x350x14x30 (S355): Class=${wihRes.classification.sectionClass}, Mcx=${wihRes.moment.Mcx_kNm}kNm, Mb=${wihRes.ltb.Mb_kNm}kNm, MaxUR=${wihRes.summary.maxUR} (${wihRes.summary.pass ? 'PASS' : 'FAIL'})`);
print(`Sample WBOX 500x500x25x25 (S355): Class=${wboxRes.classification.sectionClass}, Pc=${wboxRes.axial.Pc_kN}kN, Mcx=${wboxRes.moment.Mcx_kNm}kNm, MaxUR=${wboxRes.summary.maxUR} (${wboxRes.summary.pass ? 'PASS' : 'FAIL'})`);
if (failed > 0) throw new Error(`${failed} verification test(s) failed`);
