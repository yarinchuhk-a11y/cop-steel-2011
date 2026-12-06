// Zero-Dependency Native Excel (.xlsx / OOXML) Full-Formula Step-by-Step Calc Sheet Exporter
// HKBD Code of Practice for the Structural Use of Steel 2011
// Design Principle: ONLY Input cells (blue-shaded) contain constants; EVERY calculated cell uses a live Excel formula.

const SLS_LABELS = {
  en: {
    simple_udl: 'Simply Supported — UDL',
    simple_pt: 'Simply Supported — Mid Point',
    cant_udl: 'Cantilever — UDL',
    fixed_udl: 'Fixed-Fixed — UDL'
  },
  zh: {
    simple_udl: '簡支梁 — 均佈荷載 (UDL)',
    simple_pt: '簡支梁 — 跨中集中荷載',
    cant_udl: '懸臂梁 — 均佈荷載 (UDL)',
    fixed_udl: '兩端固接 — 均佈荷載 (UDL)'
  }
};

// ==================== UTF-8 & CRC32 & MINIMAL ZIP (STORE) ====================
function utf8Encode(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xDC00 && next <= 0xDFFF) {
        cp = ((cp - 0xD800) << 10) + (next - 0xDC00) + 0x10000;
        i++;
      }
    }
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
    } else if (cp < 0x10000) {
      out.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
    } else {
      out.push(
        0xF0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3F),
        0x80 | ((cp >> 6) & 0x3F),
        0x80 | (cp & 0x3F)
      );
    }
  }
  return new Uint8Array(out);
}

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function buildZipStore(entries) {
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);
    const size = data.length;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034B50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014B50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + data.length;
  }

  let cdSize = 0;
  for (const p of centralParts) cdSize += p.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054B50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + cdSize + eocd.length;
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) { result.set(p, pos); pos += p.length; }
  for (const p of centralParts) { result.set(p, pos); pos += p.length; }
  result.set(eocd, pos);
  return result;
}

// ==================== XML & SPREADSHEETML HELPERS ====================
function xmlEsc(val) {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIdx1Based) {
  let n = colIdx1Based;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildStylesRegistry() {
  const xfs = [];
  const addXf = (xfXml) => {
    xfs.push(xfXml);
    return xfs.length - 1;
  };

  const S = {
    DEFAULT: addXf('<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'),
    TITLE: addXf('<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>'),
    SUBTITLE: addXf('<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>'),
    SEC_HDR: addXf('<xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" indent="1"/></xf>'),
    CHK_HDR: addXf('<xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'),
    TBL_HDR: addXf('<xf numFmtId="0" fontId="1" fillId="12" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    TBL_HDR_R: addXf('<xf numFmtId="0" fontId="1" fillId="12" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>'),
    TBL_HDR_C: addXf('<xf numFmtId="0" fontId="1" fillId="12" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'),
    LABEL: addXf('<xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    TEXT: addXf('<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    TEXT_C: addXf('<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'),
    TEXT_BOLD: addXf('<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    SYM: addXf('<xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    FORMULA_DESC: addXf('<xf numFmtId="0" fontId="12" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    NOTE: addXf('<xf numFmtId="0" fontId="10" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    NOTE_WARN: addXf('<xf numFmtId="0" fontId="8" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    // Input cell styles (Light Blue #DBEAFE fill + Navy Bold #1E3A8A text)
    INP_TXT: addXf('<xf numFmtId="0" fontId="5" fillId="13" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    INP_TXT_L: addXf('<xf numFmtId="0" fontId="5" fillId="13" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'),
    INP_0: addXf('<xf numFmtId="167" fontId="5" fillId="13" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    INP_1: addXf('<xf numFmtId="166" fontId="5" fillId="13" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    INP_2: addXf('<xf numFmtId="168" fontId="5" fillId="13" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    INP_3: addXf('<xf numFmtId="164" fontId="5" fillId="13" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    // Calculated numeric styles
    NUM0: addXf('<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM1: addXf('<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM2: addXf('<xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM3: addXf('<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM1_BOLD: addXf('<xf numFmtId="166" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM2_BOLD: addXf('<xf numFmtId="168" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM3_BOLD: addXf('<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    UR_PASS: addXf('<xf numFmtId="164" fontId="6" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    UR_WARN: addXf('<xf numFmtId="164" fontId="8" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    UR_FAIL: addXf('<xf numFmtId="164" fontId="7" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    PCT_PASS: addXf('<xf numFmtId="165" fontId="6" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    PCT_WARN: addXf('<xf numFmtId="165" fontId="8" fillId="9" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    PCT_FAIL: addXf('<xf numFmtId="165" fontId="7" fillId="8" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    BADGE_PASS: addXf('<xf numFmtId="0" fontId="6" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    BADGE_FAIL: addXf('<xf numFmtId="0" fontId="7" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    BADGE_WARN: addXf('<xf numFmtId="0" fontId="8" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    BADGE_INFO: addXf('<xf numFmtId="0" fontId="9" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    BANNER_PASS: addXf('<xf numFmtId="0" fontId="11" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    BANNER_FAIL: addXf('<xf numFmtId="0" fontId="11" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    TOTAL_LBL: addXf('<xf numFmtId="0" fontId="1" fillId="12" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>'),
    TOTAL_C: addXf('<xf numFmtId="0" fontId="1" fillId="12" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'),
    TOTAL_UR_PASS: addXf('<xf numFmtId="164" fontId="6" fillId="7" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    TOTAL_UR_FAIL: addXf('<xf numFmtId="164" fontId="7" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    TOTAL_PCT_PASS: addXf('<xf numFmtId="165" fontId="6" fillId="7" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    TOTAL_PCT_FAIL: addXf('<xf numFmtId="165" fontId="7" fillId="8" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>')
  };

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="5">
    <numFmt numFmtId="164" formatCode="0.000"/>
    <numFmt numFmtId="165" formatCode="0.0%"/>
    <numFmt numFmtId="166" formatCode="#,##0.0"/>
    <numFmt numFmtId="167" formatCode="#,##0"/>
    <numFmt numFmtId="168" formatCode="0.00"/>
  </numFmts>
  <fonts count="13">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="9.5"/><color rgb="FFCBD5E1"/><name val="Calibri"/></font>
    <font><b/><sz val="10.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E3A8A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF065F46"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF991B1B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF92400E"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1D4ED8"/><name val="Calibri"/></font>
    <font><i/><sz val="9.5"/><color rgb="FF475569"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="9.5"/><color rgb="FF334155"/><name val="Consolas"/></font>
  </fonts>
  <fills count="14">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF2F2"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF059669"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDC2626"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="medium"><color rgb="FF0F172A"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="medium"><color rgb="FF0F172A"/></top>
      <bottom style="double"><color rgb="FF0F172A"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="${xfs.length}">
    ${xfs.join('\n    ')}
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

  return { S, stylesXml };
}

// ==================== WORKSHEET BUILDER ====================
class SheetBuilder {
  constructor(colWidths) {
    this.colWidths = colWidths;
    this.rows = [];
    this.merges = [];
  }

  nextRowNum() {
    return this.rows.length + 1;
  }

  addRow(cells, height = 20) {
    const r = this.rows.length + 1;
    this.rows.push({ r, height, cells });
    return r;
  }

  addBlankRow(height = 8) {
    return this.addRow([], height);
  }

  addMergedBanner(text, style, colCount = this.colWidths.length, height = 22) {
    const cells = [{ v: text, s: style }];
    for (let i = 1; i < colCount; i++) cells.push({ v: '', s: style });
    const r = this.addRow(cells, height);
    this.merges.push(`A${r}:${colLetter(colCount)}${r}`);
    return r;
  }

  merge(c1, r1, c2, r2) {
    this.merges.push(`${colLetter(c1)}${r1}:${colLetter(c2)}${r2}`);
  }

  toXml(orientation = 'portrait', tabSelected = false) {
    const maxCol = this.colWidths.length;
    const maxRow = Math.max(1, this.rows.length);
    const colsXml = this.colWidths
      .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
      .join('');

    const rowsXml = this.rows.map(row => {
      if (!row.cells.length) {
        return `<row r="${row.r}" ht="${row.height}" customHeight="1"/>`;
      }
      const cellsXml = row.cells.map((cell, idx) => {
        if (!cell) return '';
        const ref = `${colLetter(idx + 1)}${row.r}`;
        const sAttr = cell.s !== undefined ? ` s="${cell.s}"` : '';

        if (cell.f !== undefined) {
          if (cell.t === 'str') {
            return `<c r="${ref}" t="str"${sAttr}><f>${xmlEsc(cell.f)}</f><v>${xmlEsc(cell.v ?? '')}</v></c>`;
          }
          const numVal = Number.isFinite(cell.v) ? cell.v : 0;
          return `<c r="${ref}"${sAttr}><f>${xmlEsc(cell.f)}</f><v>${numVal}</v></c>`;
        }

        if (typeof cell.v === 'number' && Number.isFinite(cell.v)) {
          return `<c r="${ref}"${sAttr}><v>${cell.v}</v></c>`;
        }

        const strVal = String(cell.v ?? '');
        return `<c r="${ref}" t="inlineStr"${sAttr}><is><t xml:space="preserve">${xmlEsc(strVal)}</t></is></c>`;
      }).join('');
      return `<row r="${row.r}" ht="${row.height}" customHeight="1">${cellsXml}</row>`;
    }).join('\n    ');

    const mergesXml = this.merges.length
      ? `<mergeCells count="${this.merges.length}">${this.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';

    const tabAttr = tabSelected ? ' tabSelected="1"' : '';

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <dimension ref="A1:${colLetter(maxCol)}${maxRow}"/>
  <sheetViews><sheetView${tabAttr} workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>
    ${rowsXml}
  </sheetData>
  ${mergesXml}
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/>
  <pageSetup paperSize="9" orientation="${orientation}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  }
}

function getStandardTag(family, forming) {
  if (family === 'WIH' || family === 'WBOX') return 'Welded Plate (HK CoP 2011)';
  if (family === 'UKB' || family === 'UKC' || family === 'UKBP' || family === 'PFC') return 'BS EN 10365 / BS 4-1';
  if (family === 'SHS' || family === 'RHS' || family === 'CHS') {
    return forming === 'CF' ? 'BS EN 10219 (CF)' : 'BS EN 10210 (HF)';
  }
  return 'BS EN 10056-1';
}

function urStyle(S, ur) {
  if (ur > 1.0) return S.UR_FAIL;
  if (ur > 0.85) return S.UR_WARN;
  return S.UR_PASS;
}

function pctStyle(S, ur) {
  if (ur > 1.0) return S.PCT_FAIL;
  if (ur > 0.85) return S.PCT_WARN;
  return S.PCT_PASS;
}

function getLocalDateStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function sanitizeFilenamePart(str, fallback = 'Member') {
  const cleaned = String(str || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/[\s—–-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return (cleaned || fallback).slice(0, 40);
}

// ==================== SHEET 1: FULL-FORMULA STEP-BY-STEP CALC SHEET ====================
function buildCalcSheet(section, res, state, S) {
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const passWord = L('PASS', '通過');
  const failWord = L('FAIL', '不足');
  const exemptWord = L('EXEMPT', '免驗算');
  const naWord = L('N/A', '不適用');
  const overallPassText = L('ADEQUATE — PASS', '驗算通過 — 滿足規範');
  const overallFailText = L('INADEQUATE — FAIL', '驗算不通過 — 截面不足');
  const today = getLocalDateStr();
  const fam = section.family;
  const isComp = state.axialType === 'compression';
  const isWelded = res.material.isWelded;
  const isAngle = fam === 'EA' || fam === 'UA';
  const isHollowRect = fam === 'SHS' || fam === 'RHS';

  // 7-column HK BD-style step-by-step calculation sheet
  // A: Step / Parameter | B: Symbol | C: Engineering Formula / Code Basis | D: Value (Formula/Input) | E: Unit | F: Limit / Cap | G: Status / Ref
  const sb = new SheetBuilder([30, 11, 34, 14, 9, 14, 18]);

  // Helper to add a 7-column step row concisely
  const addStep = (param, sym, formulaDesc, valCell, unit, limCell, statusCell, height = 20) => {
    return sb.addRow([
      { v: param, s: S.TEXT },
      { v: sym, s: S.SYM },
      { v: formulaDesc, s: S.FORMULA_DESC },
      valCell,
      { v: unit, s: S.TEXT_C },
      limCell ?? { v: '—', s: S.TEXT_C },
      statusCell ?? { v: '', s: S.TEXT_C }
    ], height);
  };

  // ==================== HEADER BANNER ====================
  sb.addMergedBanner(
    L('STRUCTURAL STEEL MEMBER DESIGN CALCULATION SHEET (FULL STEP-BY-STEP)', '香港鋼結構構件詳細設計計算書 (全公式自動聯動版)'),
    S.TITLE, 7, 28
  );
  sb.addMergedBanner(
    L(
      'Design Code: Hong Kong Buildings Department — Code of Practice for the Structural Use of Steel 2011 (HKBD CoP Steel 2011)',
      '設計規範：香港屋宇署《鋼結構作業守則 2011》(HKBD CoP Steel 2011)'
    ),
    S.SUBTITLE, 7, 19
  );
  sb.addMergedBanner(
    L(
      'Legend: Blue shaded cells = Editable Inputs; All other numeric & status cells = Live Excel Formulas (auto-recalculates when inputs change).',
      '圖例說明：藍色底格 = 可編輯輸入參數 (Input)；其餘所有數值與結論格均為 Excel 實時公式，修改輸入即可自動重算。'
    ),
    S.NOTE, 7, 19
  );
  sb.addBlankRow(6);

  // ==================== PROJECT & VERDICT OVERVIEW ====================
  sb.addMergedBanner(L('PROJECT & DESIGN VERDICT SUMMARY', '項目資料與設計結果總覽'), S.SEC_HDR, 7, 22);

  const rRef = sb.addRow([
    { v: L('Project / Element Ref', '項目 / 構件編號'), s: S.LABEL },
    { v: state.projectRef || 'Member-1', s: S.INP_TXT_L },
    { v: '', s: S.INP_TXT_L },
    { v: L('Date', '計算日期'), s: S.LABEL },
    { v: today, s: S.TEXT_C },
    { v: L('Standard', '標準'), s: S.LABEL },
    { v: getStandardTag(fam, state.forming), s: S.TEXT_C }
  ], 21);
  sb.merge(2, rRef, 3, rRef);

  const secTitle = `${fam} ${section.name}${['SHS', 'RHS', 'CHS'].includes(fam) ? ` (${state.forming})` : ''}`;
  const rSecMeta = sb.addRow([
    { v: L('Selected Section', '選用型鋼截面'), s: S.LABEL },
    { v: secTitle, s: S.TEXT_BOLD },
    { v: '', s: S.TEXT_BOLD },
    { v: L('Steel Grade', '鋼材等級'), s: S.LABEL },
    { v: res.material.grade, s: S.TEXT_C }, // will patch to formula =D_grade
    { v: L('Section Class', '截面分類'), s: S.LABEL },
    { v: `Class ${res.classification.sectionClass}`, s: res.classification.sectionClass <= 3 ? S.BADGE_PASS : S.BADGE_WARN } // will patch to formula
  ], 21);
  sb.merge(2, rSecMeta, 3, rSecMeta);

  // Overall Verdict Row — patched after Summary Table with live formulas!
  const rVerdict = sb.addRow([
    { v: L('Overall Design Verdict', '總體驗算結論'), s: S.LABEL },
    { v: res.summary.pass ? overallPassText : overallFailText, s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL },
    { v: '', s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL },
    { v: L('Max UR', '最大應力比'), s: S.LABEL },
    { v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
    { v: L('Governing', '控制項目'), s: S.LABEL },
    { v: res.summary.governingCheck, s: S.TEXT_C }
  ], 24);
  sb.merge(2, rVerdict, 3, rVerdict);

  sb.addBlankRow(8);

  // ==================== SECTION A: EDITABLE INPUTS ====================
  sb.addMergedBanner(L('SECTION A. DESIGN INPUTS — ACTIONS, GEOMETRY & MATERIAL (BLUE CELLS = INPUTS)', 'A. 設計輸入參數 — 內力、計算長度與材料 (藍色底格為輸入)'), S.SEC_HDR, 7, 22);
  sb.addRow([
    { v: L('Input Parameter', '輸入參數'), s: S.TBL_HDR },
    { v: L('Symbol', '符號'), s: S.TBL_HDR_C },
    { v: L('Description / Code Basis', '說明 / 規範依據'), s: S.TBL_HDR },
    { v: L('Input / Value', '輸入 / 數值'), s: S.TBL_HDR_R },
    { v: L('Unit', '單位'), s: S.TBL_HDR_C },
    { v: L('Derived Value', '換算數值'), s: S.TBL_HDR_R },
    { v: L('Derived Unit / Note', '換算單位 / 備註'), s: S.TBL_HDR_C }
  ], 22);

  // Material inputs
  const rGrade = addStep(
    L('Steel Grade (S275/S355/S460/Q235/Q345)', '鋼材等級 (S275/S355/S460/Q235/Q345)'),
    'Grade',
    'HK CoP Steel Table 3.2 / Table 3.3',
    { v: res.material.grade, s: S.INP_TXT },
    '—',
    { v: res.material.tableRef, s: S.TEXT_C },
    { v: L('Editable Input', '可編輯輸入'), s: S.BADGE_INFO }
  );
  const rE = addStep(
    L('Modulus of Elasticity', '鋼材彈性模量'),
    'E',
    'Clause 3.1.6 (Standard structural steel)',
    { v: res.material.E, s: S.INP_0 },
    'N/mm²',
    { f: `D${sb.nextRowNum()}/1000`, v: res.material.E / 1000, s: S.NUM1 },
    { v: 'GPa', s: S.TEXT_C }
  );

  // Factored ULS Actions
  const rF = addStep(
    isComp ? L('Factored Axial Compression', '設計軸向壓力 (ULS)') : L('Factored Axial Tension', '設計軸向拉力 (ULS)'),
    isComp ? 'Fc' : 'Ft',
    isComp ? 'Factored ULS axial compression' : 'Factored ULS axial tension',
    { v: +state.F_kN || 0, s: S.INP_1 },
    'kN',
    { f: `D${sb.nextRowNum()}*1000`, v: (+state.F_kN || 0) * 1000, s: S.NUM0 },
    { v: 'N', s: S.TEXT_C }
  );
  const rMx = addStep(
    L('Factored Major Axis Moment', '設計強軸彎矩 (ULS)'),
    'Mx',
    'Major axis bending moment',
    { v: +state.Mx_kNm || 0, s: S.INP_1 },
    'kNm',
    { f: `D${sb.nextRowNum()}*1000000`, v: (+state.Mx_kNm || 0) * 1e6, s: S.NUM0 },
    { v: 'N·mm', s: S.TEXT_C }
  );
  const rMy = addStep(
    L('Factored Minor Axis Moment', '設計弱軸彎矩 (ULS)'),
    'My',
    'Minor axis bending moment',
    { v: +state.My_kNm || 0, s: S.INP_1 },
    'kNm',
    { f: `D${sb.nextRowNum()}*1000000`, v: (+state.My_kNm || 0) * 1e6, s: S.NUM0 },
    { v: 'N·mm', s: S.TEXT_C }
  );
  const rVy = addStep(
    L('Factored Major Axis Shear', '設計強軸剪力 (ULS)'),
    'Vy',
    'Shear parallel to web (y-y)',
    { v: +state.Vy_kN || 0, s: S.INP_1 },
    'kN',
    { f: `D${sb.nextRowNum()}*1000`, v: (+state.Vy_kN || 0) * 1000, s: S.NUM0 },
    { v: 'N', s: S.TEXT_C }
  );
  const rVx = addStep(
    L('Factored Minor Axis Shear', '設計弱軸剪力 (ULS)'),
    'Vx',
    'Shear parallel to flanges (x-x)',
    { v: +state.Vx_kN || 0, s: S.INP_1 },
    'kN',
    { f: `D${sb.nextRowNum()}*1000`, v: (+state.Vx_kN || 0) * 1000, s: S.NUM0 },
    { v: 'N', s: S.TEXT_C }
  );
  const rT = addStep(
    L('Factored Torsion Moment', '設計扭矩 (ULS)'),
    'T',
    'Factored ULS torsional moment (Cl. 8.2.4)',
    { v: +state.T_kNm || 0, s: S.INP_2 },
    'kNm',
    { f: `D${sb.nextRowNum()}*1000000`, v: (+state.T_kNm || 0) * 1e6, s: S.NUM0 },
    { v: 'N·mm', s: S.TEXT_C }
  );

  // Member Length & Buckling Factors
  const rL = addStep(
    L('Member Length', '構件長度'),
    'L',
    'System length between supports',
    { v: +state.L_m || 0, s: S.INP_2 },
    'm',
    { f: `MAX(100,D${sb.nextRowNum()}*1000)`, v: Math.max(100, (+state.L_m || 0) * 1000), s: S.NUM0 },
    { v: 'mm (L_mm)', s: S.TEXT_C }
  );
  const rKx = addStep(
    L('Major Axis Effective Length Factor', '強軸有效長度係數'),
    'k_x',
    'L_Ex = k_x × L_mm (Cl. 8.7.2)',
    { v: +state.kx || 0, s: S.INP_2 },
    '—',
    { f: `D${sb.nextRowNum()}*F${rL}`, v: res.axial.LEx_mm, s: S.NUM0 },
    { v: 'mm (L_Ex)', s: S.TEXT_C }
  );
  const rKy = addStep(
    L('Minor Axis Effective Length Factor', '弱軸有效長度係數'),
    'k_y',
    'L_Ey = k_y × L_mm (Cl. 8.7.2)',
    { v: +state.ky || 0, s: S.INP_2 },
    '—',
    { f: `D${sb.nextRowNum()}*F${rL}`, v: res.axial.LEy_mm, s: S.NUM0 },
    { v: 'mm (L_Ey)', s: S.TEXT_C }
  );
  const rKlt = addStep(
    L('LTB Effective Length Factor', '側扭有效長度係數'),
    'k_LT',
    'L_E = k_LT × L_mm (Cl. 8.3.5.2)',
    { v: +state.kLT || 0, s: S.INP_2 },
    '—',
    { f: `D${sb.nextRowNum()}*F${rL}`, v: res.ltb.LE_mm, s: S.NUM0 },
    { v: 'mm (L_E)', s: S.TEXT_C }
  );
  const rMlt = addStep(
    L('LTB Equivalent Moment Factor', '側扭等效均勻彎矩係數'),
    'm_LT',
    'Table 8.4 (0.44 to 1.0)',
    { v: +state.mLT || 0, s: S.INP_3 },
    '—',
    { v: '—', s: S.TEXT_C },
    { v: 'Table 8.4', s: S.TEXT_C }
  );
  const rMxFac = addStep(
    L('Major Axis Moment Factor', '強軸等效彎矩係數'),
    'm_x',
    'Table 8.9 (Combined bending)',
    { v: +state.mx || 0, s: S.INP_2 },
    '—',
    { v: '—', s: S.TEXT_C },
    { v: 'Table 8.9', s: S.TEXT_C }
  );
  const rMyFac = addStep(
    L('Minor Axis Moment Factor', '弱軸等效彎矩係數'),
    'm_y',
    'Table 8.9 (Combined bending)',
    { v: +state.my || 0, s: S.INP_2 },
    '—',
    { v: '—', s: S.TEXT_C },
    { v: 'Table 8.9', s: S.TEXT_C }
  );

  // SLS Inputs
  const slsTypeLabel = (SLS_LABELS[state.lang] || SLS_LABELS.en)[state.slsType] || state.slsType;
  const rSlsLoad = addStep(
    L('SLS Imposed Load (Unfactored)', 'SLS 活荷載標準值'),
    state.slsType === 'simple_pt' ? 'P_sls' : 'w_sls',
    slsTypeLabel,
    { v: +state.slsLoad || 0, s: S.INP_2 },
    state.slsType === 'simple_pt' ? 'kN' : 'kN/m',
    { v: '—', s: S.TEXT_C },
    { v: 'Section 5.2', s: S.TEXT_C }
  );
  const rSlsDiv = addStep(
    L('SLS Deflection Limit Divisor', 'SLS 撓度限值分母'),
    'L / div',
    'Allowable δ_lim = L_mm / div (Table 5.1)',
    { v: +state.slsLimitDiv || 360, s: S.INP_0 },
    '—',
    { f: `F${rL}/D${sb.nextRowNum()}`, v: res.sls.deltaLim_mm, s: S.NUM2 },
    { v: 'mm (δ_lim)', s: S.TEXT_C }
  );

  sb.addBlankRow(8);

  // ==================== SECTION B: SECTION PROPERTIES ====================
  sb.addMergedBanner(L('SECTION B. SECTION GEOMETRY & PROPERTIES (BLUE = CATALOGUE / PLATE INPUTS)', 'B. 截面幾何與力學特性 (藍色為型鋼庫／鋼板輸入，其餘為自動換算公式)'), S.SEC_HDR, 7, 22);
  sb.addRow([
    { v: L('Section Property', '截面參數'), s: S.TBL_HDR },
    { v: L('Symbol', '符號'), s: S.TBL_HDR_C },
    { v: L('Formula / Basis', '公式 / 來源'), s: S.TBL_HDR },
    { v: L('Value', '數值'), s: S.TBL_HDR_R },
    { v: L('Unit', '單位'), s: S.TBL_HDR_C },
    { v: L('SI (mm) Value', '毫米制換算'), s: S.TBL_HDR_R },
    { v: L('SI Unit / Note', '單位 / 備註'), s: S.TBL_HDR_C }
  ], 22);

  const rD = addStep(L('Overall Depth', '截面高度'), 'D', 'Section catalogue / plate input', { v: section.D, s: S.INP_1 }, 'mm', { v: '—', s: S.TEXT_C }, { v: fam, s: S.TEXT_C });
  const rB = addStep(L('Overall Width', '截面寬度'), 'B', 'Section catalogue / plate input', { v: section.B, s: S.INP_1 }, 'mm', { v: '—', s: S.TEXT_C }, { v: fam, s: S.TEXT_C });
  const rTw = addStep(L('Web / Wall Thickness', '腹板 / 管壁厚度'), 't (tw)', 'Section catalogue / plate input', { v: section.t, s: S.INP_1 }, 'mm', { v: '—', s: S.TEXT_C }, { v: '', s: S.TEXT_C });
  const rTf = addStep(L('Flange Thickness', '翼緣厚度'), 'T (Tf)', 'Section catalogue / plate input', { v: section.T, s: S.INP_1 }, 'mm', { v: '—', s: S.TEXT_C }, { v: '', s: S.TEXT_C });
  const rRad = addStep(
    isWelded ? L('Fillet Weld Leg Size', '角焊縫尺寸') : L('Root / Outer Corner Radius', '圓角半徑'),
    isWelded ? 'sw' : 'r',
    isWelded ? 'Fillet weld leg (web-to-flange)' : 'Rolled root / hollow outer corner radius',
    { v: isWelded ? (section.sw ?? 0) : section.r, s: S.INP_1 },
    'mm',
    { v: '—', s: S.TEXT_C },
    { v: '', s: S.TEXT_C }
  );

  // Derived geometry formulas!
  const rTmax = addStep(
    L('Controlling Thickness', '控制板厚'),
    't_max',
    '= MAX(t, T)',
    { f: `MAX(D${rTw},D${rTf})`, v: section.tMax, s: S.NUM1_BOLD },
    'mm',
    { v: '—', s: S.TEXT_C },
    { v: 'Table 3.2/3.3', s: S.TEXT_C }
  );

  // Clear web depth d formula
  let dFormula, dDesc, dVal;
  if (fam === 'UKB' || fam === 'UKC' || fam === 'UKBP' || fam === 'PFC') {
    dFormula = `D${rD}-2*(D${rTf}+D${rRad})`;
    dDesc = '= D − 2·(T + r)';
    dVal = section.d;
  } else if (fam === 'WIH' || fam === 'WBOX') {
    dFormula = `D${rD}-2*D${rTf}`;
    dDesc = '= D − 2·Tf';
    dVal = section.d;
  } else if (isHollowRect) {
    if (state.forming === 'CF') {
      dFormula = `MAX(D${rTw},D${rD}-2*D${rRad})`;
      dDesc = '= MAX(t, D − 2·ro) (CF EN 10219)';
    } else {
      dFormula = `MAX(D${rTw},D${rD}-3*D${rTw})`;
      dDesc = '= MAX(t, D − 3·t) (HF EN 10210)';
    }
    dVal = section.d;
  } else {
    dFormula = `D${rD}`;
    dDesc = '= D';
    dVal = section.d;
  }
  const rDepthClear = addStep(
    L('Clear Web / Flat Depth', '腹板淨高 / 平板高度'),
    'd',
    dDesc,
    { f: dFormula, v: dVal, s: S.NUM1 },
    'mm',
    { v: '—', s: S.TEXT_C },
    { v: 'Section 7 / 8', s: S.TEXT_C }
  );

  // Flange outstand / flat width b formula
  let bFormula, bDesc, bVal;
  if (fam === 'UKB' || fam === 'UKC' || fam === 'UKBP') {
    bFormula = `D${rB}/2`;
    bDesc = '= B / 2 (Rolled outstand)';
    bVal = section.B / 2;
  } else if (fam === 'PFC') {
    bFormula = `D${rB}`;
    bDesc = '= B (Channel flange)';
    bVal = section.B;
  } else if (fam === 'WIH') {
    bFormula = `(D${rB}-D${rTw})/2`;
    bDesc = '= (B − tw) / 2 (Welded outstand)';
    bVal = section.b_outstand || (section.B - section.t) / 2;
  } else if (fam === 'WBOX') {
    bFormula = `D${rB}-2*D${rTw}`;
    bDesc = '= B − 2·tw (Internal box flange)';
    bVal = section.b_flat || (section.B - 2 * section.t);
  } else if (isHollowRect) {
    if (state.forming === 'CF') {
      bFormula = `MAX(D${rTw},D${rB}-2*D${rRad})`;
      bDesc = '= MAX(t, B − 2·ro) (CF flat width)';
    } else {
      bFormula = `MAX(D${rTw},D${rB}-3*D${rTw})`;
      bDesc = '= MAX(t, B − 3·t) (HF flat width)';
    }
    bVal = section.b_flat || (section.B - 3 * section.t);
  } else {
    bFormula = `D${rB}`;
    bDesc = '= B';
    bVal = section.B;
  }
  const rFlangeB = addStep(
    L('Flange Outstand / Flat Width', '翼緣外伸 / 平板寬度'),
    'b',
    bDesc,
    { f: bFormula, v: +bVal.toFixed(2), s: S.NUM1 },
    'mm',
    { v: '—', s: S.TEXT_C },
    { v: 'Table 7.1/7.2', s: S.TEXT_C }
  );

  // Section mechanical properties:
  // For WIH & WBOX, ALL geometric properties are 100% LIVE FORMULAS from plate inputs (D, B, tw, Tf)!
  // For symmetric standard sections, Zx, Zy, rx, ry, Mass are live formulas from (D, B, A, Ix, Iy).
  const isSymm = fam === 'UKB' || fam === 'UKC' || fam === 'UKBP' || isHollowRect || fam === 'CHS';
  let rArea, rMass, rIx, rIy, rRx, rRy, rRv, rZx, rZy, rSx, rSy, rJ, rU, rX;

  if (fam === 'WIH') {
    rArea = addStep(L('Cross-Section Area', '截面面積'), 'A', '= (2·B·Tf + d·tw) / 100', { f: `(2*D${rB}*D${rTf}+D${rDepthClear}*D${rTw})/100`, v: section.A, s: S.NUM2_BOLD }, 'cm²', { f: `D${sb.nextRowNum()}*100`, v: section.A * 100, s: S.NUM0 }, { v: 'mm² (A_mm2)', s: S.TEXT_C });
    rMass = addStep(L('Unit Mass', '每米重量'), 'm', '= A × 0.785 (ρ = 7850 kg/m³)', { f: `D${rArea}*0.785`, v: section.mass, s: S.NUM1 }, 'kg/m', { v: '—', s: S.TEXT_C }, { v: 'Formula', s: S.TEXT_C });
    rIx = addStep(L('Second Moment of Area (Major)', '強軸慣性矩'), 'I_x', '= [2·(B·Tf³/12 + B·Tf·((D−Tf)/2)²) + tw·d³/12] / 10⁴', { f: `(2*(D${rB}*D${rTf}^3/12+D${rB}*D${rTf}*((D${rD}-D${rTf})/2)^2)+D${rTw}*D${rDepthClear}^3/12)/10000`, v: section.Ix, s: S.NUM1_BOLD }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.Ix * 1e4, s: S.NUM0 }, { v: 'mm⁴ (Ix_mm4)', s: S.TEXT_C });
    rIy = addStep(L('Second Moment of Area (Minor)', '弱軸慣性矩'), 'I_y', '= [2·(Tf·B³/12) + d·tw³/12] / 10⁴', { f: `(2*(D${rTf}*D${rB}^3/12)+D${rDepthClear}*D${rTw}^3/12)/10000`, v: section.Iy, s: S.NUM1_BOLD }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.Iy * 1e4, s: S.NUM0 }, { v: 'mm⁴ (Iy_mm4)', s: S.TEXT_C });
    rRx = addStep(L('Radius of Gyration (Major)', '強軸迴轉半徑'), 'r_x', '= √(Ix / A)', { f: `SQRT(D${rIx}/D${rArea})`, v: section.rx, s: S.NUM2 }, 'cm', { f: `D${sb.nextRowNum()}*10`, v: section.rx * 10, s: S.NUM1 }, { v: 'mm (rx_mm)', s: S.TEXT_C });
    rRy = addStep(L('Radius of Gyration (Minor)', '弱軸迴轉半徑'), 'r_y', '= √(Iy / A)', { f: `SQRT(D${rIy}/D${rArea})`, v: section.ry, s: S.NUM2 }, 'cm', { f: `D${sb.nextRowNum()}*10`, v: section.ry * 10, s: S.NUM1 }, { v: 'mm (ry_mm)', s: S.TEXT_C });
    rRv = rRy;
    rZx = addStep(L('Elastic Section Modulus (Major)', '強軸彈性模量'), 'Z_x', '= (Ix_mm4 / (D / 2)) / 1000', { f: `(F${rIx}/(D${rD}/2))/1000`, v: section.Zx, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zx * 1e3, s: S.NUM0 }, { v: 'mm³ (Zx_mm3)', s: S.TEXT_C });
    rZy = addStep(L('Elastic Section Modulus (Minor)', '弱軸彈性模量'), 'Z_y', '= (Iy_mm4 / (B / 2)) / 1000', { f: `(F${rIy}/(D${rB}/2))/1000`, v: section.Zy, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zy * 1e3, s: S.NUM0 }, { v: 'mm³ (Zy_mm3)', s: S.TEXT_C });
    rSx = addStep(L('Plastic Section Modulus (Major)', '強軸塑性模量'), 'S_x', '= 2·[B·Tf·(D−Tf)/2 + tw·d²/8] / 1000', { f: `2*(D${rB}*D${rTf}*((D${rD}-D${rTf})/2)+D${rTw}*D${rDepthClear}^2/8)/1000`, v: section.Sx, s: S.NUM1_BOLD }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Sx * 1e3, s: S.NUM0 }, { v: 'mm³ (Sx_mm3)', s: S.TEXT_C });
    rSy = addStep(L('Plastic Section Modulus (Minor)', '弱軸塑性模量'), 'S_y', '= [2·Tf·B²/4 + d·tw²/4] / 1000', { f: `(2*D${rTf}*D${rB}^2/4+D${rDepthClear}*D${rTw}^2/4)/1000`, v: section.Sy, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Sy * 1e3, s: S.NUM0 }, { v: 'mm³ (Sy_mm3)', s: S.TEXT_C });
    rJ = addStep(L('Torsional Constant (St. Venant)', '抗扭慣性矩'), 'J', '= (1/3)·(2·B·Tf³ + d·tw³) / 10⁴', { f: `((1/3)*(2*D${rB}*D${rTf}^3+D${rDepthClear}*D${rTw}^3))/10000`, v: section.J, s: S.NUM2 }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.J * 1e4, s: S.NUM0 }, { v: 'mm⁴ (J_mm4)', s: S.TEXT_C });
    rU = addStep(L('Buckling Parameter', '屈曲係數'), 'u', '= [4·Sx²·(1−Iy/Ix) / (A²·(D−Tf)²)]^0.25', { f: `((4*F${rSx}^2*MAX(0.01,1-F${rIy}/F${rIx}))/(F${rArea}^2*(D${rD}-D${rTf})^2))^0.25`, v: section.u, s: S.NUM3 }, '—', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.3.5', s: S.TEXT_C });
    rX = addStep(L('Torsional Index', '抗扭指數'), 'x', '= 0.566·(D−Tf)·√(A_mm2 / J_mm4)', { f: `0.566*(D${rD}-D${rTf})*SQRT(F${rArea}/F${rJ})`, v: section.x, s: S.NUM1 }, '—', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.3.5', s: S.TEXT_C });
  } else if (fam === 'WBOX') {
    rArea = addStep(L('Cross-Section Area', '截面面積'), 'A', '= (2·B·Tf + 2·d·tw) / 100', { f: `(2*D${rB}*D${rTf}+2*D${rDepthClear}*D${rTw})/100`, v: section.A, s: S.NUM2_BOLD }, 'cm²', { f: `D${sb.nextRowNum()}*100`, v: section.A * 100, s: S.NUM0 }, { v: 'mm² (A_mm2)', s: S.TEXT_C });
    rMass = addStep(L('Unit Mass', '每米重量'), 'm', '= A × 0.785 (ρ = 7850 kg/m³)', { f: `D${rArea}*0.785`, v: section.mass, s: S.NUM1 }, 'kg/m', { v: '—', s: S.TEXT_C }, { v: 'Formula', s: S.TEXT_C });
    rIx = addStep(L('Second Moment of Area (Major)', '強軸慣性矩'), 'I_x', '= [(B·D³ − b·d³) / 12] / 10⁴', { f: `((D${rB}*D${rD}^3-D${rFlangeB}*D${rDepthClear}^3)/12)/10000`, v: section.Ix, s: S.NUM1_BOLD }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.Ix * 1e4, s: S.NUM0 }, { v: 'mm⁴ (Ix_mm4)', s: S.TEXT_C });
    rIy = addStep(L('Second Moment of Area (Minor)', '弱軸慣性矩'), 'I_y', '= [(D·B³ − d·b³) / 12] / 10⁴', { f: `((D${rD}*D${rB}^3-D${rDepthClear}*D${rFlangeB}^3)/12)/10000`, v: section.Iy, s: S.NUM1_BOLD }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.Iy * 1e4, s: S.NUM0 }, { v: 'mm⁴ (Iy_mm4)', s: S.TEXT_C });
    rRx = addStep(L('Radius of Gyration (Major)', '強軸迴轉半徑'), 'r_x', '= √(Ix / A)', { f: `SQRT(D${rIx}/D${rArea})`, v: section.rx, s: S.NUM2 }, 'cm', { f: `D${sb.nextRowNum()}*10`, v: section.rx * 10, s: S.NUM1 }, { v: 'mm (rx_mm)', s: S.TEXT_C });
    rRy = addStep(L('Radius of Gyration (Minor)', '弱軸迴轉半徑'), 'r_y', '= √(Iy / A)', { f: `SQRT(D${rIy}/D${rArea})`, v: section.ry, s: S.NUM2 }, 'cm', { f: `D${sb.nextRowNum()}*10`, v: section.ry * 10, s: S.NUM1 }, { v: 'mm (ry_mm)', s: S.TEXT_C });
    rRv = rRy;
    rZx = addStep(L('Elastic Section Modulus (Major)', '強軸彈性模量'), 'Z_x', '= (Ix_mm4 / (D / 2)) / 1000', { f: `(F${rIx}/(D${rD}/2))/1000`, v: section.Zx, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zx * 1e3, s: S.NUM0 }, { v: 'mm³ (Zx_mm3)', s: S.TEXT_C });
    rZy = addStep(L('Elastic Section Modulus (Minor)', '弱軸彈性模量'), 'Z_y', '= (Iy_mm4 / (B / 2)) / 1000', { f: `(F${rIy}/(D${rB}/2))/1000`, v: section.Zy, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zy * 1e3, s: S.NUM0 }, { v: 'mm³ (Zy_mm3)', s: S.TEXT_C });
    rSx = addStep(L('Plastic Section Modulus (Major)', '強軸塑性模量'), 'S_x', '= [(B·D² − b·d²) / 4] / 1000', { f: `((D${rB}*D${rD}^2-D${rFlangeB}*D${rDepthClear}^2)/4)/1000`, v: section.Sx, s: S.NUM1_BOLD }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Sx * 1e3, s: S.NUM0 }, { v: 'mm³ (Sx_mm3)', s: S.TEXT_C });
    rSy = addStep(L('Plastic Section Modulus (Minor)', '弱軸塑性模量'), 'S_y', '= [(D·B² − d·b²) / 4] / 1000', { f: `((D${rD}*D${rB}^2-D${rDepthClear}*D${rFlangeB}^2)/4)/1000`, v: section.Sy, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Sy * 1e3, s: S.NUM0 }, { v: 'mm³ (Sy_mm3)', s: S.TEXT_C });
    rJ = addStep(L('Torsional Constant (Bredt-Batho)', '抗扭慣性矩 (閉口箱)'), 'J', '= [2·(B−tw)²·(D−Tf)² / ((B−tw)/Tf + (D−Tf)/tw)] / 10⁴', { f: `(2*(D${rB}-D${rTw})^2*(D${rD}-D${rTf})^2/((D${rB}-D${rTw})/D${rTf}+(D${rD}-D${rTf})/D${rTw}))/10000`, v: section.J, s: S.NUM1 }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.J * 1e4, s: S.NUM0 }, { v: 'mm⁴ (J_mm4)', s: S.TEXT_C });
    rU = addStep(L('Buckling Parameter', '屈曲係數'), 'u', 'Closed box parameter', { v: section.u || 0.9, s: S.INP_3 }, '—', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.3.5', s: S.TEXT_C });
    rX = addStep(L('Torsional Index', '抗扭指數'), 'x', '= 0.566·(D−Tf)·√(A_mm2 / J_mm4)', { f: `0.566*(D${rD}-D${rTf})*SQRT(F${rArea}/F${rJ})`, v: section.x, s: S.NUM1 }, '—', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.3.5', s: S.TEXT_C });
  } else {
    rArea = addStep(L('Cross-Section Area', '截面面積'), 'A', 'Catalogue section input', { v: section.A, s: S.INP_2 }, 'cm²', { f: `D${sb.nextRowNum()}*100`, v: section.A * 100, s: S.NUM0 }, { v: 'mm² (A_mm2)', s: S.TEXT_C });
    rMass = addStep(L('Unit Mass', '每米重量'), 'm', '= A × 0.785 (ρ = 7850 kg/m³)', { f: `D${rArea}*0.785`, v: section.mass, s: S.NUM1 }, 'kg/m', { v: '—', s: S.TEXT_C }, { v: 'Formula', s: S.TEXT_C });
    rIx = addStep(L('Second Moment of Area (Major)', '強軸慣性矩'), 'I_x', 'Catalogue section input', { v: section.Ix, s: S.INP_1 }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.Ix * 1e4, s: S.NUM0 }, { v: 'mm⁴ (Ix_mm4)', s: S.TEXT_C });
    rIy = addStep(L('Second Moment of Area (Minor)', '弱軸慣性矩'), 'I_y', 'Catalogue section input', { v: section.Iy, s: S.INP_1 }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.Iy * 1e4, s: S.NUM0 }, { v: 'mm⁴ (Iy_mm4)', s: S.TEXT_C });
    rRx = addStep(L('Radius of Gyration (Major)', '強軸迴轉半徑'), 'r_x', '= √(Ix / A)', { f: `SQRT(D${rIx}/D${rArea})`, v: section.rx, s: S.NUM2 }, 'cm', { f: `D${sb.nextRowNum()}*10`, v: section.rx * 10, s: S.NUM1 }, { v: 'mm (rx_mm)', s: S.TEXT_C });
    rRy = addStep(L('Radius of Gyration (Minor)', '弱軸迴轉半徑'), 'r_y', '= √(Iy / A)', { f: `SQRT(D${rIy}/D${rArea})`, v: section.ry, s: S.NUM2 }, 'cm', { f: `D${sb.nextRowNum()}*10`, v: section.ry * 10, s: S.NUM1 }, { v: 'mm (ry_mm)', s: S.TEXT_C });
    rRv = rRy;
    if (isAngle && section.rv) {
      rRv = addStep(L('Minor Principal Radius of Gyration', '弱主軸迴轉半徑 (角鋼)'), 'r_v', 'Single angle catalogue input', { v: section.rv, s: S.INP_2 }, 'cm', { f: `D${sb.nextRowNum()}*10`, v: section.rv * 10, s: S.NUM1 }, { v: 'mm (rv_mm)', s: S.TEXT_C });
    }
    rZx = isSymm
      ? addStep(L('Elastic Section Modulus (Major)', '強軸彈性模量'), 'Z_x', '= (Ix_mm4 / (D / 2)) / 1000', { f: `(F${rIx}/(D${rD}/2))/1000`, v: section.Zx, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zx * 1e3, s: S.NUM0 }, { v: 'mm³ (Zx_mm3)', s: S.TEXT_C })
      : addStep(L('Elastic Section Modulus (Major)', '強軸彈性模量'), 'Z_x', 'Catalogue section input', { v: section.Zx, s: S.INP_1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zx * 1e3, s: S.NUM0 }, { v: 'mm³ (Zx_mm3)', s: S.TEXT_C });
    rZy = isSymm
      ? addStep(L('Elastic Section Modulus (Minor)', '弱軸彈性模量'), 'Z_y', '= (Iy_mm4 / (B / 2)) / 1000', { f: `(F${rIy}/(D${rB}/2))/1000`, v: section.Zy, s: S.NUM1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zy * 1e3, s: S.NUM0 }, { v: 'mm³ (Zy_mm3)', s: S.TEXT_C })
      : addStep(L('Elastic Section Modulus (Minor)', '弱軸彈性模量'), 'Z_y', 'Catalogue section input', { v: section.Zy, s: S.INP_1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Zy * 1e3, s: S.NUM0 }, { v: 'mm³ (Zy_mm3)', s: S.TEXT_C });
    rSx = addStep(L('Plastic Section Modulus (Major)', '強軸塑性模量'), 'S_x', 'Catalogue section input', { v: section.Sx, s: S.INP_1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Sx * 1e3, s: S.NUM0 }, { v: 'mm³ (Sx_mm3)', s: S.TEXT_C });
    rSy = addStep(L('Plastic Section Modulus (Minor)', '弱軸塑性模量'), 'S_y', 'Catalogue section input', { v: section.Sy, s: S.INP_1 }, 'cm³', { f: `D${sb.nextRowNum()}*1000`, v: section.Sy * 1e3, s: S.NUM0 }, { v: 'mm³ (Sy_mm3)', s: S.TEXT_C });
    rJ = addStep(L('Torsional Constant', '抗扭慣性矩'), 'J', 'Catalogue section input', { v: section.J, s: S.INP_2 }, 'cm⁴', { f: `D${sb.nextRowNum()}*10000`, v: section.J * 1e4, s: S.NUM0 }, { v: 'mm⁴ (J_mm4)', s: S.TEXT_C });
    rU = addStep(L('Buckling Parameter', '屈曲係數'), 'u', 'Catalogue section input', { v: section.u || 0.9, s: S.INP_3 }, '—', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.3.5', s: S.TEXT_C });
    rX = addStep(L('Torsional Index', '抗扭指數'), 'x', 'Catalogue section input', { v: section.x || 20, s: S.INP_1 }, '—', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.3.5', s: S.TEXT_C });
  }

  sb.addBlankRow(8);

  // ==================== SECTION C: STEP-BY-STEP CALCULATIONS ====================
  sb.addMergedBanner(L('SECTION C. STEP-BY-STEP DESIGN CALCULATIONS (100% LIVE EXCEL FORMULAS)', 'C. 逐條詳細規範驗算步驟 (所有計算格均為實時 Excel 公式)'), S.SEC_HDR, 7, 22);
  sb.addRow([
    { v: L('Calculation Step / Parameter', '計算步驟 / 參數'), s: S.TBL_HDR },
    { v: L('Symbol', '符號'), s: S.TBL_HDR_C },
    { v: L('Engineering Formula / Basis', '工程公式 / 依據'), s: S.TBL_HDR },
    { v: L('Calculated Value', '計算數值'), s: S.TBL_HDR_R },
    { v: L('Unit', '單位'), s: S.TBL_HDR_C },
    { v: L('Limit / Capacity', '限值 / 承載力'), s: S.TBL_HDR_R },
    { v: L('Status / Clause', '結論 / 條文'), s: S.TBL_HDR_C }
  ], 22);

  // -------------------- STEP 1: MATERIAL & DESIGN STRENGTH --------------------
  const m = res.material;
  sb.addMergedBanner(`1. ${L('MATERIAL DESIGN STRENGTH & PARAMETER', '材料設計強度與係數')} — Section 3.1 (${m.tableRef})`, S.CHK_HDR, 7, 20);

  // Full live Excel Table 3.2 & Table 3.3 lookup formula!
  const pyFormula =
    `IF(D${rGrade}="S275",IF(D${rTmax}<=16,275,IF(D${rTmax}<=40,265,IF(D${rTmax}<=63,255,IF(D${rTmax}<=80,245,IF(D${rTmax}<=100,235,225))))),` +
    `IF(D${rGrade}="S355",IF(D${rTmax}<=16,355,IF(D${rTmax}<=40,345,IF(D${rTmax}<=63,335,IF(D${rTmax}<=80,325,IF(D${rTmax}<=100,315,295))))),` +
    `IF(D${rGrade}="S460",IF(D${rTmax}<=16,460,IF(D${rTmax}<=40,440,IF(D${rTmax}<=63,430,IF(D${rTmax}<=80,410,IF(D${rTmax}<=100,400,380))))),` +
    `IF(D${rGrade}="Q235",IF(D${rTmax}<=16,215,IF(D${rTmax}<=40,205,IF(D${rTmax}<=60,200,190))),` +
    `IF(D${rGrade}="Q345",IF(D${rTmax}<=16,310,IF(D${rTmax}<=35,295,IF(D${rTmax}<=50,265,250))),275)))))`;

  const rPy = addStep(
    L('Design Strength (Table 3.2 / 3.3 Lookup)', '鋼材設計強度 (表 3.2 / 3.3 查表)'),
    'p_y',
    'f(Grade, t_max) per Table 3.2 / 3.3',
    { f: pyFormula, v: m.py, s: S.NUM1_BOLD },
    'N/mm²',
    { f: `D${rTmax}`, v: m.tMax, s: S.NUM1 },
    { v: 't_max (mm)', s: S.TEXT_C }
  );
  const rEps = addStep(
    L('Material Strength Parameter', '材料強度係數'),
    'ε',
    '= √(275 / p_y)',
    { f: `SQRT(275/D${rPy})`, v: m.eps, s: S.NUM3_BOLD },
    '—',
    { v: '—', s: S.TEXT_C },
    { v: 'Section 7', s: S.TEXT_C }
  );

  // -------------------- STEP 2: SECTION CLASSIFICATION --------------------
  const cls = res.classification;
  sb.addMergedBanner(`2. ${L('SECTION CLASSIFICATION (LOCAL BUCKLING)', '截面局部屈曲分類')} — Section 7 (${cls.tableRef})`, S.CHK_HDR, 7, 20);

  const rR2 = addStep(
    L('Section Axial Stress Ratio', '截面軸壓應力比'),
    'r₂',
    isComp ? '= MIN(1, MAX(-1, Fc×1000 / (A_mm2 × p_y)))' : '= 0 (Tension)',
    isComp
      ? { f: `IF(D${rF}>0,MIN(1,MAX(-1,(D${rF}*1000)/(F${rArea}*D${rPy}))),0)`, v: cls.r2, s: S.NUM3 }
      : { f: `0*D${rF}`, v: 0, s: S.NUM3 },
    '—',
    { v: '[-1, 1]', s: S.TEXT_C },
    { v: 'Cl. 7.3', s: S.TEXT_C }
  );

  // Web stress ratio r1
  let r1Formula = `0*D${rF}`;
  let r1Desc = '= 0 (Not applicable)';
  if (isComp && (fam === 'UKB' || fam === 'UKC' || fam === 'UKBP' || fam === 'PFC' || fam === 'WIH')) {
    r1Formula = `IF(D${rF}>0,MIN(1,(D${rF}*1000)/(D${rDepthClear}*D${rTw}*D${rPy})),0)`;
    r1Desc = '= MIN(1, Fc×1000 / (d × t × p_y))';
  } else if (isComp && (fam === 'WBOX' || isHollowRect)) {
    r1Formula = `IF(D${rF}>0,MIN(1,(D${rF}*1000)/(2*D${rDepthClear}*D${rTw}*D${rPy})),0)`;
    r1Desc = '= MIN(1, Fc×1000 / (2·d × t × p_y))';
  }
  const rR1 = addStep(
    L('Web Axial Stress Ratio', '腹板軸壓應力比'),
    'r₁',
    r1Desc,
    { f: r1Formula, v: cls.r1, s: S.NUM3 },
    '—',
    { v: '≤ 1.0', s: S.TEXT_C },
    { v: 'Cl. 7.3', s: S.TEXT_C }
  );

  // Build live formulas for EVERY element's ratio, limits (Class 1 / 2 / 3), element class, and over-slender ratio!
  const elClsRows = [];
  const elOverRows = [];

  const addElementClassification = (elObj, ratioFormula, ratioDesc, l1F, l1Desc, l2F, l2Desc, l3F, l3Desc) => {
    const rRat = addStep(
      `${elObj.label} — ${L('Slenderness Ratio', '寬厚比')}`,
      'ratio',
      ratioDesc,
      { f: ratioFormula, v: elObj.ratio, s: S.NUM2_BOLD },
      '—',
      { v: '—', s: S.TEXT_C },
      { v: cls.tableRef, s: S.TEXT_C }
    );
    const rL1 = addStep(`  ↳ ${L('Class 1 Limit (Plastic)', '第 1 類限值 (塑性)')}`, 'lim₁', l1Desc, { f: l1F, v: elObj.lim1, s: S.NUM2 }, '—', { f: `D${rRat}`, v: elObj.ratio, s: S.NUM2 }, { f: `IF(D${rRat}<=D${sb.nextRowNum()},"≤ lim1 (Cl.1)","> lim1")`, t: 'str', v: elObj.ratio <= elObj.lim1 ? '≤ lim1 (Cl.1)' : '> lim1', s: S.TEXT_C });
    const rL2 = addStep(`  ↳ ${L('Class 2 Limit (Compact)', '第 2 類限值 (緊密)')}`, 'lim₂', l2Desc, { f: l2F, v: elObj.lim2, s: S.NUM2 }, '—', { f: `D${rRat}`, v: elObj.ratio, s: S.NUM2 }, { f: `IF(D${rRat}<=D${sb.nextRowNum()},"≤ lim2 (Cl.2)","> lim2")`, t: 'str', v: elObj.ratio <= elObj.lim2 ? '≤ lim2 (Cl.2)' : '> lim2', s: S.TEXT_C });
    const rL3 = addStep(`  ↳ ${L('Class 3 Limit (Semi-compact)', '第 3 類限值 (半緊密)')}`, 'lim₃', l3Desc, { f: l3F, v: elObj.lim3, s: S.NUM2 }, '—', { f: `D${rRat}`, v: elObj.ratio, s: S.NUM2 }, { f: `IF(D${rRat}<=D${sb.nextRowNum()},"≤ lim3 (Cl.3)","> lim3 (Cl.4)")`, t: 'str', v: elObj.ratio <= elObj.lim3 ? '≤ lim3 (Cl.3)' : '> lim3 (Cl.4)', s: S.TEXT_C });
    const rElCls = addStep(
      `  ↳ ${L('Element Classification', '板件截面分類')}`,
      'Class',
      '= IF(ratio≤lim₁, 1, IF(ratio≤lim₂, 2, IF(ratio≤lim₃, 3, 4)))',
      { f: `IF(D${rRat}<=D${rL1},1,IF(D${rRat}<=D${rL2},2,IF(D${rRat}<=D${rL3},3,4)))`, v: elObj.cls, s: elObj.cls <= 3 ? S.BADGE_PASS : S.BADGE_WARN },
      'Class',
      { f: `IF(D${sb.nextRowNum()}=4,D${rRat}/D${rL3},1)`, v: elObj.overRatio, s: S.NUM3 },
      { v: L('Over-slender ratio', '超限比值'), s: S.TEXT_C }
    );
    elClsRows.push(`D${rElCls}`);
    elOverRows.push(`F${rElCls}`);
  };

  // Pure compression Excel condition: AND(Fc>0.001, ABS(Mx)<=0.001, ABS(My)<=0.001)
  const pureCompCond = isComp
    ? `AND(D${rF}>0.001,ABS(D${rMx})<=0.001,ABS(D${rMy})<=0.001)`
    : 'FALSE';

  if (fam === 'UKB' || fam === 'UKC' || fam === 'UKBP' || fam === 'PFC') {
    addElementClassification(
      cls.elements[0],
      `D${rFlangeB}/D${rTf}`, '= b / T',
      `9*D${rEps}`, '= 9·ε',
      `10*D${rEps}`, '= 10·ε',
      `15*D${rEps}`, '= 15·ε'
    );
    addElementClassification(
      cls.elements[1],
      `D${rDepthClear}/D${rTw}`, '= d / t',
      `IF(${pureCompCond},40*D${rEps},MAX(40*D${rEps},80*D${rEps}/(1+D${rR1})))`, 'max(40ε, 80ε/(1+r₁)) or 40ε',
      `IF(${pureCompCond},40*D${rEps},MAX(40*D${rEps},100*D${rEps}/(1+D${rR1})))`, 'max(40ε, 100ε/(1+r₁)) or 40ε',
      `IF(${pureCompCond},40*D${rEps},MAX(40*D${rEps},120*D${rEps}/(1+2*D${rR2})))`, 'max(40ε, 120ε/(1+2r₂)) or 40ε'
    );
  } else if (fam === 'WIH') {
    addElementClassification(
      cls.elements[0],
      `D${rFlangeB}/D${rTf}`, '= (B − tw) / (2·Tf)',
      `8*D${rEps}`, '= 8·ε (Welded)',
      `9*D${rEps}`, '= 9·ε (Welded)',
      `13*D${rEps}`, '= 13·ε (Welded)'
    );
    addElementClassification(
      cls.elements[1],
      `D${rDepthClear}/D${rTw}`, '= d / tw',
      `IF(${pureCompCond},40*D${rEps},MAX(40*D${rEps},80*D${rEps}/(1+D${rR1})))`, 'max(40ε, 80ε/(1+r₁)) or 40ε',
      `IF(${pureCompCond},40*D${rEps},MAX(40*D${rEps},100*D${rEps}/(1+D${rR1})))`, 'max(40ε, 100ε/(1+r₁)) or 40ε',
      `IF(${pureCompCond},40*D${rEps},MAX(40*D${rEps},120*D${rEps}/(1+2*D${rR2})))`, 'max(40ε, 120ε/(1+2r₂)) or 40ε'
    );
  } else if (fam === 'WBOX') {
    addElementClassification(
      cls.elements[0],
      `D${rFlangeB}/D${rTf}`, '= (B − 2·tw) / Tf',
      `28*D${rEps}`, '= 28·ε (Internal)',
      `32*D${rEps}`, '= 32·ε (Internal)',
      `40*D${rEps}`, '= 40·ε (Internal)'
    );
    addElementClassification(
      cls.elements[1],
      `D${rDepthClear}/D${rTw}`, '= (D − 2·Tf) / tw',
      `IF(${pureCompCond},28*D${rEps},MAX(40*D${rEps},80*D${rEps}/(1+D${rR1})))`, 'max(40ε, 80ε/(1+r₁)) or 28ε',
      `IF(${pureCompCond},32*D${rEps},MAX(40*D${rEps},100*D${rEps}/(1+D${rR1})))`, 'max(40ε, 100ε/(1+r₁)) or 32ε',
      `IF(${pureCompCond},40*D${rEps},MAX(40*D${rEps},120*D${rEps}/(1+2*D${rR2})))`, 'max(40ε, 120ε/(1+2r₂)) or 40ε'
    );
  } else if (isHollowRect) {
    const isCF = state.forming === 'CF';
    const c1 = isCF ? 26 : 28;
    const c2 = isCF ? 28 : 32;
    const c3 = isCF ? 35 : 40;
    const wMin12 = isCF ? 35 : 38;
    const wMin3 = isCF ? 35 : 40;
    const wN1 = isCF ? 56 : 64;
    const wN2 = isCF ? 70 : 80;
    const wN3 = isCF ? 105 : 120;
    addElementClassification(
      cls.elements[0],
      `D${rFlangeB}/D${rTw}`, '= b_flat / t',
      `${c1}*D${rEps}`, `= ${c1}·ε (${state.forming})`,
      `${c2}*D${rEps}`, `= ${c2}·ε (${state.forming})`,
      `${c3}*D${rEps}`, `= ${c3}·ε (${state.forming})`
    );
    addElementClassification(
      cls.elements[1],
      `D${rDepthClear}/D${rTw}`, '= d_flat / t',
      `IF(${pureCompCond},${c1}*D${rEps},MAX(${wMin12}*D${rEps},${wN1}*D${rEps}/(1+0.6*D${rR1})))`, `max(${wMin12}ε, ${wN1}ε/(1+0.6r₁))`,
      `IF(${pureCompCond},${c2}*D${rEps},MAX(${wMin12}*D${rEps},${wN2}*D${rEps}/(1+D${rR1})))`, `max(${wMin12}ε, ${wN2}ε/(1+r₁))`,
      `IF(${pureCompCond},${c3}*D${rEps},MAX(${wMin3}*D${rEps},${wN3}*D${rEps}/(1+2*D${rR2})))`, `max(${wMin3}ε, ${wN3}ε/(1+2r₂))`
    );
  } else if (fam === 'CHS') {
    addElementClassification(
      cls.elements[0],
      `D${rD}/D${rTw}`, '= D / t',
      `50*D${rEps}^2`, '= 50·ε²',
      `70*D${rEps}^2`, '= 70·ε²',
      `IF(${pureCompCond},80*D${rEps}^2,140*D${rEps}^2/(1+0.75*D${rR2}))`, '140ε²/(1+0.75r₂) or 80ε²'
    );
  } else {
    // EA / UA
    let idx = 0;
    addElementClassification(
      cls.elements[idx++],
      `D${rD}/D${rTw}`, '= D / t',
      `9*D${rEps}`, '= 9·ε',
      `10*D${rEps}`, '= 10·ε',
      `15*D${rEps}`, '= 15·ε'
    );
    if (section.B !== section.D && cls.elements[idx]) {
      addElementClassification(
        cls.elements[idx++],
        `D${rB}/D${rTw}`, '= B / t',
        `9*D${rEps}`, '= 9·ε',
        `10*D${rEps}`, '= 10·ε',
        `15*D${rEps}`, '= 15·ε'
      );
    }
    if (cls.elements[idx]) {
      addElementClassification(
        cls.elements[idx++],
        `(D${rD}+D${rB})/D${rTw}`, '= (D + B) / t',
        `18*D${rEps}`, '= 18·ε',
        `20*D${rEps}`, '= 20·ε',
        `24*D${rEps}`, '= 24·ε'
      );
    }
  }

  const rSecCls = addStep(
    L('Overall Section Classification', '整體截面分類'),
    'Class',
    '= MAX(all element classes)',
    { f: `MAX(${elClsRows.join(',')})`, v: cls.sectionClass, s: cls.sectionClass <= 3 ? S.BADGE_PASS : S.BADGE_WARN },
    'Class',
    { f: `MAX(${elOverRows.join(',')})`, v: cls.maxOverSlender, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}=1,"Plastic",IF(D${sb.nextRowNum()}=2,"Compact",IF(D${sb.nextRowNum()}=3,"Semi-compact","Slender (Cl.4)")))`, t: 'str', v: cls.sectionClass === 1 ? 'Plastic' : cls.sectionClass === 2 ? 'Compact' : cls.sectionClass === 3 ? 'Semi-compact' : 'Slender (Cl.4)', s: cls.sectionClass <= 3 ? S.BADGE_PASS : S.BADGE_WARN }
  );

  const slenderFacFormula = fam === 'CHS'
    ? `IF(AND(D${rSecCls}=4,F${rSecCls}>1),MAX(0.25,MIN(1,1/F${rSecCls})),1)`
    : `IF(AND(D${rSecCls}=4,F${rSecCls}>1),MAX(0.25,MIN(1,1/(F${rSecCls}^2))),1)`;

  const rSlendFac = addStep(
    L('Class 4 Slender Reduction Factor', '第 4 類纖細折減係數'),
    'k_slend',
    fam === 'CHS' ? '= IF(Class=4, 1/overRatio, 1)' : '= IF(Class=4, 1/overRatio², 1) (Cl. 7.6.2)',
    { f: slenderFacFormula, v: cls.slenderFactor, s: S.NUM3 },
    '—',
    { v: '[0.25, 1.0]', s: S.TEXT_C },
    { v: 'Cl. 7.6.2', s: S.TEXT_C }
  );
  const rPyEff = addStep(
    L('Effective Design Strength', '有效設計強度'),
    'p_y,eff',
    '= p_y × k_slend',
    { f: `D${rPy}*D${rSlendFac}`, v: m.pyEff, s: S.NUM1_BOLD },
    'N/mm²',
    { f: `D${rPy}`, v: m.py, s: S.NUM1 },
    { v: 'Cl. 7.6.2', s: S.TEXT_C }
  );

  // -------------------- STEP 3: SHEAR CAPACITY & WEB BUCKLING --------------------
  const sh = res.shear;
  sb.addMergedBanner(`3. ${L('SHEAR CAPACITY & WEB SHEAR BUCKLING', '抗剪承載力與腹板剪切屈曲')} — Cl. 8.2.1 & Cl. ${isWelded ? '8.4.4.2 (Welded)' : '8.4.6'}`, S.CHK_HDR, 7, 20);

  let avyF, avyDesc, avxF, avxDesc;
  if (fam === 'UKB' || fam === 'UKC' || fam === 'UKBP' || fam === 'PFC') {
    avyF = `D${rTw}*D${rD}`; avyDesc = '= t × D';
    avxF = `0.9*2*D${rB}*D${rTf}`; avxDesc = '= 0.9 × 2·B·T';
  } else if (fam === 'WIH') {
    avyF = `D${rTw}*D${rDepthClear}`; avyDesc = '= tw × d (Welded clear web)';
    avxF = `0.9*2*D${rB}*D${rTf}`; avxDesc = '= 0.9 × 2·B·Tf';
  } else if (fam === 'WBOX') {
    avyF = `2*D${rTw}*D${rDepthClear}`; avyDesc = '= 2 × tw × d (2 webs)';
    avxF = `2*D${rTf}*D${rFlangeB}`; avxDesc = '= 2 × Tf × b (2 flanges)';
  } else if (isHollowRect) {
    avyF = `F${rArea}*D${rD}/(D${rB}+D${rD})`; avyDesc = '= A_mm2 × D / (B + D)';
    avxF = `F${rArea}*D${rB}/(D${rB}+D${rD})`; avxDesc = '= A_mm2 × B / (B + D)';
  } else if (fam === 'CHS') {
    avyF = `0.6*F${rArea}`; avyDesc = '= 0.6 × A_mm2';
    avxF = `0.6*F${rArea}`; avxDesc = '= 0.6 × A_mm2';
  } else {
    avyF = `D${rTw}*D${rD}`; avyDesc = '= t × D (Longer leg)';
    avxF = `D${rTw}*D${rB}`; avxDesc = '= t × B (Shorter leg)';
  }

  const rAvy = addStep(L('Major Axis Shear Area', '強軸抗剪面積'), 'A_v,y', avyDesc, { f: avyF, v: sh.Avy_mm2, s: S.NUM0 }, 'mm²', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.2.1', s: S.TEXT_C });
  const rAvx = addStep(L('Minor Axis Shear Area', '弱軸抗剪面積'), 'A_v,x', avxDesc, { f: avxF, v: sh.Avx_mm2, s: S.NUM0 }, 'mm²', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.2.1', s: S.TEXT_C });
  const rPvy0 = addStep(L('Plastic Major Shear Capacity (Unreduced)', '未折減強軸塑性抗剪承載力'), 'P_v,y0', '= 0.6 × p_y × A_v,y / 1000', { f: `0.6*D${rPy}*D${rAvy}/1000`, v: sh.Pvy0_kN, s: S.NUM1 }, 'kN', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.2.1', s: S.TEXT_C });

  const rDtWeb = addStep(
    L('Web Slenderness Ratio', '腹板高厚比'),
    'd / t',
    `= d / t (Limit = ${sh.shearBucklingCoeff}·ε)`,
    { f: `D${rDepthClear}/D${rTw}`, v: sh.dtWeb, s: S.NUM1 },
    '—',
    { f: `${sh.shearBucklingCoeff}*D${rEps}`, v: sh.shearBucklingLimit, s: S.NUM1 },
    fam === 'CHS'
      ? { v: exemptWord, s: S.BADGE_INFO }
      : { f: `IF(D${sb.nextRowNum()}>F${sb.nextRowNum()},"BUCKLING REDUCED","NO BUCKLING")`, t: 'str', v: sh.needsShearBuckling ? 'BUCKLING REDUCED' : 'NO BUCKLING', s: sh.needsShearBuckling ? S.BADGE_WARN : S.BADGE_PASS }
  );

  const rQw = addStep(
    L('Web Shear Buckling Reduction Factor', '腹板剪切屈曲折減係數'),
    'q_w',
    fam === 'CHS' ? '= 1.0 (CHS exempt)' : '= IF(d/t > limit, MIN(1, (limit/(d/t))^1.5), 1)',
    fam === 'CHS'
      ? { f: `1+0*D${rDtWeb}`, v: 1.0, s: S.NUM3 }
      : { f: `IF(D${rDtWeb}>F${rDtWeb},MIN(1,(F${rDtWeb}/D${rDtWeb})^1.5),1)`, v: sh.qwFactor, s: S.NUM3 },
    '—',
    { v: '≤ 1.0', s: S.TEXT_C },
    { v: isWelded ? 'Cl. 8.4.4.2' : 'Cl. 8.4.6', s: S.TEXT_C }
  );

  const rPvy = addStep(
    L('Design Major Shear Capacity', '設計強軸抗剪承載力'),
    'P_v,y',
    '= P_v,y0 × q_w',
    { f: `D${rPvy0}*D${rQw}`, v: sh.Pvy_kN, s: S.NUM1_BOLD },
    'kN',
    { f: `ABS(D${rVy})`, v: Math.abs(+state.Vy_kN || 0), s: S.NUM1 },
    { v: 'Applied Vy', s: S.TEXT_C }
  );
  const rUrVy = addStep(
    L('Major Shear Utilization Ratio', '強軸抗剪應力比'),
    'UR_Vy',
    '= |Vy| / P_v,y',
    { f: `IF(D${rPvy}>0,ABS(D${rVy})/D${rPvy},0)`, v: sh.urVy, s: urStyle(S, sh.urVy) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.urVy <= 1 ? passWord : failWord, s: sh.urVy <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  );
  const rPvx = addStep(
    L('Design Minor Shear Capacity', '設計弱軸抗剪承載力'),
    'P_v,x',
    '= 0.6 × p_y × A_v,x / 1000',
    { f: `0.6*D${rPy}*D${rAvx}/1000`, v: sh.Pvx_kN, s: S.NUM1_BOLD },
    'kN',
    { f: `ABS(D${rVx})`, v: Math.abs(+state.Vx_kN || 0), s: S.NUM1 },
    { v: 'Applied Vx', s: S.TEXT_C }
  );
  const rUrVx = addStep(
    L('Minor Shear Utilization Ratio', '弱軸抗剪應力比'),
    'UR_Vx',
    '= |Vx| / P_v,x',
    { f: `IF(D${rPvx}>0,ABS(D${rVx})/D${rPvx},0)`, v: sh.urVx, s: urStyle(S, sh.urVx) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.urVx <= 1 ? passWord : failWord, s: sh.urVx <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  );
  const rHighShear = addStep(
    L('High Shear Threshold Check (Major)', '高剪力區域判斷 (強軸)'),
    '0.6·Pv,y',
    '= 0.6 × P_v,y (Compare with |Vy|)',
    { f: `0.6*D${rPvy}`, v: +(0.6 * sh.Pvy_kN).toFixed(1), s: S.NUM1 },
    'kN',
    { f: `ABS(D${rVy})`, v: Math.abs(+state.Vy_kN || 0), s: S.NUM1 },
    { f: `IF(F${sb.nextRowNum()}>D${sb.nextRowNum()},"HIGH SHEAR","LOW SHEAR")`, t: 'str', v: sh.highShearY ? 'HIGH SHEAR' : 'LOW SHEAR', s: sh.highShearY ? S.BADGE_WARN : S.BADGE_PASS }
  );
  const rUrShear = addStep(
    L('Governing Shear Utilization', '控制抗剪應力比'),
    'UR_V',
    '= MAX(UR_Vy, UR_Vx)',
    { f: `MAX(D${rUrVy},D${rUrVx})`, v: sh.ur, s: urStyle(S, sh.ur) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.pass ? passWord : failWord, s: sh.pass ? S.BADGE_PASS : S.BADGE_FAIL }
  );

  // -------------------- STEP 4: MOMENT CAPACITY --------------------
  const mo = res.moment;
  sb.addMergedBanner(`4. ${L('MOMENT CAPACITY (CROSS-SECTION)', '截面抗彎承載力')} — Clause 8.2.2`, S.CHK_HDR, 7, 20);

  const rRho1y = addStep(
    L('High Shear Reduction Factor (Major)', '高剪力折減係數 (強軸)'),
    'ρ₁,y',
    '= IF(Vy>0.6·Pv,y & UR≤1, MAX(0, 2.5·UR−1.5), 0)',
    { f: `IF(AND(ABS(D${rVy})>D${rHighShear},D${rUrVy}<=1),MAX(0,2.5*D${rUrVy}-1.5),0)`, v: mo.rho1y, s: S.NUM3 },
    '—',
    { v: 'Cl. 8.2.2.2', s: S.TEXT_C },
    { v: '0 if low shear', s: S.TEXT_C }
  );
  const svMult = (isHollowRect || fam === 'WBOX') ? 2 : 1;
  const rSv = addStep(
    L('Shear Area Plastic Modulus', '腹板塑性截面模量'),
    'S_v',
    svMult === 2 ? '= (2 × t × d² / 4) / 1000' : '= (t × d² / 4) / 1000',
    { f: `(${svMult}*D${rTw}*D${rDepthClear}^2/4)/1000`, v: mo.Sv_cm3, s: S.NUM1 },
    'cm³',
    { v: '—', s: S.TEXT_C },
    { v: 'Cl. 8.2.2.2', s: S.TEXT_C }
  );
  const rSxEff = addStep(
    L('Effective Major Plastic Modulus', '有效強軸塑性模量'),
    'S_x,eff',
    '= MAX(0, S_x − ρ₁,y × S_v)',
    { f: `MAX(0,D${rSx}-D${rRho1y}*D${rSv})`, v: mo.Sx_eff_cm3, s: S.NUM1 },
    'cm³',
    { f: `D${rSx}`, v: section.Sx, s: S.NUM1 },
    { v: 'Gross Sx', s: S.TEXT_C }
  );
  const rMcxPl = addStep(
    L('Plastic Major Moment (p_y · S_x,eff)', '強軸塑性抗彎承載力'),
    'M_pl,x',
    '= p_y × S_x,eff / 1000',
    { f: `D${rPy}*D${rSxEff}/1000`, v: mo.Mcx_plastic_kNm, s: S.NUM1 },
    'kNm',
    { f: `1.2*D${rPy}*D${rZx}/1000`, v: mo.Mcx_elasticCap_kNm, s: S.NUM1 },
    { v: '1.2·py·Zx cap', s: S.TEXT_C }
  );
  const rMcx = addStep(
    L('Design Major Moment Capacity', '設計強軸抗彎承載力'),
    'M_c,x',
    '= IF(Cl≤2, MIN(py·Sx,eff, 1.2·py·Zx), IF(Cl=3, py·Zx, py,eff·Zx))',
    { f: `IF(D${rSecCls}<=2,MIN(D${rMcxPl},F${rMcxPl}),IF(D${rSecCls}=3,D${rPy}*D${rZx}/1000,D${rPyEff}*D${rZx}/1000))`, v: mo.Mcx_kNm, s: S.NUM1_BOLD },
    'kNm',
    { f: `ABS(D${rMx})`, v: Math.abs(+state.Mx_kNm || 0), s: S.NUM1 },
    { v: 'Applied Mx', s: S.TEXT_C }
  );
  const rUrMx = addStep(
    L('Major Axis Bending Utilization', '強軸抗彎應力比'),
    'UR_Mx',
    '= |Mx| / M_c,x',
    { f: `IF(D${rMcx}>0,ABS(D${rMx})/D${rMcx},0)`, v: mo.urMx, s: urStyle(S, mo.urMx) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: mo.urMx <= 1 ? passWord : failWord, s: mo.urMx <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  );

  const rRho1x = addStep(
    L('High Shear Reduction Factor (Minor)', '高剪力折減係數 (弱軸)'),
    'ρ₁,x',
    '= IF(Vx>0.6·Pv,x & UR≤1, MAX(0, 2.5·UR−1.5), 0)',
    { f: `IF(AND(ABS(D${rVx})>0.6*D${rPvx},D${rUrVx}<=1),MAX(0,2.5*D${rUrVx}-1.5),0)`, v: mo.rho1x, s: S.NUM3 },
    '—',
    { v: 'Cl. 8.2.2.2', s: S.TEXT_C },
    { v: '0 if low shear', s: S.TEXT_C }
  );
  const rSyEff = addStep(
    L('Effective Minor Plastic Modulus', '有效弱軸塑性模量'),
    'S_y,eff',
    '= MAX(0, S_y × (1 − 0.5·ρ₁,x))',
    { f: `MAX(0,D${rSy}*(1-0.5*D${rRho1x}))`, v: mo.Sy_eff_cm3, s: S.NUM1 },
    'cm³',
    { f: `D${rSy}`, v: section.Sy, s: S.NUM1 },
    { v: 'Gross Sy', s: S.TEXT_C }
  );
  const rMcy = addStep(
    L('Design Minor Moment Capacity', '設計弱軸抗彎承載力'),
    'M_c,y',
    '= IF(Cl≤2, MIN(py·Sy,eff, 1.2·py·Zy), IF(Cl=3, py·Zy, py,eff·Zy))',
    { f: `IF(D${rSecCls}<=2,MIN(D${rPy}*D${rSyEff}/1000,1.2*D${rPy}*D${rZy}/1000),IF(D${rSecCls}=3,D${rPy}*D${rZy}/1000,D${rPyEff}*D${rZy}/1000))`, v: mo.Mcy_kNm, s: S.NUM1_BOLD },
    'kNm',
    { f: `ABS(D${rMy})`, v: Math.abs(+state.My_kNm || 0), s: S.NUM1 },
    { v: 'Applied My', s: S.TEXT_C }
  );
  const rUrMy = addStep(
    L('Minor Axis Bending Utilization', '弱軸抗彎應力比'),
    'UR_My',
    '= |My| / M_c,y',
    { f: `IF(D${rMcy}>0,ABS(D${rMy})/D${rMcy},0)`, v: mo.urMy, s: urStyle(S, mo.urMy) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: mo.urMy <= 1 ? passWord : failWord, s: mo.urMy <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  );
  const rUrMoment = addStep(
    L('Governing Cross-Section Bending UR', '控制截面抗彎應力比'),
    'UR_M',
    '= MAX(UR_Mx, UR_My)',
    { f: `MAX(D${rUrMx},D${rUrMy})`, v: mo.ur, s: urStyle(S, mo.ur) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: mo.pass ? passWord : failWord, s: mo.pass ? S.BADGE_PASS : S.BADGE_FAIL }
  );

  // -------------------- STEP 5: LATERAL-TORSIONAL BUCKLING (LTB) --------------------
  const ltb = res.ltb;
  const ltbTbl = ltb.tableRef || 'Table 8.3a (Rolled)';
  sb.addMergedBanner(`5. ${L('LATERAL-TORSIONAL BUCKLING (LTB)', '整體側向扭轉屈曲 (LTB)')} — Cl. 8.3.5, ${ltbTbl}, App. 8.2`, S.CHK_HDR, 7, 20);

  const rLT_row = isAngle ? rRv : rRy;
  const rLtbLam = addStep(
    L('Minor Axis Slenderness for LTB', '側扭弱軸長細比'),
    'λ',
    isAngle ? '= L_E / r_v,mm' : '= L_E / r_y,mm',
    { f: `F${rKlt}/F${rLT_row}`, v: ltb.lambda, s: S.NUM1 },
    '—',
    { f: `F${rKlt}`, v: ltb.LE_mm, s: S.NUM0 },
    { v: 'L_E (mm)', s: S.TEXT_C }
  );

  let rMb, rUrLtb;
  if (ltb.exempt) {
    if (fam === 'RHS' || fam === 'WBOX') {
      const rAsp = addStep(
        L('Closed Box Aspect Ratio & LTB Limit', '箱型截面高寬比與側扭限值'),
        'D / B',
        'Limit λ_lim = (2400 / MAX(1, D/B)) × (275 / p_y)',
        { f: `D${rD}/D${rB}`, v: ltb.rhsAspect, s: S.NUM2 },
        '—',
        { f: `(2400/MAX(1,D${sb.nextRowNum()}))*(275/D${rPy})`, v: ltb.rhsLimit, s: S.NUM1 },
        { f: `IF(OR(D${sb.nextRowNum()}<=1.05,D${rLtbLam}<=F${sb.nextRowNum()}),"${exemptWord}","CHECK")`, t: 'str', v: exemptWord, s: S.BADGE_INFO }
      );
      void rAsp;
    }
    rMb = addStep(
      L('Buckling Moment Resistance (LTB Exempt)', '側扭抗彎承載力 (免驗算)'),
      'M_b',
      `= M_c,x (${ltb.reason})`,
      { f: `D${rMcx}`, v: ltb.Mb_kNm, s: S.NUM1_BOLD },
      'kNm',
      { v: '—', s: S.TEXT_C },
      { v: exemptWord, s: S.BADGE_INFO }
    );
    rUrLtb = addStep(
      L('LTB Utilization Ratio', '側扭屈曲應力比'),
      'UR_LTB',
      '= 0 (Immune / Exempt per Cl. 8.3.5.3)',
      { f: `0*D${rMcx}`, v: 0, s: S.UR_PASS },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { v: exemptWord, s: S.BADGE_INFO }
    );
  } else {
    const rBetaW = addStep(
      L('Modulus Ratio Factor', '截面模量比係數'),
      'β_w',
      '= IF(Cl≤2, 1, IF(Cl=3, Zx/Sx, Zx·k_slend/Sx))',
      { f: `IF(D${rSecCls}<=2,1,IF(D${rSecCls}=3,D${rZx}/D${rSx},(D${rZx}*D${rSlendFac})/D${rSx}))`, v: ltb.betaW, s: S.NUM3 },
      '—',
      { v: '≤ 1.0', s: S.TEXT_C },
      { v: 'Cl. 8.3.5.3', s: S.TEXT_C }
    );
    const rV = addStep(
      L('Slenderness Factor', '側扭長細係數'),
      'v',
      '= (1 + (1/20)·(λ / x)²)^(-0.25)',
      { f: `(1+(1/20)*(D${rLtbLam}/D${rX})^2)^(-0.25)`, v: ltb.v, s: S.NUM3 },
      '—',
      { v: '—', s: S.TEXT_C },
      { v: 'App. 8.2', s: S.TEXT_C }
    );
    const rLamLT = addStep(
      L('Equivalent Slenderness', '等效側扭長細比'),
      'λ_LT',
      '= u × v × λ × √(MAX(0.1, β_w))',
      { f: `D${rU}*D${rV}*D${rLtbLam}*SQRT(MAX(0.1,D${rBetaW}))`, v: ltb.lambdaLT, s: S.NUM1_BOLD },
      '—',
      { v: '—', s: S.TEXT_C },
      { v: 'Cl. 8.3.5.3', s: S.TEXT_C }
    );
    const rLamL0 = addStep(
      L('Limiting Equivalent Slenderness', '側扭屈曲界限長細比'),
      'λ_L0',
      '= 0.4 × √(π² × E / p_y,eff)',
      { f: `0.4*SQRT(PI()^2*D${rE}/D${rPyEff})`, v: ltb.lambdaL0, s: S.NUM1 },
      '—',
      { v: 'Plateau limit', s: S.TEXT_C },
      { v: 'App. 8.2', s: S.TEXT_C }
    );
    const rAlphaLT = addStep(
      L('Perry LTB Coefficient', '側扭 Perry 係數'),
      'α_LT',
      'Code constant (Appendix 8.2)',
      { v: ltb.alphaLT || 7.0, s: S.INP_1 },
      '—',
      { v: '—', s: S.TEXT_C },
      { v: ltbTbl, s: S.TEXT_C }
    );
    const etaLTF = isWelded
      ? `IF(D${rLamLT}<=D${rLamL0},0,IF(D${rLamLT}<=2*D${rLamL0},2*D${rAlphaLT}*(D${rLamLT}-D${rLamL0})/1000,IF(D${rLamLT}<=3*D${rLamL0},2*D${rAlphaLT}*D${rLamL0}/1000,D${rAlphaLT}*(D${rLamLT}-D${rLamL0})/1000)))`
      : `IF(D${rLamLT}<=D${rLamL0},0,MAX(0,D${rAlphaLT}*(D${rLamLT}-D${rLamL0})/1000))`;
    const rEtaLT = addStep(
      L('Perry Imperfection Factor (LTB)', '側扭 Perry 缺陷係數'),
      'η_LT',
      isWelded ? 'Piecewise Table 8.3b (Welded App. 8.2)' : '= MAX(0, α_LT·(λ_LT − λ_L0) / 1000)',
      { f: etaLTF, v: ltb.etaLT, s: S.NUM3 },
      '—',
      { v: '—', s: S.TEXT_C },
      { v: ltbTbl, s: S.TEXT_C }
    );
    const rPeLT = addStep(
      L('Euler Buckling Stress (LTB)', '側扭歐拉臨界應力'),
      'p_E,LT',
      '= π² × E / λ_LT²',
      { f: `IF(D${rLamLT}>0,PI()^2*D${rE}/(D${rLamLT}^2),0)`, v: ltb.pE, s: S.NUM1 },
      'N/mm²',
      { v: '—', s: S.TEXT_C },
      { v: 'App. 8.2', s: S.TEXT_C }
    );
    const rPhiLT = addStep(
      L('Perry-Robertson Auxiliary Parameter', 'Perry-Robertson 輔助參數'),
      'φ_LT',
      '= 0.5 × (p_y,eff + (η_LT + 1) × p_E,LT)',
      { f: `0.5*(D${rPyEff}+(D${rEtaLT}+1)*D${rPeLT})`, v: ltb.phiLT, s: S.NUM1 },
      'N/mm²',
      { v: '—', s: S.TEXT_C },
      { v: 'App. 8.2', s: S.TEXT_C }
    );
    const rPb = addStep(
      L('Bending Strength (Perry-Robertson)', '側扭抗彎強度'),
      'p_b',
      '= p_E·p_y / (φ_LT + √(φ_LT² − p_E·p_y)) ≤ p_y',
      { f: `IF(D${rLamLT}<=D${rLamL0},D${rPyEff},MIN(D${rPyEff},(D${rPeLT}*D${rPyEff})/(D${rPhiLT}+SQRT(MAX(0,D${rPhiLT}^2-D${rPeLT}*D${rPyEff})))))`, v: ltb.pb, s: S.NUM1_BOLD },
      'N/mm²',
      { f: `D${rPyEff}`, v: m.pyEff, s: S.NUM1 },
      { v: ltbTbl, s: S.TEXT_C }
    );
    const rMbRaw = addStep(
      L('Unrestricted Buckling Moment (p_b · S or Z)', '未截斷側扭承載力'),
      'M_b,raw',
      '= p_b × IF(Cl≤2, S_x, Z_x) / 1000',
      { f: `D${rPb}*IF(D${rSecCls}<=2,D${rSx},D${rZx})/1000`, v: ltb.Mb_raw_kNm, s: S.NUM1 },
      'kNm',
      { f: `D${rMcx}`, v: mo.Mcx_kNm, s: S.NUM1 },
      { v: 'Cap Mc,x', s: S.TEXT_C }
    );
    rMb = addStep(
      L('Buckling Resistance Moment', '側扭抗彎承載力'),
      'M_b',
      '= MIN(M_c,x, M_b,raw)',
      { f: `MIN(D${rMcx},D${rMbRaw})`, v: ltb.Mb_kNm, s: S.NUM1_BOLD },
      'kNm',
      { f: `D${rMlt}*ABS(D${rMx})`, v: +(ltb.mLT * Math.abs(+state.Mx_kNm || 0)).toFixed(1), s: S.NUM1 },
      { v: 'm_LT·Mx', s: S.TEXT_C }
    );
    rUrLtb = addStep(
      L('LTB Utilization Ratio', '側扭屈曲應力比'),
      'UR_LTB',
      '= (m_LT × |Mx|) / M_b',
      { f: `IF(AND(ABS(D${rMx})>0,D${rMb}>0),(D${rMlt}*ABS(D${rMx}))/D${rMb},0)`, v: ltb.ur, s: urStyle(S, ltb.ur) },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: ltb.pass ? passWord : failWord, s: ltb.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    );
  }

  // -------------------- STEP 6: AXIAL CAPACITY & BUCKLING --------------------
  const ax = res.axial;
  sb.addMergedBanner(
    `6. ${L('AXIAL CAPACITY & BUCKLING', '軸向抗壓／抗拉承載力')} — ${isComp ? 'Cl. 8.7, Tables 8.7 & 8.8 (App. 8.4)' : 'Cl. 8.6 (Tension)'}`,
    S.CHK_HDR, 7, 20
  );

  let rPcx, rPcy, rPc, rPt, rUrAxial;
  if (isComp) {
    const rWeldRed = addStep(
      L('Welded Compression Strength Reduction', '焊接截面軸壓強度折減'),
      'Δp_y',
      '20 N/mm² for welded I/H & Box (Cl. 8.7.6)',
      { v: ax.weldedReduction, s: S.INP_1 },
      'N/mm²',
      { v: '—', s: S.TEXT_C },
      { v: 'Table 8.7', s: S.TEXT_C }
    );
    const rPyComp = addStep(
      L('Compression Buckling Design Strength', '軸壓穩定設計強度'),
      'p_y,c',
      '= MAX(100, p_y,eff − Δp_y)',
      { f: `MAX(100,D${rPyEff}-D${rWeldRed})`, v: ax.pyComp, s: S.NUM1_BOLD },
      'N/mm²',
      { v: '—', s: S.TEXT_C },
      { v: 'Cl. 8.7.6', s: S.TEXT_C }
    );
    const rLam0 = addStep(
      L('Limiting Strut Slenderness', '柱子屈曲界限長細比'),
      'λ₀',
      '= 0.2 × √(π² × E / p_y,c)',
      { f: `0.2*SQRT(PI()^2*D${rE}/D${rPyComp})`, v: ax.lambda0, s: S.NUM2 },
      '—',
      { v: 'Plateau limit', s: S.TEXT_C },
      { v: 'App. 8.4', s: S.TEXT_C }
    );

    // Major Axis x-x
    const rLamX = addStep(L('Major Axis Slenderness', '強軸長細比'), 'λ_x', '= L_Ex / r_x,mm', { f: `F${rKx}/F${rRx}`, v: ax.lambdaX, s: S.NUM1_BOLD }, '—', { v: 180, s: S.NUM0 }, { f: `IF(D${sb.nextRowNum()}<=180,"OK (≤180)","CHECK >180")`, t: 'str', v: ax.lambdaX <= 180 ? 'OK (≤180)' : 'CHECK >180', s: ax.lambdaX <= 180 ? S.BADGE_PASS : S.BADGE_WARN });
    const rAlphaX = addStep(L(`Major Robertson Constant (Curve ${ax.curves.x})`, `強軸 Robertson 常數 (曲線 ${ax.curves.x})`), 'α_x', `Table 8.7 / App. 8.4 (Curve ${ax.curves.x})`, { v: ax.alphaX, s: S.INP_1 }, '—', { v: '—', s: S.TEXT_C }, { v: `Curve ${ax.curves.x}`, s: S.BADGE_INFO });
    const rEtaX = addStep(L('Major Perry Imperfection Factor', '強軸 Perry 缺陷係數'), 'η_x', '= MAX(0, α_x·(λ_x − λ₀) / 1000)', { f: `IF(D${rLamX}<=0.001,0,MAX(0,D${rAlphaX}*(D${rLamX}-D${rLam0})/1000))`, v: ax.etaX, s: S.NUM3 }, '—', { v: '—', s: S.TEXT_C }, { v: 'App. 8.4', s: S.TEXT_C });
    const rPeX = addStep(L('Major Euler Buckling Stress', '強軸歐拉臨界應力'), 'p_E,x', '= π² × E / λ_x²', { f: `IF(D${rLamX}>0.001,PI()^2*D${rE}/(D${rLamX}^2),0)`, v: ax.pEx, s: S.NUM1 }, 'N/mm²', { v: '—', s: S.TEXT_C }, { v: 'App. 8.4', s: S.TEXT_C });
    const rPhiX = addStep(L('Major Auxiliary Parameter', '強軸輔助參數'), 'φ_x', '= 0.5 × (p_y,c + (η_x + 1) × p_E,x)', { f: `0.5*(D${rPyComp}+(D${rEtaX}+1)*D${rPeX})`, v: ax.phiX, s: S.NUM1 }, 'N/mm²', { v: '—', s: S.TEXT_C }, { v: 'App. 8.4', s: S.TEXT_C });
    const rPcXStr = addStep(L('Major Compressive Strength', '強軸穩定抗壓強度'), 'p_c,x', '= p_E,x·p_y,c / (φ_x + √(φ_x² − p_E,x·p_y,c))', { f: `IF(D${rLamX}<=0.001,D${rPyComp},MIN(D${rPyComp},(D${rPeX}*D${rPyComp})/(D${rPhiX}+SQRT(MAX(0,D${rPhiX}^2-D${rPeX}*D${rPyComp})))))`, v: ax.pcx, s: S.NUM1_BOLD }, 'N/mm²', { f: `D${rPyComp}`, v: ax.pyComp, s: S.NUM1 }, { v: 'Table 8.8', s: S.TEXT_C });
    rPcx = addStep(L('Major Compression Capacity', '強軸抗壓承載力'), 'P_c,x', '= A_mm2 × p_c,x / 1000', { f: `F${rArea}*D${rPcXStr}/1000`, v: ax.Pcx_kN, s: S.NUM1_BOLD }, 'kN', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.7.4', s: S.TEXT_C });

    // Minor Axis y-y (or v-v for angles)
    const rMinorRad = isAngle ? rRv : rRy;
    const yLbl = isAngle ? 'v' : 'y';
    const rLamY = addStep(L(isAngle ? 'Minor Principal Slenderness (Angle)' : 'Minor Axis Slenderness', isAngle ? '弱主軸長細比 (角鋼)' : '弱軸長細比'), `λ_${yLbl}`, `= L_Ey / r_${yLbl},mm`, { f: `F${rKy}/F${rMinorRad}`, v: ax.lambdaY, s: S.NUM1_BOLD }, '—', { v: 180, s: S.NUM0 }, { f: `IF(D${sb.nextRowNum()}<=180,"OK (≤180)","CHECK >180")`, t: 'str', v: ax.lambdaY <= 180 ? 'OK (≤180)' : 'CHECK >180', s: ax.lambdaY <= 180 ? S.BADGE_PASS : S.BADGE_WARN });
    const rAlphaY = addStep(L(`Minor Robertson Constant (Curve ${ax.curves.y})`, `弱軸 Robertson 常數 (曲線 ${ax.curves.y})`), `α_${yLbl}`, `Table 8.7 / App. 8.4 (Curve ${ax.curves.y})`, { v: ax.alphaY, s: S.INP_1 }, '—', { v: '—', s: S.TEXT_C }, { v: `Curve ${ax.curves.y}`, s: S.BADGE_INFO });
    const rEtaY = addStep(L('Minor Perry Imperfection Factor', '弱軸 Perry 缺陷係數'), `η_${yLbl}`, `= MAX(0, α_${yLbl}·(λ_${yLbl} − λ₀) / 1000)`, { f: `IF(D${rLamY}<=0.001,0,MAX(0,D${rAlphaY}*(D${rLamY}-D${rLam0})/1000))`, v: ax.etaY, s: S.NUM3 }, '—', { v: '—', s: S.TEXT_C }, { v: 'App. 8.4', s: S.TEXT_C });
    const rPeY = addStep(L('Minor Euler Buckling Stress', '弱軸歐拉臨界應力'), `p_E,${yLbl}`, `= π² × E / λ_${yLbl}²`, { f: `IF(D${rLamY}>0.001,PI()^2*D${rE}/(D${rLamY}^2),0)`, v: ax.pEy, s: S.NUM1 }, 'N/mm²', { v: '—', s: S.TEXT_C }, { v: 'App. 8.4', s: S.TEXT_C });
    const rPhiY = addStep(L('Minor Auxiliary Parameter', '弱軸輔助參數'), `φ_${yLbl}`, `= 0.5 × (p_y,c + (η_${yLbl} + 1) × p_E,${yLbl})`, { f: `0.5*(D${rPyComp}+(D${rEtaY}+1)*D${rPeY})`, v: ax.phiY, s: S.NUM1 }, 'N/mm²', { v: '—', s: S.TEXT_C }, { v: 'App. 8.4', s: S.TEXT_C });
    const rPcYStr = addStep(L('Minor Compressive Strength', '弱軸穩定抗壓強度'), `p_c,${yLbl}`, `= p_E,${yLbl}·p_y,c / (φ_${yLbl} + √(φ_${yLbl}² − p_E,${yLbl}·p_y,c))`, { f: `IF(D${rLamY}<=0.001,D${rPyComp},MIN(D${rPyComp},(D${rPeY}*D${rPyComp})/(D${rPhiY}+SQRT(MAX(0,D${rPhiY}^2-D${rPeY}*D${rPyComp})))))`, v: ax.pcy, s: S.NUM1_BOLD }, 'N/mm²', { f: `D${rPyComp}`, v: ax.pyComp, s: S.NUM1 }, { v: 'Table 8.8', s: S.TEXT_C });
    rPcy = addStep(L('Minor Compression Capacity', '弱軸抗壓承載力'), `P_c,${yLbl}`, `= A_mm2 × p_c,${yLbl} / 1000`, { f: `F${rArea}*D${rPcYStr}/1000`, v: ax.Pcy_kN, s: S.NUM1_BOLD }, 'kN', { v: '—', s: S.TEXT_C }, { v: 'Cl. 8.7.4', s: S.TEXT_C });

    rPc = addStep(
      L('Governing Compression Capacity', '控制軸心抗壓承載力'),
      'P_c',
      `= MIN(P_c,x, P_c,${yLbl})`,
      { f: `MIN(D${rPcx},D${rPcy})`, v: ax.Pc_kN, s: S.NUM1_BOLD },
      'kN',
      { f: `MAX(0,D${rF})`, v: Math.max(0, +state.F_kN || 0), s: S.NUM1 },
      { v: 'Applied Fc', s: S.TEXT_C }
    );
    rUrAxial = addStep(
      L('Compression Buckling Utilization', '軸壓穩定應力比'),
      'UR_Fc',
      '= Fc / P_c',
      { f: `IF(D${rPc}>0,MAX(0,D${rF})/D${rPc},0)`, v: ax.ur, s: urStyle(S, ax.ur) },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: ax.pass ? passWord : failWord, s: ax.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    );
  } else {
    rPt = addStep(
      L('Gross Tension Capacity', '全截面抗拉承載力'),
      'P_t',
      '= A_mm2 × p_y / 1000',
      { f: `F${rArea}*D${rPy}/1000`, v: ax.Pt_kN, s: S.NUM1_BOLD },
      'kN',
      { f: `MAX(0,D${rF})`, v: Math.max(0, +state.F_kN || 0), s: S.NUM1 },
      { v: 'Cl. 8.6.1', s: S.TEXT_C }
    );
    rUrAxial = addStep(
      L('Axial Tension Utilization', '軸向抗拉應力比'),
      'UR_Ft',
      '= Ft / P_t',
      { f: `IF(D${rPt}>0,MAX(0,D${rF})/D${rPt},0)`, v: ax.ur, s: urStyle(S, ax.ur) },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: ax.pass ? passWord : failWord, s: ax.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    );
  }

  // -------------------- STEP 7: COMBINED AXIAL & BIAXIAL BENDING --------------------
  const cb = res.combined;
  sb.addMergedBanner(
    `7. ${L('COMBINED AXIAL & BIAXIAL BENDING', '壓彎／拉彎組合效應驗算')} — ${isComp ? 'Cl. 8.9.1 & 8.9.2' : 'Cl. 8.8'}`,
    S.CHK_HDR, 7, 20
  );

  const rAgPy = addStep(
    L('Cross-Section Squash Capacity', '截面全塑性軸向承載力'),
    'A_g·p_y',
    '= A_mm2 × p_y,eff / 1000',
    { f: `F${rArea}*D${rPyEff}/1000`, v: cb.AgPy_kN, s: S.NUM1 },
    'kN',
    { v: '—', s: S.TEXT_C },
    { v: 'Cl. 8.9.1', s: S.TEXT_C }
  );
  const rCbCS = addStep(
    L('Cross-Section Capacity Interaction', '截面承載力組合驗算'),
    'UR_CS',
    '= |F|/(Ag·py,eff) + |Mx|/Mc,x + |My|/Mc,y',
    { f: `IF(D${rAgPy}>0,ABS(D${rF})/D${rAgPy},0)+IF(D${rMcx}>0,ABS(D${rMx})/D${rMcx},0)+IF(D${rMcy}>0,ABS(D${rMy})/D${rMcy},0)`, v: cb.urCrossSection, s: urStyle(S, cb.urCrossSection) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urCrossSection <= 1 ? passWord : failWord, s: cb.urCrossSection <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  );

  const cbRows = [`D${rCbCS}`];
  if (isComp) {
    const rCbMaj = addStep(
      L('Major Axis Buckling Interaction', '強軸整體穩定組合'),
      'UR_bx',
      '= Fc/Pc,x + m_x·|Mx|/Mc,x + m_y·|My|/Mc,y',
      { f: `IF(D${rPcx}>0,MAX(0,D${rF})/D${rPcx},0)+IF(D${rMcx}>0,D${rMxFac}*ABS(D${rMx})/D${rMcx},0)+IF(D${rMcy}>0,D${rMyFac}*ABS(D${rMy})/D${rMcy},0)`, v: cb.urBuckMajor, s: urStyle(S, cb.urBuckMajor) },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckMajor <= 1 ? passWord : failWord, s: cb.urBuckMajor <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    );
    const rCbMin = addStep(
      L('Minor Axis Buckling Interaction', '弱軸整體穩定組合'),
      'UR_by',
      '= Fc/Pc,y + m_x·|Mx|/Mc,x + m_y·|My|/Mc,y',
      { f: `IF(D${rPcy}>0,MAX(0,D${rF})/D${rPcy},0)+IF(D${rMcx}>0,D${rMxFac}*ABS(D${rMx})/D${rMcx},0)+IF(D${rMcy}>0,D${rMyFac}*ABS(D${rMy})/D${rMcy},0)`, v: cb.urBuckMinor, s: urStyle(S, cb.urBuckMinor) },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckMinor <= 1 ? passWord : failWord, s: cb.urBuckMinor <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    );
    const rCbLTB = addStep(
      L('LTB Combined Interaction', '側扭屈曲組合驗算'),
      'UR_bLT',
      '= Fc/Pc,y + m_LT·|Mx|/M_b + m_y·|My|/Mc,y',
      { f: `IF(D${rPcy}>0,MAX(0,D${rF})/D${rPcy},0)+IF(D${rMb}>0,D${rMlt}*ABS(D${rMx})/D${rMb},0)+IF(D${rMcy}>0,D${rMyFac}*ABS(D${rMy})/D${rMcy},0)`, v: cb.urBuckLTB, s: urStyle(S, cb.urBuckLTB) },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckLTB <= 1 ? passWord : failWord, s: cb.urBuckLTB <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    );
    cbRows.push(`D${rCbMaj}`, `D${rCbMin}`, `D${rCbLTB}`);
  } else {
    const rCbTens = addStep(
      L('Tension + Biaxial Bending Interaction', '拉彎組合交互作用'),
      'UR_TB',
      '= Ft/P_t + |Mx|/Mc,x + |My|/Mc,y',
      { f: `IF(D${rPt}>0,MAX(0,D${rF})/D${rPt},0)+IF(D${rMcx}>0,ABS(D${rMx})/D${rMcx},0)+IF(D${rMcy}>0,ABS(D${rMy})/D${rMcy},0)`, v: cb.urBuckMajor, s: urStyle(S, cb.urBuckMajor) },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckMajor <= 1 ? passWord : failWord, s: cb.urBuckMajor <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    );
    cbRows.push(`D${rCbTens}`);
    if (!ltb.exempt) cbRows.push(`D${rUrLtb}`);
  }

  const rUrCombined = addStep(
    L('Governing Combined Interaction UR', '控制組合效應應力比'),
    'UR_comb',
    '= MAX(all interaction equations)',
    { f: `MAX(${cbRows.join(',')})`, v: cb.ur, s: urStyle(S, cb.ur) },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.pass ? passWord : failWord, s: cb.pass ? S.BADGE_PASS : S.BADGE_FAIL }
  );

  // -------------------- STEP 8: TORSION & SHEAR-TORSION INTERACTION --------------------
  const tor = res.torsion;
  sb.addMergedBanner(
    `8. ${L('TORSION & COMBINED SHEAR-TORSION CHECK', '抗扭與剪扭組合驗算')} — Cl. 8.2.4 / SCI P385 (${tor.isClosed ? L('Closed Section', '閉口截面') : L('Open Section', '開口截面')})`,
    S.CHK_HDR, 7, 20
  );

  const rG = addStep(
    L('Shear Modulus of Elasticity', '鋼材剪切模量'),
    'G',
    '= E / (2 × (1 + 0.3)) (Cl. 3.1.6)',
    { f: `D${rE}/(2*(1+0.3))`, v: tor.G_MPa, s: S.NUM1 },
    'N/mm²',
    { v: 'ν = 0.30', s: S.TEXT_C },
    { v: 'Cl. 3.1.6', s: S.TEXT_C }
  );
  const rPv = addStep(
    L('Shear Design Strength', '抗剪設計強度'),
    'p_v',
    '= 0.6 × p_y (Cl. 8.2.1)',
    { f: `0.6*D${rPy}`, v: tor.pv_MPa, s: S.NUM1 },
    'N/mm²',
    { v: '—', s: S.TEXT_C },
    { v: 'Cl. 8.2.1', s: S.TEXT_C }
  );

  let rAk, rWt;
  if (fam === 'CHS') {
    rAk = addStep(
      L('Enclosed Mean Area', '箱內平均包圍面積'),
      'A_k',
      '= (π / 4) × (D − t)²',
      { f: `(PI()/4)*(D${rD}-D${rTw})^2`, v: tor.Ak_mm2, s: S.NUM0 },
      'mm²',
      { v: '—', s: S.TEXT_C },
      { v: 'Closed CHS', s: S.TEXT_C }
    );
    rWt = addStep(
      L('Elastic Torsional Section Modulus', '抗扭截面模量'),
      'W_t',
      '= (J_mm4 / (D / 2)) / 1000',
      { f: `(F${rJ}/(D${rD}/2))/1000`, v: tor.Wt_cm3, s: S.NUM2_BOLD },
      'cm³',
      { f: `D${sb.nextRowNum()}*1000`, v: tor.Wt_cm3 * 1000, s: S.NUM0 },
      { v: 'mm³ (Wt_mm3)', s: S.TEXT_C }
    );
  } else if (isHollowRect) {
    rAk = addStep(
      L('Enclosed Mean Area (EN 10210/10219)', '箱內平均包圍面積'),
      'A_k',
      '= (D−t)·(B−t) − MAX(0, r−t/2)²·(4−π)',
      { f: `(D${rD}-D${rTw})*(D${rB}-D${rTw})-(MAX(0,D${rRad}-D${rTw}/2)^2)*(4-PI())`, v: tor.Ak_mm2, s: S.NUM0 },
      'mm²',
      { v: '—', s: S.TEXT_C },
      { v: 'Bredt-Batho', s: S.TEXT_C }
    );
    rWt = addStep(
      L('Torsional Section Modulus (Closed)', '閉口抗扭截面模量'),
      'W_t',
      '= (2 × A_k × t) / 1000',
      { f: `(2*D${rAk}*D${rTw})/1000`, v: tor.Wt_cm3, s: S.NUM2_BOLD },
      'cm³',
      { f: `D${sb.nextRowNum()}*1000`, v: tor.Wt_cm3 * 1000, s: S.NUM0 },
      { v: 'mm³ (Wt_mm3)', s: S.TEXT_C }
    );
  } else if (fam === 'WBOX') {
    rAk = addStep(
      L('Enclosed Mean Area (Welded Box)', '焊接箱型平均包圍面積'),
      'A_k',
      '= (D − Tf) × (B − tw)',
      { f: `(D${rD}-D${rTf})*(D${rB}-D${rTw})`, v: tor.Ak_mm2, s: S.NUM0 },
      'mm²',
      { v: '—', s: S.TEXT_C },
      { v: 'Bredt-Batho', s: S.TEXT_C }
    );
    rWt = addStep(
      L('Torsional Section Modulus (Closed Box)', '焊接箱型抗扭模量'),
      'W_t',
      '= (2 × A_k × MIN(tw, Tf)) / 1000',
      { f: `(2*D${rAk}*MIN(D${rTw},D${rTf}))/1000`, v: tor.Wt_cm3, s: S.NUM2_BOLD },
      'cm³',
      { f: `D${sb.nextRowNum()}*1000`, v: tor.Wt_cm3 * 1000, s: S.NUM0 },
      { v: 'mm³ (Wt_mm3)', s: S.TEXT_C }
    );
  } else {
    rWt = addStep(
      L('St. Venant Torsional Modulus (Open)', '開口聖維南抗扭模量'),
      'W_t',
      '= (J_mm4 / t_max) / 1000',
      { f: `IF(D${rTmax}>0,(F${rJ}/D${rTmax})/1000,0)`, v: tor.Wt_cm3, s: S.NUM2_BOLD },
      'cm³',
      { f: `D${sb.nextRowNum()}*1000`, v: tor.Wt_cm3 * 1000, s: S.NUM0 },
      { v: 'mm³ (Wt_mm3)', s: S.TEXT_C }
    );
  }

  const rTc = addStep(
    L('Pure Torsional Resistance Capacity', '純抗扭承載力'),
    'T_c',
    '= p_v × W_t,mm3 / 10⁶',
    { f: `D${rPv}*F${rWt}/1000000`, v: tor.Tc_kNm, s: S.NUM2_BOLD },
    'kNm',
    { f: `ABS(D${rT})`, v: Math.abs(+state.T_kNm || 0), s: S.NUM2 },
    { v: 'Applied T', s: S.TEXT_C }
  );
  const rTauT = addStep(
    L('Maximum Torsional Shear Stress', '最大扭轉剪應力'),
    'τ_t',
    '= (|T| × 10⁶) / W_t,mm3',
    { f: `IF(F${rWt}>0,(ABS(D${rT})*1000000)/F${rWt},0)`, v: tor.tauT_MPa, s: S.NUM1 },
    'N/mm²',
    { f: `D${rPv}`, v: tor.pv_MPa, s: S.NUM1 },
    { v: 'Limit 0.6·py', s: S.TEXT_C }
  );
  void rTauT;
  const rUrTPure = addStep(
    L('Pure Torsion Utilization Ratio', '純抗扭應力比'),
    'UR_T0',
    '= |T| / T_c',
    { f: `IF(AND(ABS(D${rT})>0,D${rTc}>0),ABS(D${rT})/D${rTc},0)`, v: tor.urPure, s: tor.active ? urStyle(S, tor.urPure) : S.NUM3 },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.urPure <= 1 ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.urPure <= 1 ? S.BADGE_PASS : S.BADGE_FAIL) }
  );

  let rUrVT;
  if (tor.isClosed) {
    const rVTWeb = addStep(
      L('Major Shear + Torsion Interaction (Closed)', '強軸剪扭線性組合 (閉口)'),
      'UR_VTy',
      '= UR_Vy + UR_T0 (EN 1993-1-1 Eq. 6.26)',
      { f: `IF(ABS(D${rT})>0,D${rUrVy}+D${rUrTPure},0)`, v: tor.urVT_web, s: tor.active ? urStyle(S, tor.urVT_web) : S.NUM3 },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.urVT_web <= 1 ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.urVT_web <= 1 ? S.BADGE_PASS : S.BADGE_FAIL) }
    );
    const rVTFlg = addStep(
      L('Minor Shear + Torsion Interaction (Closed)', '弱軸剪扭線性組合 (閉口)'),
      'UR_VTx',
      '= UR_Vx + UR_T0',
      { f: `IF(ABS(D${rT})>0,D${rUrVx}+D${rUrTPure},0)`, v: tor.urVT_flange, s: tor.active ? urStyle(S, tor.urVT_flange) : S.NUM3 },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.urVT_flange <= 1 ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.urVT_flange <= 1 ? S.BADGE_PASS : S.BADGE_FAIL) }
    );
    rUrVT = addStep(
      L('Governing Shear-Torsion Interaction', '控制剪扭組合應力比'),
      'UR_VT',
      '= MAX(UR_VTy, UR_VTx)',
      { f: `MAX(D${rVTWeb},D${rVTFlg})`, v: tor.urVT, s: tor.active ? urStyle(S, tor.urVT) : S.NUM3 },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.urVT <= 1 ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.urVT <= 1 ? S.BADGE_PASS : S.BADGE_FAIL) }
    );
  } else {
    const rTauTw = addStep(
      L('Web St. Venant Torsional Shear Stress', '腹板聖維南扭轉剪應力'),
      'τ_t,w',
      '= (|T| × 10⁶ × t) / J_mm4',
      { f: `IF(F${rJ}>0,(ABS(D${rT})*1000000*D${rTw})/F${rJ},0)`, v: tor.tauTw_MPa, s: S.NUM1 },
      'N/mm²',
      { f: `D${rPv}`, v: tor.pv_MPa, s: S.NUM1 },
      { v: 'SCI P385', s: S.TEXT_C }
    );
    const rTauTf = addStep(
      L('Flange St. Venant Torsional Shear Stress', '翼緣聖維南扭轉剪應力'),
      'τ_t,f',
      '= (|T| × 10⁶ × T) / J_mm4',
      { f: `IF(F${rJ}>0,(ABS(D${rT})*1000000*D${rTf})/F${rJ},0)`, v: tor.tauTf_MPa, s: S.NUM1 },
      'N/mm²',
      { f: `D${rPv}`, v: tor.pv_MPa, s: S.NUM1 },
      { v: 'SCI P385', s: S.TEXT_C }
    );
    const rVTWeb = addStep(
      L('Web Shear + Torsion Interaction (Open)', '腹板剪扭組合 (開口)'),
      'UR_VTw',
      '= UR_Vy² + τ_t,w / p_v (EN 1993-1-1 Eq. 6.25)',
      { f: `IF(ABS(D${rT})>0,D${rUrVy}^2+IF(D${rPv}>0,D${rTauTw}/D${rPv},0),0)`, v: tor.urVT_web, s: tor.active ? urStyle(S, tor.urVT_web) : S.NUM3 },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.urVT_web <= 1 ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.urVT_web <= 1 ? S.BADGE_PASS : S.BADGE_FAIL) }
    );
    const rVTFlg = addStep(
      L('Flange Shear + Torsion Interaction (Open)', '翼緣剪扭組合 (開口)'),
      'UR_VTf',
      '= UR_Vx² + τ_t,f / p_v',
      { f: `IF(ABS(D${rT})>0,D${rUrVx}^2+IF(D${rPv}>0,D${rTauTf}/D${rPv},0),0)`, v: tor.urVT_flange, s: tor.active ? urStyle(S, tor.urVT_flange) : S.NUM3 },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.urVT_flange <= 1 ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.urVT_flange <= 1 ? S.BADGE_PASS : S.BADGE_FAIL) }
    );
    rUrVT = addStep(
      L('Governing Shear-Torsion Interaction', '控制剪扭組合應力比'),
      'UR_VT',
      '= MAX(UR_VTw, UR_VTf)',
      { f: `MAX(D${rVTWeb},D${rVTFlg})`, v: tor.urVT, s: tor.active ? urStyle(S, tor.urVT) : S.NUM3 },
      'UR',
      { v: 1.0, s: S.NUM3 },
      { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.urVT <= 1 ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.urVT <= 1 ? S.BADGE_PASS : S.BADGE_FAIL) }
    );
  }

  const rUrTorsion = addStep(
    L('Governing Torsion Check Utilization', '控制抗扭驗算應力比'),
    'UR_T',
    '= IF(|T| > 0, MAX(UR_T0, UR_VT), 0)',
    { f: `IF(ABS(D${rT})>0,MAX(D${rUrTPure},D${rUrVT}),0)`, v: tor.ur, s: tor.active ? urStyle(S, tor.ur) : S.NUM3 },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !tor.active ? naWord : (tor.pass ? passWord : failWord), s: !tor.active ? S.BADGE_INFO : (tor.pass ? S.BADGE_PASS : S.BADGE_FAIL) }
  );

  const rTwist = addStep(
    L('Elastic Twist Angle (Reference)', '彈性扭轉角 (參考值)'),
    'θ',
    '= (|T|×10⁶ × L_mm) / (G × J_mm4) × (180/π)',
    { f: `IF(AND(D${rG}>0,F${rJ}>0),((ABS(D${rT})*1000000*F${rL})/(D${rG}*F${rJ}))*(180/PI()),0)`, v: tor.twistDeg, s: S.NUM2 },
    'deg',
    { v: '—', s: S.TEXT_C },
    { v: 'Reference', s: S.TEXT_C }
  );
  void rTwist;

  if (tor.hasWarping) {
    const rIw = addStep(
      L('Warping Constant (Open Flanged Ref)', '扇性慣性矩 (翹曲常數)'),
      'I_w',
      '= [Iy_mm4 × (D − Tf)² / 4] / 10¹²',
      { f: `(F${rIy}*(D${rD}-D${rTf})^2/4)/1000000000000`, v: tor.Iw_dm6, s: S.NUM3 },
      'dm⁶',
      { f: `D${sb.nextRowNum()}*1000000000000`, v: tor.Iw_dm6 * 1e12, s: S.NUM0 },
      { v: 'mm⁶ (Iw_mm6)', s: S.TEXT_C }
    );
    const rAChar = addStep(
      L('Torsional Bending Constant', '扭彎特徵長度'),
      'a',
      '= √((E × Iw_mm6) / (G × J_mm4))',
      { f: `IF(AND(D${rG}>0,F${rJ}>0),SQRT((D${rE}*F${rIw})/(D${rG}*F${rJ})),0)`, v: tor.aChar_mm, s: S.NUM0 },
      'mm',
      { f: `IF(D${sb.nextRowNum()}>0,F${rL}/D${sb.nextRowNum()},0)`, v: tor.L_over_a, s: S.NUM2 },
      { v: 'Ratio L / a', s: S.TEXT_C }
    );
    void rAChar;
  }

  // -------------------- STEP 9: SERVICEABILITY DEFLECTION (SLS) --------------------
  const sls = res.sls;
  sb.addMergedBanner(`9. ${L('SERVICEABILITY DEFLECTION CHECK (SLS)', '正常使用撓度驗算 (SLS)')} — Section 5.2, Table 5.1`, S.CHK_HDR, 7, 20);

  let deltaFormula, deltaDesc;
  if (state.slsType === 'simple_pt') {
    deltaFormula = `IF(AND(D${rSlsLoad}>0,F${rIx}>0),(D${rSlsLoad}*1000*F${rL}^3)/(48*D${rE}*F${rIx}),0)`;
    deltaDesc = '= (P × 1000 × L³) / (48 × E × Ix)';
  } else if (state.slsType === 'cant_udl') {
    deltaFormula = `IF(AND(D${rSlsLoad}>0,F${rIx}>0),(D${rSlsLoad}*F${rL}^4)/(8*D${rE}*F${rIx}),0)`;
    deltaDesc = '= (w × L⁴) / (8 × E × Ix)';
  } else if (state.slsType === 'fixed_udl') {
    deltaFormula = `IF(AND(D${rSlsLoad}>0,F${rIx}>0),(D${rSlsLoad}*F${rL}^4)/(384*D${rE}*F${rIx}),0)`;
    deltaDesc = '= (w × L⁴) / (384 × E × Ix)';
  } else {
    deltaFormula = `IF(AND(D${rSlsLoad}>0,F${rIx}>0),(5*D${rSlsLoad}*F${rL}^4)/(384*D${rE}*F${rIx}),0)`;
    deltaDesc = '= (5 × w × L⁴) / (384 × E × Ix)';
  }

  const rDelta = addStep(
    L('Calculated Elastic Deflection', '計算彈性撓度'),
    'δ',
    deltaDesc,
    { f: deltaFormula, v: sls.delta_mm, s: S.NUM2_BOLD },
    'mm',
    { f: `F${rSlsDiv}`, v: sls.deltaLim_mm, s: S.NUM2 },
    { v: 'δ_lim (mm)', s: S.TEXT_C }
  );
  const rSpanRatio = addStep(
    L('Actual Span-to-Deflection Ratio', '實際跨撓比'),
    'L / δ',
    '= IF(δ > 0.001, ROUND(L_mm / δ, 0), 0)',
    { f: `IF(D${rDelta}>0.001,ROUND(F${rL}/D${rDelta},0),0)`, v: Number.isFinite(sls.spanRatio) ? sls.spanRatio : 0, s: S.NUM0 },
    '—',
    { f: `D${rSlsDiv}`, v: sls.limitDiv, s: S.NUM0 },
    { v: 'Table 5.1 Limit', s: S.TEXT_C }
  );
  void rSpanRatio;
  const rUrSls = addStep(
    L('Serviceability Deflection Utilization', '撓度驗算應力比'),
    'UR_SLS',
    '= IF(load > 0, δ / δ_lim, 0)',
    { f: `IF(AND(D${rSlsLoad}>0,F${rDelta}>0),D${rDelta}/F${rDelta},0)`, v: sls.ur, s: sls.active ? urStyle(S, sls.ur) : S.NUM3 },
    'UR',
    { v: 1.0, s: S.NUM3 },
    { f: `IF(D${rSlsLoad}<=0,"${naWord}",IF(D${sb.nextRowNum()}<=1,"${passWord}","${failWord}"))`, t: 'str', v: !sls.active ? naWord : (sls.pass ? passWord : failWord), s: !sls.active ? S.BADGE_INFO : (sls.pass ? S.BADGE_PASS : S.BADGE_FAIL) }
  );

  sb.addBlankRow(8);

  // ==================== SECTION D: UTILIZATION SUMMARY TABLE ====================
  sb.addMergedBanner(L('SECTION D. UTILIZATION SUMMARY & OVERALL DESIGN VERDICT', 'D. 各項驗算應力比匯總與總結'), S.SEC_HDR, 7, 22);
  sb.addRow([
    { v: L('Design Check', '驗算項目'), s: S.TBL_HDR },
    { v: L('Symbol', '符號'), s: S.TBL_HDR_C },
    { v: L('HK CoP Steel 2011 Clause', '規範條文'), s: S.TBL_HDR },
    { v: L('Utilization (UR)', '應力比 (UR)'), s: S.TBL_HDR_R },
    { v: L('UR (%)', '百分比'), s: S.TBL_HDR_R },
    { v: L('Limit', '限值'), s: S.TBL_HDR_R },
    { v: L('Result', '驗算結論'), s: S.TBL_HDR_C }
  ], 22);

  const summaryItems = [
    { name: L('Shear Capacity', '抗剪承載力'), sym: 'UR_V', clause: 'Cl. 8.2.1 / 8.4', ref: `D${rUrShear}`, val: sh.ur, pass: sh.pass },
    { name: L('Cross-Section Bending', '截面抗彎承載力'), sym: 'UR_M', clause: 'Cl. 8.2.2', ref: `D${rUrMoment}`, val: mo.ur, pass: mo.pass },
    { name: L('Lateral-Torsional Buckling', '側向扭轉屈曲 (LTB)'), sym: 'UR_LTB', clause: `Cl. 8.3.5 (${ltbTbl})`, ref: `D${rUrLtb}`, val: ltb.ur, exempt: ltb.exempt, pass: ltb.pass },
    { name: isComp ? L('Axial Compression Buckling', '軸壓整體穩定') : L('Axial Tension Capacity', '軸向抗拉承載力'), sym: isComp ? 'UR_Fc' : 'UR_Ft', clause: isComp ? 'Cl. 8.7 / Tbl. 8.8' : 'Cl. 8.6', ref: `D${rUrAxial}`, val: ax.ur, pass: ax.pass },
    { name: L('Combined Axial & Bending', '壓彎／拉彎組合效應'), sym: 'UR_comb', clause: isComp ? 'Cl. 8.9.1 & 8.9.2' : 'Cl. 8.8', ref: `D${rUrCombined}`, val: cb.ur, pass: cb.pass },
    { name: L('Torsion & Shear-Torsion', '抗扭與剪扭組合'), sym: 'UR_T', clause: 'Cl. 8.2.4 / SCI P385', ref: `D${rUrTorsion}`, val: tor.ur, na: !tor.active, isTorsion: true, pass: tor.pass },
    { name: L('Serviceability Deflection (SLS)', '正常使用撓度 (SLS)'), sym: 'UR_SLS', clause: 'Sec. 5.2 / Tbl. 5.1', ref: `D${rUrSls}`, val: sls.ur, na: !sls.active, isSls: true, pass: sls.pass }
  ];

  const sumFirst = sb.nextRowNum();
  for (const item of summaryItems) {
    const r = sb.nextRowNum();
    let statusCell;
    if (item.exempt) {
      statusCell = { v: exemptWord, s: S.BADGE_INFO };
    } else if (item.isTorsion) {
      statusCell = {
        f: `IF(ABS(D${rT})<=0,"${naWord}",IF(D${r}<=1,"${passWord}","${failWord}"))`,
        t: 'str',
        v: !tor.active ? naWord : (item.pass ? passWord : failWord),
        s: !tor.active ? S.BADGE_INFO : (item.pass ? S.BADGE_PASS : S.BADGE_FAIL)
      };
    } else if (item.isSls) {
      statusCell = {
        f: `IF(D${rSlsLoad}<=0,"${naWord}",IF(D${r}<=1,"${passWord}","${failWord}"))`,
        t: 'str',
        v: !sls.active ? naWord : (item.pass ? passWord : failWord),
        s: !sls.active ? S.BADGE_INFO : (item.pass ? S.BADGE_PASS : S.BADGE_FAIL)
      };
    } else {
      statusCell = {
        f: `IF(D${r}<=1,"${passWord}","${failWord}")`,
        t: 'str',
        v: item.pass ? passWord : failWord,
        s: item.pass ? S.BADGE_PASS : S.BADGE_FAIL
      };
    }

    sb.addRow([
      { v: item.name, s: S.TEXT_BOLD },
      { v: item.sym, s: S.SYM },
      { v: item.clause, s: S.TEXT },
      { f: item.ref, v: item.val, s: (item.exempt || item.na) ? S.NUM3 : urStyle(S, item.val) },
      { f: `D${r}`, v: item.val, s: (item.exempt || item.na) ? S.NUM3 : pctStyle(S, item.val) },
      { v: 1.0, s: S.NUM3 },
      statusCell
    ], 21);
  }
  const sumLast = sb.nextRowNum() - 1;

  // Overall Governing Total Row
  const rTotal = sb.nextRowNum();
  const govFormula = `INDEX(A${sumFirst}:A${sumLast},MATCH(MAX(D${sumFirst}:D${sumLast}),D${sumFirst}:D${sumLast},0))`;
  sb.addRow([
    { v: L('OVERALL GOVERNING UTILIZATION', '整體控制應力比與總結'), s: S.TOTAL_LBL },
    { v: 'UR_max', s: S.TOTAL_C },
    { f: govFormula, t: 'str', v: res.summary.governingCheck, s: S.TOTAL_LBL },
    { f: `MAX(D${sumFirst}:D${sumLast})`, v: res.summary.maxUR, s: res.summary.pass ? S.TOTAL_UR_PASS : S.TOTAL_UR_FAIL },
    { f: `D${rTotal}`, v: res.summary.maxUR, s: res.summary.pass ? S.TOTAL_PCT_PASS : S.TOTAL_PCT_FAIL },
    { v: 1.0, s: S.TOTAL_C },
    {
      f: `IF(D${rTotal}<=1,"${overallPassText}","${overallFailText}")`,
      t: 'str',
      v: res.summary.pass ? overallPassText : overallFailText,
      s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL
    }
  ], 25);

  // Patch top overview block with live formulas linking to rGrade, rSecCls, rTotal!
  sb.rows[rSecMeta - 1].cells[4] = { f: `D${rGrade}`, t: 'str', v: m.grade, s: S.TEXT_C };
  sb.rows[rSecMeta - 1].cells[6] = { f: `"Class "&D${rSecCls}`, t: 'str', v: `Class ${cls.sectionClass}`, s: cls.sectionClass <= 3 ? S.BADGE_PASS : S.BADGE_WARN };
  sb.rows[rVerdict - 1].cells[1] = { f: `IF(D${rTotal}<=1,"${overallPassText}","${overallFailText}")`, t: 'str', v: res.summary.pass ? overallPassText : overallFailText, s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL };
  sb.rows[rVerdict - 1].cells[4] = { f: `D${rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) };
  sb.rows[rVerdict - 1].cells[6] = { f: `C${rTotal}`, t: 'str', v: res.summary.governingCheck, s: S.TEXT_C };

  sb.addBlankRow(10);

  // Sign-off Block
  sb.addRow([
    { v: L('Prepared By', '計算人員'), s: S.LABEL },
    { v: '', s: S.TEXT },
    { v: '', s: S.TEXT },
    { v: L('Checked By', '校核人員'), s: S.LABEL },
    { v: '', s: S.TEXT },
    { v: L('Date', '日期'), s: S.LABEL },
    { v: today, s: S.TEXT_C }
  ], 24);
  sb.merge(2, sb.nextRowNum() - 1, 3, sb.nextRowNum() - 1);

  return {
    xml: sb.toXml('portrait', true),
    refs: {
      rRef, rSecMeta, rGrade, rPy, rSecCls, rMass, rL, rF, rMx, rVy, rT, rMcx, rMb, rTc, rTotal, rVerdict
    }
  };
}

// ==================== SHEET 2: SCHEDULE DATA (LIVE-LINKED TO SHEET 1) ====================
function buildSummaryDataXml(sheet1Name, section, res, state, refs, S) {
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const passWord = L('PASS', '通過');
  const failWord = L('FAIL', '不足');
  const sh1 = `'${sheet1Name.replace(/'/g, "''")}'`;

  const sb = new SheetBuilder([24, 20, 10, 12, 12, 12, 10, 12, 12, 12, 12, 13, 13, 13, 12, 12]);

  sb.addMergedBanner(
    L('MEMBER SCHEDULE RECORD (LIVE-LINKED TO CALC SHEET)', '構件設計匯總記錄（實時聯動計算書公式）'),
    S.TITLE, 16, 24
  );

  sb.addRow([
    { v: L('Project / Ref', '構件編號'), s: S.TBL_HDR },
    { v: L('Section', '型鋼規格'), s: S.TBL_HDR },
    { v: L('Grade', '鋼材'), s: S.TBL_HDR_C },
    { v: 'py (MPa)', s: S.TBL_HDR_R },
    { v: L('Class', '截面分類'), s: S.TBL_HDR_C },
    { v: 'Mass (kg/m)', s: S.TBL_HDR_R },
    { v: 'L (m)', s: S.TBL_HDR_R },
    { v: 'F (kN)', s: S.TBL_HDR_R },
    { v: 'Mx (kNm)', s: S.TBL_HDR_R },
    { v: 'Vy (kN)', s: S.TBL_HDR_R },
    { v: 'T (kNm)', s: S.TBL_HDR_R },
    { v: 'Mc,x (kNm)', s: S.TBL_HDR_R },
    { v: 'Mb (kNm)', s: S.TBL_HDR_R },
    { v: 'Tc (kNm)', s: S.TBL_HDR_R },
    { v: 'Max UR', s: S.TBL_HDR_R },
    { v: L('Status', '結論'), s: S.TBL_HDR_C }
  ], 22);

  const rData = sb.nextRowNum();
  sb.addRow([
    { f: `${sh1}!B${refs.rRef}`, t: 'str', v: state.projectRef || 'Member-1', s: S.TEXT_BOLD },
    { f: `${sh1}!B${refs.rSecMeta}`, t: 'str', v: `${section.family} ${section.name}`, s: S.TEXT_BOLD },
    { f: `${sh1}!D${refs.rGrade}`, t: 'str', v: res.material.grade, s: S.TEXT_C },
    { f: `${sh1}!D${refs.rPy}`, v: res.material.py, s: S.NUM1 },
    { f: `"Class "&${sh1}!D${refs.rSecCls}`, t: 'str', v: `Class ${res.classification.sectionClass}`, s: S.TEXT_C },
    { f: `${sh1}!D${refs.rMass}`, v: section.mass, s: S.NUM1 },
    { f: `${sh1}!D${refs.rL}`, v: +state.L_m || 0, s: S.NUM2 },
    { f: `${sh1}!D${refs.rF}`, v: +state.F_kN || 0, s: S.NUM1 },
    { f: `${sh1}!D${refs.rMx}`, v: +state.Mx_kNm || 0, s: S.NUM1 },
    { f: `${sh1}!D${refs.rVy}`, v: +state.Vy_kN || 0, s: S.NUM1 },
    { f: `${sh1}!D${refs.rT}`, v: +state.T_kNm || 0, s: S.NUM2 },
    { f: `${sh1}!D${refs.rMcx}`, v: res.moment.Mcx_kNm, s: S.NUM1 },
    { f: `${sh1}!D${refs.rMb}`, v: res.ltb.Mb_kNm, s: S.NUM1 },
    { f: `${sh1}!D${refs.rTc}`, v: res.torsion.Tc_kNm, s: S.NUM2 },
    { f: `${sh1}!D${refs.rTotal}`, v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
    { f: `IF(O${rData}<=1,"${passWord}","${failWord}")`, t: 'str', v: res.summary.pass ? passWord : failWord, s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
  ], 22);

  return sb.toXml('landscape', false);
}

// ==================== WORKBOOK PACKAGING ====================
export function buildCalcSheetXlsx(section, result, state) {
  const isZh = state.lang === 'zh';
  const sheetNames = isZh ? ['結構計算書', '構件總表數據'] : ['Calc Sheet', 'Schedule Data'];
  const { S, stylesXml } = buildStylesRegistry();

  const { xml: sheet1Xml, refs } = buildCalcSheet(section, result, state, S);
  const sheet2Xml = buildSummaryDataXml(sheetNames[0], section, result, state, refs, S);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${xmlEsc(sheetNames[0])}" sheetId="1" r:id="rId1"/>
    <sheet name="${xmlEsc(sheetNames[1])}" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries = [
    { name: '[Content_Types].xml', data: utf8Encode(contentTypesXml) },
    { name: '_rels/.rels', data: utf8Encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: utf8Encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: utf8Encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: utf8Encode(stylesXml) },
    { name: 'xl/worksheets/sheet1.xml', data: utf8Encode(sheet1Xml) },
    { name: 'xl/worksheets/sheet2.xml', data: utf8Encode(sheet2Xml) }
  ];

  const bytes = buildZipStore(entries);
  const dateStr = getLocalDateStr();
  const refPart = sanitizeFilenamePart(state.projectRef, 'Member');
  const secPart = sanitizeFilenamePart(`${section.family}_${section.name}`, 'Section');
  const filename = `CoP_Steel_2011_${refPart}_${secPart}_${result.material.grade}_${dateStr}.xlsx`;

  return { bytes, filename, sheetNames };
}

export function exportCalcSheetToExcel(section, result, state) {
  const { bytes, filename } = buildCalcSheetXlsx(section, result, state);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
