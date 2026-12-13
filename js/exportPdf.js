// Zero-Dependency Native Vector PDF 1.4 Calculation Sheet Generator
// HKBD Code of Practice for the Structural Use of Steel 2011
// Works offline & on iPhone / iOS Safari / iOS WKWebView / Android / Desktop with zero external libraries.

const PAGE_W = 595.28; // A4 portrait width (pt)
const PAGE_H = 841.89; // A4 portrait height (pt)
const MARGIN_X = 34;
const MARGIN_TOP = 32;
const MARGIN_BOT = 34;
const CONTENT_W = PAGE_W - 2 * MARGIN_X;

// Transliterate Unicode engineering/Greek symbols to WinAnsi-safe single-byte text (0x20..0xFF)
const SYMBOL_MAP = {
  '\u2264': '<=',   // ≤
  '\u2265': '>=',   // ≥
  '\u2260': '!=',   // ≠
  '\u2248': '~=',   // ≈
  '\u2192': '->',   // →
  '\u2014': ' - ',  // —
  '\u2013': '-',    // –
  '\u2212': '-',    // −
  '\u2018': "'",    // ‘
  '\u2019': "'",    // ’
  '\u201C': '"',    // “
  '\u201D': '"',    // ”
  '\u2022': '-',    // •
  '\u221A': 'sqrt', // √
  '\u03BB': 'lam',  // λ
  '\u03C6': 'phi',  // φ
  '\u03D5': 'phi',  // ϕ
  '\u03B5': 'eps',  // ε
  '\u03B7': 'eta',  // η
  '\u03B4': 'delta',// δ
  '\u03B1': 'alpha',// α
  '\u03B2': 'beta', // β
  '\u03C1': 'rho',  // ρ
  '\u03C4': 'tau',  // τ
  '\u03C3': 'sigma',// σ
  '\u03B8': 'theta',// θ
  '\u03C0': 'pi',   // π
  '\u2070': '^0',
  '\u2074': '^4',   // ⁴
  '\u2076': '^6',   // ⁶
  '\u2080': '0',    // ₀
  '\u2081': '1',    // ₁
  '\u2082': '2',    // ₂
  '\u2083': '3',    // ₃
  '\u00A0': ' '
};

function toWinAnsi(str) {
  let out = '';
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (SYMBOL_MAP[ch] !== undefined) {
      out += SYMBOL_MAP[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    // WinAnsi printable range: 0x20..0x7E and 0xA0..0xFF (includes ° ± ² ³ · × ÷)
    if ((code >= 0x20 && code <= 0x7E) || (code >= 0xA0 && code <= 0xFF)) {
      out += ch;
    } else if (code === 0x09 || code === 0x0A || code === 0x0D) {
      out += ' ';
    }
    // Non-WinAnsi glyphs (e.g. CJK in custom project ref) are omitted gracefully to keep PDF 100% valid
  }
  return out.replace(/\s+/g, ' ').trim();
}

function pdfEsc(str) {
  const clean = toWinAnsi(str);
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '\\') out += '\\\\';
    else if (ch === '(') out += '\\(';
    else if (ch === ')') out += '\\)';
    else out += ch;
  }
  return out;
}

// Accurate approximate text width (pt) for Helvetica (/F1, /F2) and Courier (/F3, /F4)
function measureText(str, fontSize, fontKey = 'F1') {
  const s = toWinAnsi(str);
  if (fontKey === 'F3' || fontKey === 'F4') {
    return s.length * fontSize * 0.60;
  }
  const boldMul = fontKey === 'F2' ? 1.04 : 1.0;
  let units = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ('ilI1.,:;|!tfjr '.includes(c)) units += 0.29;
    else if ('()[]/-'.includes(c)) units += 0.34;
    else if ('mwMW@#%'.includes(c)) units += 0.82;
    else if (c >= 'A' && c <= 'Z') units += 0.68;
    else if (c >= '0' && c <= '9') units += 0.56;
    else units += 0.53;
  }
  return units * fontSize * boldMul;
}

function wrapText(str, maxW, fontSize, fontKey = 'F1') {
  const s = toWinAnsi(str);
  if (!s) return [''];
  if (measureText(s, fontSize, fontKey) <= maxW) return [s];
  const words = s.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (measureText(test, fontSize, fontKey) <= maxW) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function rgb(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function n2(v) {
  return Number.isFinite(v) ? v.toFixed(2) : '0.00';
}

function sanitizePart(str, fallback = 'Member') {
  const cleaned = String(str || '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

export function buildPdfFilename(section, state, dateStr) {
  const date = dateStr || new Date().toISOString().slice(0, 10);
  const ref = sanitizePart(state?.projectRef, 'Member');
  const sec = sanitizePart(`${section?.family || 'STEEL'}_${section?.name || 'SEC'}`, 'Section');
  return `CoP_Steel_2011_${ref}_${sec}_${date}.pdf`;
}

// ==================== LOW-LEVEL PAGE CANVAS (TOP-DOWN Y COORDINATES) ====================
class PdfPageCanvas {
  constructor() {
    this.ops = [];
  }
  py(yTop) {
    return PAGE_H - yTop;
  }
  rect(x, yTop, w, h, { fill = null, stroke = null, lw = 0.6 } = {}) {
    const yb = this.py(yTop + h);
    const parts = ['q'];
    if (fill) parts.push(`${rgb(fill)} rg`);
    if (stroke) parts.push(`${rgb(stroke)} RG ${n2(lw)} w`);
    parts.push(`${n2(x)} ${n2(yb)} ${n2(w)} ${n2(h)} re`);
    if (fill && stroke) parts.push('B');
    else if (fill) parts.push('f');
    else if (stroke) parts.push('S');
    parts.push('Q');
    this.ops.push(parts.join(' '));
  }
  line(x1, y1, x2, y2, { stroke = '#CBD5E1', lw = 0.6, dash = null } = {}) {
    const parts = ['q', `${rgb(stroke)} RG`, `${n2(lw)} w`];
    if (dash) parts.push(`[${dash}] 0 d`);
    parts.push(`${n2(x1)} ${n2(this.py(y1))} m ${n2(x2)} ${n2(this.py(y2))} l S Q`);
    this.ops.push(parts.join(' '));
  }
  polygon(pts, { fill = null, stroke = null, lw = 0.8 } = {}) {
    if (!pts || pts.length < 3) return;
    const parts = ['q'];
    if (fill) parts.push(`${rgb(fill)} rg`);
    if (stroke) parts.push(`${rgb(stroke)} RG ${n2(lw)} w`);
    parts.push(`${n2(pts[0][0])} ${n2(this.py(pts[0][1]))} m`);
    for (let i = 1; i < pts.length; i++) {
      parts.push(`${n2(pts[i][0])} ${n2(this.py(pts[i][1]))} l`);
    }
    parts.push('h');
    if (fill && stroke) parts.push('B');
    else if (fill) parts.push('f');
    else if (stroke) parts.push('S');
    parts.push('Q');
    this.ops.push(parts.join(' '));
  }
  circle(cx, cy, r, { fill = null, stroke = null, lw = 0.8 } = {}) {
    // 4-segment cubic Bezier approximation (k = 0.55228475)
    const k = 0.55228475 * r;
    const y = this.py(cy);
    const parts = ['q'];
    if (fill) parts.push(`${rgb(fill)} rg`);
    if (stroke) parts.push(`${rgb(stroke)} RG ${n2(lw)} w`);
    parts.push(`${n2(cx + r)} ${n2(y)} m`);
    parts.push(`${n2(cx + r)} ${n2(y + k)} ${n2(cx + k)} ${n2(y + r)} ${n2(cx)} ${n2(y + r)} c`);
    parts.push(`${n2(cx - k)} ${n2(y + r)} ${n2(cx - r)} ${n2(y + k)} ${n2(cx - r)} ${n2(y)} c`);
    parts.push(`${n2(cx - r)} ${n2(y - k)} ${n2(cx - k)} ${n2(y - r)} ${n2(cx)} ${n2(y - r)} c`);
    parts.push(`${n2(cx + k)} ${n2(y - r)} ${n2(cx + r)} ${n2(y - k)} ${n2(cx + r)} ${n2(y)} c h`);
    if (fill && stroke) parts.push('B');
    else if (fill) parts.push('f');
    else if (stroke) parts.push('S');
    parts.push('Q');
    this.ops.push(parts.join(' '));
  }
  text(str, x, yBaselineTop, { size = 8.5, font = 'F1', color = '#0F172A', align = 'left' } = {}) {
    const clean = toWinAnsi(str);
    if (!clean) return;
    let tx = x;
    if (align === 'right') tx = x - measureText(clean, size, font);
    else if (align === 'center') tx = x - measureText(clean, size, font) / 2;
    this.ops.push(`q ${rgb(color)} rg BT /${font} ${n2(size)} Tf 1 0 0 1 ${n2(tx)} ${n2(this.py(yBaselineTop))} Tm (${pdfEsc(clean)}) Tj ET Q`);
  }
  getStream() {
    return this.ops.join('\n') + '\n';
  }
}

// ==================== VECTOR CROSS-SECTION RENDERER (ALL 11 FAMILIES) ====================
function drawVectorSection(page, section, x0, y0, boxW, boxH) {
  const cx = x0 + boxW / 2;
  const cy = y0 + boxH / 2 + 2;
  const availW = boxW - 52;
  const availH = boxH - 42;
  const D = Math.max(10, Number(section.D) || 200);
  const B = Math.max(10, Number(section.B) || D);
  const t = Math.max(2, Number(section.t) || 8);
  const T = Math.max(2, Number(section.T) || t);

  const scale = Math.min(availW / B, availH / D);
  const dPx = D * scale;
  const bPx = B * scale;
  const tPx = Math.max(2.2, t * scale);
  const TPx = Math.max(2.5, T * scale);

  // Dashed centroidal axes x-x & y-y
  page.line(x0 + 14, cy, x0 + boxW - 14, cy, { stroke: '#94A3B8', lw: 0.5, dash: '3 2' });
  page.line(cx, y0 + 12, cx, y0 + boxH - 12, { stroke: '#94A3B8', lw: 0.5, dash: '3 2' });
  page.text('x', x0 + boxW - 11, cy + 2.5, { size: 7, font: 'F2', color: '#64748B' });
  page.text('y', cx + 3, y0 + 16, { size: 7, font: 'F2', color: '#64748B' });

  const fam = section.family;
  const fillCol = '#CBD5E1';
  const strokeCol = '#0F2942';

  if (fam === 'CHS') {
    const rOut = dPx / 2;
    const rIn = Math.max(1, rOut - tPx);
    page.circle(cx, cy, rOut, { fill: fillCol, stroke: strokeCol, lw: 1.0 });
    page.circle(cx, cy, rIn, { fill: '#FFFFFF', stroke: strokeCol, lw: 0.8 });
  } else if (fam === 'SHS' || fam === 'RHS' || fam === 'WBOX') {
    page.rect(cx - bPx / 2, cy - dPx / 2, bPx, dPx, { fill: fillCol, stroke: strokeCol, lw: 1.0 });
    const inW = Math.max(2, bPx - 2 * tPx);
    const inH = Math.max(2, dPx - 2 * TPx);
    page.rect(cx - inW / 2, cy - inH / 2, inW, inH, { fill: '#FFFFFF', stroke: strokeCol, lw: 0.8 });
  } else if (fam === 'PFC') {
    const xL = cx - bPx / 2, xR = cx + bPx / 2;
    const yT = cy - dPx / 2, yB = cy + dPx / 2;
    page.polygon([
      [xL, yT], [xR, yT], [xR, yT + TPx], [xL + tPx, yT + TPx],
      [xL + tPx, yB - TPx], [xR, yB - TPx], [xR, yB], [xL, yB]
    ], { fill: fillCol, stroke: strokeCol, lw: 0.9 });
  } else if (fam === 'EA' || fam === 'UA') {
    const xL = cx - bPx / 2, xR = cx + bPx / 2;
    const yT = cy - dPx / 2, yB = cy + dPx / 2;
    page.polygon([
      [xL, yT], [xL + tPx, yT], [xL + tPx, yB - TPx],
      [xR, yB - TPx], [xR, yB], [xL, yB]
    ], { fill: fillCol, stroke: strokeCol, lw: 0.9 });
  } else {
    // I / H sections (UKB, UKC, UKBP, WIH)
    const xL = cx - bPx / 2, xR = cx + bPx / 2;
    const yT = cy - dPx / 2, yB = cy + dPx / 2;
    const wL = cx - tPx / 2, wR = cx + tPx / 2;
    page.polygon([
      [xL, yT], [xR, yT], [xR, yT + TPx], [wR, yT + TPx],
      [wR, yB - TPx], [xR, yB - TPx], [xR, yB], [xL, yB],
      [xL, yB - TPx], [wL, yB - TPx], [wL, yT + TPx], [xL, yT + TPx]
    ], { fill: fillCol, stroke: strokeCol, lw: 0.9 });
  }

  // Dimension callouts: Depth D (left) & Width B (bottom)
  const dimX = Math.max(x0 + 36, cx - bPx / 2 - 10);
  page.line(dimX, cy - dPx / 2, dimX, cy + dPx / 2, { stroke: '#1D4ED8', lw: 0.6 });
  page.line(dimX - 3, cy - dPx / 2, dimX + 3, cy - dPx / 2, { stroke: '#1D4ED8', lw: 0.6 });
  page.line(dimX - 3, cy + dPx / 2, dimX + 3, cy + dPx / 2, { stroke: '#1D4ED8', lw: 0.6 });
  page.text(`D=${D}`, dimX - 4, cy - 5, { size: 6.8, font: 'F2', color: '#1D4ED8', align: 'right' });

  const dimY = Math.min(y0 + boxH - 9, cy + dPx / 2 + 10);
  page.line(cx - bPx / 2, dimY, cx + bPx / 2, dimY, { stroke: '#1D4ED8', lw: 0.6 });
  page.line(cx - bPx / 2, dimY - 2.5, cx - bPx / 2, dimY + 2.5, { stroke: '#1D4ED8', lw: 0.6 });
  page.line(cx + bPx / 2, dimY - 2.5, cx + bPx / 2, dimY + 2.5, { stroke: '#1D4ED8', lw: 0.6 });
  page.text(fam === 'CHS' ? `D=${D}, t=${t} mm` : `B=${B} | tw=${t}, Tf=${T} mm`, cx, Math.min(y0 + boxH - 2, dimY + 8), {
    size: 6.8, font: 'F2', color: '#1D4ED8', align: 'center'
  });
}

// ==================== ASSEMBLE MULTI-PAGE PDF 1.4 BYTES ====================
function encodeLatin1(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xFF;
  }
  return bytes;
}

function assemblePdfBytes(pages) {
  const objects = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3..6: Base-14 Fonts
  const pageObjIds = [];
  const nextBaseId = 7;
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(nextBaseId + i * 2 + 1);
  }

  objects.push({ id: 1, body: `<< /Type /Catalog /Pages 2 0 R >>` });
  objects.push({ id: 2, body: `<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>` });
  objects.push({ id: 3, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>` });
  objects.push({ id: 4, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>` });
  objects.push({ id: 5, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>` });
  objects.push({ id: 6, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>` });

  pages.forEach((p, idx) => {
    const streamStr = p.getStream();
    const contentId = nextBaseId + idx * 2;
    const pageId = contentId + 1;
    objects.push({
      id: contentId,
      body: `<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream`
    });
    objects.push({
      id: pageId,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${contentId} 0 R >>`
    });
  });

  // Build exact byte-offset PDF
  const chunks = [];
  let offset = 0;
  const pushStr = (s) => {
    const b = encodeLatin1(s);
    chunks.push(b);
    offset += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets = new Array(objects.length + 1).fill(0);
  for (const obj of objects) {
    offsets[obj.id] = offset;
    pushStr(`${obj.id} 0 obj\n${obj.body}\nendobj\n`);
  }

  const xrefOffset = offset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id <= objects.length; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const total = chunks.reduce((acc, b) => acc + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const b of chunks) {
    out.set(b, pos);
    pos += b.length;
  }
  return out;
}

// ==================== CALCULATION SHEET DATA & CARD LAYOUT BUILDER ====================
function getStdTag(family, forming) {
  if (family === 'WIH' || family === 'WBOX') return 'Welded Built-Up (Cl. 8.3.5.2 / 8.7.6)';
  if (['UKB', 'UKC', 'UKBP', 'PFC'].includes(family)) return 'BS EN 10365 / BS 4-1';
  if (['SHS', 'RHS', 'CHS'].includes(family)) return forming === 'CF' ? 'BS EN 10219 (CF)' : 'BS EN 10210 (HF)';
  return 'BS EN 10056-1';
}

function buildCheckCardSpecs(section, res, state) {
  const m = res.material;
  const c = res.classification;
  const sh = res.shear;
  const mo = res.moment;
  const ltb = res.ltb;
  const ax = res.axial;
  const cb = res.combined;
  const tor = res.torsion;
  const sls = res.sls;
  const cls = c.sectionClass;
  const isComp = ax.type === 'compression';

  const cards = [];

  // 1. Material
  const matRows = [
    ['Controlling Thickness t_max', `${m.tMax} mm`],
    ['Design Strength py', `${m.py} N/mm²`],
    ['Modulus of Elasticity E (Cl. 3.1.6)', `${m.E.toLocaleString()} N/mm²`],
    ['Material Parameter eps = sqrt(275/py)', `${m.eps}`]
  ];
  if (cls === 4) matRows.push(['Class 4 Reduced Strength pyr (Cl. 7.6.2)', `${m.pyEff} N/mm²`]);
  cards.push({
    title: '1. Material & Design Strength',
    clause: `Section 3.1 - ${m.tableRef}`,
    badge: m.grade,
    badgeType: 'info',
    ur: null,
    rows: matRows,
    note: null
  });

  // 2. Classification
  const clsRows = [
    ['Stress Ratios r1 (web) / r2 (section)', `${c.r1} / ${c.r2}`],
    ...c.elements.map(el => [
      `${el.label}${el.numVal != null && el.denVal != null ? ` (${el.numVal.toFixed(1)}/${el.denVal.toFixed(1)})` : ''}`,
      `${el.ratio} <= [${el.lim1}/${el.lim2}/${el.lim3}] -> Cl.${el.cls}`
    ])
  ];
  cards.push({
    title: '2. Section Classification',
    clause: `Section 7 - ${c.tableRef}`,
    badge: `Class ${cls}`,
    badgeType: cls <= 3 ? 'pass' : 'warn',
    ur: null,
    rows: clsRows,
    note: cls === 4
      ? `Class 4 Slender: over-slender ratio=${c.maxOverSlender}, factor=${c.slenderFactor} -> pyr=${c.pyr} MPa (Cl. 7.6.2).`
      : `Overall Classification: Class ${cls} (Limits shown as [Cl.1 / Cl.2 / Cl.3]).`
  });

  // 3. Shear
  cards.push({
    title: '3. Shear Capacity & Web Buckling',
    clause: `Cl. 8.2.1 & Cl. ${m.isWelded ? '8.4.4.2 (Welded)' : '8.4.6'}`,
    badge: sh.pass ? 'PASS' : 'FAIL',
    badgeType: sh.pass ? 'pass' : 'fail',
    ur: sh.ur,
    rows: [
      ['Shear Area Av,y / Av,x', `${sh.Avy_mm2} / ${sh.Avx_mm2} mm²`],
      ['Plastic Shear Pv,y0 = 0.6*py*Av,y', `${sh.Pvy0_kN} kN (qw = ${sh.qwFactor})`],
      [`Web Buckling d/t vs ${sh.shearBucklingCoeff}*eps`, `${sh.dtWeb} vs ${sh.shearBucklingLimit} (${sh.needsShearBuckling ? 'Reduced' : 'OK'})`],
      ['Major Shear Vy / Pv,y', `${state.Vy_kN} / ${sh.Pvy_kN} kN (UR = ${sh.urVy.toFixed(3)})`],
      ['Minor Shear Vx / Pv,x', `${state.Vx_kN} / ${sh.Pvx_kN} kN (UR = ${sh.urVx.toFixed(3)})`],
      ['High Shear Threshold 0.6*Pv,y', `${(0.6 * sh.Pvy_kN).toFixed(1)} kN (${sh.highShearY ? 'HIGH SHEAR' : 'Low Shear'})`]
    ],
    note: sh.highShearY ? 'High Shear (Vy > 0.6*Pv,y): Moment capacity Mc,x reduced per Cl. 8.2.2.2.' : sh.avNote
  });

  // 4. Moment
  const moRows = cls <= 2
    ? [
      ['High Shear Factor rho1,y / Web Sv', `${mo.rho1y} / ${mo.Sv_cm3} cm³`],
      ['Effective Modulus Sx,eff / Sy,eff', `${mo.Sx_eff_cm3} / ${mo.Sy_eff_cm3} cm³`],
      ['Major Cap min(py*Sx,eff, 1.2*py*Zx)', `min(${mo.Mcx_plastic_kNm}, ${mo.Mcx_elasticCap_kNm}) = ${mo.Mcx_kNm} kNm`],
      ['Minor Cap min(py*Sy,eff, 1.2*py*Zy)', `min(${mo.Mcy_plastic_kNm}, ${mo.Mcy_elasticCap_kNm}) = ${mo.Mcy_kNm} kNm`]
    ]
    : [
      [`Elastic Design Basis (${cls === 3 ? 'py*Z' : 'pyr*Z'})`, `Mc,x = ${mo.Mcx_kNm} / Mc,y = ${mo.Mcy_kNm} kNm`]
    ];
  moRows.push(
    ['Major Axis Mx / Mc,x', `${state.Mx_kNm} / ${mo.Mcx_kNm} kNm (UR = ${mo.urMx.toFixed(3)})`],
    ['Minor Axis My / Mc,y', `${state.My_kNm} / ${mo.Mcy_kNm} kNm (UR = ${mo.urMy.toFixed(3)})`]
  );
  cards.push({
    title: '4. Moment Capacity (Cross-Section)',
    clause: `Clause 8.2.2 (Class ${cls})`,
    badge: mo.pass ? 'PASS' : 'FAIL',
    badgeType: mo.pass ? 'pass' : 'fail',
    ur: mo.ur,
    rows: moRows,
    note: mo.note
  });

  // 5. LTB
  const tblRef = ltb.tableRef || 'Table 8.3a (Rolled)';
  cards.push({
    title: '5. Lateral-Torsional Buckling (LTB)',
    clause: `Cl. 8.3.5, ${tblRef} & Tbl 8.4`,
    badge: ltb.exempt ? 'EXEMPT' : (ltb.pass ? 'PASS' : 'FAIL'),
    badgeType: ltb.exempt ? 'info' : (ltb.pass ? 'pass' : 'fail'),
    ur: ltb.exempt ? null : ltb.ur,
    rows: ltb.exempt
      ? [
        ['Effective Length L_E / Minor r_LT', `${(ltb.LE_mm / 1000).toFixed(2)} m / ${ltb.rLT_mm} mm (lam=${ltb.lambda})`],
        ['Buckling Moment Mb (= Mc,x)', `${ltb.Mb_kNm} kNm`]
      ]
      : [
        ['Effective Length L_E / r_LT -> lam', `${ltb.LE_mm.toFixed(0)} / ${ltb.rLT_mm} mm -> lam=${ltb.lambda}`],
        ['Section Factors u, x / v, beta_w', `u=${ltb.u}, x=${ltb.x} / v=${ltb.v}, bw=${ltb.betaW}`],
        ['Equiv. Slenderness lam_LT', `${ltb.lambdaLT} (lam_L0 = ${ltb.lambdaL0})`],
        ['Perry eta_LT / pE / phi_LT', `eta=${ltb.etaLT} / pE=${ltb.pE} / phi=${ltb.phiLT} MPa`],
        [`Bending Strength pb (${tblRef})`, `${ltb.pb} N/mm²`],
        ['Buckling Moment Mb', `min(${mo.Mcx_kNm}, ${ltb.Mb_raw_kNm}) = ${ltb.Mb_kNm} kNm`],
        [`Check m_LT*Mx / Mb (m_LT=${ltb.mLT})`, `${(ltb.mLT * state.Mx_kNm).toFixed(1)} / ${ltb.Mb_kNm} kNm (UR=${ltb.ur.toFixed(3)})`]
      ],
    note: ltb.exempt ? ltb.reason : null
  });

  // 6. Axial
  cards.push({
    title: '6. Axial Capacity & Buckling',
    clause: isComp ? 'Cl. 8.7, Tbls 8.7 & 8.8 (App. 8.4)' : 'Clause 8.6 (Tension Member)',
    badge: ax.pass ? 'PASS' : 'FAIL',
    badgeType: ax.pass ? 'pass' : 'fail',
    ur: ax.ur,
    rows: isComp
      ? [
        ['Buckling Curves (Tbl 8.7) x / y', `Curve ${ax.curves.x} (a=${ax.alphaX}) / Curve ${ax.curves.y} (a=${ax.alphaY})`],
        ['Design py,c / Limiting lam_0', `${ax.pyComp} MPa${ax.weldedReduction > 0 ? ` (py-${ax.weldedReduction})` : ''} / lam0=${ax.lambda0}`],
        ['Effective Lengths L_Ex / L_Ey', `${ax.LEx_mm.toFixed(0)} / ${ax.LEy_mm.toFixed(0)} mm`],
        [`Slenderness lam_x / ${ax.isAngleMinorV ? 'lam_v' : 'lam_y'}`, `${ax.lambdaX} / ${ax.lambdaY}`],
        ['Major pc,x (eta / pE / phi)', `${ax.etaX} / ${ax.pEx} / ${ax.phiX} -> ${ax.pcx} MPa`],
        ['Minor pc,y (eta / pE / phi)', `${ax.etaY} / ${ax.pEy} / ${ax.phiY} -> ${ax.pcy} MPa`],
        ['Axis Capacities Pc,x / Pc,y', `${ax.Pcx_kN} / ${ax.Pcy_kN} kN`],
        ['Applied Fc / Governing Pc', `${state.F_kN} / ${ax.Pc_kN} kN (UR = ${ax.ur.toFixed(3)})`]
      ]
      : [
        ['Gross Area Ag', `${section.A} cm² (${(section.A * 100).toFixed(0)} mm²)`],
        ['Tension Capacity Pt = Ag*py', `${ax.Pt_kN} kN`],
        ['Applied Tension Ft / Pt', `${state.F_kN} / ${ax.Pt_kN} kN (UR = ${ax.ur.toFixed(3)})`]
      ],
    note: isComp
      ? (ax.slendernessWarn ? `Warning: Slenderness lam = ${ax.maxSlenderness} > 180.` : ax.curves.note)
      : null
  });

  // 7. Combined
  const cbRows = [
    ['Squash Load Ag*py,eff', `${cb.AgPy_kN} kN`],
    ['Cross-Section (F/Ag*py+Mx/Mcx+My/Mcy)', `${cb.termF_AgPy.toFixed(3)}+${cb.termMx_Mcx.toFixed(3)}+${cb.termMy_Mcy.toFixed(3)} = ${cb.urCrossSection.toFixed(3)}`]
  ];
  if (isComp) {
    cbRows.push(
      ['Major Buckling (Fc/Pcx+mxMx/Mcx+myMy/Mcy)', `${cb.termFc_Pcx.toFixed(3)}+${cb.termMxFac_Mcx.toFixed(3)}+${cb.termMyFac_Mcy.toFixed(3)} = ${cb.urBuckMajor.toFixed(3)}`],
      ['Minor Buckling (Fc/Pcy+mxMx/Mcx+myMy/Mcy)', `${cb.termFc_Pcy.toFixed(3)}+${cb.termMxFac_Mcx.toFixed(3)}+${cb.termMyFac_Mcy.toFixed(3)} = ${cb.urBuckMinor.toFixed(3)}`],
      ['LTB Interaction (Fc/Pcy+mLT*Mx/Mb+myMy/Mcy)', `${cb.termFc_Pcy.toFixed(3)}+${cb.termMltMx_Mb.toFixed(3)}+${cb.termMyFac_Mcy.toFixed(3)} = ${cb.urBuckLTB.toFixed(3)}`]
    );
  } else {
    cbRows.push(['Tension + Bending (Ft/Pt+Mx/Mcx+My/Mcy)', `${cb.urBuckMajor.toFixed(3)}`]);
  }
  cards.push({
    title: '7. Combined Axial & Biaxial Bending',
    clause: isComp ? 'Cl. 8.9.1 & 8.9.2 (Simplified)' : 'Cl. 8.8 (Tension + Bending)',
    badge: cb.pass ? 'PASS' : 'FAIL',
    badgeType: cb.pass ? 'pass' : 'fail',
    ur: cb.ur,
    rows: cbRows,
    note: null
  });

  // 8. Torsion
  const torRows = tor.active
    ? [
      ['Shear Modulus G / pv = 0.6*py', `${tor.G_MPa.toLocaleString()} / ${tor.pv_MPa} N/mm²`],
      tor.isClosed
        ? ['Enclosed Area Ak / Modulus Wt', `${tor.Ak_mm2.toLocaleString()} mm² / ${tor.Wt_cm3} cm³`]
        : ['Torsion Constant J / Wt = J/t_max', `${section.J} cm^4 / ${tor.Wt_cm3} cm³`],
      ['Torsional Shear Stress tau_t / pv', `${tor.tauT_MPa} / ${tor.pv_MPa} N/mm²`],
      ['Pure Torsion T / Tc', `${state.T_kNm || 0} / ${tor.Tc_kNm} kNm (UR = ${tor.urPure.toFixed(3)})`],
      tor.isClosed
        ? ['Shear + Torsion (Web / Flange)', `${tor.urVT_web.toFixed(3)} / ${tor.urVT_flange.toFixed(3)} (UR = ${tor.urVT.toFixed(3)})`]
        : ['Web / Flange Shear+Torsion UR', `${tor.urVT_web.toFixed(3)} / ${tor.urVT_flange.toFixed(3)} (UR = ${tor.urVT.toFixed(3)})`],
      ['Elastic Twist Angle theta = T*L/(G*J)', `${tor.twistDeg}° (over L = ${state.L_m} m)`]
    ]
    : [
      [`Torsional Modulus Wt (${tor.isClosed ? 'Closed' : 'Open'})`, `${tor.Wt_cm3} cm³`],
      ['Pure Torsional Capacity Tc = 0.6*py*Wt', `${tor.Tc_kNm} kNm`]
    ];
  if (tor.active && tor.hasWarping) {
    torRows.push(['Warping Iw / Char. Length a / L/a', `${tor.Iw_dm6} dm^6 / ${tor.aChar_mm} mm / ${tor.L_over_a}`]);
  }
  cards.push({
    title: '8. Torsion & Shear-Torsion Interaction',
    clause: `Cl. 8.2.4 / SCI P385 (${tor.isClosed ? 'Closed' : 'Open'})`,
    badge: tor.active ? (tor.pass ? 'PASS' : 'FAIL') : 'N/A',
    badgeType: tor.active ? (tor.pass ? 'pass' : 'fail') : 'info',
    ur: tor.active ? tor.ur : null,
    rows: torRows,
    note: tor.active
      ? `${tor.wtFormulaNote}${!tor.isClosed ? ' - Check warping normal stress if ends restrained.' : ''}`
      : 'Torsion Moment T = 0 kNm (inactive).'
  });

  // 9. SLS Deflection
  cards.push({
    title: '9. Serviceability Deflection (SLS)',
    clause: `Section 5.2 - Table 5.1 (L/${sls.limitDiv})`,
    badge: sls.active ? (sls.pass ? 'PASS' : 'FAIL') : 'N/A',
    badgeType: sls.active ? (sls.pass ? 'pass' : 'fail') : 'info',
    ur: sls.active ? sls.ur : null,
    rows: sls.active
      ? [
        [`Formula (E=205 GPa, Ix=${section.Ix} cm^4)`, `${sls.formula}`],
        ['Calculated Deflection delta', `${sls.delta_mm} mm (L / ${sls.spanRatio})`],
        [`Allowable Limit delta_lim = L/${sls.limitDiv}`, `${sls.deltaLim_mm} mm`]
      ]
      : [['Status', 'SLS Imposed Load = 0 (not evaluated)']],
    note: null
  });

  return cards;
}

// Estimate exact height (pt) of a check card of width cardW
function measureCheckCardHeight(card, cardW) {
  let h = 24; // header + top padding
  if (card.ur !== null) h += 13; // UR bar
  h += card.rows.length * 12.2 + 4;
  if (card.note) {
    const lines = wrapText(card.note, cardW - 20, 6.8, 'F1');
    h += lines.length * 8.6 + 8;
  }
  return h + 7;
}

function drawCheckCard(page, card, x, y, w, h) {
  const borderCol = card.badgeType === 'fail' ? '#FCA5A5' : '#CBD5E1';
  page.rect(x, y, w, h, { fill: '#FFFFFF', stroke: borderCol, lw: 0.7 });

  // Card header bar
  page.rect(x, y, w, 20, { fill: '#F8FAFC', stroke: borderCol, lw: 0.5 });
  page.text(card.title, x + 7, y + 9.2, { size: 7.8, font: 'F2', color: '#0F172A' });
  page.text(card.clause, x + 7, y + 17.2, { size: 6.3, font: 'F3', color: '#64748B' });

  // Badge pill
  const bStyles = {
    pass: { bg: '#DCFCE7', fg: '#15803D', bd: '#86EFAC' },
    fail: { bg: '#FEE2E2', fg: '#B91C1C', bd: '#FCA5A5' },
    warn: { bg: '#FEF3C7', fg: '#B45309', bd: '#FCD34D' },
    info: { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' }
  }[card.badgeType] || { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' };
  const bW = Math.max(34, measureText(card.badge, 6.8, 'F2') + 10);
  page.rect(x + w - bW - 6, y + 4, bW, 12, { fill: bStyles.bg, stroke: bStyles.bd, lw: 0.5 });
  page.text(card.badge, x + w - bW / 2 - 6, y + 12.2, { size: 6.8, font: 'F2', color: bStyles.fg, align: 'center' });

  let cy = y + 25;

  // Utilization bar
  if (card.ur !== null) {
    const barW = w - 50;
    const pct = Math.min(1, Math.max(0, card.ur));
    const fillCol = card.ur > 1.0 ? '#DC2626' : (card.ur > 0.85 ? '#D97706' : '#059669');
    page.rect(x + 7, cy, barW, 5.5, { fill: '#E2E8F0' });
    if (pct > 0) page.rect(x + 7, cy, Math.max(2, barW * pct), 5.5, { fill: fillCol });
    page.text(card.ur.toFixed(3), x + w - 7, cy + 5.2, { size: 7.4, font: 'F4', color: fillCol, align: 'right' });
    cy += 12;
  }

  // Calculation table rows
  for (let i = 0; i < card.rows.length; i++) {
    const [lbl, val] = card.rows[i];
    if (i > 0) page.line(x + 7, cy - 3.2, x + w - 7, cy - 3.2, { stroke: '#E2E8F0', lw: 0.35, dash: '2 2' });
    const valW = measureText(val, 6.8, 'F4');
    const maxLblW = Math.max(60, w - 18 - valW);
    let trimmedLbl = toWinAnsi(lbl);
    while (trimmedLbl.length > 10 && measureText(trimmedLbl, 6.8, 'F1') > maxLblW) {
      trimmedLbl = trimmedLbl.slice(0, -4) + '...';
    }
    page.text(trimmedLbl, x + 7, cy + 5.5, { size: 6.8, font: 'F1', color: '#334155' });
    page.text(val, x + w - 7, cy + 5.5, { size: 6.8, font: 'F4', color: '#0F172A', align: 'right' });
    cy += 12.2;
  }

  // Optional engineering note
  if (card.note) {
    const lines = wrapText(card.note, w - 20, 6.5, 'F1');
    const nH = lines.length * 8.4 + 5;
    const isWarn = card.badgeType === 'warn' || card.badgeType === 'fail';
    page.rect(x + 7, cy, w - 14, nH, { fill: isWarn ? '#FFFBEB' : '#F8FAFC' });
    page.rect(x + 7, cy, 2.2, nH, { fill: isWarn ? '#D97706' : '#1D4ED8' });
    lines.forEach((ln, idx) => {
      page.text(ln, x + 12, cy + 7.5 + idx * 8.4, { size: 6.5, font: 'F1', color: isWarn ? '#92400E' : '#475569' });
    });
  }
}

// ==================== PUBLIC PDF GENERATOR ====================
export function buildCalcSheetPdf(section, res, state) {
  const dateStr = new Date().toISOString().slice(0, 10);
  const refSafe = toWinAnsi(state.projectRef || 'Member-1') || 'Member-1';
  const isHollow = ['SHS', 'RHS', 'CHS'].includes(section.family);
  const secTitle = `${section.family} ${section.name}${isHollow ? ` (${state.forming})` : ''}`;

  const pages = [];
  const drawPageHeader = (page) => {
    // Deep Navy Header Banner
    page.rect(MARGIN_X, MARGIN_TOP, CONTENT_W, 38, { fill: '#0F172A' });
    page.rect(MARGIN_X, MARGIN_TOP + 38, CONTENT_W, 2.2, { fill: '#2563EB' });
    page.text('STRUCTURAL STEEL MEMBER DESIGN CALCULATION SHEET', MARGIN_X + 10, MARGIN_TOP + 15, {
      size: 11, font: 'F2', color: '#FFFFFF'
    });
    page.text('Hong Kong Buildings Department - Code of Practice for the Structural Use of Steel 2011', MARGIN_X + 10, MARGIN_TOP + 28, {
      size: 7.8, font: 'F1', color: '#CBD5E1'
    });
    page.text(`Ref: ${refSafe}`, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 15, {
      size: 8.5, font: 'F4', color: '#93C5FD', align: 'right'
    });
    page.text(`Date: ${dateStr}`, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 28, {
      size: 7.8, font: 'F3', color: '#CBD5E1', align: 'right'
    });
    return MARGIN_TOP + 48;
  };

  // ----- PAGE 1 -----
  let page = new PdfPageCanvas();
  pages.push(page);
  let y = drawPageHeader(page);

  // 1. Status Verdict Banner
  const pass = res.summary.pass;
  const maxUR = res.summary.maxUR;
  const urCol = maxUR > 1.0 ? '#DC2626' : (maxUR > 0.85 ? '#D97706' : '#059669');
  page.rect(MARGIN_X, y, CONTENT_W, 42, {
    fill: pass ? '#F0FDF4' : '#FEF2F2',
    stroke: pass ? '#86EFAC' : '#FCA5A5',
    lw: 1.0
  });
  page.rect(MARGIN_X + 8, y + 9, 96, 24, { fill: pass ? '#059669' : '#DC2626' });
  page.text(pass ? 'ADEQUATE - PASS' : 'INADEQUATE - FAIL', MARGIN_X + 56, y + 24, {
    size: 8.3, font: 'F2', color: '#FFFFFF', align: 'center'
  });
  page.text(`${secTitle}  |  Grade ${state.grade}`, MARGIN_X + 114, y + 18, {
    size: 10.5, font: 'F2', color: '#0F172A'
  });
  page.text(`Governing Check: ${res.summary.governingCheck}`, MARGIN_X + 114, y + 31, {
    size: 7.8, font: 'F1', color: '#475569'
  });

  // Right KPI strip
  const kpis = [
    ['MAX UR', `${(maxUR * 100).toFixed(1)}% (${maxUR.toFixed(3)})`, urCol, 90],
    ['CLASS', `Class ${res.classification.sectionClass}`, '#0F172A', 56],
    ['py', `${res.material.py} MPa`, '#0F172A', 62],
    ['MASS', `${section.mass} kg/m`, '#0F172A', 66]
  ];
  let kx = PAGE_W - MARGIN_X - 10;
  for (let i = kpis.length - 1; i >= 0; i--) {
    const [kl, kv, kc, stepW] = kpis[i];
    page.text(kl, kx, y + 14, { size: 6.5, font: 'F2', color: '#64748B', align: 'right' });
    page.text(kv, kx, y + 29, { size: 8.6, font: 'F4', color: kc, align: 'right' });
    kx -= stepW;
  }
  y += 50;

  // 2. Design Inputs Summary Box
  const axLbl = state.axialType === 'compression' ? 'Fc (Comp)' : 'Ft (Tens)';
  const inputCells = [
    ['Section', secTitle],
    ['Steel Grade', `${state.grade} (py=${res.material.py} MPa)`],
    [axLbl, `${state.F_kN} kN`],
    ['Moments Mx / My', `${state.Mx_kNm} / ${state.My_kNm} kNm`],
    ['Shears Vy / Vx', `${state.Vy_kN} / ${state.Vx_kN} kN`],
    ['Torsion T', `${state.T_kNm || 0} kNm`],
    ['Member Length L', `${state.L_m} m`],
    ['Eff. Factors kx/ky/kLT', `${state.kx} / ${state.ky} / ${state.kLT}`],
    ['Moment Factors mLT/mx/my', `${state.mLT} / ${state.mx} / ${state.my}`],
    ['SLS Load / Limit', `${state.slsLoad} / L/${state.slsLimitDiv}`]
  ];
  const inpH = 58;
  page.rect(MARGIN_X, y, CONTENT_W, inpH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.7 });
  page.text('DESIGN ACTIONS (ULS), EFFECTIVE LENGTHS & SLS PARAMETERS', MARGIN_X + 8, y + 11.5, {
    size: 7.2, font: 'F2', color: '#1D4ED8'
  });
  const colW5 = (CONTENT_W - 16) / 5;
  inputCells.forEach(([k, v], idx) => {
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    const ix = MARGIN_X + 8 + col * colW5;
    const iy = y + 23 + row * 18.5;
    page.text(k, ix, iy, { size: 6.2, font: 'F1', color: '#64748B' });
    page.text(v, ix, iy + 8.5, { size: 7.2, font: 'F4', color: '#0F172A' });
  });
  y += inpH + 8;

  // 3. Overview Grid: Vector Cross-Section (Left) + Geometric Properties (Right)
  const ovH = 128;
  const leftW = 165;
  const rightX = MARGIN_X + leftW + 10;
  const rightW = CONTENT_W - leftW - 10;

  // Left card: Vector Cross-Section
  page.rect(MARGIN_X, y, leftW, ovH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
  page.rect(MARGIN_X, y, leftW, 17, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
  page.text(`${section.family} ${section.name}`, MARGIN_X + 7, y + 11.5, { size: 7.6, font: 'F2', color: '#0F172A' });
  drawVectorSection(page, section, MARGIN_X + 4, y + 18, leftW - 8, ovH - 21);

  // Right card: 4x4 Properties Grid
  page.rect(rightX, y, rightW, ovH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
  page.rect(rightX, y, rightW, 17, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
  page.text('Geometric & Section Properties', rightX + 7, y + 11.5, { size: 7.6, font: 'F2', color: '#0F172A' });
  page.text(getStdTag(section.family, state.forming), rightX + rightW - 7, y + 11.5, {
    size: 6.5, font: 'F3', color: '#1D4ED8', align: 'right'
  });

  const propItems = [
    ['Depth D', `${section.D} mm`],
    ['Width B', `${section.B} mm`],
    ['Web t / Flg T', section.T !== section.t ? `${section.t}/${section.T} mm` : `${section.t} mm`],
    ['Root/Corner r', `${section.r} mm`],
    ['Area A', `${section.A} cm²`],
    ['Mass', `${section.mass} kg/m`],
    ['Ix (Major)', `${section.Ix} cm^4`],
    ['Iy (Minor)', `${section.Iy} cm^4`],
    ['rx (Major)', `${section.rx} cm`],
    ['ry (Minor)', section.rv ? `${section.ry} (rv:${section.rv})` : `${section.ry} cm`],
    ['Zx (Elastic)', `${section.Zx} cm³`],
    ['Zy (Elastic)', `${section.Zy} cm³`],
    ['Sx (Plastic)', `${section.Sx} cm³`],
    ['Sy (Plastic)', `${section.Sy} cm³`],
    ['Torsion J', `${section.J} cm^4`],
    ['Buckling u / x', `${section.u} / ${section.x}`]
  ];
  const pColW = (rightW - 14) / 4;
  const pRowH = (ovH - 25) / 4;
  propItems.forEach(([pk, pv], idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const px = rightX + 7 + col * pColW;
    const py = y + 21 + row * pRowH;
    page.rect(px, py, pColW - 4, pRowH - 3, { fill: '#F8FAFC', stroke: '#E2E8F0', lw: 0.45 });
    page.text(pk, px + 4, py + 8.5, { size: 6.1, font: 'F1', color: '#64748B' });
    page.text(pv, px + 4, py + 18.2, { size: 7.4, font: 'F4', color: '#0F172A' });
  });
  y += ovH + 10;

  // 4. Two-Column Auto-Paginating Clause-by-Clause Check Cards
  const cards = buildCheckCardSpecs(section, res, state);
  const gapX = 10;
  const cardW = (CONTENT_W - gapX) / 2;
  const maxY = PAGE_H - MARGIN_BOT - 24;

  for (let i = 0; i < cards.length; i += 2) {
    const cLeft = cards[i];
    const cRight = cards[i + 1] || null;
    const hLeft = measureCheckCardHeight(cLeft, cardW);
    const hRight = cRight ? measureCheckCardHeight(cRight, cardW) : 0;
    const rowH = Math.max(hLeft, hRight);

    if (y + rowH > maxY) {
      page = new PdfPageCanvas();
      pages.push(page);
      y = drawPageHeader(page);
    }

    drawCheckCard(page, cLeft, MARGIN_X, y, cardW, rowH);
    if (cRight) {
      drawCheckCard(page, cRight, MARGIN_X + cardW + gapX, y, cardW, rowH);
    }
    y += rowH + 8;
  }

  // Final Engineer Sign-off Block on last page
  const signH = 34;
  if (y + signH > maxY) {
    page = new PdfPageCanvas();
    pages.push(page);
    y = drawPageHeader(page);
  }
  page.rect(MARGIN_X, y, CONTENT_W, signH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.6 });
  const thirdW = CONTENT_W / 3;
  page.line(MARGIN_X + thirdW, y, MARGIN_X + thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.line(MARGIN_X + 2 * thirdW, y, MARGIN_X + 2 * thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.text('Prepared By / RSE:', MARGIN_X + 7, y + 11, { size: 7, font: 'F2', color: '#475569' });
  page.text('Checked By:', MARGIN_X + thirdW + 7, y + 11, { size: 7, font: 'F2', color: '#475569' });
  page.text(`Design Verdict: ${pass ? 'ADEQUATE (PASS)' : 'INADEQUATE (FAIL)'}`, MARGIN_X + 2 * thirdW + 7, y + 11, {
    size: 7.4, font: 'F2', color: pass ? '#15803D' : '#B91C1C'
  });
  page.text(`Date: ${dateStr}`, MARGIN_X + 2 * thirdW + 7, y + 25, { size: 7.2, font: 'F3', color: '#475569' });

  // Draw Footers with Page X of Y on EVERY page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const fy = PAGE_H - 22;
    p.line(MARGIN_X, fy - 8, PAGE_W - MARGIN_X, fy - 8, { stroke: '#CBD5E1', lw: 0.5 });
    p.text('HKBD Code of Practice for the Structural Use of Steel 2011 - Calculation Sheet', MARGIN_X, fy + 2, {
      size: 6.8, font: 'F1', color: '#64748B'
    });
    p.text(`Page ${idx + 1} of ${totalPages}`, PAGE_W - MARGIN_X, fy + 2, {
      size: 7.2, font: 'F4', color: '#334155', align: 'right'
    });
  });

  const bytes = assemblePdfBytes(pages);
  const filename = buildPdfFilename(section, state, dateStr);
  return { bytes, filename, pageCount: totalPages };
}

/**
 * Triggers direct browser PDF download via Blob URL.
 */
export function downloadPdfBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  return url;
}

/**
 * Shares a real .pdf File using Native iOS / Web Share API when supported,
 * otherwise falls back to direct PDF download.
 */
export async function sharePdfBytes({ bytes, filename, title, text }) {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      if (typeof File === 'function') {
        const file = new File([bytes], filename, { type: 'application/pdf' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title, text });
          return { status: 'shared' };
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { status: 'cancelled' };
      }
    }
  }
  downloadPdfBytes(bytes, filename);
  return { status: 'downloaded' };
}
