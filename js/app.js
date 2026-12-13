// CoP Steel 2011 Standard Section Designer — Interactive Application Controller

import { I18N } from './i18n.js';
import {
  SECTION_FAMILIES,
  getSectionsByFamily,
  getAllSections,
  buildWeldedIHSection,
  buildWeldedBoxSection
} from './sections.js';
import { checkMemberCoP2011 } from './copSteel.js';
import { renderSectionSVG } from './sectionSvg.js';
import { renderCompressionCurvesSVG, renderLTBCurveSVG } from './chartsSvg.js';
import { exportCalcSheetToExcel } from './exportExcel.js';
import {
  buildCalcSheetPdf,
  downloadPdfBytes,
  sharePdfBytes
} from './exportPdf.js';
import {
  buildPreviewSheetBodyHtml,
  detectPrintEnvironment
} from './printSheet.js';

// Realistic Hong Kong structural engineering presets
const PRESETS = [
  {
    id: 'floor_beam',
    labelEn: 'Floor Beam (UKB)',
    labelZh: '樓板主梁 (UKB)',
    family: 'UKB',
    size: '406x178x60',
    grade: 'S355',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 0, Mx_kNm: 265, My_kNm: 0, Vy_kN: 160, Vx_kN: 0,
    L_m: 6.5, kx: 1.0, ky: 1.0, kLT: 0.5, mLT: 0.925, mx: 1.0, my: 1.0,
    slsType: 'simple_udl', slsLoad: 18, slsLimitDiv: 360,
    ref: 'B1 — Typical Floor Beam'
  },
  {
    id: 'biaxial_col',
    labelEn: 'Biaxial Column (UKC)',
    labelZh: '雙向壓彎鋼柱 (UKC)',
    family: 'UKC',
    size: '254x254x89',
    grade: 'S355',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 1350, Mx_kNm: 105, My_kNm: 40, Vy_kN: 55, Vx_kN: 20,
    L_m: 4.5, kx: 0.85, ky: 0.85, kLT: 0.85, mLT: 0.85, mx: 0.85, my: 0.85,
    slsType: 'simple_udl', slsLoad: 0, slsLimitDiv: 360,
    ref: 'C1 — Typical Building Column'
  },
  {
    id: 'shs_strut',
    labelEn: 'SHS Roof Strut',
    labelZh: '方通桁架壓桿 (SHS)',
    family: 'SHS',
    size: '150x150x8.0',
    grade: 'S355',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 820, Mx_kNm: 18, My_kNm: 12, Vy_kN: 15, Vx_kN: 10,
    L_m: 4.2, kx: 1.0, ky: 1.0, kLT: 1.0, mLT: 1.0, mx: 1.0, my: 1.0,
    slsType: 'simple_udl', slsLoad: 0, slsLimitDiv: 200,
    ref: 'ST1 — Roof Truss Top Chord'
  },
  {
    id: 'chs_col',
    labelEn: 'CHS Feature Column',
    labelZh: '圓通鋼柱 (CHS)',
    family: 'CHS',
    size: '273.0x10.0',
    grade: 'S355',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 1650, Mx_kNm: 85, My_kNm: 0, Vy_kN: 35, Vx_kN: 0,
    L_m: 5.5, kx: 1.0, ky: 1.0, kLT: 1.0, mLT: 1.0, mx: 1.0, my: 1.0,
    slsType: 'simple_udl', slsLoad: 0, slsLimitDiv: 360,
    ref: 'C2 — Atrium Circular Column'
  },
  {
    id: 'cantilever_pfc',
    labelEn: 'Canopy PFC Beam',
    labelZh: '懸臂槽鋼梁 (PFC)',
    family: 'PFC',
    size: '230x90x32',
    grade: 'S275',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 0, Mx_kNm: 42, My_kNm: 0, Vy_kN: 35, Vx_kN: 0,
    L_m: 2.4, kx: 1.0, ky: 1.0, kLT: 1.0, mLT: 1.0, mx: 1.0, my: 1.0,
    slsType: 'cant_udl', slsLoad: 6.5, slsLimitDiv: 180,
    ref: 'CB1 — Canopy Cantilever'
  },
  {
    id: 'angle_brace',
    labelEn: 'Angle Tension/Brace',
    labelZh: '角鋼斜撐 (EA)',
    family: 'EA',
    size: '100x100x10',
    grade: 'S275',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 165, Mx_kNm: 0, My_kNm: 0, Vy_kN: 0, Vx_kN: 0,
    L_m: 2.8, kx: 0.85, ky: 0.85, kLT: 0.85, mLT: 1.0, mx: 1.0, my: 1.0,
    slsType: 'simple_udl', slsLoad: 0, slsLimitDiv: 200,
    ref: 'BR1 — Diagonal Wind Brace'
  },
  {
    id: 'plate_girder',
    labelEn: 'Plate Girder (WIH)',
    labelZh: '焊接工字梁 (WIH)',
    family: 'WIH',
    size: '900x350x14x30',
    grade: 'S355',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 0, Mx_kNm: 2450, My_kNm: 0, Vy_kN: 880, Vx_kN: 0,
    L_m: 14.0, kx: 1.0, ky: 1.0, kLT: 0.25, mLT: 0.925, mx: 1.0, my: 1.0,
    slsType: 'simple_udl', slsLoad: 32, slsLimitDiv: 360,
    ref: 'PG1 — Transfer Plate Girder'
  },
  {
    id: 'welded_box_col',
    labelEn: 'Welded Box Col (WBOX)',
    labelZh: '焊接箱型鋼柱 (WBOX)',
    family: 'WBOX',
    size: '500x500x25x25',
    grade: 'S355',
    forming: 'HF',
    axialType: 'compression',
    F_kN: 8200, Mx_kNm: 420, My_kNm: 260, Vy_kN: 180, Vx_kN: 95,
    L_m: 5.5, kx: 0.85, ky: 0.85, kLT: 0.85, mLT: 1.0, mx: 0.85, my: 0.85,
    slsType: 'simple_udl', slsLoad: 0, slsLimitDiv: 360,
    ref: 'BC1 — Mega Box Column'
  }
];

const state = {
  lang: 'en',
  activeView: 'design',
  family: 'UKB',
  sizeName: '406x178x60',
  searchFilter: '',
  grade: 'S355',
  forming: 'HF',
  customWelded: false,
  weldD: 900,
  weldB: 350,
  weldTw: 14,
  weldTf: 30,
  weldSw: 10,
  projectRef: 'B1 — Typical Floor Beam',
  axialType: 'compression',
  F_kN: 0,
  Mx_kNm: 265,
  My_kNm: 0,
  Vy_kN: 160,
  Vx_kN: 0,
  T_kNm: 0,
  L_m: 6.5,
  kx: 1.0,
  ky: 1.0,
  kLT: 0.5,
  mLT: 0.925,
  mx: 1.0,
  my: 1.0,
  slsType: 'simple_udl',
  slsLoad: 18,
  slsLimitDiv: 360,
  optFamilies: new Set(['UKB', 'UKC', 'SHS', 'RHS', 'CHS', 'PFC', 'WIH', 'WBOX']),
  optMaxDepth: 1500,
  optMaxUtil: 1.0,
  catFamily: 'ALL',
  catSearch: ''
};

// DOM References
const $ = id => document.getElementById(id);

function t(key) {
  return I18N[state.lang][key] || key;
}

function getStandardTag(family, forming) {
  if (family === 'WIH' || family === 'WBOX') return 'Welded Plate (HK CoP 2011)';
  if (family === 'UKB' || family === 'UKC' || family === 'UKBP') return 'BS EN 10365 / BS 4-1';
  if (family === 'PFC') return 'BS EN 10365 / BS 4-1';
  if (family === 'SHS' || family === 'RHS' || family === 'CHS') {
    return forming === 'CF' ? 'BS EN 10219 (CF)' : 'BS EN 10210 (HF)';
  }
  return 'BS EN 10056-1';
}

function getURClass(ur) {
  if (ur > 1.0) return 'fail';
  if (ur > 0.85) return 'warn';
  return 'pass';
}

function formatClassLabel(cls) {
  return t(`class${cls}`);
}

function getCurrentSection() {
  if ((state.family === 'WIH' || state.family === 'WBOX') && state.customWelded) {
    const customLabel = `${state.weldD}x${state.weldB}x${state.weldTw}x${state.weldTf} (Custom)`;
    return state.family === 'WIH'
      ? buildWeldedIHSection(customLabel, state.weldD, state.weldB, state.weldTw, state.weldTf, state.weldSw)
      : buildWeldedBoxSection(customLabel, state.weldD, state.weldB, state.weldTw, state.weldTf, state.weldSw);
  }
  const list = getSectionsByFamily(state.family, state.forming);
  let sec = list.find(s => s.name === state.sizeName);
  if (!sec) {
    sec = list[0];
    state.sizeName = sec.name;
  }
  return sec;
}

// ==================== INITIALIZATION ====================
function init() {
  renderPresets();
  populateFamilySelects();
  populateOptFamilyChecks();
  bindEvents();
  syncInputsFromState();
  applyI18n();
  recalculateAndRender();
}

function renderPresets() {
  const wrap = $('presetGrid');
  wrap.innerHTML = PRESETS.map(p => `
    <button type="button" class="preset-btn" data-preset="${p.id}">
      ${state.lang === 'zh' ? p.labelZh : p.labelEn}
    </button>
  `).join('');
  wrap.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = PRESETS.find(x => x.id === btn.dataset.preset);
      if (!p) return;
      Object.assign(state, {
        family: p.family,
        sizeName: p.size,
        searchFilter: '',
        customWelded: false,
        grade: p.grade,
        forming: p.forming,
        axialType: p.axialType,
        F_kN: p.F_kN,
        Mx_kNm: p.Mx_kNm,
        My_kNm: p.My_kNm,
        Vy_kN: p.Vy_kN,
        Vx_kN: p.Vx_kN,
        T_kNm: p.T_kNm || 0,
        L_m: p.L_m,
        kx: p.kx,
        ky: p.ky,
        kLT: p.kLT,
        mLT: p.mLT,
        mx: p.mx,
        my: p.my,
        slsType: p.slsType,
        slsLoad: p.slsLoad,
        slsLimitDiv: p.slsLimitDiv,
        projectRef: p.ref
      });
      syncInputsFromState();
      recalculateAndRender();
    });
  });
}

function populateFamilySelects() {
  const famNames = I18N[state.lang].families;
  $('selFamily').innerHTML = SECTION_FAMILIES.map(f =>
    `<option value="${f}">${famNames[f]}</option>`
  ).join('');
  $('selFamily').value = state.family;

  $('catFamilyFilter').innerHTML = `<option value="ALL">All Families (${getAllSections(state.forming).length})</option>` +
    SECTION_FAMILIES.map(f => `<option value="${f}">${famNames[f]}</option>`).join('');
  $('catFamilyFilter').value = state.catFamily;

  populateSizeSelect();
}

function populateSizeSelect() {
  const list = getSectionsByFamily(state.family, state.forming);
  const q = state.searchFilter.trim().toLowerCase();
  const filtered = q ? list.filter(s => s.name.toLowerCase().includes(q)) : list;

  const sel = $('selSize');
  if (filtered.length === 0) {
    sel.innerHTML = `<option value="">No matching sections</option>`;
    return;
  }
  sel.innerHTML = filtered.map(s =>
    `<option value="${s.name}">${s.family} ${s.name} (${s.mass} kg/m)</option>`
  ).join('');

  if (filtered.some(s => s.name === state.sizeName)) {
    sel.value = state.sizeName;
  } else {
    state.sizeName = filtered[0].name;
    sel.value = state.sizeName;
  }

  // Show HF/CF selector only for hollow sections
  const isHollow = ['SHS', 'RHS', 'CHS'].includes(state.family);
  $('formingWrap').style.display = isHollow ? 'block' : 'none';

  // Show Custom Welded Plate Dimensions panel for WIH & WBOX
  const isWeldedFam = state.family === 'WIH' || state.family === 'WBOX';
  $('weldedDimsWrap').style.display = isWeldedFam ? 'block' : 'none';
  if (isWeldedFam && !state.customWelded) {
    const activeSec = filtered.find(s => s.name === state.sizeName) || filtered[0];
    if (activeSec) {
      state.weldD = activeSec.D;
      state.weldB = activeSec.B;
      state.weldTw = activeSec.t;
      state.weldTf = activeSec.T;
      state.weldSw = activeSec.sw || 8;
      $('inpWeldD').value = state.weldD;
      $('inpWeldB').value = state.weldB;
      $('inpWeldTw').value = state.weldTw;
      $('inpWeldTf').value = state.weldTf;
      $('inpWeldSw').value = state.weldSw;
    }
  }
}

function populateOptFamilyChecks() {
  const wrap = $('optFamilyChecks');
  wrap.innerHTML = SECTION_FAMILIES.map(f => {
    const checked = state.optFamilies.has(f);
    return `
      <label class="fam-pill ${checked ? 'checked' : ''}">
        <input type="checkbox" value="${f}" ${checked ? 'checked' : ''}/>
        <span>${f}</span>
      </label>
    `;
  }).join('');

  wrap.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', () => {
      if (cb.checked) state.optFamilies.add(cb.value);
      else state.optFamilies.delete(cb.value);
      cb.closest('.fam-pill').classList.toggle('checked', cb.checked);
      if (state.activeView === 'optimizer') renderOptimizer();
    });
  });
}

function syncInputsFromState() {
  $('selFamily').value = state.family;
  $('inpSearch').value = state.searchFilter;
  populateSizeSelect();
  $('selGrade').value = state.grade;
  $('selForming').value = state.forming;
  $('inpProjectRef').value = state.projectRef;
  $('inpF').value = state.F_kN;
  $('inpMx').value = state.Mx_kNm;
  $('inpMy').value = state.My_kNm;
  $('inpVy').value = state.Vy_kN;
  $('inpVx').value = state.Vx_kN;
  $('inpT').value = state.T_kNm;
  $('inpL').value = state.L_m;
  $('inpKx').value = state.kx;
  $('inpKy').value = state.ky;
  $('inpKlt').value = state.kLT;
  $('inpMlt').value = state.mLT;
  $('inpMxFac').value = state.mx;
  $('inpMyFac').value = state.my;
  $('selSlsType').value = state.slsType;
  $('inpSlsLoad').value = state.slsLoad;
  $('selSlsLimit').value = String(state.slsLimitDiv);

  $('segAxialType').querySelectorAll('button').forEach(b => {
    b.classList.toggle('active', b.dataset.axial === state.axialType);
  });
  $('lblAxialForce').textContent = state.axialType === 'compression' ? t('labelFc') : t('labelFt');
}

function bindEvents() {
  // Navigation tabs
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.activeView = tab.dataset.view;
      document.querySelectorAll('.nav-tab').forEach(x => x.classList.toggle('active', x === tab));
      document.querySelectorAll('.view-panel').forEach(p => p.classList.toggle('active', p.id === `view-${state.activeView}`));
      recalculateAndRender();
    });
  });

  // Language toggle
  $('btnLang').addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'zh' : 'en';
    applyI18n();
    renderPresets();
    populateFamilySelects();
    recalculateAndRender();
  });

  // Export Calculation Sheet to Excel (.xlsx)
  $('btnExportExcel').addEventListener('click', () => {
    if (validateSteelState().length > 0) return;
    const section = getCurrentSection();
    const result = checkMemberCoP2011(section, state);
    if (result.invalid) return;
    exportCalcSheetToExcel(section, result, state);
  });

  // Export Calculation Sheet to PDF (Direct .pdf download on Desktop/Android; Native iOS Share / Fallback Preview on iPhone)
  $('btnPrint').addEventListener('click', async () => {
    if (validateSteelState().length > 0) return;
    const section = getCurrentSection();
    const result = checkMemberCoP2011(section, state);
    if (result.invalid) return;
    const { bytes, filename } = buildCalcSheetPdf(section, result, state);
    const env = detectPrintEnvironment();

    if (env.isIOS) {
      const title = `CoP Steel 2011 - ${state.projectRef || 'Member'} (${section.family} ${section.name})`;
      const text = `${title} - HKBD CoP Steel 2011 Calculation Sheet (PDF)`;
      // Prefer native iOS Share Sheet (Save to Files / AirPrint / AirDrop / Quick Look PDF)
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
        try {
          const pdfFile = new File([bytes], filename, { type: 'application/pdf' });
          if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] })) {
            await navigator.share({ files: [pdfFile], title, text });
            return;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      // Fallback for restricted iOS WebViews without file Share support: trigger download + open PDF preview modal
      state.activeView = 'design';
      document.querySelectorAll('.nav-tab').forEach(x => x.classList.toggle('active', x.dataset.view === 'design'));
      document.querySelectorAll('.view-panel').forEach(p => p.classList.toggle('active', p.id === 'view-design'));
      recalculateAndRender();
      openPrintPreviewModal();
      downloadPdfBytes(bytes, filename);
      return;
    }

    // Desktop & Android: direct native .pdf file download
    downloadPdfBytes(bytes, filename);
  });

  // In-App Print Preview Modal actions (PDF fallback)
  $('btnPreviewClose').addEventListener('click', closePrintPreviewModal);
  $('ppBackdrop').addEventListener('click', closePrintPreviewModal);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('printPreviewModal').hidden) {
      closePrintPreviewModal();
    }
  });

  $('btnPreviewDownload').addEventListener('click', () => {
    const section = getCurrentSection();
    const result = checkMemberCoP2011(section, state);
    const { bytes, filename } = buildCalcSheetPdf(section, result, state);
    downloadPdfBytes(bytes, filename);
    $('ppFeedback').textContent = t('printDownloadDone');
  });

  $('btnPreviewShare').addEventListener('click', async () => {
    const section = getCurrentSection();
    const result = checkMemberCoP2011(section, state);
    const { bytes, filename } = buildCalcSheetPdf(section, result, state);
    const title = `CoP Steel 2011 - ${state.projectRef || 'Member'} (${section.family} ${section.name})`;
    const text = `${title} - HKBD CoP Steel 2011 Calculation Sheet (PDF)`;
    const outcome = await sharePdfBytes({ bytes, filename, title, text });
    if (outcome.status === 'downloaded') {
      $('ppFeedback').textContent = t('printShareFallback');
    } else if (outcome.status === 'shared') {
      $('ppFeedback').textContent = '';
    }
  });

  $('btnPreviewSysPrint').addEventListener('click', () => {
    try {
      window.print();
    } catch (_) {
      $('ppFeedback').textContent = t('printBlockedNotice');
    }
  });

  // Section selectors
  $('selFamily').addEventListener('change', e => {
    state.family = e.target.value;
    state.searchFilter = '';
    state.customWelded = false;
    $('inpSearch').value = '';
    populateSizeSelect();
    recalculateAndRender();
  });

  $('inpSearch').addEventListener('input', e => {
    state.searchFilter = e.target.value;
    populateSizeSelect();
    recalculateAndRender();
  });

  $('selSize').addEventListener('change', e => {
    state.sizeName = e.target.value;
    state.customWelded = false;
    populateSizeSelect();
    recalculateAndRender();
  });

  // Custom Welded Plate Dimensions live editing
  const weldBindings = [
    ['inpWeldD', 'weldD'],
    ['inpWeldB', 'weldB'],
    ['inpWeldTw', 'weldTw'],
    ['inpWeldTf', 'weldTf'],
    ['inpWeldSw', 'weldSw']
  ];
  weldBindings.forEach(([id, key]) => {
    $(id).addEventListener('input', e => {
      const raw = e.target.value.trim();
      state[key] = raw === '' ? NaN : parseFloat(raw);
      state.customWelded = true;
      recalculateAndRender();
    });
  });

  $('selForming').addEventListener('change', e => {
    state.forming = e.target.value;
    populateSizeSelect();
    recalculateAndRender();
  });

  $('selGrade').addEventListener('change', e => { state.grade = e.target.value; recalculateAndRender(); });
  $('inpProjectRef').addEventListener('input', e => { state.projectRef = e.target.value; updatePrintMeta(); });

  // Axial toggle
  $('segAxialType').querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
      state.axialType = btn.dataset.axial;
      $('segAxialType').querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
      $('lblAxialForce').textContent = state.axialType === 'compression' ? t('labelFc') : t('labelFt');
      recalculateAndRender();
    });
  });

  // Numeric inputs
  const numBindings = [
    ['inpF', 'F_kN'],
    ['inpMx', 'Mx_kNm'],
    ['inpMy', 'My_kNm'],
    ['inpVy', 'Vy_kN'],
    ['inpVx', 'Vx_kN'],
    ['inpT', 'T_kNm'],
    ['inpL', 'L_m'],
    ['inpKx', 'kx'],
    ['inpKy', 'ky'],
    ['inpKlt', 'kLT'],
    ['inpMlt', 'mLT'],
    ['inpMxFac', 'mx'],
    ['inpMyFac', 'my'],
    ['inpSlsLoad', 'slsLoad']
  ];
  numBindings.forEach(([id, key]) => {
    $(id).addEventListener('input', e => {
      const raw = e.target.value.trim();
      state[key] = raw === '' ? NaN : parseFloat(raw);
      recalculateAndRender();
    });
  });

  $('selSlsType').addEventListener('change', e => { state.slsType = e.target.value; recalculateAndRender(); });
  $('selSlsLimit').addEventListener('change', e => { state.slsLimitDiv = parseInt(e.target.value, 10) || 360; recalculateAndRender(); });

  // m_LT quick chips
  document.querySelectorAll('.mlt-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const val = parseFloat(chip.dataset.mlt);
      state.mLT = val;
      $('inpMlt').value = val;
      recalculateAndRender();
    });
  });

  // Optimizer controls
  $('optMaxDepth').addEventListener('input', e => {
    state.optMaxDepth = parseFloat(e.target.value) || 1000;
    renderOptimizer();
  });
  $('optMaxUtil').addEventListener('input', e => {
    state.optMaxUtil = parseFloat(e.target.value) || 1.0;
    renderOptimizer();
  });

  // Catalogue controls
  $('catFamilyFilter').addEventListener('change', e => {
    state.catFamily = e.target.value;
    renderCatalogue();
  });
  $('catSearch').addEventListener('input', e => {
    state.catSearch = e.target.value;
    renderCatalogue();
  });
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (I18N[state.lang][key]) {
      el.textContent = I18N[state.lang][key];
    }
  });
  $('inpSearch').placeholder = t('searchPlaceholder');
  $('lblAxialForce').textContent = state.axialType === 'compression' ? t('labelFc') : t('labelFt');
}

function updatePrintMeta() {
  const now = new Date().toISOString().slice(0, 10);
  $('printMeta').innerHTML = `Ref: <strong>${state.projectRef || 'Member-1'}</strong><br/>Date: ${now}`;
}

function collectCurrentCalcSheetSnapshot() {
  const section = getCurrentSection();
  return {
    section,
    state,
    lang: state.lang,
    headerHtml: $('printHeader').innerHTML,
    statusHtml: $('statusBannerWrap').innerHTML,
    svgTitle: $('svgSectionTitle').textContent,
    svgClassTag: $('svgClassTag').textContent,
    svgHtml: $('sectionSvgWrap').innerHTML,
    propStandardTag: $('propStandardTag').textContent,
    propsHtml: $('propsGrid').innerHTML,
    checksHtml: $('checksGrid').innerHTML
  };
}

function openPrintPreviewModal() {
  const modal = $('printPreviewModal');
  if (!modal) return;
  const snap = collectCurrentCalcSheetSnapshot();
  $('ppPaper').innerHTML = buildPreviewSheetBodyHtml(snap);
  $('ppFeedback').textContent = '';
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closePrintPreviewModal() {
  const modal = $('printPreviewModal');
  if (!modal) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

function validateSteelState() {
  const isZh = state.lang === 'zh';
  const L = (en, zh) => (isZh ? zh : en);
  const errs = [];
  if (!Number.isFinite(state.L_m) || state.L_m <= 0) errs.push(L('Member length L must be > 0 m', '構件長度 L 必須大於 0 m'));
  if (!Number.isFinite(state.kx) || state.kx <= 0) errs.push(L('kx must be > 0', 'kx 必須大於 0'));
  if (!Number.isFinite(state.ky) || state.ky <= 0) errs.push(L('ky must be > 0', 'ky 必須大於 0'));
  if (!Number.isFinite(state.kLT) || state.kLT < 0) errs.push(L('kLT must be ≥ 0', 'kLT 必須 ≥ 0'));
  if (!Number.isFinite(state.mLT) || state.mLT <= 0) errs.push(L('mLT must be > 0', 'mLT 必須大於 0'));
  if (!Number.isFinite(state.mx) || state.mx <= 0 || !Number.isFinite(state.my) || state.my <= 0) errs.push(L('mx, my must be > 0', 'mx、my 必須大於 0'));
  if (!Number.isFinite(state.F_kN) || state.F_kN < 0) errs.push(L('Axial force F must be ≥ 0', '軸力 F 不可留空或為負數'));
  if (!Number.isFinite(state.Mx_kNm) || state.Mx_kNm < 0) errs.push(L('Moment Mx must be ≥ 0', '彎矩 Mx 不可留空或為負數'));
  if (!Number.isFinite(state.My_kNm) || state.My_kNm < 0) errs.push(L('Moment My must be ≥ 0', '彎矩 My 不可留空或為負數'));
  if (!Number.isFinite(state.Vy_kN) || state.Vy_kN < 0) errs.push(L('Shear Vy must be ≥ 0', '剪力 Vy 不可留空或為負數'));
  if (!Number.isFinite(state.Vx_kN) || state.Vx_kN < 0) errs.push(L('Shear Vx must be ≥ 0', '剪力 Vx 不可留空或為負數'));
  if (!Number.isFinite(state.T_kNm) || state.T_kNm < 0) errs.push(L('Torsion T must be ≥ 0', '扭矩 T 不可留空或為負數'));
  if (!Number.isFinite(state.slsLoad) || state.slsLoad < 0) errs.push(L('SLS load must be ≥ 0', 'SLS 荷載不可留空或為負數'));
  if ((state.family === 'WIH' || state.family === 'WBOX') && state.customWelded) {
    if (!Number.isFinite(state.weldD) || state.weldD <= 0 || !Number.isFinite(state.weldB) || state.weldB <= 0 ||
        !Number.isFinite(state.weldTw) || state.weldTw <= 0 || !Number.isFinite(state.weldTf) || state.weldTf <= 0 ||
        !Number.isFinite(state.weldSw) || state.weldSw < 0 || state.weldD <= 2 * state.weldTf || state.weldB <= state.weldTw) {
      errs.push(L('Invalid welded plate dimensions (D > 2·Tf, B > tw)', '焊接截面尺寸無效 (須滿足 D > 2·Tf 且 B > tw)'));
    }
  }
  return errs;
}

// ==================== CORE RENDER PIPELINE ====================
function recalculateAndRender() {
  updatePrintMeta();
  const errs = validateSteelState();
  const btnEx = $('btnExportExcel');
  const btnPr = $('btnPrint');
  if (errs.length > 0) {
    if (btnEx) btnEx.disabled = true;
    if (btnPr) btnPr.disabled = true;
    if (state.activeView === 'design') {
      const isZh = state.lang === 'zh';
      $('statusBannerWrap').innerHTML = `
        <div class="status-banner fail">
          <div class="status-left">
            <div class="status-pill">${isZh ? '輸入無效' : 'INVALID INPUT'}</div>
            <div>
              <div class="status-section-title">${isZh ? '請修正空白或無效的數值輸入' : 'Invalid or Missing Numeric Inputs'}</div>
              <div class="status-meta-sub">${errs.join(' · ')}</div>
            </div>
          </div>
        </div>
      `;
      $('checksGrid').innerHTML = '';
    }
    return;
  }
  if (btnEx) btnEx.disabled = false;
  if (btnPr) btnPr.disabled = false;

  const section = getCurrentSection();
  const result = checkMemberCoP2011(section, state);

  if (state.activeView === 'design') {
    renderDesignView(section, result);
  } else if (state.activeView === 'optimizer') {
    renderOptimizer();
  } else if (state.activeView === 'catalogue') {
    renderCatalogue();
  } else if (state.activeView === 'curves') {
    renderCurvesView(result);
  }
}

function renderDesignView(section, res) {
  const pass = res.summary.pass;
  const urCls = getURClass(res.summary.maxUR);

  // 1. Status Banner
  $('statusBannerWrap').innerHTML = `
    <div class="status-banner ${pass ? '' : 'fail'}">
      <div class="status-left">
        <div class="status-pill">${pass ? t('statusPass') : t('statusFail')}</div>
        <div>
          <div class="status-section-title">${section.family} ${section.name} — ${state.grade}${['SHS','RHS','CHS'].includes(section.family) ? ` (${state.forming})` : ''}</div>
          <div class="status-meta-sub">${t('governingCheck')}: <strong class="mono">${res.summary.governingCheck}</strong></div>
        </div>
      </div>
      <div class="kpi-strip">
        <div class="kpi-item">
          <div class="kpi-label">${t('maxRatio')}</div>
          <div class="kpi-val ${urCls}">${(res.summary.maxUR * 100).toFixed(1)}% (${res.summary.maxUR.toFixed(3)})</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">${t('sectionClass')}</div>
          <div class="kpi-val">Class ${res.classification.sectionClass}</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">${t('designStrength')}</div>
          <div class="kpi-val">${res.material.py} MPa</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">${t('unitMass')}</div>
          <div class="kpi-val">${section.mass} kg/m</div>
        </div>
      </div>
    </div>
  `;

  // 2. Parametric SVG Cross Section
  $('svgSectionTitle').textContent = `${section.family} ${section.name}`;
  $('svgClassTag').textContent = formatClassLabel(res.classification.sectionClass);
  $('sectionSvgWrap').innerHTML = renderSectionSVG(section, res);

  // 3. Geometric & Section Properties Grid
  $('propStandardTag').textContent = getStandardTag(section.family, state.forming);
  const propItems = [
    ['Depth D', section.D, 'mm'],
    ['Width B', section.B, 'mm'],
    ['Web t / Flange T', section.T !== section.t ? `${section.t} / ${section.T}` : `${section.t}`, 'mm'],
    ['Root/Corner r', section.r, 'mm'],
    ['Area A', section.A, 'cm²'],
    ['Mass', section.mass, 'kg/m'],
    ['Ix (Major)', section.Ix, 'cm⁴'],
    ['Iy (Minor)', section.Iy, 'cm⁴'],
    ['rx (Major)', section.rx, 'cm'],
    ['ry (Minor)', section.rv ? `${section.ry} (rv:${section.rv})` : section.ry, 'cm'],
    ['Zx (Elastic)', section.Zx, 'cm³'],
    ['Zy (Elastic)', section.Zy, 'cm³'],
    ['Sx (Plastic)', section.Sx, 'cm³'],
    ['Sy (Plastic)', section.Sy, 'cm³'],
    ['Torsion J', section.J, 'cm⁴'],
    ['Buckling u / x', `${section.u} / ${section.x}`, '—']
  ];
  $('propsGrid').innerHTML = propItems.map(([k, v, u]) => `
    <div class="prop-box">
      <div class="prop-name">${k}</div>
      <div class="prop-val">${v} <span class="prop-unit">${u}</span></div>
    </div>
  `).join('');

  // 4. Clause-by-Clause Verification Cards
  $('checksGrid').innerHTML = [
    renderCardMaterial(res),
    renderCardClassification(res),
    renderCardShear(res),
    renderCardMoment(res),
    renderCardLTB(res),
    renderCardAxial(res),
    renderCardCombined(res),
    renderCardTorsion(res),
    renderCardDeflection(res)
  ].join('');
}

function urBarHtml(ur) {
  const pct = Math.min(100, ur * 100);
  const cls = getURClass(ur);
  return `
    <div class="ur-row">
      <div class="ur-track"><div class="ur-fill ${cls}" style="width:${pct.toFixed(1)}%"></div></div>
      <div class="ur-num" style="color:var(--${cls})">${ur.toFixed(3)}</div>
    </div>
  `;
}

function badgeHtml(pass, customText) {
  if (customText === 'EXEMPT' || customText === 'N/A') {
    return `<span class="badge badge-info">${customText}</span>`;
  }
  return `<span class="badge ${pass ? 'badge-pass' : 'badge-fail'}">${pass ? t('pass') : t('fail')}</span>`;
}

function renderCardMaterial(res) {
  const m = res.material;
  return `
    <div class="check-card">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>1. ${t('chkMaterial')}</h3>
          <div class="check-clause">Section 3.1 — ${m.tableRef}</div>
        </div>
        <span class="badge badge-info">${m.grade}</span>
      </div>
      <table class="calc-table">
        <tr><td>Controlling Thickness t_max</td><td>${m.tMax} mm</td></tr>
        <tr><td>Design Strength py</td><td>${m.py} N/mm²</td></tr>
        <tr><td>Modulus of Elasticity E (Cl. 3.1.6)</td><td>${m.E.toLocaleString()} N/mm²</td></tr>
        <tr><td>Material Parameter ε = √(275 / py)</td><td>${m.eps}</td></tr>
        ${res.classification.sectionClass === 4 ? `<tr><td>Class 4 Reduced Strength pyr (Cl. 7.6.2)</td><td style="color:var(--warn)">${m.pyEff} N/mm²</td></tr>` : ''}
      </table>
    </div>
  `;
}

function renderCardClassification(res) {
  const c = res.classification;
  const rows = c.elements.map(el => `
    <tr>
      <td>${el.label}${el.numVal != null && el.denVal != null ? ` (${el.numVal.toFixed(1)}/${el.denVal.toFixed(1)})` : ''}</td>
      <td>${el.ratio} ≤ [${el.lim1} / ${el.lim2} / ${el.lim3}] → <strong>Cl.${el.cls}</strong></td>
    </tr>
  `).join('');
  return `
    <div class="check-card">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>2. ${t('chkClassification')}</h3>
          <div class="check-clause">Section 7 — ${c.tableRef} (r₁ = ${c.r1}, r₂ = ${c.r2})</div>
        </div>
        <span class="badge ${c.sectionClass <= 3 ? 'badge-pass' : 'badge-warn'}">Class ${c.sectionClass}</span>
      </div>
      <table class="calc-table">
        <tr><td>Stress Ratios r₁ (web) / r₂ (section) (Cl. 7.3)</td><td>${c.r1} / ${c.r2}</td></tr>
        ${rows}
      </table>
      ${c.sectionClass === 4
        ? `<div class="calc-note warn">Class 4 Slender Section: Over-slender ratio = ${c.maxOverSlender}, reduction factor = ${c.slenderFactor} → pyr = ${c.pyr} MPa (Clause 7.6.2).</div>`
        : `<div class="calc-note">Overall Classification: <strong>${formatClassLabel(c.sectionClass)}</strong> (Limits shown as [Class 1 / Class 2 / Class 3]).</div>`
      }
    </div>
  `;
}

function renderCardShear(res) {
  const sh = res.shear;
  return `
    <div class="check-card ${sh.pass ? '' : 'fail-card'}">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>3. ${t('chkShear')}</h3>
          <div class="check-clause">Clause 8.2.1 & Clause ${res.material.isWelded ? '8.4.4.2 (Welded)' : '8.4.6'}</div>
        </div>
        ${badgeHtml(sh.pass)}
      </div>
      ${urBarHtml(sh.ur)}
      <table class="calc-table">
        <tr><td>Shear Area Av,y / Av,x</td><td>${sh.Avy_mm2} / ${sh.Avx_mm2} mm²</td></tr>
        <tr><td>Plastic Shear Pv,y0 = 0.6·py·Av,y</td><td>${sh.Pvy0_kN} kN (qw = ${sh.qwFactor})</td></tr>
        <tr><td>Web Shear Buckling (d/t vs ${sh.shearBucklingCoeff}ε)</td><td>${sh.dtWeb} vs ${sh.shearBucklingLimit} (${sh.needsShearBuckling ? 'Reduced' : 'OK'})</td></tr>
        <tr><td>Major Shear Vy / Pv,y</td><td>${state.Vy_kN} / ${sh.Pvy_kN} kN (UR = ${sh.urVy.toFixed(3)})</td></tr>
        <tr><td>Minor Shear Vx / Pv,x (0.6·py·Av,x)</td><td>${state.Vx_kN} / ${sh.Pvx_kN} kN (UR = ${sh.urVx.toFixed(3)})</td></tr>
        <tr><td>High Shear Threshold 0.6·Pv,y</td><td>${(0.6 * sh.Pvy_kN).toFixed(1)} kN (${sh.highShearY ? 'HIGH SHEAR' : 'Low Shear'})</td></tr>
      </table>
      ${sh.highShearY ? `<div class="calc-note warn">High Shear (Vy > 0.6·Pv,y): Moment capacity Mc,x reduced per Clause 8.2.2.2.</div>` : `<div class="calc-note">${sh.avNote}</div>`}
    </div>
  `;
}

function renderCardMoment(res) {
  const mo = res.moment;
  const cls = res.classification.sectionClass;
  return `
    <div class="check-card ${mo.pass ? '' : 'fail-card'}">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>4. ${t('chkMoment')}</h3>
          <div class="check-clause">Clause 8.2.2 (Class ${cls})</div>
        </div>
        ${badgeHtml(mo.pass)}
      </div>
      ${urBarHtml(mo.ur)}
      <table class="calc-table">
        ${cls <= 2 ? `
          <tr><td>High Shear Factor ρ₁,y / Web Sv</td><td>${mo.rho1y} / ${mo.Sv_cm3} cm³</td></tr>
          <tr><td>Effective Modulus Sx,eff / Sy,eff</td><td>${mo.Sx_eff_cm3} / ${mo.Sy_eff_cm3} cm³</td></tr>
          <tr><td>Major Cap min(py·Sx,eff, 1.2·py·Zx)</td><td>min(${mo.Mcx_plastic_kNm}, ${mo.Mcx_elasticCap_kNm}) = ${mo.Mcx_kNm} kNm</td></tr>
          <tr><td>Minor Cap min(py·Sy,eff, 1.2·py·Zy)</td><td>min(${mo.Mcy_plastic_kNm}, ${mo.Mcy_elasticCap_kNm}) = ${mo.Mcy_kNm} kNm</td></tr>
        ` : `
          <tr><td>Elastic Design Basis (${cls === 3 ? 'py·Z' : 'pyr·Z'})</td><td>Mc,x = ${mo.Mcx_kNm} / Mc,y = ${mo.Mcy_kNm} kNm</td></tr>
        `}
        <tr><td>Major Axis Mx / Mc,x</td><td>${state.Mx_kNm} / ${mo.Mcx_kNm} kNm (UR = ${mo.urMx.toFixed(3)})</td></tr>
        <tr><td>Minor Axis My / Mc,y</td><td>${state.My_kNm} / ${mo.Mcy_kNm} kNm (UR = ${mo.urMy.toFixed(3)})</td></tr>
      </table>
      <div class="calc-note">${mo.note}</div>
    </div>
  `;
}

function renderCardLTB(res) {
  const ltb = res.ltb;
  const tblRef = ltb.tableRef || 'Table 8.3a (Rolled)';
  return `
    <div class="check-card ${ltb.pass ? '' : 'fail-card'}">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>5. ${t('chkLTB')}</h3>
          <div class="check-clause">Clause 8.3.5, ${tblRef} &amp; Table 8.4</div>
        </div>
        ${ltb.exempt ? badgeHtml(true, 'EXEMPT') : badgeHtml(ltb.pass)}
      </div>
      ${ltb.exempt ? `
        <table class="calc-table">
          <tr><td>Effective Length L_E / Minor r_LT</td><td>${(ltb.LE_mm / 1000).toFixed(2)} m / ${ltb.rLT_mm} mm (λ = ${ltb.lambda})</td></tr>
          <tr><td>Buckling Moment Mb (= Mc,x)</td><td>${ltb.Mb_kNm} kNm</td></tr>
        </table>
        <div class="calc-note">${ltb.reason}</div>
      ` : `
        ${urBarHtml(ltb.ur)}
        <table class="calc-table">
          <tr><td>Effective Length L_E / r_LT → λ = L_E/r_LT</td><td>${ltb.LE_mm.toFixed(0)} / ${ltb.rLT_mm} mm → λ = ${ltb.lambda}</td></tr>
          <tr><td>Section Factors u, x / v, βw</td><td>u=${ltb.u}, x=${ltb.x} / v=${ltb.v}, βw=${ltb.betaW}</td></tr>
          <tr><td>Equiv. Slenderness λ_LT = u·v·λ·√βw</td><td>${ltb.lambdaLT} (λ_L0 = ${ltb.lambdaL0})</td></tr>
          <tr><td>Perry Factor η_LT / Euler p_E / φ_LT</td><td>η=${ltb.etaLT} / pE=${ltb.pE} / φ=${ltb.phiLT} MPa</td></tr>
          <tr><td>Bending Strength pb (${tblRef})</td><td>${ltb.pb} N/mm²</td></tr>
          <tr><td>Buckling Moment Mb = min(Mc,x, pb·S or Z)</td><td>min(${res.moment.Mcx_kNm}, ${ltb.Mb_raw_kNm}) = ${ltb.Mb_kNm} kNm</td></tr>
          <tr><td>Check m_LT·Mx / Mb (m_LT = ${ltb.mLT})</td><td>${(ltb.mLT * state.Mx_kNm).toFixed(1)} / ${ltb.Mb_kNm} kNm (UR = ${ltb.ur.toFixed(3)})</td></tr>
        </table>
      `}
    </div>
  `;
}

function renderCardAxial(res) {
  const ax = res.axial;
  const isComp = ax.type === 'compression';
  return `
    <div class="check-card ${ax.pass ? '' : 'fail-card'}">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>6. ${t('chkAxial')}</h3>
          <div class="check-clause">${isComp ? 'Clause 8.7, Tables 8.7 & 8.8 (App. 8.4)' : 'Clause 8.6 (Tension Member)'}</div>
        </div>
        ${badgeHtml(ax.pass)}
      </div>
      ${urBarHtml(ax.ur)}
      ${isComp ? `
        <table class="calc-table">
          <tr><td>Buckling Curves (Table 8.7) x / y</td><td>Curve <strong>${ax.curves.x}</strong> (α=${ax.alphaX}) / <strong>${ax.curves.y}</strong> (α=${ax.alphaY})</td></tr>
          <tr><td>Design py,c / Limiting λ₀</td><td>${ax.pyComp} N/mm²${ax.weldedReduction > 0 ? ` (py−${ax.weldedReduction})` : ''} / λ₀ = ${ax.lambda0}</td></tr>
          <tr><td>Effective Lengths L_Ex / L_Ey</td><td>${ax.LEx_mm.toFixed(0)} / ${ax.LEy_mm.toFixed(0)} mm</td></tr>
          <tr><td>Slenderness λ_x / ${ax.isAngleMinorV ? 'λ_v (minor)' : 'λ_y'}</td><td>${ax.lambdaX} / ${ax.lambdaY}</td></tr>
          <tr><td>Major Axis η_x / p_E,x / φ_x → pc,x</td><td>η=${ax.etaX} / pE=${ax.pEx} / φ=${ax.phiX} → <strong>${ax.pcx} MPa</strong></td></tr>
          <tr><td>Minor Axis η_y / p_E,y / φ_y → pc,y</td><td>η=${ax.etaY} / pE=${ax.pEy} / φ=${ax.phiY} → <strong>${ax.pcy} MPa</strong></td></tr>
          <tr><td>Axis Capacities Pc,x / Pc,y (Ag·pc)</td><td>${ax.Pcx_kN} / ${ax.Pcy_kN} kN</td></tr>
          <tr><td>Applied Fc / Governing Pc = min(Pc,x, Pc,y)</td><td>${state.F_kN} / ${ax.Pc_kN} kN (UR = ${ax.ur.toFixed(3)})</td></tr>
        </table>
        ${ax.slendernessWarn ? `<div class="calc-note warn">Slenderness λ = ${ax.maxSlenderness} > 180 (typical CoP limit for compression struts).</div>` : `<div class="calc-note">${ax.curves.note}</div>`}
      ` : `
        <table class="calc-table">
          <tr><td>Gross Area Ag</td><td>${res.section.A} cm² (${(res.section.A * 100).toFixed(0)} mm²)</td></tr>
          <tr><td>Tension Capacity Pt = Ag·py</td><td>${ax.Pt_kN} kN</td></tr>
          <tr><td>Applied Tension Ft / Pt</td><td>${state.F_kN} / ${ax.Pt_kN} kN (UR = ${ax.ur.toFixed(3)})</td></tr>
        </table>
      `}
    </div>
  `;
}

function renderCardCombined(res) {
  const cb = res.combined;
  const isComp = res.axial.type === 'compression';
  return `
    <div class="check-card ${cb.pass ? '' : 'fail-card'}">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>7. ${t('chkCombined')}</h3>
          <div class="check-clause">${isComp ? 'Clause 8.9.1 & 8.9.2 (Simplified Interaction)' : 'Clause 8.8 (Tension + Bending)'}</div>
        </div>
        ${badgeHtml(cb.pass)}
      </div>
      ${urBarHtml(cb.ur)}
      <table class="calc-table">
        <tr><td>Squash Load Ag·py,eff</td><td>${cb.AgPy_kN} kN</td></tr>
        <tr><td>Cross-Section (F/Ag·py + Mx/Mcx + My/Mcy)</td><td>${cb.termF_AgPy.toFixed(3)} + ${cb.termMx_Mcx.toFixed(3)} + ${cb.termMy_Mcy.toFixed(3)} = <strong>${cb.urCrossSection.toFixed(3)}</strong></td></tr>
        ${isComp ? `
          <tr><td>Major Buckling (Fc/Pcx + mx·Mx/Mcx + my·My/Mcy)</td><td>${cb.termFc_Pcx.toFixed(3)} + ${cb.termMxFac_Mcx.toFixed(3)} + ${cb.termMyFac_Mcy.toFixed(3)} = <strong>${cb.urBuckMajor.toFixed(3)}</strong></td></tr>
          <tr><td>Minor Buckling (Fc/Pcy + mx·Mx/Mcx + my·My/Mcy)</td><td>${cb.termFc_Pcy.toFixed(3)} + ${cb.termMxFac_Mcx.toFixed(3)} + ${cb.termMyFac_Mcy.toFixed(3)} = <strong>${cb.urBuckMinor.toFixed(3)}</strong></td></tr>
          <tr><td>LTB Interaction (Fc/Pcy + mLT·Mx/Mb + my·My/Mcy)</td><td>${cb.termFc_Pcy.toFixed(3)} + ${cb.termMltMx_Mb.toFixed(3)} + ${cb.termMyFac_Mcy.toFixed(3)} = <strong>${cb.urBuckLTB.toFixed(3)}</strong></td></tr>
        ` : `
          <tr><td>Tension + Bending (Ft/Pt + Mx/Mcx + My/Mcy)</td><td><strong>${cb.urBuckMajor.toFixed(3)}</strong></td></tr>
        `}
      </table>
    </div>
  `;
}

function renderCardTorsion(res) {
  const tor = res.torsion;
  return `
    <div class="check-card ${tor.pass ? '' : 'fail-card'}">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>8. ${t('chkTorsion')}</h3>
          <div class="check-clause">Clause 8.2.4 / SCI P385 (${tor.isClosed ? 'Closed Section' : 'Open Section'})</div>
        </div>
        ${tor.active ? badgeHtml(tor.pass) : badgeHtml(true, 'N/A')}
      </div>
      ${tor.active ? `
        ${urBarHtml(tor.ur)}
        <table class="calc-table">
          <tr><td>Shear Modulus G / Shear Yield pv = 0.6·py</td><td>${tor.G_MPa.toLocaleString()} / ${tor.pv_MPa} N/mm²</td></tr>
          ${tor.isClosed ? `<tr><td>Enclosed Mean Area Ak / Torsional Modulus Wt</td><td>${tor.Ak_mm2.toLocaleString()} mm² / ${tor.Wt_cm3} cm³</td></tr>` : `<tr><td>Torsional Constant J / Modulus Wt = J/t_max</td><td>${res.section.J} cm⁴ / ${tor.Wt_cm3} cm³</td></tr>`}
          <tr><td>Torsional Shear Stress τ_t = T / Wt</td><td>${tor.tauT_MPa} / ${tor.pv_MPa} N/mm²</td></tr>
          <tr><td>Pure Torsion T / Tc (Tc = 0.6·py·Wt)</td><td>${state.T_kNm} / ${tor.Tc_kNm} kNm (UR = ${tor.urPure.toFixed(3)})</td></tr>
          ${tor.isClosed ? `
            <tr><td>Shear + Torsion (Vy/Pvy + T/Tc | Vx/Pvx + T/Tc)</td><td>${tor.urVT_web.toFixed(3)} / ${tor.urVT_flange.toFixed(3)} (UR = ${tor.urVT.toFixed(3)})</td></tr>
          ` : `
            <tr><td>Web Shear+Torsion ((Vy/Pvy)² + τ_t,w/pv)</td><td>τ_w=${tor.tauTw_MPa} MPa → UR = ${tor.urVT_web.toFixed(3)}</td></tr>
            <tr><td>Flange Shear+Torsion ((Vx/Pvx)² + τ_t,f/pv)</td><td>τ_f=${tor.tauTf_MPa} MPa → UR = ${tor.urVT_flange.toFixed(3)}</td></tr>
          `}
          <tr><td>Elastic Twist Angle θ = T·L / (G·J)</td><td>${tor.twistDeg}° (Reference over L = ${state.L_m} m)</td></tr>
          ${tor.hasWarping ? `<tr><td>Warping Iw / Char. Length a / Ratio L/a</td><td>${tor.Iw_dm6} dm⁶ / ${tor.aChar_mm} mm / L/a = ${tor.L_over_a}</td></tr>` : ''}
        </table>
        <div class="calc-note${!tor.isClosed ? ' warn' : ''}">${tor.wtFormulaNote}${!tor.isClosed ? ' — Open section: check warping normal stress σ_w per SCI P385 if ends are restrained or L/a is small.' : ''}</div>
      ` : `
        <table class="calc-table">
          <tr><td>Torsional Modulus Wt (${tor.isClosed ? 'Closed' : 'Open'})</td><td>${tor.Wt_cm3} cm³</td></tr>
          <tr><td>Pure Torsional Capacity Tc = 0.6·py·Wt</td><td>${tor.Tc_kNm} kNm</td></tr>
        </table>
        <div class="calc-note">Set Torsion Moment T &gt; 0 in the left panel to evaluate torsional capacity and shear-torsion interaction.</div>
      `}
    </div>
  `;
}

function renderCardDeflection(res) {
  const sls = res.sls;
  return `
    <div class="check-card ${sls.pass ? '' : 'fail-card'}">
      <div class="check-top">
        <div class="check-title-wrap">
          <h3>9. ${t('chkDeflection')}</h3>
          <div class="check-clause">Section 5.2 — Table 5.1 (Limit L/${sls.limitDiv})</div>
        </div>
        ${sls.active ? badgeHtml(sls.pass) : badgeHtml(true, 'N/A')}
      </div>
      ${sls.active ? `
        ${urBarHtml(sls.ur)}
        <table class="calc-table">
          <tr><td>Formula (E = 205 GPa, Ix = ${res.section.Ix} cm⁴)</td><td>${sls.formula}</td></tr>
          <tr><td>Calculated Deflection δ</td><td>${sls.delta_mm} mm (L / ${sls.spanRatio})</td></tr>
          <tr><td>Allowable Limit δ_lim = L / ${sls.limitDiv}</td><td>${sls.deltaLim_mm} mm</td></tr>
        </table>
      ` : `<div class="calc-note">Set SLS Imposed Load > 0 in the left panel to evaluate serviceability deflection under Table 5.1.</div>`}
    </div>
  `;
}

// ==================== OPTIMIZER VIEW ====================
function renderOptimizer() {
  const all = getAllSections(state.forming).filter(s =>
    state.optFamilies.has(s.family) && s.D <= state.optMaxDepth
  );

  const evaluated = all.map(s => {
    const r = checkMemberCoP2011(s, state);
    return { section: s, res: r };
  }).filter(x => x.res.summary.maxUR <= state.optMaxUtil);

  // Sort by minimum mass (kg/m), then by closest utilization
  evaluated.sort((a, b) => a.section.mass - b.section.mass || a.res.summary.maxUR - b.res.summary.maxUR);

  $('optCountLabel').textContent = `${evaluated.length} ${t('optFound')}`;

  const tbody = $('optTableBody');
  if (evaluated.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:24px;color:var(--ink-muted);">No sections satisfy the current loads and filters. Try increasing Max Depth D, Steel Grade, or Max Utilization.</td></tr>`;
    return;
  }

  tbody.innerHTML = evaluated.slice(0, 80).map((item, idx) => {
    const s = item.section;
    const r = item.res;
    const urCls = getURClass(r.summary.maxUR);
    const isCurrent = s.family === state.family && s.name === state.sizeName;
    return `
      <tr class="${isCurrent ? 'selected-row' : ''}">
        <td class="mono">${idx + 1}</td>
        <td><strong>${s.family} ${s.name}</strong></td>
        <td><span class="clause-tag">${s.family}</span></td>
        <td class="num"><strong>${s.mass.toFixed(1)}</strong></td>
        <td class="num">${s.D} × ${s.B}</td>
        <td>Class ${r.classification.sectionClass}</td>
        <td class="num">${r.material.py}</td>
        <td class="num" style="color:var(--${urCls});font-weight:700;">${(r.summary.maxUR * 100).toFixed(1)}%</td>
        <td>${r.summary.governingCheck}</td>
        <td><button type="button" class="btn-load" data-fam="${s.family}" data-name="${s.name}">${t('optApply')}</button></td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-load').forEach(btn => {
    btn.addEventListener('click', () => loadSectionIntoDesigner(btn.dataset.fam, btn.dataset.name));
  });
}

// ==================== CATALOGUE VIEW ====================
function renderCatalogue() {
  let list = state.catFamily === 'ALL' ? getAllSections(state.forming) : getSectionsByFamily(state.catFamily, state.forming);
  const q = state.catSearch.trim().toLowerCase();
  if (q) list = list.filter(s => `${s.family} ${s.name}`.toLowerCase().includes(q));

  const tbody = $('catTableBody');
  tbody.innerHTML = list.map(s => {
    const isCurrent = s.family === state.family && s.name === state.sizeName;
    return `
      <tr class="${isCurrent ? 'selected-row' : ''}">
        <td><strong>${s.name}</strong></td>
        <td><span class="clause-tag">${s.family}</span></td>
        <td class="num">${s.mass}</td>
        <td class="num">${s.D}</td>
        <td class="num">${s.B}</td>
        <td class="num">${s.T !== s.t ? `${s.t} / ${s.T}` : s.t}</td>
        <td class="num">${s.A}</td>
        <td class="num">${s.Ix}</td>
        <td class="num">${s.Iy}</td>
        <td class="num">${s.rx}</td>
        <td class="num">${s.ry}</td>
        <td class="num">${s.Sx}</td>
        <td class="num">${s.Zx}</td>
        <td class="num">${s.J}</td>
        <td><button type="button" class="btn-load" data-fam="${s.family}" data-name="${s.name}">${t('optApply')}</button></td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-load').forEach(btn => {
    btn.addEventListener('click', () => loadSectionIntoDesigner(btn.dataset.fam, btn.dataset.name));
  });
}

// ==================== BUCKLING CURVES VIEW ====================
function renderCurvesView(res) {
  const pyCompLbl = res.axial.weldedReduction > 0
    ? `py,c=${res.axial.pyComp} MPa (py−20)`
    : `py=${res.material.pyEff} MPa`;
  $('curveCompTag').textContent = `x: Curve ${res.axial.curves.x} / y: Curve ${res.axial.curves.y} (${pyCompLbl})`;
  $('curveLtbTag').textContent = res.ltb.exempt
    ? 'LTB Exempt'
    : `${res.ltb.tableRef} · λ_LT=${res.ltb.lambdaLT} → pb=${res.ltb.pb} MPa`;
  $('compCurveWrap').innerHTML = renderCompressionCurvesSVG(res);
  $('ltbCurveWrap').innerHTML = renderLTBCurveSVG(res);
}

function loadSectionIntoDesigner(fam, name) {
  state.family = fam;
  state.sizeName = name;
  state.searchFilter = '';
  state.customWelded = false;
  state.activeView = 'design';
  document.querySelectorAll('.nav-tab').forEach(x => x.classList.toggle('active', x.dataset.view === 'design'));
  document.querySelectorAll('.view-panel').forEach(p => p.classList.toggle('active', p.id === 'view-design'));
  syncInputsFromState();
  recalculateAndRender();
}

// Boot application
init();
