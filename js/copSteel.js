// Hong Kong Code of Practice for the Structural Use of Steel 2011 (HKBD)
// Pure Structural Design & Verification Engine for All Standard Sections

export const E_STEEL = 205000; // N/mm2 (Clause 3.1.6)
const PI = Math.PI;

// Robertson constants (Appendix 8.4 / Table 8.8)
export const ROBERTSON_ALPHA = {
  a0: 1.8,
  a: 2.0,
  b: 3.5,
  c: 5.5,
  d: 8.0
};

// Table 3.2 (BS EN) & Table 3.3 (GB) Design Strength py (N/mm2)
export function getDesignStrength(grade, thicknessMm) {
  const t = thicknessMm;
  switch (grade) {
    case 'S275':
      if (t <= 16) return 275;
      if (t <= 40) return 265;
      if (t <= 63) return 255;
      if (t <= 80) return 245;
      if (t <= 100) return 235;
      return 225;
    case 'S355':
      if (t <= 16) return 355;
      if (t <= 40) return 345;
      if (t <= 63) return 335;
      if (t <= 80) return 325;
      if (t <= 100) return 315;
      return 295;
    case 'S460':
      if (t <= 16) return 460;
      if (t <= 40) return 440;
      if (t <= 63) return 430;
      if (t <= 80) return 410;
      if (t <= 100) return 400;
      return 380;
    case 'Q235': // Table 3.3 (GB)
      if (t <= 16) return 215;
      if (t <= 40) return 205;
      if (t <= 60) return 200;
      return 190;
    case 'Q345': // Table 3.3 (GB)
      if (t <= 16) return 310;
      if (t <= 35) return 295;
      if (t <= 50) return 265;
      return 250;
    default:
      return 275;
  }
}

// Perry-Robertson Strut Compressive Strength pc (N/mm2) — Appendix 8.4 / Table 8.8
export function calcCompressiveStrength(lambda, py, curve) {
  if (lambda <= 0.001) return { pc: py, pE: Infinity, lambda0: 0, eta: 0, alpha: ROBERTSON_ALPHA[curve] || 3.5 };
  const alpha = ROBERTSON_ALPHA[curve] ?? 3.5;
  const lambda0 = 0.2 * Math.sqrt((PI * PI * E_STEEL) / py);
  const eta = Math.max(0, (alpha * (lambda - lambda0)) / 1000);
  const pE = (PI * PI * E_STEEL) / (lambda * lambda);
  const phi = 0.5 * (py + (eta + 1) * pE);
  const disc = Math.max(0, phi * phi - pE * py);
  const pc = Math.min(py, (pE * py) / (phi + Math.sqrt(disc)));
  return { pc, pE, lambda0, eta, alpha };
}

// Perry-Robertson LTB Bending Strength pb (N/mm2) — Appendix 8.2 / Table 8.3a (Rolled) & Table 8.3b (Welded)
export function calcBendingStrengthLTB(lambdaLT, py, isWelded = false) {
  const alphaLT = 7.0;
  const lambdaL0 = 0.4 * Math.sqrt((PI * PI * E_STEEL) / py);
  if (lambdaLT <= lambdaL0) {
    return {
      pb: py,
      pE: lambdaLT > 0 ? (PI * PI * E_STEEL) / (lambdaLT * lambdaLT) : Infinity,
      lambdaL0,
      etaLT: 0,
      alphaLT,
      tableRef: isWelded ? 'Table 8.3b (Welded)' : 'Table 8.3a (Rolled)'
    };
  }
  let etaLT;
  if (isWelded) {
    // HK CoP Steel 2011 Appendix 8.2 / BS 5950 Annex B.2.2 piecewise welded Perry factor
    if (lambdaLT <= 2 * lambdaL0) {
      etaLT = (2 * alphaLT * (lambdaLT - lambdaL0)) / 1000;
    } else if (lambdaLT <= 3 * lambdaL0) {
      etaLT = (2 * alphaLT * lambdaL0) / 1000;
    } else {
      etaLT = (alphaLT * (lambdaLT - lambdaL0)) / 1000;
    }
  } else {
    etaLT = Math.max(0, (alphaLT * (lambdaLT - lambdaL0)) / 1000);
  }
  const pE = (PI * PI * E_STEEL) / (lambdaLT * lambdaLT);
  const phiLT = 0.5 * (py + (etaLT + 1) * pE);
  const disc = Math.max(0, phiLT * phiLT - pE * py);
  const pb = Math.min(py, (pE * py) / (phiLT + Math.sqrt(disc)));
  return {
    pb,
    pE,
    lambdaL0,
    etaLT,
    alphaLT,
    tableRef: isWelded ? 'Table 8.3b (Welded)' : 'Table 8.3a (Rolled)'
  };
}

// Table 8.7: Buckling Curve Designation
export function getBucklingCurves(section, grade, forming = 'HF') {
  const fam = section.family;
  const T = section.T || section.t;
  if (fam === 'UKB') {
    return T <= 40
      ? { x: 'a', y: 'b', weldedPyReduction: 0, note: 'Rolled I-section, T ≤ 40 mm' }
      : { x: 'b', y: 'c', weldedPyReduction: 0, note: 'Rolled I-section, T > 40 mm' };
  }
  if (fam === 'UKC' || fam === 'UKBP') {
    return T <= 40
      ? { x: 'b', y: 'c', weldedPyReduction: 0, note: 'Rolled H-section, T ≤ 40 mm' }
      : { x: 'c', y: 'd', weldedPyReduction: 0, note: 'Rolled H-section, T > 40 mm' };
  }
  if (fam === 'WIH') {
    return T <= 40
      ? { x: 'b', y: 'c', weldedPyReduction: 20, note: 'Welded I/H section, T ≤ 40 mm — py reduced by 20 N/mm² (Cl. 8.7.6 / Tbl 8.7)' }
      : { x: 'c', y: 'd', weldedPyReduction: 20, note: 'Welded I/H section, T > 40 mm — py reduced by 20 N/mm² (Cl. 8.7.6 / Tbl 8.7)' };
  }
  if (fam === 'WBOX') {
    const heavyWall = (section.b_flat / section.T < 30 && section.d / section.t < 30 && Math.max(section.T, section.t) > 40);
    if (T <= 40 && !heavyWall) {
      return { x: 'b', y: 'b', weldedPyReduction: 20, note: 'Welded Box section, T ≤ 40 mm — py reduced by 20 N/mm² (Cl. 8.7.6 / Tbl 8.7)' };
    }
    return { x: 'c', y: 'c', weldedPyReduction: 20, note: 'Welded Box section, T > 40 mm (thick-walled) — py reduced by 20 N/mm² (Tbl 8.7)' };
  }
  if (fam === 'SHS' || fam === 'RHS' || fam === 'CHS') {
    if (forming === 'CF') {
      return { x: 'c', y: 'c', weldedPyReduction: 0, note: 'Cold-formed structural hollow section (EN 10219)' };
    }
    if (grade === 'S460') {
      return { x: 'a0', y: 'a0', weldedPyReduction: 0, note: 'Hot-finished hollow section, Grade S460' };
    }
    return { x: 'a', y: 'a', weldedPyReduction: 0, note: 'Hot-finished hollow section, Grade < S460' };
  }
  // PFC, EA, UA
  return { x: 'c', y: 'c', weldedPyReduction: 0, note: 'Rolled channel / angle section (any axis)' };
}

// Section Classification — Section 7, Tables 7.1 & 7.2
export function classifySection(section, py, Fc_kN, Mx_kNm, My_kNm, forming = 'HF') {
  const eps = Math.sqrt(275 / py);
  const fam = section.family;
  const A_mm2 = section.A * 100;
  const hasComp = Fc_kN > 0.001;
  const hasBending = Math.abs(Mx_kNm) > 0.001 || Math.abs(My_kNm) > 0.001;
  const pureComp = hasComp && !hasBending;

  // Stress ratios r1, r2 (Clause 7.3)
  const r2 = hasComp ? Math.min(1.0, Math.max(-1.0, (Fc_kN * 1000) / (A_mm2 * py))) : 0;

  const elements = [];
  let maxClass = 1;
  let maxOverSlender = 1.0; // >1.0 if Class 4
  let isCHSSlender = false;
  let tableRef = 'Table 7.1';

  const evalClass = (ratio, lim1, lim2, lim3, label) => {
    let cls = 1;
    if (ratio <= lim1) cls = 1;
    else if (ratio <= lim2) cls = 2;
    else if (ratio <= lim3) cls = 3;
    else {
      cls = 4;
      maxOverSlender = Math.max(maxOverSlender, ratio / lim3);
    }
    maxClass = Math.max(maxClass, cls);
    elements.push({
      label,
      ratio: +ratio.toFixed(2),
      lim1: +lim1.toFixed(1),
      lim2: +lim2.toFixed(1),
      lim3: +lim3.toFixed(1),
      cls
    });
  };

  if (fam === 'UKB' || fam === 'UKC' || fam === 'UKBP' || fam === 'PFC') {
    tableRef = 'Table 7.1';
    const b = fam === 'PFC' ? section.B : section.B / 2;
    const flangeRatio = b / section.T;
    evalClass(flangeRatio, 9 * eps, 10 * eps, 15 * eps, fam === 'PFC' ? 'Flange outstand (B/T)' : 'Flange outstand (b/T)');

    const d = section.d;
    const webRatio = d / section.t;
    const r1 = hasComp ? Math.min(1.0, (Fc_kN * 1000) / (d * section.t * py)) : 0;

    if (pureComp) {
      evalClass(webRatio, 40 * eps, 40 * eps, 40 * eps, 'Web under uniform compression (d/t)');
    } else {
      const lim1 = Math.max(40 * eps, (80 * eps) / (1 + r1));
      const lim2 = Math.max(40 * eps, (100 * eps) / (1 + r1));
      const lim3 = Math.max(40 * eps, (120 * eps) / (1 + 2 * r2));
      evalClass(webRatio, lim1, lim2, lim3, 'Web under bending/compression (d/t)');
    }
  } else if (fam === 'WIH') {
    tableRef = 'Table 7.1 (Welded)';
    // Welded outstand flange limits: 8*eps, 9*eps, 13*eps with b = (B - tw)/2
    const b = section.b_outstand || (section.B - section.t) / 2;
    const flangeRatio = b / section.T;
    evalClass(flangeRatio, 8 * eps, 9 * eps, 13 * eps, 'Welded flange outstand ((B-tw)/2Tf)');

    const d = section.d;
    const webRatio = d / section.t;
    const r1 = hasComp ? Math.min(1.0, (Fc_kN * 1000) / (d * section.t * py)) : 0;
    if (pureComp) {
      evalClass(webRatio, 40 * eps, 40 * eps, 40 * eps, 'Welded web uniform compression (d/tw)');
    } else {
      const lim1 = Math.max(40 * eps, (80 * eps) / (1 + r1));
      const lim2 = Math.max(40 * eps, (100 * eps) / (1 + r1));
      const lim3 = Math.max(40 * eps, (120 * eps) / (1 + 2 * r2));
      evalClass(webRatio, lim1, lim2, lim3, 'Welded web bending/compression (d/tw)');
    }
  } else if (fam === 'WBOX') {
    tableRef = 'Table 7.1 (Welded Box)';
    // Internal element of compression flange (Table 7.1): 28*eps, 32*eps, 40*eps
    const bFlat = section.b_flat || (section.B - 2 * section.t);
    const dFlat = section.d || (section.D - 2 * section.T);
    const flRatio = bFlat / section.T;
    const wbRatio = dFlat / section.t;

    evalClass(flRatio, 28 * eps, 32 * eps, 40 * eps, 'Welded box internal flange ((B-2tw)/Tf)');

    const r1 = hasComp ? Math.min(1.0, (Fc_kN * 1000) / (2 * dFlat * section.t * py)) : 0;
    if (pureComp) {
      evalClass(wbRatio, 28 * eps, 32 * eps, 40 * eps, 'Welded box web compression ((D-2Tf)/tw)');
    } else {
      const lim1 = Math.max(40 * eps, (80 * eps) / (1 + r1));
      const lim2 = Math.max(40 * eps, (100 * eps) / (1 + r1));
      const lim3 = Math.max(40 * eps, (120 * eps) / (1 + 2 * r2));
      evalClass(wbRatio, lim1, lim2, lim3, 'Welded box web bending/comp ((D-2Tf)/tw)');
    }
  } else if (fam === 'SHS' || fam === 'RHS') {
    tableRef = 'Table 7.2';
    const bFlat = section.b_flat || (section.B - 3 * section.t);
    const dFlat = section.d || (section.D - 3 * section.t);
    const flRatio = bFlat / section.t;
    const wbRatio = dFlat / section.t;
    const isCF = forming === 'CF';

    // Flange limits (Table 7.2)
    const fl1 = (isCF ? 26 : 28) * eps;
    const fl2 = (isCF ? 28 : 32) * eps;
    const fl3 = (isCF ? 35 : 40) * eps;
    evalClass(flRatio, fl1, fl2, fl3, `Flange flat width (b/t, ${forming})`);

    const r1 = hasComp ? Math.min(1.0, (Fc_kN * 1000) / (2 * dFlat * section.t * py)) : 0;
    if (pureComp) {
      evalClass(wbRatio, fl1, fl2, fl3, `Web flat depth (d/t, ${forming})`);
    } else {
      const wb1 = Math.max((isCF ? 35 : 38) * eps, ((isCF ? 56 : 64) * eps) / (1 + 0.6 * r1));
      const wb2 = Math.max((isCF ? 35 : 38) * eps, ((isCF ? 70 : 80) * eps) / (1 + r1));
      const wb3 = Math.max((isCF ? 35 : 40) * eps, ((isCF ? 105 : 120) * eps) / (1 + 2 * r2));
      evalClass(wbRatio, wb1, wb2, wb3, `Web flat depth (d/t, ${forming})`);
    }
  } else if (fam === 'CHS') {
    tableRef = 'Table 7.2';
    const dtRatio = section.D / section.t;
    const eps2 = eps * eps;
    const lim1 = 50 * eps2;
    const lim2 = 70 * eps2;
    const lim3 = pureComp ? 80 * eps2 : (140 * eps2) / (1 + 0.75 * r2);
    if (dtRatio > lim3) isCHSSlender = true;
    evalClass(dtRatio, lim1, lim2, lim3, 'Circular wall slenderness (D/t)');
  } else if (fam === 'EA' || fam === 'UA') {
    tableRef = 'Table 7.1';
    const bRatio = section.B / section.t;
    const dRatio = section.D / section.t;
    const sumRatio = (section.B + section.D) / section.t;
    evalClass(dRatio, 9 * eps, 10 * eps, 15 * eps, 'Longer leg (D/t)');
    if (section.B !== section.D) {
      evalClass(bRatio, 9 * eps, 10 * eps, 15 * eps, 'Shorter leg (B/t)');
    }
    // Additional Table 7.1 criterion for angles in compression: (b+d)/t <= 24*eps
    if (hasComp) {
      evalClass(sumRatio, 18 * eps, 20 * eps, 24 * eps, 'Combined legs ((D+B)/t)');
    }
  }

  // Class 4 slender reduction (Clause 7.6.2 reduced design strength pyr)
  let slenderFactor = 1.0;
  let pyr = py;
  if (maxClass === 4 && maxOverSlender > 1.0) {
    slenderFactor = isCHSSlender ? (1 / maxOverSlender) : (1 / (maxOverSlender * maxOverSlender));
    slenderFactor = Math.max(0.25, Math.min(1.0, slenderFactor));
    pyr = py * slenderFactor;
  }

  return {
    sectionClass: maxClass,
    eps: +eps.toFixed(3),
    r2: +r2.toFixed(3),
    tableRef,
    elements,
    slenderFactor: +slenderFactor.toFixed(3),
    pyr: +pyr.toFixed(1)
  };
}

// =========================================================================
// MAIN MEMBER DESIGN CHECK FUNCTION (HK CoP Steel 2011)
// =========================================================================
export function checkMemberCoP2011(section, inputs) {
  const {
    grade = 'S355',
    forming = 'HF',
    axialType = 'compression', // 'compression' | 'tension'
    F_kN = 0,
    Mx_kNm = 0,
    My_kNm = 0,
    Vy_kN = 0,
    Vx_kN = 0,
    L_m = 6.0,
    kx = 1.0,
    ky = 1.0,
    kLT = 1.0,
    mLT = 1.0,
    mx = 1.0,
    my = 1.0,
    slsType = 'simple_udl',
    slsLoad = 0,
    slsLimitDiv = 360
  } = inputs;

  const Fc_kN = axialType === 'compression' ? Math.max(0, F_kN) : 0;
  const Ft_kN = axialType === 'tension' ? Math.max(0, F_kN) : 0;
  const Mx = Math.abs(Mx_kNm);
  const My = Math.abs(My_kNm);
  const Vy = Math.abs(Vy_kN);
  const Vx = Math.abs(Vx_kN);
  const L_mm = Math.max(100, L_m * 1000);

  // 1. Material Design Strength (Section 3.1, Table 3.2 / 3.3)
  const py = getDesignStrength(grade, section.tMax);
  const eps = Math.sqrt(275 / py);

  // 2. Section Classification (Section 7, Tables 7.1 & 7.2)
  const classification = classifySection(section, py, Fc_kN, Mx, My, forming);
  const cls = classification.sectionClass;
  const pyEff = cls === 4 ? classification.pyr : py;

  // Section geometry in mm / mm2 / mm3 / mm4
  const A_mm2 = section.A * 100;
  const Ix_mm4 = section.Ix * 1e4;
  const Iy_mm4 = section.Iy * 1e4;
  const Zx_mm3 = section.Zx * 1e3;
  const Zy_mm3 = section.Zy * 1e3;
  const Sx_mm3 = section.Sx * 1e3;
  const Sy_mm3 = section.Sy * 1e3;
  const rx_mm = section.rx * 10;
  const ry_mm = section.ry * 10;
  const rv_mm = section.rv ? section.rv * 10 : ry_mm;

  // 3. Shear Capacity & Web Shear Buckling (Clause 8.2.1 & 8.4.4.2 / 8.4.6)
  const isWelded = !!section.isWelded || section.family === 'WIH' || section.family === 'WBOX';
  let Avy_mm2, Avx_mm2, avNote;
  if (section.family === 'UKB' || section.family === 'UKC' || section.family === 'UKBP' || section.family === 'PFC') {
    Avy_mm2 = section.t * section.D;
    Avx_mm2 = 0.9 * 2 * section.B * section.T;
    avNote = 'Av,y = t·D (web), Av,x = 0.9·(2·B·T) (flanges)';
  } else if (section.family === 'WIH') {
    // HK CoP Steel Cl. 8.2.1: welded I/H web shear area uses clear web depth d = D - 2T
    Avy_mm2 = section.t * section.d;
    Avx_mm2 = 0.9 * 2 * section.B * section.T;
    avNote = 'Welded I/H (Cl. 8.2.1): Av,y = tw·d (clear web), Av,x = 0.9·(2·B·Tf)';
  } else if (section.family === 'WBOX') {
    Avy_mm2 = 2 * section.t * section.d;
    Avx_mm2 = 2 * section.T * (section.b_flat || (section.B - 2 * section.t));
    avNote = 'Welded Box (Cl. 8.2.1): Av,y = 2·tw·d (2 webs), Av,x = 2·Tf·b (2 flanges)';
  } else if (section.family === 'SHS' || section.family === 'RHS') {
    Avy_mm2 = (A_mm2 * section.D) / (section.B + section.D);
    Avx_mm2 = (A_mm2 * section.B) / (section.B + section.D);
    avNote = 'Av,y = A·D/(B+D), Av,x = A·B/(B+D)';
  } else if (section.family === 'CHS') {
    Avy_mm2 = 0.6 * A_mm2;
    Avx_mm2 = 0.6 * A_mm2;
    avNote = 'Av = 0.6·A (circular hollow section)';
  } else {
    Avy_mm2 = section.t * section.D;
    Avx_mm2 = section.t * section.B;
    avNote = 'Av,y = t·D, Av,x = t·B (angle legs)';
  }

  let Pvy_kN = (0.6 * py * Avy_mm2) / 1000;
  const Pvx_kN = (0.6 * py * Avx_mm2) / 1000;

  // Web shear buckling check (Clause 8.4.4.2 / 8.4.6): 62*eps for welded vs 70*eps for rolled
  const dtWeb = section.d / section.t;
  const shearBucklingCoeff = isWelded ? 62 : 70;
  const shearBucklingLimit = shearBucklingCoeff * eps;
  const needsShearBuckling = (section.family !== 'CHS') && (dtWeb > shearBucklingLimit);
  if (needsShearBuckling) {
    // Simplified Clause 8.4.6 reduction when d/t > 62*eps (welded) or 70*eps (rolled)
    const qwFactor = Math.min(1.0, Math.pow(shearBucklingLimit / dtWeb, 1.5));
    Pvy_kN = Pvy_kN * qwFactor;
  }

  const urVy = Pvy_kN > 0 ? Vy / Pvy_kN : 0;
  const urVx = Pvx_kN > 0 ? Vx / Pvx_kN : 0;
  const urShear = Math.max(urVy, urVx);
  const highShearY = Vy > 0.6 * Pvy_kN;
  const highShearX = Vx > 0.6 * Pvx_kN;

  // 4. Moment Capacity (Clause 8.2.2)
  let Mcx_kNm, Mcy_kNm;
  let momentFormulaNote = '';
  if (cls <= 2) {
    // Low shear: Mc = py * S <= 1.2 * py * Z (Clause 8.2.2.1)
    let Sx_eff = Sx_mm3;
    let Sy_eff = Sy_mm3;
    if (highShearY && urVy <= 1.0) {
      const rho1 = Math.max(0, 2.5 * (Vy / Pvy_kN) - 1.5);
      const Sv = (section.family === 'SHS' || section.family === 'RHS' || section.family === 'WBOX')
        ? (2 * section.t * section.d * section.d) / 4
        : (section.t * section.d * section.d) / 4;
      Sx_eff = Math.max(0, Sx_mm3 - rho1 * Sv);
      momentFormulaNote = `High shear (Vy > 0.6·Pv): reduced Sx using ρ₁ = ${rho1.toFixed(2)}`;
    } else {
      momentFormulaNote = 'Class 1/2 Low Shear: Mc = min(py·S, 1.2·py·Z)';
    }
    if (highShearX && urVx <= 1.0) {
      const rho1x = Math.max(0, 2.5 * (Vx / Pvx_kN) - 1.5);
      Sy_eff = Math.max(0, Sy_mm3 * (1 - 0.5 * rho1x));
    }
    Mcx_kNm = Math.min(py * Sx_eff, 1.2 * py * Zx_mm3) / 1e6;
    Mcy_kNm = Math.min(py * Sy_eff, 1.2 * py * Zy_mm3) / 1e6;
  } else if (cls === 3) {
    Mcx_kNm = (py * Zx_mm3) / 1e6;
    Mcy_kNm = (py * Zy_mm3) / 1e6;
    momentFormulaNote = 'Class 3 (Semi-compact): Mc = py·Z';
  } else {
    Mcx_kNm = (pyEff * Zx_mm3) / 1e6;
    Mcy_kNm = (pyEff * Zy_mm3) / 1e6;
    momentFormulaNote = `Class 4 (Slender): Mc = pyr·Z (pyr = ${pyEff.toFixed(1)} MPa)`;
  }

  const urMx = Mcx_kNm > 0 ? Mx / Mcx_kNm : 0;
  const urMy = Mcy_kNm > 0 ? My / Mcy_kNm : 0;
  const urMoment = Math.max(urMx, urMy);

  // 5. Lateral-Torsional Buckling (Clause 8.3.5, Tables 8.3a / 8.3b & 8.4)
  const LE_LT = kLT * L_mm;
  const rLT = (section.family === 'EA' || section.family === 'UA') ? rv_mm : ry_mm;
  const lambda_y_LT = LE_LT / rLT;

  let ltbExempt = false;
  let ltbExemptReason = '';
  if (section.family === 'CHS' || section.family === 'SHS') {
    ltbExempt = true;
    ltbExemptReason = `${section.family} closed symmetrical hollow section — immune to LTB (Clause 8.3.5.3)`;
  } else if (section.family === 'RHS' || section.family === 'WBOX') {
    const aspect = section.D / section.B;
    const rhsLimit = (2400 / Math.max(1.0, aspect)) * (275 / py);
    if (aspect <= 1.05 || lambda_y_LT <= rhsLimit) {
      ltbExempt = true;
      ltbExemptReason = `${section.family} closed box: λ = ${lambda_y_LT.toFixed(1)} ≤ limiting ${rhsLimit.toFixed(0)} (D/B = ${aspect.toFixed(2)}) — LTB exempt`;
    }
  } else if (kLT <= 0.001) {
    ltbExempt = true;
    ltbExemptReason = 'Full lateral restraint provided (L_E = 0)';
  }

  let ltbResult;
  if (ltbExempt) {
    ltbResult = {
      exempt: true,
      isWelded,
      tableRef: isWelded ? 'Table 8.3b (Welded)' : 'Table 8.3a (Rolled)',
      reason: ltbExemptReason,
      LE_mm: LE_LT,
      lambda: +lambda_y_LT.toFixed(1),
      v: 1.0,
      betaW: 1.0,
      lambdaLT: 0,
      pb: pyEff,
      Mb_kNm: +Mcx_kNm.toFixed(1),
      ur: 0,
      pass: true
    };
  } else {
    const u = section.u || 0.9;
    const x = section.x || 20;
    const betaW = cls <= 2 ? 1.0 : cls === 3 ? (Zx_mm3 / Sx_mm3) : ((Zx_mm3 * classification.slenderFactor) / Sx_mm3);
    const v = Math.pow(1 + (1 / 20) * Math.pow(lambda_y_LT / x, 2), -0.25);
    const lambdaLT = u * v * lambda_y_LT * Math.sqrt(Math.max(0.1, betaW));
    const pbCalc = calcBendingStrengthLTB(lambdaLT, pyEff, isWelded);
    const modForMb = cls <= 2 ? Sx_mm3 : Zx_mm3;
    const Mb_raw = (pbCalc.pb * modForMb) / 1e6;
    const Mb_kNm = Math.min(Mcx_kNm, Mb_raw);
    const urLTB = (Mx > 0 && Mb_kNm > 0) ? (mLT * Mx) / Mb_kNm : 0;

    ltbResult = {
      exempt: false,
      isWelded,
      tableRef: pbCalc.tableRef,
      LE_mm: LE_LT,
      lambda: +lambda_y_LT.toFixed(1),
      u, x,
      v: +v.toFixed(3),
      betaW: +betaW.toFixed(3),
      lambdaLT: +lambdaLT.toFixed(1),
      lambdaL0: +pbCalc.lambdaL0.toFixed(1),
      etaLT: +pbCalc.etaLT.toFixed(3),
      pE: +(pbCalc.pE).toFixed(1),
      pb: +pbCalc.pb.toFixed(1),
      Mb_kNm: +Mb_kNm.toFixed(1),
      mLT,
      ur: +urLTB.toFixed(3),
      pass: urLTB <= 1.0
    };
  }

  // 6. Axial Resistance — Tension (Clause 8.6) or Compression Buckling (Clause 8.7)
  const curves = getBucklingCurves(section, grade, forming);
  const LEx = kx * L_mm;
  const LEy = ky * L_mm;
  const lambdaX = LEx / rx_mm;
  const lambdaY = LEy / ry_mm;
  const isAngle = section.family === 'EA' || section.family === 'UA';
  const lambdaV = isAngle ? LEy / rv_mm : lambdaY;

  // Clause 8.7.6 / Table 8.7: reduce py by 20 N/mm2 for welded I/H and Box compression buckling
  const weldedReduction = curves.weldedPyReduction || 0;
  const pyComp = Math.max(100, pyEff - weldedReduction);

  const pcxCalc = calcCompressiveStrength(lambdaX, pyComp, curves.x);
  const pcyCalc = calcCompressiveStrength(isAngle ? lambdaV : lambdaY, pyComp, curves.y);

  const Pcx_kN = (A_mm2 * pcxCalc.pc) / 1000;
  const Pcy_kN = (A_mm2 * pcyCalc.pc) / 1000;
  const Pc_kN = Math.min(Pcx_kN, Pcy_kN);
  const Pt_kN = (A_mm2 * py) / 1000; // Gross tension capacity (Clause 8.6.1)

  const urAxial = axialType === 'compression'
    ? (Pc_kN > 0 ? Fc_kN / Pc_kN : 0)
    : (Pt_kN > 0 ? Ft_kN / Pt_kN : 0);

  const axialResult = {
    type: axialType,
    curves,
    weldedReduction,
    pyComp: +pyComp.toFixed(1),
    LEx_mm: LEx,
    LEy_mm: LEy,
    lambdaX: +lambdaX.toFixed(1),
    lambdaY: +(isAngle ? lambdaV : lambdaY).toFixed(1),
    isAngleMinorV: isAngle,
    pcx: +pcxCalc.pc.toFixed(1),
    pcy: +pcyCalc.pc.toFixed(1),
    Pcx_kN: +Pcx_kN.toFixed(1),
    Pcy_kN: +Pcy_kN.toFixed(1),
    Pc_kN: +Pc_kN.toFixed(1),
    Pt_kN: +Pt_kN.toFixed(1),
    maxSlenderness: +Math.max(lambdaX, isAngle ? lambdaV : lambdaY).toFixed(1),
    slendernessWarn: Math.max(lambdaX, isAngle ? lambdaV : lambdaY) > 180,
    ur: +urAxial.toFixed(3),
    pass: urAxial <= 1.0
  };

  // 7. Combined Axial & Biaxial Bending (Section 8.8 & 8.9)
  const AgPy_kN = (A_mm2 * pyEff) / 1000;
  const urCrossSection = (F_kN / AgPy_kN) + (Mcx_kNm > 0 ? Mx / Mcx_kNm : 0) + (Mcy_kNm > 0 ? My / Mcy_kNm : 0);

  let urBuckMajor = 0, urBuckMinor = 0, urBuckLTB = 0;
  if (axialType === 'compression') {
    urBuckMajor = (Pcx_kN > 0 ? Fc_kN / Pcx_kN : 0) + (Mcx_kNm > 0 ? (mx * Mx) / Mcx_kNm : 0) + (Mcy_kNm > 0 ? (my * My) / Mcy_kNm : 0);
    urBuckMinor = (Pcy_kN > 0 ? Fc_kN / Pcy_kN : 0) + (Mcx_kNm > 0 ? (mx * Mx) / Mcx_kNm : 0) + (Mcy_kNm > 0 ? (my * My) / Mcy_kNm : 0);
    urBuckLTB = (Pcy_kN > 0 ? Fc_kN / Pcy_kN : 0)
      + (ltbResult.Mb_kNm > 0 ? (mLT * Mx) / ltbResult.Mb_kNm : 0)
      + (Mcy_kNm > 0 ? (my * My) / Mcy_kNm : 0);
  } else {
    // Tension + Bending (Clause 8.8)
    urBuckMajor = (Pt_kN > 0 ? Ft_kN / Pt_kN : 0) + (Mcx_kNm > 0 ? Mx / Mcx_kNm : 0) + (Mcy_kNm > 0 ? My / Mcy_kNm : 0);
    urBuckMinor = urBuckMajor;
    urBuckLTB = ltbResult.exempt ? 0 : ltbResult.ur;
  }

  const urCombined = Math.max(urCrossSection, urBuckMajor, urBuckMinor, urBuckLTB);
  const combinedResult = {
    urCrossSection: +urCrossSection.toFixed(3),
    urBuckMajor: +urBuckMajor.toFixed(3),
    urBuckMinor: +urBuckMinor.toFixed(3),
    urBuckLTB: +urBuckLTB.toFixed(3),
    ur: +urCombined.toFixed(3),
    pass: urCombined <= 1.0
  };

  // 8. Serviceability Deflection Check (Section 5.2, Table 5.1)
  let delta_mm = 0;
  let slsFormula = '';
  if (slsLoad > 0 && Ix_mm4 > 0) {
    if (slsType === 'simple_udl') {
      // w in kN/m = N/mm
      delta_mm = (5 * slsLoad * Math.pow(L_mm, 4)) / (384 * E_STEEL * Ix_mm4);
      slsFormula = '5·w·L⁴ / (384·E·Ix)';
    } else if (slsType === 'simple_pt') {
      // P in kN -> P*1000 N
      delta_mm = (slsLoad * 1000 * Math.pow(L_mm, 3)) / (48 * E_STEEL * Ix_mm4);
      slsFormula = 'P·L³ / (48·E·Ix)';
    } else if (slsType === 'cant_udl') {
      delta_mm = (slsLoad * Math.pow(L_mm, 4)) / (8 * E_STEEL * Ix_mm4);
      slsFormula = 'w·L⁴ / (8·E·Ix)';
    } else if (slsType === 'fixed_udl') {
      delta_mm = (slsLoad * Math.pow(L_mm, 4)) / (384 * E_STEEL * Ix_mm4);
      slsFormula = 'w·L⁴ / (384·E·Ix)';
    }
  }
  const deltaLim_mm = L_mm / slsLimitDiv;
  const urSls = (slsLoad > 0 && deltaLim_mm > 0) ? delta_mm / deltaLim_mm : 0;
  const slsResult = {
    active: slsLoad > 0,
    delta_mm: +delta_mm.toFixed(2),
    deltaLim_mm: +deltaLim_mm.toFixed(2),
    spanRatio: delta_mm > 0.001 ? Math.round(L_mm / delta_mm) : Infinity,
    limitDiv: slsLimitDiv,
    formula: slsFormula,
    ur: +urSls.toFixed(3),
    pass: urSls <= 1.0
  };

  // Overall Governing Check
  const allChecks = [
    { key: 'Shear (Cl. 8.2.1)', ur: urShear },
    { key: 'Moment (Cl. 8.2.2)', ur: urMoment },
    { key: 'LTB (Cl. 8.3.5)', ur: ltbResult.ur },
    { key: axialType === 'compression' ? 'Compression (Cl. 8.7)' : 'Tension (Cl. 8.6)', ur: axialResult.ur },
    { key: 'Combined Interaction (Cl. 8.9)', ur: combinedResult.ur }
  ];
  if (slsResult.active) {
    allChecks.push({ key: 'Deflection SLS (Tbl. 5.1)', ur: slsResult.ur });
  }

  let governing = allChecks[0];
  for (const c of allChecks) {
    if (c.ur > governing.ur) governing = c;
  }

  const maxUR = +governing.ur.toFixed(3);
  const overallPass = maxUR <= 1.0;

  return {
    section,
    material: {
      grade,
      forming,
      isWelded,
      tMax: section.tMax,
      py,
      pyEff: +pyEff.toFixed(1),
      E: E_STEEL,
      eps: +eps.toFixed(3),
      tableRef: grade.startsWith('Q') ? 'Table 3.3 (GB)' : 'Table 3.2 (BS EN)'
    },
    classification,
    shear: {
      Avy_mm2: +Avy_mm2.toFixed(0),
      Avx_mm2: +Avx_mm2.toFixed(0),
      avNote,
      Pvy_kN: +Pvy_kN.toFixed(1),
      Pvx_kN: +Pvx_kN.toFixed(1),
      urVy: +urVy.toFixed(3),
      urVx: +urVx.toFixed(3),
      ur: +urShear.toFixed(3),
      highShearY,
      highShearX,
      dtWeb: +dtWeb.toFixed(1),
      shearBucklingCoeff,
      shearBucklingLimit: +shearBucklingLimit.toFixed(1),
      needsShearBuckling,
      pass: urShear <= 1.0
    },
    moment: {
      Mcx_kNm: +Mcx_kNm.toFixed(1),
      Mcy_kNm: +Mcy_kNm.toFixed(1),
      urMx: +urMx.toFixed(3),
      urMy: +urMy.toFixed(3),
      ur: +urMoment.toFixed(3),
      note: momentFormulaNote,
      pass: urMoment <= 1.0
    },
    ltb: ltbResult,
    axial: axialResult,
    combined: combinedResult,
    sls: slsResult,
    summary: {
      pass: overallPass,
      maxUR,
      governingCheck: governing.key,
      sectionClass: cls
    }
  };
}
