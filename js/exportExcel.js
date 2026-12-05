// Zero-Dependency Native Excel (.xlsx / OOXML) Calculation Sheet Exporter
// Generates spec-compliant SpreadsheetML (.xlsx) for HKBD CoP Steel 2011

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
  // Pure JS UTF-8 encoder (fallback for JSC / environments without TextEncoder)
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
  // entries: Array<{ name: string, data: Uint8Array }>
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

    // Local file header (30 bytes + filename)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034B50, true); // signature
    lv.setUint16(4, 20, true);         // version needed (2.0)
    lv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
    lv.setUint16(8, 0, true);          // method 0 = STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central directory header (46 bytes + filename)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014B50, true); // signature
    cv.setUint16(4, 20, true);         // version made by
    cv.setUint16(6, 20, true);         // version needed
    cv.setUint16(8, 0x0800, true);     // UTF-8 filename flag
    cv.setUint16(10, 0, true);         // method 0 = STORE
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

  // End of Central Directory (22 bytes)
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

  // Style indices mapped cleanly by semantic name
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
    NOTE: addXf('<xf numFmtId="0" fontId="10" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    NOTE_WARN: addXf('<xf numFmtId="0" fontId="8" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>'),
    NUM0: addXf('<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM1: addXf('<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM2: addXf('<xf numFmtId="2" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM3: addXf('<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
    NUM1_BOLD: addXf('<xf numFmtId="166" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>'),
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
  <fonts count="12">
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
  </fonts>
  <fills count="13">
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
          // Formula cell with cached result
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
  <pageMargins left="0.45" right="0.45" top="0.55" bottom="0.55" header="0.25" footer="0.25"/>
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

// ==================== CALC SHEET WORKSHEET (SHEET 1) ====================
function buildCalcSheetXml(section, res, state, S) {
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const passWord = L('PASS', '通過');
  const failWord = L('FAIL', '不足');
  const exemptWord = L('EXEMPT', '免驗算');
  const naWord = L('N/A', '不適用');
  const today = getLocalDateStr();

  // 6 columns tuned for A4 portrait (~108 character width total)
  const sb = new SheetBuilder([30, 18, 15, 15, 13, 18]);

  // Title & Code Banner
  sb.addMergedBanner(
    L('STRUCTURAL STEEL MEMBER DESIGN CALCULATION SHEET', '香港鋼結構構件設計計算書 (CoP Steel 2011)'),
    S.TITLE, 6, 28
  );
  sb.addMergedBanner(
    L(
      'Design Code: Hong Kong Buildings Department — Code of Practice for the Structural Use of Steel 2011',
      '設計規範：香港屋宇署《鋼結構作業守則 2011》(HKBD CoP Steel 2011)'
    ),
    S.SUBTITLE, 6, 19
  );
  sb.addBlankRow(6);

  // Project & Member Overview Block
  const secTitle = `${section.family} ${section.name}${['SHS', 'RHS', 'CHS'].includes(section.family) ? ` (${state.forming})` : ''}`;
  const classNames = {
    1: L('Class 1 (Plastic)', '第 1 類 (塑性截面)'),
    2: L('Class 2 (Compact)', '第 2 類 (緊密截面)'),
    3: L('Class 3 (Semi-compact)', '第 3 類 (半緊密截面)'),
    4: L('Class 4 (Slender)', '第 4 類 (纖細截面)')
  };

  sb.addMergedBanner(L('PROJECT & DESIGN SUMMARY', '項目資料與設計結果總覽'), S.SEC_HDR, 6, 22);
  sb.addRow([
    { v: L('Project / Element Ref', '項目 / 構件編號'), s: S.LABEL },
    { v: state.projectRef || 'Member-1', s: S.TEXT_BOLD },
    { v: '', s: S.TEXT_BOLD },
    { v: L('Calculation Date', '計算日期'), s: S.LABEL },
    { v: today, s: S.TEXT_C },
    { v: '', s: S.TEXT_C }
  ], 21);
  sb.merge(2, sb.nextRowNum() - 1, 3, sb.nextRowNum() - 1);
  sb.merge(5, sb.nextRowNum() - 1, 6, sb.nextRowNum() - 1);

  sb.addRow([
    { v: L('Selected Section', '選用型鋼截面'), s: S.LABEL },
    { v: secTitle, s: S.TEXT_BOLD },
    { v: '', s: S.TEXT_BOLD },
    { v: L('Standard / Process', '製造標準 / 工藝'), s: S.LABEL },
    { v: getStandardTag(section.family, state.forming), s: S.TEXT_C },
    { v: '', s: S.TEXT_C }
  ], 21);
  sb.merge(2, sb.nextRowNum() - 1, 3, sb.nextRowNum() - 1);
  sb.merge(5, sb.nextRowNum() - 1, 6, sb.nextRowNum() - 1);

  sb.addRow([
    { v: L('Steel Grade & py', '鋼材牌號與設計強度'), s: S.LABEL },
    { v: `${res.material.grade} (py = ${res.material.py} N/mm²)`, s: S.TEXT_BOLD },
    { v: '', s: S.TEXT_BOLD },
    { v: L('Section Classification', '截面分類'), s: S.LABEL },
    { v: classNames[res.classification.sectionClass] || `Class ${res.classification.sectionClass}`, s: res.classification.sectionClass <= 3 ? S.BADGE_PASS : S.BADGE_WARN },
    { v: '', s: res.classification.sectionClass <= 3 ? S.BADGE_PASS : S.BADGE_WARN }
  ], 21);
  sb.merge(2, sb.nextRowNum() - 1, 3, sb.nextRowNum() - 1);
  sb.merge(5, sb.nextRowNum() - 1, 6, sb.nextRowNum() - 1);

  // Reserve overall summary row (we'll patch its live formula once the Summary Table row is known)
  const overallRow = sb.addRow([
    { v: L('Overall Design Result', '總體驗算結論'), s: S.LABEL },
    { v: res.summary.pass ? L('ADEQUATE — PASS', '驗算通過 — 滿足規範') : L('INADEQUATE — FAIL', '驗算不通過 — 截面不足'), s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL },
    { v: '', s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL },
    { v: L('Max Utilization (UR)', '最大應力比 (UR)'), s: S.LABEL },
    { v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
    { v: res.summary.governingCheck, s: S.TEXT_C }
  ], 24);
  sb.merge(2, overallRow, 3, overallRow);

  sb.addBlankRow(8);

  // ==================== SECTION A: DESIGN INPUTS ====================
  sb.addMergedBanner(L('A. DESIGN ACTIONS, MEMBER GEOMETRY & FACTORS', 'A. 設計內力、計算長度與彎矩係數'), S.SEC_HDR, 6, 22);
  sb.addRow([
    { v: L('Factored ULS / SLS Action', '設計內力 / 荷載參數'), s: S.TBL_HDR },
    { v: L('Value', '數值'), s: S.TBL_HDR_R },
    { v: L('Unit', '單位'), s: S.TBL_HDR_C },
    { v: L('Geometry / Buckling Factor', '幾何與穩定係數'), s: S.TBL_HDR },
    { v: L('Value', '數值'), s: S.TBL_HDR_R },
    { v: L('Unit / Note', '單位 / 備註'), s: S.TBL_HDR_C }
  ], 22);

  const isComp = state.axialType === 'compression';
  const rIn1 = sb.addRow([
    { v: isComp ? L('Axial Compression Fc', '軸向壓力 Fc') : L('Axial Tension Ft', '軸向拉力 Ft'), s: S.TEXT },
    { v: +state.F_kN || 0, s: S.NUM1 },
    { v: 'kN', s: S.TEXT_C },
    { v: L('Member Length L', '構件長度 L'), s: S.TEXT },
    { v: +state.L_m || 0, s: S.NUM2 },
    { v: 'm', s: S.TEXT_C }
  ]);
  const rIn2 = sb.addRow([
    { v: L('Major Axis Moment Mx', '強軸彎矩 Mx'), s: S.TEXT },
    { v: +state.Mx_kNm || 0, s: S.NUM1 },
    { v: 'kNm', s: S.TEXT_C },
    { v: L('Major Factor k_x (L_Ex)', '強軸係數 k_x'), s: S.TEXT },
    { v: +state.kx || 0, s: S.NUM2 },
    { v: `L_Ex = ${(res.axial.LEx_mm / 1000).toFixed(2)} m`, s: S.TEXT_C }
  ]);
  const rIn3 = sb.addRow([
    { v: L('Minor Axis Moment My', '弱軸彎矩 My'), s: S.TEXT },
    { v: +state.My_kNm || 0, s: S.NUM1 },
    { v: 'kNm', s: S.TEXT_C },
    { v: L('Minor Factor k_y (L_Ey)', '弱軸係數 k_y'), s: S.TEXT },
    { v: +state.ky || 0, s: S.NUM2 },
    { v: `L_Ey = ${(res.axial.LEy_mm / 1000).toFixed(2)} m`, s: S.TEXT_C }
  ]);
  const rIn4 = sb.addRow([
    { v: L('Major Shear Force Vy', '強軸剪力 Vy'), s: S.TEXT },
    { v: +state.Vy_kN || 0, s: S.NUM1 },
    { v: 'kN', s: S.TEXT_C },
    { v: L('LTB Factor k_LT (L_E)', '側扭係數 k_LT'), s: S.TEXT },
    { v: +state.kLT || 0, s: S.NUM2 },
    { v: `L_E = ${(res.ltb.LE_mm / 1000).toFixed(2)} m`, s: S.TEXT_C }
  ]);
  const rIn5 = sb.addRow([
    { v: L('Minor Shear Force Vx', '弱軸剪力 Vx'), s: S.TEXT },
    { v: +state.Vx_kN || 0, s: S.NUM1 },
    { v: 'kN', s: S.TEXT_C },
    { v: L('LTB Moment Factor m_LT', '側扭彎矩係數 m_LT'), s: S.TEXT },
    { v: +state.mLT || 0, s: S.NUM3 },
    { v: 'Table 8.4', s: S.TEXT_C }
  ]);
  const slsTypeLabel = (SLS_LABELS[state.lang] || SLS_LABELS.en)[state.slsType] || state.slsType;
  sb.addRow([
    { v: L('SLS Imposed Load', 'SLS 活荷載標準值'), s: S.TEXT },
    { v: +state.slsLoad || 0, s: S.NUM1 },
    { v: state.slsType === 'simple_pt' ? 'kN' : 'kN/m', s: S.TEXT_C },
    { v: L('Moment Factors m_x / m_y', '彎矩係數 m_x / m_y'), s: S.TEXT },
    { v: `${state.mx} / ${state.my}`, s: S.TEXT_C },
    { v: 'Table 8.9', s: S.TEXT_C }
  ]);
  sb.addRow([
    { v: L('SLS Support & Loading', 'SLS 支承與荷載類型'), s: S.TEXT },
    { v: slsTypeLabel, s: S.TEXT },
    { v: '', s: S.TEXT },
    { v: L('SLS Limit (Table 5.1)', 'SLS 撓度限值 (表 5.1)'), s: S.TEXT },
    { v: `L / ${state.slsLimitDiv}`, s: S.TEXT_C },
    { v: `${res.sls.deltaLim_mm} mm`, s: S.TEXT_C }
  ]);
  sb.merge(2, sb.nextRowNum() - 1, 3, sb.nextRowNum() - 1);

  sb.addBlankRow(8);

  // ==================== SECTION B: SECTION PROPERTIES ====================
  sb.addMergedBanner(L('B. GEOMETRIC & SECTION PROPERTIES', 'B. 截面幾何與力學特性'), S.SEC_HDR, 6, 22);
  sb.addRow([
    { v: L('Property', '截面參數'), s: S.TBL_HDR },
    { v: L('Value', '數值'), s: S.TBL_HDR_R },
    { v: L('Unit', '單位'), s: S.TBL_HDR_C },
    { v: L('Property', '截面參數'), s: S.TBL_HDR },
    { v: L('Value', '數值'), s: S.TBL_HDR_R },
    { v: L('Unit', '單位'), s: S.TBL_HDR_C }
  ], 22);

  const propPairs = [
    [L('Overall Depth D', '截面高度 D'), section.D, 'mm', L('Overall Width B', '截面寬度 B'), section.B, 'mm'],
    [L('Web Thickness t (tw)', '腹板厚度 t (tw)'), section.t, 'mm', L('Flange Thickness T (Tf)', '翼緣厚度 T (Tf)'), section.T, 'mm'],
    [
      section.isWelded ? L('Fillet Weld Leg sw', '角焊縫尺寸 sw') : L('Root / Corner Radius r', '圓角半徑 r'),
      section.isWelded ? (section.sw ?? 0) : section.r,
      'mm',
      L('Unit Mass', '每米重量'),
      section.mass,
      'kg/m'
    ],
    [L('Cross-Section Area A', '截面面積 A'), section.A, 'cm²', L('Torsion Constant J', '抗扭慣性矩 J'), section.J, 'cm⁴'],
    [L('Second Moment Ix (Major)', '強軸慣性矩 Ix'), section.Ix, 'cm⁴', L('Second Moment Iy (Minor)', '弱軸慣性矩 Iy'), section.Iy, 'cm⁴'],
    [L('Radius of Gyration rx', '強軸迴轉半徑 rx'), section.rx, 'cm', L('Radius of Gyration ry', '弱軸迴轉半徑 ry'), section.rv ? `${section.ry} (rv:${section.rv})` : section.ry, 'cm'],
    [L('Elastic Modulus Zx', '強軸彈性模量 Zx'), section.Zx, 'cm³', L('Elastic Modulus Zy', '弱軸彈性模量 Zy'), section.Zy, 'cm³'],
    [L('Plastic Modulus Sx', '強軸塑性模量 Sx'), section.Sx, 'cm³', L('Plastic Modulus Sy', '弱軸塑性模量 Sy'), section.Sy, 'cm³'],
    [L('Buckling Parameter u', '屈曲係數 u'), section.u, '—', L('Torsional Index x', '抗扭指數 x'), section.x, '—']
  ];

  for (const [k1, v1, u1, k2, v2, u2] of propPairs) {
    sb.addRow([
      { v: k1, s: S.TEXT },
      { v: v1, s: typeof v1 === 'number' ? S.NUM1 : S.TEXT_C },
      { v: u1, s: S.TEXT_C },
      { v: k2, s: S.TEXT },
      { v: v2, s: typeof v2 === 'number' ? S.NUM1 : S.TEXT_C },
      { v: u2, s: S.TEXT_C }
    ]);
  }

  sb.addBlankRow(8);

  // ==================== SECTION C: CLAUSE-BY-CLAUSE VERIFICATION ====================
  sb.addMergedBanner(L('C. CLAUSE-BY-CLAUSE DESIGN VERIFICATION (HK CoP STEEL 2011)', 'C. 逐條規範驗算明細 (香港鋼結構作業守則 2011)'), S.SEC_HDR, 6, 22);
  sb.addRow([
    { v: L('Verification Item / Parameter', '驗算項目 / 參數'), s: S.TBL_HDR },
    { v: L('Clause / Reference', '規範條文'), s: S.TBL_HDR },
    { v: L('Applied / Actual', '設計值 / 實際值'), s: S.TBL_HDR_R },
    { v: L('Capacity / Limit', '承載力 / 限值'), s: S.TBL_HDR_R },
    { v: L('UR / Unit', '應力比 / 單位'), s: S.TBL_HDR_R },
    { v: L('Status / Note', '結論 / 備註'), s: S.TBL_HDR_C }
  ], 22);

  // --- 1. Material & Design Strength ---
  const m = res.material;
  sb.addMergedBanner(`1. ${L('Material & Design Strength', '材料設計強度與係數')} — Section 3.1 (${m.tableRef})`, S.CHK_HDR, 6, 20);
  sb.addRow([
    { v: L('Controlling Thickness t_max', '控制板厚 t_max'), s: S.TEXT },
    { v: m.tableRef, s: S.TEXT },
    { v: m.tMax, s: S.NUM1 },
    { v: '—', s: S.TEXT_C },
    { v: 'mm', s: S.TEXT_C },
    { v: m.grade, s: S.BADGE_INFO }
  ]);
  const rPy = sb.addRow([
    { v: L('Design Strength py', '鋼材設計強度 py'), s: S.TEXT },
    { v: m.tableRef, s: S.TEXT },
    { v: m.py, s: S.NUM1_BOLD },
    { v: '—', s: S.TEXT_C },
    { v: 'N/mm²', s: S.TEXT_C },
    { v: L('Basic py', '基本設計強度'), s: S.TEXT_C }
  ]);
  sb.addRow([
    { v: L('Modulus of Elasticity E', '彈性模量 E'), s: S.TEXT },
    { v: 'Clause 3.1.6', s: S.TEXT },
    { v: m.E, s: S.NUM0 },
    { v: '—', s: S.TEXT_C },
    { v: 'N/mm²', s: S.TEXT_C },
    { v: '205 GPa', s: S.TEXT_C }
  ]);
  sb.addRow([
    { v: L('Material Parameter ε = √(275 / py)', '材料係數 ε = √(275 / py)'), s: S.TEXT },
    { v: 'Section 7', s: S.TEXT },
    { f: `ROUND(SQRT(275/C${rPy}),3)`, v: m.eps, s: S.NUM3 },
    { v: '—', s: S.TEXT_C },
    { v: '—', s: S.TEXT_C },
    { v: L('Formula linked', '自動公式'), s: S.TEXT_C }
  ]);
  if (res.classification.sectionClass === 4) {
    sb.addRow([
      { v: L('Class 4 Reduced Strength pyr', '第 4 類折減設計強度 pyr'), s: S.TEXT },
      { v: 'Clause 7.6.2', s: S.TEXT },
      { v: m.pyEff, s: S.NUM1_BOLD },
      { v: m.py, s: S.NUM1 },
      { v: 'N/mm²', s: S.TEXT_C },
      { v: `Factor = ${res.classification.slenderFactor}`, s: S.BADGE_WARN }
    ]);
  }

  // --- 2. Section Classification ---
  const c = res.classification;
  sb.addMergedBanner(`2. ${L('Section Classification', '截面局部屈曲分類')} — Section 7 (${c.tableRef}, r₂ = ${c.r2})`, S.CHK_HDR, 6, 20);
  for (const el of c.elements) {
    sb.addRow([
      { v: el.label, s: S.TEXT },
      { v: c.tableRef, s: S.TEXT },
      { v: el.ratio, s: S.NUM2 },
      { v: `${el.lim1} / ${el.lim2} / ${el.lim3}`, s: S.TEXT_C },
      { v: 'b/t or d/t', s: S.TEXT_C },
      { v: `Class ${el.cls}`, s: el.cls <= 3 ? S.BADGE_PASS : S.BADGE_WARN }
    ]);
  }
  sb.addMergedBanner(
    c.sectionClass === 4
      ? L(
          `Class 4 Slender Section: Reduced design strength factor = ${c.slenderFactor} (pyr = ${c.pyr} N/mm²) applied per Clause 7.6.2.`,
          `第 4 類纖細截面：依第 7.6.2 條採用折減係數 ${c.slenderFactor} (pyr = ${c.pyr} N/mm²)。`
        )
      : L(
          `Overall Classification: ${classNames[c.sectionClass]} (Limits shown as [Class 1 / Class 2 / Class 3]).`,
          `整體截面分類：${classNames[c.sectionClass]}（限值順序為 [第 1 類 / 第 2 類 / 第 3 類]）。`
        ),
    c.sectionClass === 4 ? S.NOTE_WARN : S.NOTE, 6, 20
  );

  // --- 3. Shear Capacity & Web Buckling ---
  const sh = res.shear;
  sb.addMergedBanner(`3. ${L('Shear Capacity & Web Buckling', '抗剪承載力與腹板剪切屈曲')} — Cl. 8.2.1 & Cl. ${m.isWelded ? '8.4.4.2 (Welded)' : '8.4.6'}`, S.CHK_HDR, 6, 20);
  sb.addRow([
    { v: L('Shear Area Av,y / Av,x', '抗剪面積 Av,y / Av,x'), s: S.TEXT },
    { v: 'Clause 8.2.1', s: S.TEXT },
    { v: sh.Avy_mm2, s: S.NUM0 },
    { v: sh.Avx_mm2, s: S.NUM0 },
    { v: 'mm²', s: S.TEXT_C },
    { v: 'Av,y | Av,x', s: S.TEXT_C }
  ]);
  const rVy = sb.addRow([
    { v: L('Major Axis Shear (Vy / Pv,y)', '強軸抗剪驗算 (Vy / Pv,y)'), s: S.TEXT },
    { v: 'Clause 8.2.1', s: S.TEXT },
    { f: `B${rIn4}`, v: Math.abs(+state.Vy_kN || 0), s: S.NUM1 },
    { v: sh.Pvy_kN, s: S.NUM1 },
    { f: `IF(D${sb.nextRowNum()}>0,C${sb.nextRowNum()}/D${sb.nextRowNum()},0)`, v: sh.urVy, s: urStyle(S, sh.urVy) },
    { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.urVy <= 1 ? passWord : failWord, s: sh.urVy <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  ]);
  const rVx = sb.addRow([
    { v: L('Minor Axis Shear (Vx / Pv,x)', '弱軸抗剪驗算 (Vx / Pv,x)'), s: S.TEXT },
    { v: 'Clause 8.2.1', s: S.TEXT },
    { f: `B${rIn5}`, v: Math.abs(+state.Vx_kN || 0), s: S.NUM1 },
    { v: sh.Pvx_kN, s: S.NUM1 },
    { f: `IF(D${sb.nextRowNum()}>0,C${sb.nextRowNum()}/D${sb.nextRowNum()},0)`, v: sh.urVx, s: urStyle(S, sh.urVx) },
    { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: sh.urVx <= 1 ? passWord : failWord, s: sh.urVx <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  ]);
  sb.addRow([
    { v: L(`Web Shear Buckling (d/t vs ${sh.shearBucklingCoeff}ε)`, `腹板剪切屈曲 (d/t 對比 ${sh.shearBucklingCoeff}ε)`), s: S.TEXT },
    { v: m.isWelded ? 'Cl. 8.4.4.2' : 'Cl. 8.4.6', s: S.TEXT },
    { v: sh.dtWeb, s: S.NUM1 },
    { v: sh.shearBucklingLimit, s: S.NUM1 },
    { v: 'd/t', s: S.TEXT_C },
    { v: sh.needsShearBuckling ? L('Reduced Pv,y', '已折減 Pv,y') : L('No Buckling', '無剪切屈曲'), s: sh.needsShearBuckling ? S.BADGE_WARN : S.BADGE_PASS }
  ]);
  sb.addMergedBanner(
    sh.highShearY
      ? L('High Shear (Vy > 0.6·Pv,y): Moment capacity Mc,x reduced per Clause 8.2.2.2.', '高剪力區域 (Vy > 0.6·Pv,y)：已依第 8.2.2.2 條折減抗彎承載力 Mc,x。')
      : sh.avNote,
    sh.highShearY ? S.NOTE_WARN : S.NOTE, 6, 19
  );

  // --- 4. Moment Capacity ---
  const mo = res.moment;
  sb.addMergedBanner(`4. ${L('Moment Capacity (Cross-Section)', '截面抗彎承載力')} — Clause 8.2.2 (Class ${c.sectionClass})`, S.CHK_HDR, 6, 20);
  const rMx = sb.addRow([
    { v: L('Major Axis Bending (Mx / Mc,x)', '強軸抗彎驗算 (Mx / Mc,x)'), s: S.TEXT },
    { v: 'Clause 8.2.2', s: S.TEXT },
    { f: `B${rIn2}`, v: Math.abs(+state.Mx_kNm || 0), s: S.NUM1 },
    { v: mo.Mcx_kNm, s: S.NUM1 },
    { f: `IF(D${sb.nextRowNum()}>0,C${sb.nextRowNum()}/D${sb.nextRowNum()},0)`, v: mo.urMx, s: urStyle(S, mo.urMx) },
    { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: mo.urMx <= 1 ? passWord : failWord, s: mo.urMx <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  ]);
  const rMy = sb.addRow([
    { v: L('Minor Axis Bending (My / Mc,y)', '弱軸抗彎驗算 (My / Mc,y)'), s: S.TEXT },
    { v: 'Clause 8.2.2', s: S.TEXT },
    { f: `B${rIn3}`, v: Math.abs(+state.My_kNm || 0), s: S.NUM1 },
    { v: mo.Mcy_kNm, s: S.NUM1 },
    { f: `IF(D${sb.nextRowNum()}>0,C${sb.nextRowNum()}/D${sb.nextRowNum()},0)`, v: mo.urMy, s: urStyle(S, mo.urMy) },
    { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: mo.urMy <= 1 ? passWord : failWord, s: mo.urMy <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  ]);
  sb.addMergedBanner(mo.note, S.NOTE, 6, 19);

  // --- 5. Lateral-Torsional Buckling (LTB) ---
  const ltb = res.ltb;
  const ltbTbl = ltb.tableRef || 'Table 8.3a (Rolled)';
  sb.addMergedBanner(`5. ${L('Lateral-Torsional Buckling (LTB)', '整體側向扭轉屈曲 (LTB)')} — Cl. 8.3.5, ${ltbTbl} & Table 8.4`, S.CHK_HDR, 6, 20);
  let rLtbUr;
  if (ltb.exempt) {
    rLtbUr = sb.addRow([
      { v: L('LTB Buckling Check', '側扭屈曲驗算'), s: S.TEXT },
      { v: 'Cl. 8.3.5.3', s: S.TEXT },
      { v: 0, s: S.NUM1 },
      { v: ltb.Mb_kNm, s: S.NUM1 },
      { v: 0, s: S.UR_PASS },
      { v: exemptWord, s: S.BADGE_INFO }
    ]);
    sb.addMergedBanner(ltb.reason, S.NOTE, 6, 19);
  } else {
    sb.addRow([
      { v: L('Effective Length L_E & Slenderness λ', '側扭計算長度 L_E 與長細比 λ'), s: S.TEXT },
      { v: 'Cl. 8.3.5.2', s: S.TEXT },
      { v: +(ltb.LE_mm / 1000).toFixed(2), s: S.NUM2 },
      { v: ltb.lambda, s: S.NUM1 },
      { v: 'm | λ', s: S.TEXT_C },
      { v: `u=${ltb.u}, x=${ltb.x}, v=${ltb.v}, βw=${ltb.betaW}`, s: S.TEXT_C }
    ]);
    sb.addRow([
      { v: L('Equivalent Slenderness λ_LT (λ_L0)', '等效側扭長細比 λ_LT (λ_L0)'), s: S.TEXT },
      { v: 'App. 8.2', s: S.TEXT },
      { v: ltb.lambdaLT, s: S.NUM1 },
      { v: ltb.lambdaL0, s: S.NUM1 },
      { v: `η_LT=${ltb.etaLT}`, s: S.TEXT_C },
      { v: `pb = ${ltb.pb} N/mm²`, s: S.TEXT_C }
    ]);
    const rThis = sb.nextRowNum();
    rLtbUr = sb.addRow([
      { v: L('LTB Resistance (m_LT·Mx / Mb)', '側扭抗彎驗算 (m_LT·Mx / Mb)'), s: S.TEXT },
      { v: ltbTbl, s: S.TEXT },
      { f: `E${rIn5}*B${rIn2}`, v: +(ltb.mLT * Math.abs(+state.Mx_kNm || 0)).toFixed(2), s: S.NUM1 },
      { v: ltb.Mb_kNm, s: S.NUM1 },
      { f: `IF(D${rThis}>0,C${rThis}/D${rThis},0)`, v: ltb.ur, s: urStyle(S, ltb.ur) },
      { f: `IF(E${rThis}<=1,"${passWord}","${failWord}")`, t: 'str', v: ltb.pass ? passWord : failWord, s: ltb.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
  }

  // --- 6. Axial Capacity & Buckling ---
  const ax = res.axial;
  sb.addMergedBanner(
    `6. ${L('Axial Capacity & Buckling', '軸向抗壓／抗拉承載力')} — ${isComp ? 'Clause 8.7, Tables 8.7 & 8.8' : 'Clause 8.6 (Tension Member)'}`,
    S.CHK_HDR, 6, 20
  );
  let rAxialUr;
  if (isComp) {
    sb.addRow([
      { v: L('Buckling Curves (Table 8.7) x / y', '柱子穩定曲線 (表 8.7) x / y'), s: S.TEXT },
      { v: 'Table 8.7', s: S.TEXT },
      { v: `Curve ${ax.curves.x}`, s: S.TEXT_C },
      { v: `Curve ${ax.curves.y}`, s: S.TEXT_C },
      { v: ax.weldedReduction > 0 ? `py,c=${ax.pyComp}` : `py=${m.pyEff}`, s: S.TEXT_C },
      { v: ax.weldedReduction > 0 ? 'py − 20 (Cl. 8.7.6)' : 'N/mm²', s: ax.weldedReduction > 0 ? S.BADGE_WARN : S.TEXT_C }
    ]);
    sb.addRow([
      { v: L('Slenderness λ_x / ' + (ax.isAngleMinorV ? 'λ_v (minor)' : 'λ_y'), '軸壓長細比 λ_x / ' + (ax.isAngleMinorV ? 'λ_v (弱主軸)' : 'λ_y')), s: S.TEXT },
      { v: 'Cl. 8.7.2', s: S.TEXT },
      { v: ax.lambdaX, s: S.NUM1 },
      { v: ax.lambdaY, s: S.NUM1 },
      { v: 'λ_x | λ_y', s: S.TEXT_C },
      { v: ax.slendernessWarn ? `λ = ${ax.maxSlenderness} > 180` : `max λ = ${ax.maxSlenderness}`, s: ax.slendernessWarn ? S.BADGE_WARN : S.TEXT_C }
    ]);
    sb.addRow([
      { v: L('Compressive Strength pc,x / pc,y', '穩定抗壓強度 pc,x / pc,y'), s: S.TEXT },
      { v: 'Table 8.8', s: S.TEXT },
      { v: ax.pcx, s: S.NUM1 },
      { v: ax.pcy, s: S.NUM1 },
      { v: 'N/mm²', s: S.TEXT_C },
      { v: 'pc,x | pc,y', s: S.TEXT_C }
    ]);
    const rPcxPcy = sb.addRow([
      { v: L('Axis Capacities Pc,x / Pc,y', '各軸抗壓承載力 Pc,x / Pc,y'), s: S.TEXT },
      { v: 'Cl. 8.7.4', s: S.TEXT },
      { v: ax.Pcx_kN, s: S.NUM1 },
      { v: ax.Pcy_kN, s: S.NUM1 },
      { v: 'kN', s: S.TEXT_C },
      { v: 'Pc,x | Pc,y', s: S.TEXT_C }
    ]);
    const rThis = sb.nextRowNum();
    rAxialUr = sb.addRow([
      { v: L('Governing Compression (Fc / Pc)', '控制軸壓驗算 (Fc / Pc)'), s: S.TEXT },
      { v: 'Cl. 8.7.4', s: S.TEXT },
      { f: `B${rIn1}`, v: Math.abs(+state.F_kN || 0), s: S.NUM1 },
      { f: `MIN(C${rPcxPcy},D${rPcxPcy})`, v: ax.Pc_kN, s: S.NUM1_BOLD },
      { f: `IF(D${rThis}>0,C${rThis}/D${rThis},0)`, v: ax.ur, s: urStyle(S, ax.ur) },
      { f: `IF(E${rThis}<=1,"${passWord}","${failWord}")`, t: 'str', v: ax.pass ? passWord : failWord, s: ax.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
    sb.addMergedBanner(
      ax.slendernessWarn
        ? L(`Warning: Slenderness λ = ${ax.maxSlenderness} > 180 (typical CoP limit for compression struts).`, `注意：長細比 λ = ${ax.maxSlenderness} > 180（超過受壓構件常用限值）。`)
        : ax.curves.note,
      ax.slendernessWarn ? S.NOTE_WARN : S.NOTE, 6, 19
    );
  } else {
    const rThis = sb.nextRowNum();
    rAxialUr = sb.addRow([
      { v: L('Axial Tension Capacity (Ft / Pt = Ag·py)', '軸向抗拉驗算 (Ft / Pt = Ag·py)'), s: S.TEXT },
      { v: 'Cl. 8.6.1', s: S.TEXT },
      { f: `B${rIn1}`, v: Math.abs(+state.F_kN || 0), s: S.NUM1 },
      { v: ax.Pt_kN, s: S.NUM1_BOLD },
      { f: `IF(D${rThis}>0,C${rThis}/D${rThis},0)`, v: ax.ur, s: urStyle(S, ax.ur) },
      { f: `IF(E${rThis}<=1,"${passWord}","${failWord}")`, t: 'str', v: ax.pass ? passWord : failWord, s: ax.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
  }

  // --- 7. Combined Axial & Biaxial Bending ---
  const cb = res.combined;
  sb.addMergedBanner(
    `7. ${L('Combined Axial & Biaxial Bending', '壓彎／拉彎組合效應驗算')} — ${isComp ? 'Cl. 8.9.1 & 8.9.2' : 'Cl. 8.8 (Tension + Bending)'}`,
    S.CHK_HDR, 6, 20
  );
  const rCb1 = sb.addRow([
    { v: L('Cross-Section Capacity (F/Ag·py + Mx/Mcx + My/Mcy)', '截面強度組合 (F/Ag·py + Mx/Mcx + My/Mcy)'), s: S.TEXT },
    { v: isComp ? 'Cl. 8.9.1' : 'Cl. 8.8', s: S.TEXT },
    { v: cb.urCrossSection, s: S.NUM3 },
    { v: 1.0, s: S.NUM3 },
    { v: cb.urCrossSection, s: urStyle(S, cb.urCrossSection) },
    { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urCrossSection <= 1 ? passWord : failWord, s: cb.urCrossSection <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
  ]);
  let rCbLast = rCb1;
  if (isComp) {
    sb.addRow([
      { v: L('Major Axis Buckling (Fc/Pcx + mx·Mx/Mcx + my·My/Mcy)', '強軸整體穩定組合 (Fc/Pcx + mx·Mx/Mcx + my·My/Mcy)'), s: S.TEXT },
      { v: 'Cl. 8.9.2', s: S.TEXT },
      { v: cb.urBuckMajor, s: S.NUM3 },
      { v: 1.0, s: S.NUM3 },
      { v: cb.urBuckMajor, s: urStyle(S, cb.urBuckMajor) },
      { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckMajor <= 1 ? passWord : failWord, s: cb.urBuckMajor <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
    sb.addRow([
      { v: L('Minor Axis Buckling (Fc/Pcy + mx·Mx/Mcx + my·My/Mcy)', '弱軸整體穩定組合 (Fc/Pcy + mx·Mx/Mcx + my·My/Mcy)'), s: S.TEXT },
      { v: 'Cl. 8.9.2', s: S.TEXT },
      { v: cb.urBuckMinor, s: S.NUM3 },
      { v: 1.0, s: S.NUM3 },
      { v: cb.urBuckMinor, s: urStyle(S, cb.urBuckMinor) },
      { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckMinor <= 1 ? passWord : failWord, s: cb.urBuckMinor <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
    rCbLast = sb.addRow([
      { v: L('LTB Interaction (Fc/Pcy + mLT·Mx/Mb + my·My/Mcy)', '側扭穩定組合 (Fc/Pcy + mLT·Mx/Mb + my·My/Mcy)'), s: S.TEXT },
      { v: 'Cl. 8.9.2', s: S.TEXT },
      { v: cb.urBuckLTB, s: S.NUM3 },
      { v: 1.0, s: S.NUM3 },
      { v: cb.urBuckLTB, s: urStyle(S, cb.urBuckLTB) },
      { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckLTB <= 1 ? passWord : failWord, s: cb.urBuckLTB <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
  } else {
    rCbLast = sb.addRow([
      { v: L('Tension + Bending Interaction', '拉彎組合交互作用'), s: S.TEXT },
      { v: 'Cl. 8.8', s: S.TEXT },
      { v: cb.urBuckMajor, s: S.NUM3 },
      { v: 1.0, s: S.NUM3 },
      { v: cb.urBuckMajor, s: urStyle(S, cb.urBuckMajor) },
      { f: `IF(E${sb.nextRowNum()}<=1,"${passWord}","${failWord}")`, t: 'str', v: cb.urBuckMajor <= 1 ? passWord : failWord, s: cb.urBuckMajor <= 1 ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
  }

  // --- 8. Serviceability Deflection (SLS) ---
  const sls = res.sls;
  sb.addMergedBanner(`8. ${L('Serviceability Deflection (SLS)', '正常使用撓度驗算 (SLS)')} — Section 5.2, Table 5.1 (L / ${sls.limitDiv})`, S.CHK_HDR, 6, 20);
  let rSlsUr;
  if (sls.active) {
    const rThis = sb.nextRowNum();
    rSlsUr = sb.addRow([
      { v: L(`Deflection δ vs L/${sls.limitDiv} (${sls.formula})`, `計算撓度 δ 對比 L/${sls.limitDiv} (${sls.formula})`), s: S.TEXT },
      { v: 'Table 5.1', s: S.TEXT },
      { v: sls.delta_mm, s: S.NUM2 },
      { v: sls.deltaLim_mm, s: S.NUM2 },
      { f: `IF(D${rThis}>0,C${rThis}/D${rThis},0)`, v: sls.ur, s: urStyle(S, sls.ur) },
      { f: `IF(E${rThis}<=1,"${passWord} (L/${sls.spanRatio})","${failWord} (L/${sls.spanRatio})")`, t: 'str', v: `${sls.pass ? passWord : failWord} (L/${sls.spanRatio})`, s: sls.pass ? S.BADGE_PASS : S.BADGE_FAIL }
    ]);
  } else {
    rSlsUr = sb.addRow([
      { v: L('Serviceability Deflection Check', '正常使用撓度驗算'), s: S.TEXT },
      { v: 'Table 5.1', s: S.TEXT },
      { v: 0, s: S.NUM2 },
      { v: sls.deltaLim_mm, s: S.NUM2 },
      { v: 0, s: S.NUM3 },
      { v: naWord, s: S.BADGE_INFO }
    ]);
  }

  sb.addBlankRow(8);

  // ==================== SECTION D: UTILIZATION SUMMARY TABLE ====================
  sb.addMergedBanner(L('D. UTILIZATION RATIO SUMMARY', 'D. 各項驗算應力比匯總'), S.SEC_HDR, 6, 22);
  sb.addRow([
    { v: L('Design Check', '驗算項目'), s: S.TBL_HDR },
    { v: L('HK CoP 2011 Clause', '規範條文'), s: S.TBL_HDR },
    { v: L('Utilization (UR)', '應力比 (UR)'), s: S.TBL_HDR_R },
    { v: L('Utilization (%)', '應力比 (%)'), s: S.TBL_HDR_R },
    { v: L('Limit', '限值'), s: S.TBL_HDR_R },
    { v: L('Result', '驗算結論'), s: S.TBL_HDR_C }
  ], 22);

  const summaryItems = [
    {
      name: L('Shear Capacity', '抗剪承載力'),
      clause: 'Cl. 8.2.1 / 8.4',
      formula: `MAX(E${rVy},E${rVx})`,
      val: sh.ur,
      active: true,
      pass: sh.pass
    },
    {
      name: L('Cross-Section Bending', '截面抗彎承載力'),
      clause: 'Cl. 8.2.2',
      formula: `MAX(E${rMx},E${rMy})`,
      val: mo.ur,
      active: true,
      pass: mo.pass
    },
    {
      name: L('Lateral-Torsional Buckling', '側向扭轉屈曲 (LTB)'),
      clause: `Cl. 8.3.5 (${ltbTbl})`,
      formula: `E${rLtbUr}`,
      val: ltb.ur,
      active: !ltb.exempt,
      exempt: ltb.exempt,
      pass: ltb.pass
    },
    {
      name: isComp ? L('Axial Compression Buckling', '軸壓整體穩定') : L('Axial Tension Capacity', '軸向抗拉承載力'),
      clause: isComp ? 'Cl. 8.7 / Tbl. 8.8' : 'Cl. 8.6',
      formula: `E${rAxialUr}`,
      val: ax.ur,
      active: true,
      pass: ax.pass
    },
    {
      name: L('Combined Axial & Bending', '壓彎／拉彎組合效應'),
      clause: isComp ? 'Cl. 8.9.1 & 8.9.2' : 'Cl. 8.8',
      formula: `MAX(E${rCb1}:E${rCbLast})`,
      val: cb.ur,
      active: true,
      pass: cb.pass
    },
    {
      name: L('Serviceability Deflection (SLS)', '正常使用撓度 (SLS)'),
      clause: `Tbl. 5.1 (L/${sls.limitDiv})`,
      formula: `E${rSlsUr}`,
      val: sls.ur,
      active: sls.active,
      na: !sls.active,
      pass: sls.pass
    }
  ];

  const sumFirstRow = sb.nextRowNum();
  for (const item of summaryItems) {
    const r = sb.nextRowNum();
    let statusCell;
    if (item.exempt) {
      statusCell = { v: exemptWord, s: S.BADGE_INFO };
    } else if (item.na) {
      statusCell = { v: naWord, s: S.BADGE_INFO };
    } else {
      statusCell = {
        f: `IF(C${r}<=1,"${passWord}","${failWord}")`,
        t: 'str',
        v: item.pass ? passWord : failWord,
        s: item.pass ? S.BADGE_PASS : S.BADGE_FAIL
      };
    }

    sb.addRow([
      { v: item.name, s: S.TEXT_BOLD },
      { v: item.clause, s: S.TEXT },
      { f: item.formula, v: item.val, s: (item.exempt || item.na) ? S.NUM3 : urStyle(S, item.val) },
      { f: `C${r}`, v: item.val, s: (item.exempt || item.na) ? S.NUM3 : pctStyle(S, item.val) },
      { v: 1.0, s: S.NUM3 },
      statusCell
    ], 21);
  }
  const sumLastRow = sb.nextRowNum() - 1;

  // Overall Governing Row
  const rTotal = sb.nextRowNum();
  const overallPassText = L('ADEQUATE — PASS', '驗算通過 — 滿足規範');
  const overallFailText = L('INADEQUATE — FAIL', '驗算不通過 — 截面不足');
  sb.addRow([
    { v: L('OVERALL GOVERNING UTILIZATION', '整體控制應力比與總結'), s: S.TOTAL_LBL },
    { v: res.summary.governingCheck, s: S.TOTAL_LBL },
    { f: `MAX(C${sumFirstRow}:C${sumLastRow})`, v: res.summary.maxUR, s: res.summary.pass ? S.TOTAL_UR_PASS : S.TOTAL_UR_FAIL },
    { f: `C${rTotal}`, v: res.summary.maxUR, s: res.summary.pass ? S.TOTAL_PCT_PASS : S.TOTAL_PCT_FAIL },
    { v: 1.0, s: S.TOTAL_LBL },
    {
      f: `IF(C${rTotal}<=1,"${overallPassText}","${overallFailText}")`,
      t: 'str',
      v: res.summary.pass ? overallPassText : overallFailText,
      s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL
    }
  ], 25);

  // Patch top overview banner cell to live-link to rTotal!
  sb.rows[overallRow - 1].cells[1] = {
    f: `IF(C${rTotal}<=1,"${overallPassText}","${overallFailText}")`,
    t: 'str',
    v: res.summary.pass ? overallPassText : overallFailText,
    s: res.summary.pass ? S.BANNER_PASS : S.BANNER_FAIL
  };
  sb.rows[overallRow - 1].cells[4] = {
    f: `C${rTotal}`,
    v: res.summary.maxUR,
    s: urStyle(S, res.summary.maxUR)
  };

  sb.addBlankRow(10);

  // Sign-off Block
  sb.addRow([
    { v: L('Prepared By', '計算人員'), s: S.LABEL },
    { v: '', s: S.TEXT },
    { v: L('Checked By', '校核人員'), s: S.LABEL },
    { v: '', s: S.TEXT },
    { v: L('Date', '日期'), s: S.LABEL },
    { v: today, s: S.TEXT_C }
  ], 24);

  return sb.toXml('portrait', true);
}

// ==================== SCHEDULE / SUMMARY DATA WORKSHEET (SHEET 2) ====================
function buildSummaryDataXml(section, res, state, S) {
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const sb = new SheetBuilder([24, 18, 12, 12, 12, 12, 12, 12, 12, 14, 14, 14, 14, 14]);

  sb.addMergedBanner(
    L('MEMBER SCHEDULE RECORD (COPY-READY ROW)', '構件設計匯總記錄（便於複製至總表）'),
    S.TITLE, 14, 24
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
    { v: 'Mc,x (kNm)', s: S.TBL_HDR_R },
    { v: 'Mb (kNm)', s: S.TBL_HDR_R },
    { v: 'Max UR', s: S.TBL_HDR_R },
    { v: L('Status', '結論'), s: S.TBL_HDR_C }
  ], 22);

  sb.addRow([
    { v: state.projectRef || 'Member-1', s: S.TEXT_BOLD },
    { v: `${section.family} ${section.name}`, s: S.TEXT_BOLD },
    { v: res.material.grade, s: S.TEXT_C },
    { v: res.material.py, s: S.NUM1 },
    { v: `Class ${res.classification.sectionClass}`, s: S.TEXT_C },
    { v: section.mass, s: S.NUM1 },
    { v: +state.L_m || 0, s: S.NUM2 },
    { v: +state.F_kN || 0, s: S.NUM1 },
    { v: +state.Mx_kNm || 0, s: S.NUM1 },
    { v: +state.Vy_kN || 0, s: S.NUM1 },
    { v: res.moment.Mcx_kNm, s: S.NUM1 },
    { v: res.ltb.Mb_kNm, s: S.NUM1 },
    { v: res.summary.maxUR, s: urStyle(S, res.summary.maxUR) },
    { v: res.summary.pass ? L('PASS', '通過') : L('FAIL', '不足'), s: res.summary.pass ? S.BADGE_PASS : S.BADGE_FAIL }
  ], 22);

  return sb.toXml('landscape', false);
}

// ==================== WORKBOOK PACKAGING ====================
export function buildCalcSheetXlsx(section, result, state) {
  const isZh = state.lang === 'zh';
  const sheetNames = isZh ? ['結構計算書', '構件總表數據'] : ['Calc Sheet', 'Schedule Data'];
  const { S, stylesXml } = buildStylesRegistry();

  const sheet1Xml = buildCalcSheetXml(section, result, state, S);
  const sheet2Xml = buildSummaryDataXml(section, result, state, S);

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
