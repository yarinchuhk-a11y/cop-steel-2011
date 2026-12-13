// Zero-Dependency Native Vector PDF 1.4 Calculation Sheet Generator (EN + Native CJK Traditional Chinese)
// HKBD Code of Practice for the Structural Use of Steel 2011
// Works offline & on iPhone / iOS Safari / iOS WKWebView / Android / Desktop with zero external libraries.

const PAGE_W = 595.28; // A4 portrait width (pt)
const PAGE_H = 841.89; // A4 portrait height (pt)
const MARGIN_X = 34;
const MARGIN_TOP = 30;
const MARGIN_BOT = 30;
const CONTENT_W = PAGE_W - 2 * MARGIN_X;

const SYMBOL_MAP = {
  '\u2264': '<=', '\u2265': '>=', '\u2260': '!=', '\u2248': '~=', '\u2192': '->',
  '\u2014': ' - ', '\u2013': '-', '\u2212': '-', '\u2018': "'", '\u2019': "'",
  '\u201C': '"', '\u201D': '"', '\u2022': '-', '\u221A': 'sqrt',
  '\u03BB': 'lam', '\u03C6': 'phi', '\u03D5': 'phi', '\u03B5': 'eps', '\u03B7': 'eta',
  '\u03B4': 'delta', '\u03B1': 'alpha', '\u03B2': 'beta', '\u03C1': 'rho',
  '\u03C4': 'tau', '\u03C3': 'sigma', '\u03B8': 'theta', '\u03C0': 'pi',
  '\u2070': '^0', '\u2074': '^4', '\u2076': '^6',
  '\u2080': '0', '\u2081': '1', '\u2082': '2', '\u2083': '3',
  '\u00A0': ' '
};

const CJK_LATIN1_MAP = {
  '\u00B2': '^2', '\u00B3': '^3', '\u00D7': 'x', '\u00F7': '/',
  '\u00B7': '.', '\u00B0': ' deg', '\u00B1': '+/-', '\u00B5': 'u'
};

function isCjkCode(code) {
  return (
    (code >= 0x2E80 && code <= 0x9FFF) ||
    (code >= 0xF900 && code <= 0xFAFF) ||
    (code >= 0xFF01 && code <= 0xFF60)
  );
}

function hasCJK(str) {
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    if (isCjkCode(s.charCodeAt(i))) return true;
  }
  return false;
}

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
    if ((code >= 0x20 && code <= 0x7E) || (code >= 0xA0 && code <= 0xFF)) {
      out += ch;
    } else if (code === 0x09 || code === 0x0A || code === 0x0D) {
      out += ' ';
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function cleanPdfText(str) {
  const s = String(str ?? '');
  const cjk = hasCJK(s);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (SYMBOL_MAP[ch] !== undefined) {
      out += SYMBOL_MAP[ch];
      continue;
    }
    if (cjk && CJK_LATIN1_MAP[ch] !== undefined) {
      out += CJK_LATIN1_MAP[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code >= 0x20 && code <= 0x7E) {
      out += ch;
    } else if (!cjk && code >= 0xA0 && code <= 0xFF) {
      out += ch;
    } else if (isCjkCode(code)) {
      out += ch;
    } else if (code === 0x09 || code === 0x0A || code === 0x0D) {
      out += ' ';
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function toUtf16BeHex(str) {
  let hex = '';
  for (let i = 0; i < str.length; i++) {
    hex += str.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  }
  return hex;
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

function measureText(str, fontSize, fontKey = 'F1') {
  const s = cleanPdfText(str);
  if (!s) return 0;
  if (hasCJK(s)) {
    let units = 0;
    for (let i = 0; i < s.length; i++) {
      units += s.charCodeAt(i) >= 0x2E80 ? 1.00 : 0.50;
    }
    return units * fontSize;
  }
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
  const s = cleanPdfText(str);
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
      if (measureText(w, fontSize, fontKey) > maxW) {
        let part = '';
        for (let i = 0; i < w.length; i++) {
          if (measureText(part + w[i], fontSize, fontKey) > maxW && part) {
            lines.push(part);
            part = w[i];
          } else {
            part += w[i];
          }
        }
        cur = part;
      } else {
        cur = w;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function truncateText(str, maxW, fontSize, fontKey = 'F1') {
  let txt = cleanPdfText(str);
  if (!txt || measureText(txt, fontSize, fontKey) <= maxW) return txt;
  const suffix = '..';
  while (txt.length > 2 && measureText(txt + suffix, fontSize, fontKey) > maxW) {
    txt = txt.slice(0, -1);
  }
  return txt + suffix;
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
  const ref = sanitizePart(toWinAnsi(state?.projectRef), 'Member');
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
    const clean = cleanPdfText(str);
    if (!clean) return;
    const isCjk = hasCJK(clean);
    let tx = x;
    if (align === 'right') tx = x - measureText(clean, size, font);
    else if (align === 'center') tx = x - measureText(clean, size, font) / 2;
    if (isCjk) {
      this.ops.push(`q ${rgb(color)} rg BT /FC ${n2(size)} Tf 1 0 0 1 ${n2(tx)} ${n2(this.py(yBaselineTop))} Tm <${toUtf16BeHex(clean)}> Tj ET Q`);
    } else {
      this.ops.push(`q ${rgb(color)} rg BT /${font} ${n2(size)} Tf 1 0 0 1 ${n2(tx)} ${n2(this.py(yBaselineTop))} Tm (${pdfEsc(clean)}) Tj ET Q`);
    }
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
    const xL = cx - bPx / 2, xR = cx + bPx / 2;
    const yT = cy - dPx / 2, yB = cy + dPx / 2;
    const wL = cx - tPx / 2, wR = cx + tPx / 2;
    page.polygon([
      [xL, yT], [xR, yT], [xR, yT + TPx], [wR, yT + TPx],
      [wR, yB - TPx], [xR, yB - TPx], [xR, yB], [xL, yB],
      [xL, yB - TPx], [wL, yB - TPx], [wL, yT + TPx], [xL, yT + TPx]
    ], { fill: fillCol, stroke: strokeCol, lw: 0.9 });
  }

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

// ==================== ASSEMBLE MULTI-PAGE PDF 1.4 BYTES WITH CJK CIDFONT ====================
function encodeLatin1(str) {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xFF;
  }
  return bytes;
}

function assemblePdfBytes(pages) {
  const objects = [];
  // Obj 1: Catalog, Obj 2: Pages, Obj 3..6: Base-14 Fonts, Obj 7..9: Traditional Chinese CIDFont (/FC)
  const pageObjIds = [];
  const nextBaseId = 10;
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(nextBaseId + i * 2 + 1);
  }

  objects.push({ id: 1, body: `<< /Type /Catalog /Pages 2 0 R >>` });
  objects.push({ id: 2, body: `<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>` });
  objects.push({ id: 3, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>` });
  objects.push({ id: 4, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>` });
  objects.push({ id: 5, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>` });
  objects.push({ id: 6, body: `<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>` });
  objects.push({ id: 7, body: `<< /Type /Font /Subtype /Type0 /BaseFont /MHei-Medium /Encoding /UniCNS-UTF16-H /DescendantFonts [8 0 R] >>` });
  objects.push({ id: 8, body: `<< /Type /Font /Subtype /CIDFontType0 /BaseFont /MHei-Medium /CIDSystemInfo << /Registry (Adobe) /Ordering (CNS1) /Supplement 0 >> /FontDescriptor 9 0 R /DW 1000 /W [1 95 500] >>` });
  objects.push({ id: 9, body: `<< /Type /FontDescriptor /FontName /MHei-Medium /Flags 4 /FontBBox [-160 -249 1015 888] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 760 /StemV 80 >>` });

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
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /FC 7 0 R >> >> /Contents ${contentId} 0 R >>`
    });
  });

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

// ==================== CALCULATION SHEET DATA & CARD LAYOUT BUILDER (EN + 繁體中文) ====================
function getStdTag(family, forming, isZh) {
  if (family === 'WIH' || family === 'WBOX') return isZh ? '焊接組合截面 (Cl. 8.3.5.2 / 8.7.6)' : 'Welded Built-Up (Cl. 8.3.5.2 / 8.7.6)';
  if (['UKB', 'UKC', 'UKBP', 'PFC'].includes(family)) return 'BS EN 10365 / BS 4-1';
  if (['SHS', 'RHS', 'CHS'].includes(family)) return forming === 'CF' ? 'BS EN 10219 (CF)' : 'BS EN 10210 (HF)';
  return 'BS EN 10056-1';
}

function localizeGoverningCheck(raw, isZh) {
  if (!isZh) return raw;
  return String(raw || '')
    .replace('Combined Interaction', '組合受力驗算')
    .replace('Shear Capacity', '抗剪承載力')
    .replace('Moment Capacity', '抗彎承載力')
    .replace('Lateral-Torsional Buckling (LTB)', '側向扭轉屈曲 (LTB)')
    .replace('Axial Compression Buckling', '軸壓屈曲')
    .replace('Axial Tension Capacity', '軸拉承載力')
    .replace('Torsion & Shear-Torsion', '抗扭與剪扭組合')
    .replace('SLS Deflection', '正常使用撓度 (SLS)');
}

function buildCheckCardSpecs(section, res, state, isZh) {
  const L = (en, zh) => (isZh ? zh : en);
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
  const passBadge = L('PASS', '合格 PASS');
  const failBadge = L('FAIL', '不合格 FAIL');

  const cards = [];

  // 1. Material
  const matRows = [
    [L('Controlling Thickness t_max', '控制板厚 t_max'), `${m.tMax} mm`],
    [L('Design Strength py', '設計強度 py'), `${m.py} N/mm²`],
    [L('Modulus of Elasticity E (Cl. 3.1.6)', '彈性模量 E (Cl. 3.1.6)'), `${m.E.toLocaleString()} N/mm²`],
    [L('Material Parameter eps = sqrt(275/py)', '鋼材係數 eps = sqrt(275/py)'), `${m.eps}`]
  ];
  if (cls === 4) matRows.push([L('Class 4 Reduced Strength pyr (Cl. 7.6.2)', '4 類截面折減強度 pyr (Cl. 7.6.2)'), `${m.pyEff} N/mm²`]);
  cards.push({
    title: L('1. Material & Design Strength', '1. 鋼材與設計強度'),
    clause: `Section 3.1 - ${m.tableRef}`,
    badge: m.grade,
    badgeType: 'info',
    ur: null,
    rows: matRows,
    note: null
  });

  // 2. Classification
  const clsRows = [
    [L('Stress Ratios r1 (web) / r2 (section)', '應力比 r1 (腹板) / r2 (截面)'), `${c.r1} / ${c.r2}`],
    ...c.elements.map(el => [
      `${el.label}${el.numVal != null && el.denVal != null ? ` (${el.numVal.toFixed(1)}/${el.denVal.toFixed(1)})` : ''}`,
      `${el.ratio} <= [${el.lim1}/${el.lim2}/${el.lim3}] -> Cl.${el.cls}`
    ])
  ];
  cards.push({
    title: L('2. Section Classification', '2. 截面分類'),
    clause: `Section 7 - ${c.tableRef}`,
    badge: L(`Class ${cls}`, `第 ${cls} 類`),
    badgeType: cls <= 3 ? 'pass' : 'warn',
    ur: null,
    rows: clsRows,
    note: cls === 4
      ? L(
        `Class 4 Slender: over-slender ratio=${c.maxOverSlender}, factor=${c.slenderFactor} -> pyr=${c.pyr} MPa (Cl. 7.6.2).`,
        `第 4 類細長截面：超限比=${c.maxOverSlender}，折減係數=${c.slenderFactor} -> pyr=${c.pyr} MPa (Cl. 7.6.2)。`
      )
      : L(
        `Overall Classification: Class ${cls} (Limits shown as [Cl.1 / Cl.2 / Cl.3]).`,
        `綜合截面等級：第 ${cls} 類（限值格式 [1類 / 2類 / 3類]）。`
      )
  });

  // 3. Shear
  cards.push({
    title: L('3. Shear Capacity & Web Buckling', '3. 抗剪承載力與腹板屈曲'),
    clause: `Cl. 8.2.1 & Cl. ${m.isWelded ? '8.4.4.2 (Welded)' : '8.4.6'}`,
    badge: sh.pass ? passBadge : failBadge,
    badgeType: sh.pass ? 'pass' : 'fail',
    ur: sh.ur,
    rows: [
      [L('Shear Area Av,y / Av,x', '抗剪面積 Av,y / Av,x'), `${sh.Avy_mm2} / ${sh.Avx_mm2} mm²`],
      [L('Plastic Shear Pv,y0 = 0.6*py*Av,y', '塑性抗剪 Pv,y0 = 0.6*py*Av,y'), `${sh.Pvy0_kN} kN (qw = ${sh.qwFactor})`],
      [L(`Web Buckling d/t vs ${sh.shearBucklingCoeff}*eps`, `腹板屈曲 d/t vs ${sh.shearBucklingCoeff}*eps`), `${sh.dtWeb} vs ${sh.shearBucklingLimit} (${sh.needsShearBuckling ? L('Reduced', '須折減') : 'OK'})`],
      [L('Major Shear Vy / Pv,y', '主軸剪力 Vy / Pv,y'), `${state.Vy_kN} / ${sh.Pvy_kN} kN (UR = ${sh.urVy.toFixed(3)})`],
      [L('Minor Shear Vx / Pv,x', '次軸剪力 Vx / Pv,x'), `${state.Vx_kN} / ${sh.Pvx_kN} kN (UR = ${sh.urVx.toFixed(3)})`],
      [L('High Shear Threshold 0.6*Pv,y', '高剪力門檻 0.6*Pv,y'), `${(0.6 * sh.Pvy_kN).toFixed(1)} kN (${sh.highShearY ? L('HIGH SHEAR', '高剪力') : L('Low Shear', '低剪力')})`]
    ],
    note: sh.highShearY
      ? L('High Shear (Vy > 0.6*Pv,y): Moment capacity Mc,x reduced per Cl. 8.2.2.2.', '高剪力 (Vy > 0.6*Pv,y)：依 Cl. 8.2.2.2 折減抗彎承載力 Mc,x。')
      : sh.avNote
  });

  // 4. Moment
  const moRows = cls <= 2
    ? [
      [L('High Shear Factor rho1,y / Web Sv', '高剪力折減 rho1,y / 腹板 Sv'), `${mo.rho1y} / ${mo.Sv_cm3} cm³`],
      [L('Effective Modulus Sx,eff / Sy,eff', '有效塑性模量 Sx,eff / Sy,eff'), `${mo.Sx_eff_cm3} / ${mo.Sy_eff_cm3} cm³`],
      [L('Major Cap min(py*Sx,eff, 1.2*py*Zx)', '主軸抗彎 Mc,x'), `min(${mo.Mcx_plastic_kNm}, ${mo.Mcx_elasticCap_kNm}) = ${mo.Mcx_kNm} kNm`],
      [L('Minor Cap min(py*Sy,eff, 1.2*py*Zy)', '次軸抗彎 Mc,y'), `min(${mo.Mcy_plastic_kNm}, ${mo.Mcy_elasticCap_kNm}) = ${mo.Mcy_kNm} kNm`]
    ]
    : [
      [L(`Elastic Design Basis (${cls === 3 ? 'py*Z' : 'pyr*Z'})`, `彈性抗彎計算 (${cls === 3 ? 'py*Z' : 'pyr*Z'})`), `Mc,x = ${mo.Mcx_kNm} / Mc,y = ${mo.Mcy_kNm} kNm`]
    ];
  moRows.push(
    [L('Major Axis Mx / Mc,x', '強軸彎矩 Mx / Mc,x'), `${state.Mx_kNm} / ${mo.Mcx_kNm} kNm (UR = ${mo.urMx.toFixed(3)})`],
    [L('Minor Axis My / Mc,y', '弱軸彎矩 My / Mc,y'), `${state.My_kNm} / ${mo.Mcy_kNm} kNm (UR = ${mo.urMy.toFixed(3)})`]
  );
  cards.push({
    title: L('4. Moment Capacity (Cross-Section)', '4. 截面抗彎承載力'),
    clause: `Clause 8.2.2 (Class ${cls})`,
    badge: mo.pass ? passBadge : failBadge,
    badgeType: mo.pass ? 'pass' : 'fail',
    ur: mo.ur,
    rows: moRows,
    note: mo.note
  });

  // 5. LTB
  const tblRef = ltb.tableRef || 'Table 8.3a (Rolled)';
  cards.push({
    title: L('5. Lateral-Torsional Buckling (LTB)', '5. 側向扭轉屈曲 (LTB)'),
    clause: `Cl. 8.3.5, ${tblRef} & Tbl 8.4`,
    badge: ltb.exempt ? L('EXEMPT', '免驗 EXEMPT') : (ltb.pass ? passBadge : failBadge),
    badgeType: ltb.exempt ? 'info' : (ltb.pass ? 'pass' : 'fail'),
    ur: ltb.exempt ? null : ltb.ur,
    rows: ltb.exempt
      ? [
        [L('Effective Length L_E / Minor r_LT', '有效長度 L_E / 迴轉半徑 r_LT'), `${(ltb.LE_mm / 1000).toFixed(2)} m / ${ltb.rLT_mm} mm (lam=${ltb.lambda})`],
        [L('Buckling Moment Mb (= Mc,x)', '屈曲抗彎承載力 Mb (= Mc,x)'), `${ltb.Mb_kNm} kNm`]
      ]
      : [
        [L('Effective Length L_E / r_LT -> lam', '有效長度 L_E / r_LT -> lam'), `${ltb.LE_mm.toFixed(0)} / ${ltb.rLT_mm} mm -> lam=${ltb.lambda}`],
        [L('Section Factors u, x / v, beta_w', '截面係數 u, x / v, beta_w'), `u=${ltb.u}, x=${ltb.x} / v=${ltb.v}, bw=${ltb.betaW}`],
        [L('Equiv. Slenderness lam_LT', '等效長細比 lam_LT'), `${ltb.lambdaLT} (lam_L0 = ${ltb.lambdaL0})`],
        [L('Perry eta_LT / pE / phi_LT', 'Perry 參數 eta_LT / pE / phi'), `eta=${ltb.etaLT} / pE=${ltb.pE} / phi=${ltb.phiLT} MPa`],
        [L(`Bending Strength pb (${tblRef})`, `彎曲屈曲強度 pb`), `${ltb.pb} N/mm²`],
        [L('Buckling Moment Mb', '整體屈曲抗彎 Mb'), `min(${mo.Mcx_kNm}, ${ltb.Mb_raw_kNm}) = ${ltb.Mb_kNm} kNm`],
        [L(`Check m_LT*Mx / Mb (m_LT=${ltb.mLT})`, `驗算 m_LT*Mx / Mb (m_LT=${ltb.mLT})`), `${(ltb.mLT * state.Mx_kNm).toFixed(1)} / ${ltb.Mb_kNm} kNm (UR=${ltb.ur.toFixed(3)})`]
      ],
    note: ltb.exempt ? ltb.reason : null
  });

  // 6. Axial
  cards.push({
    title: L('6. Axial Capacity & Buckling', '6. 軸心承載力與屈曲驗算'),
    clause: isComp ? 'Cl. 8.7, Tbls 8.7 & 8.8 (App. 8.4)' : 'Clause 8.6 (Tension Member)',
    badge: ax.pass ? passBadge : failBadge,
    badgeType: ax.pass ? 'pass' : 'fail',
    ur: ax.ur,
    rows: isComp
      ? [
        [L('Buckling Curves (Tbl 8.7) x / y', '屈曲曲線 (表 8.7) x / y'), `Curve ${ax.curves.x} (a=${ax.alphaX}) / Curve ${ax.curves.y} (a=${ax.alphaY})`],
        [L('Design py,c / Limiting lam_0', '受壓強度 py,c / 極限 lam_0'), `${ax.pyComp} MPa${ax.weldedReduction > 0 ? ` (py-${ax.weldedReduction})` : ''} / lam0=${ax.lambda0}`],
        [L('Effective Lengths L_Ex / L_Ey', '有效計算長度 L_Ex / L_Ey'), `${ax.LEx_mm.toFixed(0)} / ${ax.LEy_mm.toFixed(0)} mm`],
        [L(`Slenderness lam_x / ${ax.isAngleMinorV ? 'lam_v' : 'lam_y'}`, `長細比 lam_x / ${ax.isAngleMinorV ? 'lam_v' : 'lam_y'}`), `${ax.lambdaX} / ${ax.lambdaY}`],
        [L('Major pc,x (eta / pE / phi)', '強軸受壓強度 pc,x'), `${ax.etaX} / ${ax.pEx} / ${ax.phiX} -> ${ax.pcx} MPa`],
        [L('Minor pc,y (eta / pE / phi)', '弱軸受壓強度 pc,y'), `${ax.etaY} / ${ax.pEy} / ${ax.phiY} -> ${ax.pcy} MPa`],
        [L('Axis Capacities Pc,x / Pc,y', '兩軸抗壓能力 Pc,x / Pc,y'), `${ax.Pcx_kN} / ${ax.Pcy_kN} kN`],
        [L('Applied Fc / Governing Pc', '設計軸壓 Fc / 控制 Pc'), `${state.F_kN} / ${ax.Pc_kN} kN (UR = ${ax.ur.toFixed(3)})`]
      ]
      : [
        [L('Gross Area Ag', '毛截面面積 Ag'), `${section.A} cm² (${(section.A * 100).toFixed(0)} mm²)`],
        [L('Tension Capacity Pt = Ag*py', '抗拉承載力 Pt = Ag*py'), `${ax.Pt_kN} kN`],
        [L('Applied Tension Ft / Pt', '設計軸拉 Ft / Pt'), `${state.F_kN} / ${ax.Pt_kN} kN (UR = ${ax.ur.toFixed(3)})`]
      ],
    note: isComp
      ? (ax.slendernessWarn ? L(`Warning: Slenderness lam = ${ax.maxSlenderness} > 180.`, `警告：長細比 lam = ${ax.maxSlenderness} > 180。`) : ax.curves.note)
      : null
  });

  // 7. Combined
  const cbRows = [
    [L('Squash Load Ag*py,eff', '全截面受壓承載力 Ag*py,eff'), `${cb.AgPy_kN} kN`],
    [L('Cross-Section (F/Ag*py+Mx/Mcx+My/Mcy)', '截面強度組合驗算'), `${cb.termF_AgPy.toFixed(3)}+${cb.termMx_Mcx.toFixed(3)}+${cb.termMy_Mcy.toFixed(3)} = ${cb.urCrossSection.toFixed(3)}`]
  ];
  if (isComp) {
    cbRows.push(
      [L('Major Buckling (Fc/Pcx+mxMx/Mcx+myMy/Mcy)', '強軸整體屈曲組合'), `${cb.termFc_Pcx.toFixed(3)}+${cb.termMxFac_Mcx.toFixed(3)}+${cb.termMyFac_Mcy.toFixed(3)} = ${cb.urBuckMajor.toFixed(3)}`],
      [L('Minor Buckling (Fc/Pcy+mxMx/Mcx+myMy/Mcy)', '弱軸整體屈曲組合'), `${cb.termFc_Pcy.toFixed(3)}+${cb.termMxFac_Mcx.toFixed(3)}+${cb.termMyFac_Mcy.toFixed(3)} = ${cb.urBuckMinor.toFixed(3)}`],
      [L('LTB Interaction (Fc/Pcy+mLT*Mx/Mb+myMy/Mcy)', '彎扭屈曲組合 (LTB)'), `${cb.termFc_Pcy.toFixed(3)}+${cb.termMltMx_Mb.toFixed(3)}+${cb.termMyFac_Mcy.toFixed(3)} = ${cb.urBuckLTB.toFixed(3)}`]
    );
  } else {
    cbRows.push([L('Tension + Bending (Ft/Pt+Mx/Mcx+My/Mcy)', '拉彎組合驗算'), `${cb.urBuckMajor.toFixed(3)}`]);
  }
  cards.push({
    title: L('7. Combined Axial & Biaxial Bending', '7. 軸力與雙向彎矩組合'),
    clause: isComp ? 'Cl. 8.9.1 & 8.9.2 (Simplified)' : 'Cl. 8.8 (Tension + Bending)',
    badge: cb.pass ? passBadge : failBadge,
    badgeType: cb.pass ? 'pass' : 'fail',
    ur: cb.ur,
    rows: cbRows,
    note: null
  });

  // 8. Torsion
  const torRows = tor.active
    ? [
      [L('Shear Modulus G / pv = 0.6*py', '剪切模量 G / pv = 0.6*py'), `${tor.G_MPa.toLocaleString()} / ${tor.pv_MPa} N/mm²`],
      tor.isClosed
        ? [L('Enclosed Area Ak / Modulus Wt', '閉合面積 Ak / 抗扭模量 Wt'), `${tor.Ak_mm2.toLocaleString()} mm² / ${tor.Wt_cm3} cm³`]
        : [L('Torsion Constant J / Wt = J/t_max', '扭轉常數 J / Wt = J/t_max'), `${section.J} cm^4 / ${tor.Wt_cm3} cm³`],
      [L('Torsional Shear Stress tau_t / pv', '扭轉剪應力 tau_t / pv'), `${tor.tauT_MPa} / ${tor.pv_MPa} N/mm²`],
      [L('Pure Torsion T / Tc', '純抗扭驗算 T / Tc'), `${state.T_kNm || 0} / ${tor.Tc_kNm} kNm (UR = ${tor.urPure.toFixed(3)})`],
      [L('Web / Flange Shear+Torsion UR', '腹板 / 翼緣剪扭組合 UR'), `${tor.urVT_web.toFixed(3)} / ${tor.urVT_flange.toFixed(3)} (UR = ${tor.urVT.toFixed(3)})`],
      [L('Elastic Twist Angle theta = T*L/(G*J)', '彈性扭轉角 theta'), `${tor.twistDeg}° (L = ${state.L_m} m)`]
    ]
    : [
      [L(`Torsional Modulus Wt (${tor.isClosed ? 'Closed' : 'Open'})`, `抗扭模量 Wt (${tor.isClosed ? '閉口' : '開口'})`), `${tor.Wt_cm3} cm³`],
      [L('Pure Torsional Capacity Tc = 0.6*py*Wt', '純抗扭承載力 Tc'), `${tor.Tc_kNm} kNm`]
    ];
  if (tor.active && tor.hasWarping) {
    torRows.push([L('Warping Iw / Char. Length a / L/a', '翹曲常數 Iw / 特徵長 a / L/a'), `${tor.Iw_dm6} dm^6 / ${tor.aChar_mm} mm / ${tor.L_over_a}`]);
  }
  cards.push({
    title: L('8. Torsion & Shear-Torsion Interaction', '8. 抗扭與剪扭組合驗算'),
    clause: `Cl. 8.2.4 / SCI P385 (${tor.isClosed ? 'Closed' : 'Open'})`,
    badge: tor.active ? (tor.pass ? passBadge : failBadge) : L('N/A', '不適用 N/A'),
    badgeType: tor.active ? (tor.pass ? 'pass' : 'fail') : 'info',
    ur: tor.active ? tor.ur : null,
    rows: torRows,
    note: tor.active
      ? `${tor.wtFormulaNote}${!tor.isClosed ? L(' - Check warping normal stress if ends restrained.', ' — 若端部受約束須另驗翹曲正應力。') : ''}`
      : L('Torsion Moment T = 0 kNm (inactive).', '設計扭矩 T = 0 kNm（無須抗扭驗算）。')
  });

  // 9. SLS Deflection
  cards.push({
    title: L('9. Serviceability Deflection (SLS)', '9. 正常使用撓度驗算 (SLS)'),
    clause: `Section 5.2 - Table 5.1 (L/${sls.limitDiv})`,
    badge: sls.active ? (sls.pass ? passBadge : failBadge) : L('N/A', '不適用 N/A'),
    badgeType: sls.active ? (sls.pass ? 'pass' : 'fail') : 'info',
    ur: sls.active ? sls.ur : null,
    rows: sls.active
      ? [
        [L(`Formula (E=205 GPa, Ix=${section.Ix} cm^4)`, `計算公式 (E=205 GPa, Ix=${section.Ix})`), `${sls.formula}`],
        [L('Calculated Deflection delta', '計算撓度 delta'), `${sls.delta_mm} mm (L / ${sls.spanRatio})`],
        [L(`Allowable Limit delta_lim = L/${sls.limitDiv}`, `允許撓度限值 L/${sls.limitDiv}`), `${sls.deltaLim_mm} mm`]
      ]
      : [[L('Status', '狀態'), L('SLS Imposed Load = 0 (not evaluated)', 'SLS 活荷載 = 0（未驗算）')]],
    note: null
  });

  return cards;
}

function measureCheckCardHeight(card, cardW) {
  let h = 23;
  if (card.ur !== null) h += 12;
  h += card.rows.length * 12.0 + 4;
  if (card.note) {
    const lines = wrapText(card.note, cardW - 20, 6.5, 'F1');
    h += lines.length * 8.4 + 7;
  }
  return h + 6;
}

function drawCheckCard(page, card, x, y, w, h) {
  const borderCol = card.badgeType === 'fail' ? '#FCA5A5' : '#CBD5E1';
  page.rect(x, y, w, h, { fill: '#FFFFFF', stroke: borderCol, lw: 0.7 });

  page.rect(x, y, w, 19.5, { fill: '#F8FAFC', stroke: borderCol, lw: 0.5 });
  const bStyles = {
    pass: { bg: '#DCFCE7', fg: '#15803D', bd: '#86EFAC' },
    fail: { bg: '#FEE2E2', fg: '#B91C1C', bd: '#FCA5A5' },
    warn: { bg: '#FEF3C7', fg: '#B45309', bd: '#FCD34D' },
    info: { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' }
  }[card.badgeType] || { bg: '#EFF6FF', fg: '#1D4ED8', bd: '#BFDBFE' };
  const bW = Math.max(34, measureText(card.badge, 6.6, 'F2') + 10);
  const maxTitleW = w - 16 - bW - 6;

  page.text(truncateText(card.title, maxTitleW, 7.6, 'F2'), x + 7, y + 9.0, { size: 7.6, font: 'F2', color: '#0F172A' });
  page.text(truncateText(card.clause, maxTitleW, 6.1, 'F3'), x + 7, y + 16.8, { size: 6.1, font: 'F3', color: '#64748B' });

  page.rect(x + w - bW - 6, y + 3.8, bW, 11.8, { fill: bStyles.bg, stroke: bStyles.bd, lw: 0.5 });
  page.text(card.badge, x + w - bW / 2 - 6, y + 11.9, { size: 6.6, font: 'F2', color: bStyles.fg, align: 'center' });

  let cy = y + 24;

  if (card.ur !== null) {
    const barW = w - 50;
    const pct = Math.min(1, Math.max(0, card.ur));
    const fillCol = card.ur > 1.0 ? '#DC2626' : (card.ur > 0.85 ? '#D97706' : '#059669');
    page.rect(x + 7, cy, barW, 5.2, { fill: '#E2E8F0' });
    if (pct > 0) page.rect(x + 7, cy, Math.max(2, barW * pct), 5.2, { fill: fillCol });
    page.text(card.ur.toFixed(3), x + w - 7, cy + 5.0, { size: 7.3, font: 'F4', color: fillCol, align: 'right' });
    cy += 11.5;
  }

  for (let i = 0; i < card.rows.length; i++) {
    const [lbl, val] = card.rows[i];
    if (i > 0) page.line(x + 7, cy - 3.0, x + w - 7, cy - 3.0, { stroke: '#E2E8F0', lw: 0.35, dash: '2 2' });
    const valW = measureText(val, 6.6, 'F4');
    const maxLblW = Math.max(58, w - 18 - valW);
    const trimmedLbl = truncateText(lbl, maxLblW, 6.6, 'F1');
    page.text(trimmedLbl, x + 7, cy + 5.3, { size: 6.6, font: 'F1', color: '#334155' });
    page.text(val, x + w - 7, cy + 5.3, { size: 6.6, font: 'F4', color: '#0F172A', align: 'right' });
    cy += 12.0;
  }

  if (card.note) {
    const lines = wrapText(card.note, w - 20, 6.4, 'F1');
    const nH = lines.length * 8.2 + 4.5;
    const isWarn = card.badgeType === 'warn' || card.badgeType === 'fail';
    page.rect(x + 7, cy, w - 14, nH, { fill: isWarn ? '#FFFBEB' : '#F8FAFC' });
    page.rect(x + 7, cy, 2.2, nH, { fill: isWarn ? '#D97706' : '#1D4ED8' });
    lines.forEach((ln, idx) => {
      page.text(ln, x + 12, cy + 7.2 + idx * 8.2, { size: 6.4, font: 'F1', color: isWarn ? '#92400E' : '#475569' });
    });
  }
}

// ==================== PUBLIC PDF GENERATOR ====================
export function buildCalcSheetPdf(section, res, state) {
  const isZh = state?.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const dateStr = new Date().toISOString().slice(0, 10);
  const refSafe = cleanPdfText(state.projectRef || 'Member-1') || 'Member-1';
  const isHollow = ['SHS', 'RHS', 'CHS'].includes(section.family);
  const secTitle = `${section.family} ${section.name}${isHollow ? ` (${state.forming})` : ''}`;

  const pages = [];
  const drawPageHeader = (page) => {
    page.rect(MARGIN_X, MARGIN_TOP, CONTENT_W, 36, { fill: '#0F172A' });
    page.rect(MARGIN_X, MARGIN_TOP + 36, CONTENT_W, 2.2, { fill: '#2563EB' });
    const refLbl = `${L('Ref: ', '編號: ')}${refSafe}`;
    const dateLbl = `${L('Date: ', '日期: ')}${dateStr}`;
    const rightW = Math.max(measureText(refLbl, 8.0, 'F4'), measureText(dateLbl, 7.2, 'F3')) + 18;
    const maxHdrW = Math.max(220, CONTENT_W - rightW - 14);
    page.text(
      truncateText(L('STRUCTURAL STEEL MEMBER DESIGN CALCULATION SHEET', '結構鋼構件設計計算書 (香港守則 2011)'), maxHdrW, 10.4, 'F2'),
      MARGIN_X + 10, MARGIN_TOP + 14.5, { size: 10.4, font: 'F2', color: '#FFFFFF' }
    );
    page.text(
      truncateText(L('Hong Kong Buildings Department - Code of Practice for the Structural Use of Steel 2011', '香港屋宇署 — 2011 年香港鋼結構作業守則 (CoP Steel 2011)'), maxHdrW, 7.4, 'F1'),
      MARGIN_X + 10, MARGIN_TOP + 27.0, { size: 7.4, font: 'F1', color: '#CBD5E1' }
    );
    page.text(refLbl, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 14.5, { size: 8.0, font: 'F4', color: '#93C5FD', align: 'right' });
    page.text(dateLbl, PAGE_W - MARGIN_X - 10, MARGIN_TOP + 27.0, { size: 7.2, font: 'F3', color: '#CBD5E1', align: 'right' });
    return MARGIN_TOP + 44;
  };

  let page = new PdfPageCanvas();
  pages.push(page);
  let y = drawPageHeader(page);

  // 1. Status Verdict Banner (Adaptive layout: zero collision between Governing Check and right KPI strip!)
  const pass = res.summary.pass;
  const maxUR = res.summary.maxUR;
  const urCol = maxUR > 1.0 ? '#DC2626' : (maxUR > 0.85 ? '#D97706' : '#059669');
  const pillTxt = pass ? L('ADEQUATE - PASS', '合格 - PASS') : L('INADEQUATE - FAIL', '不合格 - FAIL');
  const pillW = Math.min(104, Math.max(76, measureText(pillTxt, 7.8, 'F2') + 14));

  const kpis = [
    [L('MAX UR', '最大應力比'), `${(maxUR * 100).toFixed(1)}% (${maxUR.toFixed(3)})`, urCol],
    [L('CLASS', '截面等級'), L(`Class ${res.classification.sectionClass}`, `第 ${res.classification.sectionClass} 類`), '#0F172A'],
    ['py', `${res.material.py} MPa`, '#0F172A'],
    [L('MASS', '單位重量'), `${section.mass} kg/m`, '#0F172A']
  ].map(([kl, kv, kc]) => {
    const colW = Math.max(46, Math.max(measureText(kl, 6.0, 'F2'), measureText(kv, 7.8, 'F4')) + 10);
    return { kl, kv, kc, colW };
  });
  const totalKpiW = kpis.reduce((acc, k) => acc + k.colW, 0);
  const titleX = MARGIN_X + pillW + 14;
  const availTitleW = Math.max(120, (PAGE_W - MARGIN_X - 10 - totalKpiW) - titleX - 8);

  const mainTitleStr = `${secTitle}  |  ${L('Grade', '鋼材')} ${state.grade}`;
  const mainTitleSize = measureText(mainTitleStr, 9.4, 'F2') <= availTitleW ? 9.4 : 8.4;
  const mainTitleLines = wrapText(mainTitleStr, availTitleW, mainTitleSize, 'F2').slice(0, 2);

  const govStr = `${L('Governing Check: ', '控制驗算: ')}${localizeGoverningCheck(res.summary.governingCheck, isZh)}`;
  const govLines = wrapText(govStr, availTitleW, 7.1, 'F1').slice(0, 2);

  const textBlockH = mainTitleLines.length * (mainTitleSize + 2.0) + govLines.length * 9.0 + 2;
  const bannerH = Math.max(42, textBlockH + 14);

  page.rect(MARGIN_X, y, CONTENT_W, bannerH, {
    fill: pass ? '#F0FDF4' : '#FEF2F2',
    stroke: pass ? '#86EFAC' : '#FCA5A5',
    lw: 1.0
  });
  page.rect(MARGIN_X + 8, y + (bannerH - 22) / 2, pillW, 22, { fill: pass ? '#059669' : '#DC2626' });
  page.text(pillTxt, MARGIN_X + 8 + pillW / 2, y + bannerH / 2 + 2.8, { size: 7.8, font: 'F2', color: '#FFFFFF', align: 'center' });

  let ty = y + (bannerH - textBlockH) / 2 + mainTitleSize - 1;
  mainTitleLines.forEach((ln) => {
    page.text(ln, titleX, ty, { size: mainTitleSize, font: 'F2', color: '#0F172A' });
    ty += mainTitleSize + 2.0;
  });
  ty += 1.0;
  govLines.forEach((ln) => {
    page.text(ln, titleX, ty, { size: 7.1, font: 'F1', color: '#475569' });
    ty += 9.0;
  });

  let kx = PAGE_W - MARGIN_X - 10;
  for (let i = kpis.length - 1; i >= 0; i--) {
    const k = kpis[i];
    page.text(k.kl, kx, y + bannerH / 2 - 4.5, { size: 6.0, font: 'F2', color: '#64748B', align: 'right' });
    page.text(k.kv, kx, y + bannerH / 2 + 9.0, { size: 7.8, font: 'F4', color: k.kc, align: 'right' });
    kx -= k.colW;
  }
  y += bannerH + 7;

  // 2. Design Inputs Summary Box
  const axLbl = state.axialType === 'compression' ? L('Fc (Comp)', '軸壓力 Fc') : L('Ft (Tens)', '軸拉力 Ft');
  const inputCells = [
    [L('Section', '截面型號'), secTitle],
    [L('Steel Grade', '鋼材等級'), `${state.grade} (py=${res.material.py} MPa)`],
    [axLbl, `${state.F_kN} kN`],
    [L('Moments Mx / My', '彎矩 Mx / My'), `${state.Mx_kNm} / ${state.My_kNm} kNm`],
    [L('Shears Vy / Vx', '剪力 Vy / Vx'), `${state.Vy_kN} / ${state.Vx_kN} kN`],
    [L('Torsion T', '扭矩 T'), `${state.T_kNm || 0} kNm`],
    [L('Member Length L', '構件長度 L'), `${state.L_m} m`],
    [L('Eff. Factors kx/ky/kLT', '有效係數 kx/ky/kLT'), `${state.kx} / ${state.ky} / ${state.kLT}`],
    [L('Moment Factors mLT/mx/my', '彎矩係數 mLT/mx/my'), `${state.mLT} / ${state.mx} / ${state.my}`],
    [L('SLS Load / Limit', 'SLS 荷載 / 限值'), `${state.slsLoad} / L/${state.slsLimitDiv}`]
  ];
  const inpH = 56;
  page.rect(MARGIN_X, y, CONTENT_W, inpH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.7 });
  page.text(L('DESIGN ACTIONS (ULS), EFFECTIVE LENGTHS & SLS PARAMETERS', '設計荷載 (ULS)、有效長度係數與正常使用 (SLS) 參數'), MARGIN_X + 8, y + 11.2, {
    size: 7.0, font: 'F2', color: '#1D4ED8'
  });
  const colW5 = (CONTENT_W - 16) / 5;
  inputCells.forEach(([k, v], idx) => {
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    const ix = MARGIN_X + 8 + col * colW5;
    const iy = y + 22.5 + row * 18.0;
    page.text(truncateText(k, colW5 - 5, 6.0, 'F1'), ix, iy, { size: 6.0, font: 'F1', color: '#64748B' });
    page.text(truncateText(v, colW5 - 5, 7.0, 'F4'), ix, iy + 8.3, { size: 7.0, font: 'F4', color: '#0F172A' });
  });
  y += inpH + 7;

  // 3. Overview Grid: Vector Cross-Section (Left) + Geometric Properties (Right)
  const ovH = 124;
  const leftW = 165;
  const rightX = MARGIN_X + leftW + 10;
  const rightW = CONTENT_W - leftW - 10;

  page.rect(MARGIN_X, y, leftW, ovH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
  page.rect(MARGIN_X, y, leftW, 17, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
  page.text(`${section.family} ${section.name}`, MARGIN_X + 7, y + 11.5, { size: 7.6, font: 'F2', color: '#0F172A' });
  drawVectorSection(page, section, MARGIN_X + 4, y + 18, leftW - 8, ovH - 21);

  page.rect(rightX, y, rightW, ovH, { fill: '#FFFFFF', stroke: '#CBD5E1', lw: 0.7 });
  page.rect(rightX, y, rightW, 17, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.5 });
  page.text(L('Geometric & Section Properties', '幾何與截面特性'), rightX + 7, y + 11.5, { size: 7.6, font: 'F2', color: '#0F172A' });
  page.text(getStdTag(section.family, state.forming, isZh), rightX + rightW - 7, y + 11.5, {
    size: 6.4, font: 'F3', color: '#1D4ED8', align: 'right'
  });

  const propItems = [
    [L('Depth D', '高度 D'), `${section.D} mm`],
    [L('Width B', '寬度 B'), `${section.B} mm`],
    [L('Web t / Flg T', '腹板/翼緣厚'), section.T !== section.t ? `${section.t}/${section.T} mm` : `${section.t} mm`],
    [L('Root/Corner r', '圓角 r'), `${section.r} mm`],
    [L('Area A', '截面積 A'), `${section.A} cm²`],
    [L('Mass', '線重'), `${section.mass} kg/m`],
    [L('Ix (Major)', '強軸 Ix'), `${section.Ix} cm^4`],
    [L('Iy (Minor)', '弱軸 Iy'), `${section.Iy} cm^4`],
    [L('rx (Major)', '強軸 rx'), `${section.rx} cm`],
    [L('ry (Minor)', '弱軸 ry'), section.rv ? `${section.ry} (rv:${section.rv})` : `${section.ry} cm`],
    [L('Zx (Elastic)', '彈性 Zx'), `${section.Zx} cm³`],
    [L('Zy (Elastic)', '彈性 Zy'), `${section.Zy} cm³`],
    [L('Sx (Plastic)', '塑性 Sx'), `${section.Sx} cm³`],
    [L('Sy (Plastic)', '塑性 Sy'), `${section.Sy} cm³`],
    [L('Torsion J', '扭轉常數 J'), `${section.J} cm^4`],
    [L('Buckling u / x', '屈曲係數 u/x'), `${section.u} / ${section.x}`]
  ];
  const pColW = (rightW - 14) / 4;
  const pRowH = (ovH - 24) / 4;
  propItems.forEach(([pk, pv], idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const px = rightX + 7 + col * pColW;
    const py = y + 20.5 + row * pRowH;
    page.rect(px, py, pColW - 4, pRowH - 3, { fill: '#F8FAFC', stroke: '#E2E8F0', lw: 0.45 });
    page.text(truncateText(pk, pColW - 10, 6.0, 'F1'), px + 4, py + 8.2, { size: 6.0, font: 'F1', color: '#64748B' });
    page.text(truncateText(pv, pColW - 10, 7.2, 'F4'), px + 4, py + 17.6, { size: 7.2, font: 'F4', color: '#0F172A' });
  });
  y += ovH + 8;

  // 4. Two-Column Auto-Paginating Clause-by-Clause Check Cards
  const cards = buildCheckCardSpecs(section, res, state, isZh);
  const gapX = 9;
  const cardW = (CONTENT_W - gapX) / 2;
  const maxY = PAGE_H - MARGIN_BOT - 18;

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
    y += rowH + 6.5;
  }

  // Final Engineer Sign-off Block
  const signH = 28;
  if (y + signH > PAGE_H - MARGIN_BOT - 8) {
    page = new PdfPageCanvas();
    pages.push(page);
    y = drawPageHeader(page);
  }
  page.rect(MARGIN_X, y, CONTENT_W, signH, { fill: '#F8FAFC', stroke: '#CBD5E1', lw: 0.6 });
  const thirdW = CONTENT_W / 3;
  page.line(MARGIN_X + thirdW, y, MARGIN_X + thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.line(MARGIN_X + 2 * thirdW, y, MARGIN_X + 2 * thirdW, y + signH, { stroke: '#CBD5E1', lw: 0.5 });
  page.text(L('Prepared By / RSE:', '計算 / 註冊結構工程師 (RSE):'), MARGIN_X + 7, y + 10.5, { size: 6.8, font: 'F2', color: '#475569' });
  page.text(L('Checked By:', '校核人員:'), MARGIN_X + thirdW + 7, y + 10.5, { size: 6.8, font: 'F2', color: '#475569' });
  page.text(
    L(`Design Verdict: ${pass ? 'ADEQUATE (PASS)' : 'INADEQUATE (FAIL)'}`, `設計結論: ${pass ? '合格 (PASS)' : '不合格 (FAIL)'}`),
    MARGIN_X + 2 * thirdW + 7, y + 10.5,
    { size: 7.2, font: 'F2', color: pass ? '#15803D' : '#B91C1C' }
  );
  page.text(`${L('Date: ', '日期: ')}${dateStr}`, MARGIN_X + 2 * thirdW + 7, y + 22.0, { size: 6.9, font: 'F3', color: '#475569' });

  // Footers on every page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const fy = PAGE_H - 18;
    p.line(MARGIN_X, fy - 7, PAGE_W - MARGIN_X, fy - 7, { stroke: '#CBD5E1', lw: 0.5 });
    p.text(
      L('Hong Kong Buildings Department - Code of Practice for the Structural Use of Steel 2011 Calculation Sheet', '香港屋宇署 — 2011 年香港鋼結構作業守則計算書'),
      MARGIN_X, fy + 2, { size: 6.7, font: 'F1', color: '#64748B' }
    );
    p.text(
      isZh ? `第 ${idx + 1} / ${totalPages} 頁` : `Page ${idx + 1} of ${totalPages}`,
      PAGE_W - MARGIN_X, fy + 2, { size: 7.0, font: 'F4', color: '#334155', align: 'right' }
    );
  });

  const bytes = assemblePdfBytes(pages);
  const filename = buildPdfFilename(section, state, dateStr);
  return { bytes, filename, pageCount: totalPages };
}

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
