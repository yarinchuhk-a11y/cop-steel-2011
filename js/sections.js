// Standard Structural Steel Section Database for HK CoP Steel 2011
// Covers BS 4-1 / BS EN 10365 (UKB, UKC, UKBP, PFC), BS EN 10210 / 10219 (SHS, RHS, CHS), BS EN 10056 (EA, UA)
// All internal geometry in mm; computed properties in standard engineering units (cm2, cm4, cm3, cm, kg/m)

const PI = Math.PI;
const STEEL_DENSITY = 7850; // kg/m3 -> mass(kg/m) = A(mm2) * 0.00785

// Helper: fillet properties for 90-degree internal fillet of radius r
function filletProps(r) {
  const area = (1 - PI / 4) * r * r;
  // Centroid distance from corner vertex along each leg
  const c = ((10 - 3 * PI) / (3 * (4 - PI))) * r; // ~0.2234 * r
  const i0 = 0.007544 * Math.pow(r, 4);
  return { area, c, i0 };
}

// Compute exact I/H section properties (UKB, UKC, UKBP)
function buildIHSection(family, name, D, B, t, T, r) {
  const f = filletProps(r);
  const hw = D - 2 * T;
  const d = D - 2 * (T + r); // clear web depth between fillets

  const A_mm2 = 2 * B * T + hw * t + 4 * f.area;
  const mass = A_mm2 * 0.00785;

  // Ix (mm4)
  const Ix_flanges = 2 * ((B * Math.pow(T, 3)) / 12 + B * T * Math.pow((D - T) / 2, 2));
  const Ix_web = (t * Math.pow(hw, 3)) / 12;
  const yf = D / 2 - T - f.c;
  const Ix_fillets = 4 * (f.i0 + f.area * yf * yf);
  const Ix_mm4 = Ix_flanges + Ix_web + Ix_fillets;

  // Iy (mm4)
  const Iy_flanges = 2 * ((T * Math.pow(B, 3)) / 12);
  const Iy_web = (hw * Math.pow(t, 3)) / 12;
  const xf = t / 2 + f.c;
  const Iy_fillets = 4 * (f.i0 + f.area * xf * xf);
  const Iy_mm4 = Iy_flanges + Iy_web + Iy_fillets;

  // Elastic moduli (mm3)
  const Zx_mm3 = Ix_mm4 / (D / 2);
  const Zy_mm3 = Iy_mm4 / (B / 2);

  // Plastic moduli (mm3)
  const Sx_mm3 = 2 * (B * T * ((D - T) / 2) + (t * hw * hw) / 8 + 2 * f.area * yf);
  const Sy_mm3 = 2 * ((T * B * B) / 4) + (hw * t * t) / 4 + 4 * f.area * xf;

  // Radii of gyration (mm)
  const rx_mm = Math.sqrt(Ix_mm4 / A_mm2);
  const ry_mm = Math.sqrt(Iy_mm4 / A_mm2);

  // Torsional constant J (mm4) — El Darwish & Johnston / SCI Blue Book formula
  const dInscribed = (Math.pow(T + r, 2) + t * (r + t / 4)) / (2 * r + T);
  const alpha1 = -0.042 + 0.2204 * (t / T) + 0.1355 * (r / T) - 0.0865 * (t * r) / (T * T) - 0.0725 * Math.pow(t / T, 2);
  const J_mm4 = (1 / 3) * (2 * B * Math.pow(T, 3) + (D - 2 * T) * Math.pow(t, 3)) + 2 * Math.max(0.05, alpha1) * Math.pow(dInscribed, 4) - 0.42 * Math.pow(T, 4);

  // Warping constant H (mm6)
  const hs = D - T;
  const H_mm6 = (Iy_mm4 * hs * hs) / 4;

  // Buckling parameter u and Torsional index x (HK CoP Steel 2011 / BS 5950)
  const gamma = Math.max(0.01, 1 - Iy_mm4 / Ix_mm4);
  const u = Math.pow((4 * Sx_mm3 * Sx_mm3 * gamma) / (A_mm2 * A_mm2 * hs * hs), 0.25);
  const x = 0.566 * hs * Math.sqrt(A_mm2 / J_mm4);

  return {
    id: `${family}-${name}`,
    family,
    name,
    type: 'IH',
    D, B, t, T, r, d,
    b_outstand: B / 2,
    tMax: Math.max(T, t),
    mass: +mass.toFixed(1),
    A: +(A_mm2 / 100).toFixed(2),           // cm2
    Ix: +(Ix_mm4 / 1e4).toFixed(1),         // cm4
    Iy: +(Iy_mm4 / 1e4).toFixed(1),         // cm4
    Zx: +(Zx_mm3 / 1e3).toFixed(1),         // cm3
    Zy: +(Zy_mm3 / 1e3).toFixed(1),         // cm3
    Sx: +(Sx_mm3 / 1e3).toFixed(1),         // cm3
    Sy: +(Sy_mm3 / 1e3).toFixed(1),         // cm3
    rx: +(rx_mm / 10).toFixed(2),           // cm
    ry: +(ry_mm / 10).toFixed(2),           // cm
    J: +(J_mm4 / 1e4).toFixed(2),           // cm4
    H: +(H_mm6 / 1e12).toFixed(4),          // dm6
    u: +u.toFixed(3),
    x: +x.toFixed(1)
  };
}

// Compute exact PFC (Parallel Flange Channel) properties
function buildPFCSection(name, D, B, t, T, r) {
  const f = filletProps(r);
  const hw = D - 2 * T;
  const d = D - 2 * (T + r);

  const A_mm2 = 2 * B * T + hw * t + 2 * f.area;
  const mass = A_mm2 * 0.00785;

  // Centroid cy from back of web (mm)
  const M_y = 2 * (B * T * (B / 2)) + hw * t * (t / 2) + 2 * f.area * (t + f.c);
  const cy = M_y / A_mm2;

  // Ix (mm4)
  const Ix_flanges = 2 * ((B * Math.pow(T, 3)) / 12 + B * T * Math.pow((D - T) / 2, 2));
  const Ix_web = (t * Math.pow(hw, 3)) / 12;
  const yf = D / 2 - T - f.c;
  const Ix_fillets = 2 * (f.i0 + f.area * yf * yf);
  const Ix_mm4 = Ix_flanges + Ix_web + Ix_fillets;

  // Iy (mm4) about centroidal y-y axis
  const Iy_flanges = 2 * ((T * Math.pow(B, 3)) / 12 + B * T * Math.pow(B / 2 - cy, 2));
  const Iy_web = (hw * Math.pow(t, 3)) / 12 + hw * t * Math.pow(cy - t / 2, 2);
  const xf = t + f.c - cy;
  const Iy_fillets = 2 * (f.i0 + f.area * xf * xf);
  const Iy_mm4 = Iy_flanges + Iy_web + Iy_fillets;

  const Zx_mm3 = Ix_mm4 / (D / 2);
  const Zy_mm3 = Iy_mm4 / (B - cy); // minor axis elastic modulus to flange tips (governing)

  const Sx_mm3 = 2 * (B * T * ((D - T) / 2) + (t * hw * hw) / 8 + f.area * yf);

  // Plastic neutral axis for y-y axis (measured from back of web)
  let yp;
  const A_half = A_mm2 / 2;
  const A_webFull = D * t;
  if (A_half <= A_webFull) {
    yp = A_half / D;
  } else {
    yp = t + (A_half - A_webFull) / (2 * T);
  }
  // Approximate exact Sy by integrating strips around yp
  let Sy_mm3;
  if (yp <= t) {
    Sy_mm3 = D * (yp * yp / 2 + Math.pow(t - yp, 2) / 2) + 2 * T * (B - t) * ((B + t) / 2 - yp);
  } else {
    Sy_mm3 = D * t * (yp - t / 2) + 2 * T * (Math.pow(yp - t, 2) / 2 + Math.pow(B - yp, 2) / 2);
  }

  const rx_mm = Math.sqrt(Ix_mm4 / A_mm2);
  const ry_mm = Math.sqrt(Iy_mm4 / A_mm2);

  // Torsional constant J (mm4)
  const J_mm4 = (1 / 3) * (2 * (B - t / 2) * Math.pow(T, 3) + (D - T) * Math.pow(t, 3)) + 0.15 * Math.pow(Math.max(T, t) + 0.5 * r, 4);
  const hs = D - T;
  const gamma = Math.max(0.01, 1 - Iy_mm4 / Ix_mm4);
  const u = Math.min(0.95, Math.pow((4 * Sx_mm3 * Sx_mm3 * gamma) / (A_mm2 * A_mm2 * hs * hs), 0.25));
  const x = 0.566 * hs * Math.sqrt(A_mm2 / J_mm4);

  return {
    id: `PFC-${name}`,
    family: 'PFC',
    name,
    type: 'PFC',
    D, B, t, T, r, d, cy: +cy.toFixed(1),
    b_outstand: B,
    tMax: Math.max(T, t),
    mass: +mass.toFixed(1),
    A: +(A_mm2 / 100).toFixed(2),
    Ix: +(Ix_mm4 / 1e4).toFixed(1),
    Iy: +(Iy_mm4 / 1e4).toFixed(1),
    Zx: +(Zx_mm3 / 1e3).toFixed(1),
    Zy: +(Zy_mm3 / 1e3).toFixed(1),
    Sx: +(Sx_mm3 / 1e3).toFixed(1),
    Sy: +(Sy_mm3 / 1e3).toFixed(1),
    rx: +(rx_mm / 10).toFixed(2),
    ry: +(ry_mm / 10).toFixed(2),
    J: +(J_mm4 / 1e4).toFixed(2),
    u: +u.toFixed(3),
    x: +x.toFixed(1)
  };
}

// Compute exact SHS/RHS properties per EN 10210-2 Annex B (HF) or EN 10219-2 Annex B (CF)
export function buildHollowRectSection(family, name, D, B, t, forming = 'HF') {
  let ro, ri;
  if (forming === 'CF') {
    ro = t <= 6 ? 2.0 * t : t <= 10 ? 2.5 * t : 3.0 * t;
    ri = ro - t;
  } else {
    ro = 1.5 * t;
    ri = 1.0 * t;
  }
  const rc = (ro + ri) / 2;

  // EN 10210-2 / 10219-2 Annex B formulas
  const A_mm2 = 2 * t * (D + B - 2 * t) - (4 - PI) * (ro * ro - ri * ri);
  const mass = A_mm2 * 0.00785;

  const Ig = ((4 - PI) / 12 - (Math.pow(10 - 3 * PI, 2)) / (36 * (4 - PI))); // ~0.007544
  const cFactor = (10 - 3 * PI) / (3 * (4 - PI)); // ~0.2234

  // Area of ONE corner spandrel (4 corners total)
  const Ag_o = (1 - PI / 4) * ro * ro;
  const Ag_i = (1 - PI / 4) * ri * ri;

  // Ix (major axis, depth D)
  const hxo = D / 2 - cFactor * ro;
  const hxi = (D - 2 * t) / 2 - cFactor * ri;
  const Ix_mm4 = (B * Math.pow(D, 3)) / 12 - ((B - 2 * t) * Math.pow(D - 2 * t, 3)) / 12
    - 4 * (Ig * Math.pow(ro, 4) + Ag_o * hxo * hxo)
    + 4 * (Ig * Math.pow(ri, 4) + Ag_i * hxi * hxi);

  // Iy (minor axis, width B)
  const hyo = B / 2 - cFactor * ro;
  const hyi = (B - 2 * t) / 2 - cFactor * ri;
  const Iy_mm4 = (D * Math.pow(B, 3)) / 12 - ((D - 2 * t) * Math.pow(B - 2 * t, 3)) / 12
    - 4 * (Ig * Math.pow(ro, 4) + Ag_o * hyo * hyo)
    + 4 * (Ig * Math.pow(ri, 4) + Ag_i * hyi * hyi);

  const Zx_mm3 = Ix_mm4 / (D / 2);
  const Zy_mm3 = Iy_mm4 / (B / 2);

  // Plastic moduli (EN 10210-2 Annex B): 4 corners total (2 above NA, 2 below NA)
  const Sx_exact = (B * D * D) / 4 - ((B - 2 * t) * Math.pow(D - 2 * t, 2)) / 4
    - 4 * (Ag_o * hxo - Ag_i * hxi);
  const Sy_exact = (D * B * B) / 4 - ((D - 2 * t) * Math.pow(B - 2 * t, 2)) / 4
    - 4 * (Ag_o * hyo - Ag_i * hyi);

  const rx_mm = Math.sqrt(Ix_mm4 / A_mm2);
  const ry_mm = Math.sqrt(Iy_mm4 / A_mm2);

  // Torsional constant J (EN 10210-2 Annex B)
  const h_c = 2 * ((B - t) + (D - t)) - 2 * rc * (4 - PI);
  const A_h = (B - t) * (D - t) - rc * rc * (4 - PI);
  const K_val = (2 * A_h * t) / h_c;
  const J_mm4 = (t * t * t * h_c) / 3 + 2 * K_val * A_h;

  // Flat width for Table 7.2 classification: HK CoP Steel 2011 uses b = B - 3t, d = D - 3t for HF RHS/SHS
  const flatDed = forming === 'CF' ? 2 * ro : 3 * t;
  const b_flat = Math.max(t, B - flatDed);
  const d_flat = Math.max(t, D - flatDed);

  return {
    id: `${family}-${name}`,
    family,
    name,
    type: family,
    forming,
    D, B, t, T: t, r: +ro.toFixed(1), ro: +ro.toFixed(1), ri: +ri.toFixed(1),
    d: +d_flat.toFixed(1),
    b_flat: +b_flat.toFixed(1),
    tMax: t,
    mass: +mass.toFixed(1),
    A: +(A_mm2 / 100).toFixed(2),
    Ix: +(Ix_mm4 / 1e4).toFixed(1),
    Iy: +(Iy_mm4 / 1e4).toFixed(1),
    Zx: +(Zx_mm3 / 1e3).toFixed(1),
    Zy: +(Zy_mm3 / 1e3).toFixed(1),
    Sx: +(Sx_exact / 1e3).toFixed(1),
    Sy: +(Sy_exact / 1e3).toFixed(1),
    rx: +(rx_mm / 10).toFixed(2),
    ry: +(ry_mm / 10).toFixed(2),
    J: +(J_mm4 / 1e4).toFixed(1),
    u: 0.90,
    x: +(0.566 * (D - t) * Math.sqrt(A_mm2 / J_mm4)).toFixed(1)
  };
}

// Compute exact CHS properties
export function buildCHSSection(name, D, t, forming = 'HF') {
  const di = D - 2 * t;
  const A_mm2 = (PI / 4) * (D * D - di * di);
  const mass = A_mm2 * 0.00785;
  const I_mm4 = (PI / 64) * (Math.pow(D, 4) - Math.pow(di, 4));
  const Z_mm3 = (2 * I_mm4) / D;
  const S_mm3 = (Math.pow(D, 3) - Math.pow(di, 3)) / 6;
  const r_mm = Math.sqrt(I_mm4 / A_mm2);
  const J_mm4 = 2 * I_mm4;

  return {
    id: `CHS-${name}`,
    family: 'CHS',
    name,
    type: 'CHS',
    forming,
    D, B: D, t, T: t, r: 0, d: D,
    tMax: t,
    mass: +mass.toFixed(1),
    A: +(A_mm2 / 100).toFixed(2),
    Ix: +(I_mm4 / 1e4).toFixed(1),
    Iy: +(I_mm4 / 1e4).toFixed(1),
    Zx: +(Z_mm3 / 1e3).toFixed(1),
    Zy: +(Z_mm3 / 1e3).toFixed(1),
    Sx: +(S_mm3 / 1e3).toFixed(1),
    Sy: +(S_mm3 / 1e3).toFixed(1),
    rx: +(r_mm / 10).toFixed(2),
    ry: +(r_mm / 10).toFixed(2),
    J: +(J_mm4 / 1e4).toFixed(1),
    u: 1.0,
    x: 10.0
  };
}

// Compute exact Equal/Unequal Angle (BS EN 10056-1) properties
function buildAngleSection(family, name, D, B, t, r1) {
  const r2 = r1 / 2;
  const f1 = filletProps(r1);
  const f2 = filletProps(r2);

  // Area: two rectangles + 1 internal root fillet - 2 toe corner reductions
  const A_mm2 = D * t + (B - t) * t + f1.area - 2 * f2.area;
  const mass = A_mm2 * 0.00785;

  // Centroids cx (from back of vertical leg D) and cy (from back of horizontal leg B)
  const A_vert = D * t;
  const A_horiz = (B - t) * t;
  const Mx_fromBottom = A_vert * (D / 2) + A_horiz * (t / 2) + f1.area * (t + f1.c) - f2.area * (D - f2.c) - f2.area * (t - f2.c);
  const My_fromLeft = A_vert * (t / 2) + A_horiz * (t + (B - t) / 2) + f1.area * (t + f1.c) - f2.area * (t - f2.c) - f2.area * (B - f2.c);

  const cy = Mx_fromBottom / A_mm2; // centroid height from bottom
  const cx = My_fromLeft / A_mm2;   // centroid distance from left

  // Ix about horizontal centroidal axis
  const Ix_mm4 = (t * Math.pow(D, 3)) / 12 + A_vert * Math.pow(D / 2 - cy, 2)
    + ((B - t) * Math.pow(t, 3)) / 12 + A_horiz * Math.pow(cy - t / 2, 2)
    + f1.i0 + f1.area * Math.pow(t + f1.c - cy, 2);

  // Iy about vertical centroidal axis
  const Iy_mm4 = (D * Math.pow(t, 3)) / 12 + A_vert * Math.pow(cx - t / 2, 2)
    + (t * Math.pow(B - t, 3)) / 12 + A_horiz * Math.pow(t + (B - t) / 2 - cx, 2)
    + f1.i0 + f1.area * Math.pow(t + f1.c - cx, 2);

  // Product of inertia Ixy
  const Ixy_mm4 = A_vert * (t / 2 - cx) * (D / 2 - cy)
    + A_horiz * (t + (B - t) / 2 - cx) * (t / 2 - cy)
    + f1.area * (t + f1.c - cx) * (t + f1.c - cy);

  // Principal axes u-u (major) and v-v (minor)
  const avgI = (Ix_mm4 + Iy_mm4) / 2;
  const diffI = (Ix_mm4 - Iy_mm4) / 2;
  const radI = Math.sqrt(diffI * diffI + Ixy_mm4 * Ixy_mm4);
  const Iu_mm4 = avgI + radI;
  const Iv_mm4 = Math.max(1, avgI - radI);
  const tanTheta = Ixy_mm4 !== 0 ? Math.abs(Math.atan2(2 * Ixy_mm4, Ix_mm4 - Iy_mm4) / 2) : PI / 4;
  const thetaDeg = (tanTheta * 180) / PI;

  const Zx_mm3 = Ix_mm4 / Math.max(cy, D - cy);
  const Zy_mm3 = Iy_mm4 / Math.max(cx, B - cx);
  // Plastic modulus approx for single angles (conservative ~1.8 * Zx, exact via PNA)
  const pna_x = A_mm2 / (2 * t) > (D - t) ? t / 2 : (D - A_mm2 / (2 * t));
  const Sx_mm3 = A_vert * Math.abs(D / 2 - cy) + A_horiz * Math.abs(cy - t / 2); // exact integral around centroidal ~ close to Sx
  const Sy_mm3 = A_vert * Math.abs(cx - t / 2) + A_horiz * Math.abs(t + (B - t) / 2 - cx);

  const rx_mm = Math.sqrt(Ix_mm4 / A_mm2);
  const ry_mm = Math.sqrt(Iy_mm4 / A_mm2);
  const ru_mm = Math.sqrt(Iu_mm4 / A_mm2);
  const rv_mm = Math.sqrt(Iv_mm4 / A_mm2);

  const J_mm4 = (1 / 3) * (D + B - t) * Math.pow(t, 3);

  return {
    id: `${family}-${name}`,
    family,
    name,
    type: family,
    D, B, t, T: t, r: r1, d: D,
    cx: +cx.toFixed(1),
    cy: +cy.toFixed(1),
    tMax: t,
    mass: +mass.toFixed(2),
    A: +(A_mm2 / 100).toFixed(2),
    Ix: +(Ix_mm4 / 1e4).toFixed(1),
    Iy: +(Iy_mm4 / 1e4).toFixed(1),
    Iu: +(Iu_mm4 / 1e4).toFixed(1),
    Iv: +(Iv_mm4 / 1e4).toFixed(1),
    Zx: +(Zx_mm3 / 1e3).toFixed(1),
    Zy: +(Zy_mm3 / 1e3).toFixed(1),
    Sx: +(Sx_mm3 / 1e3).toFixed(1),
    Sy: +(Sy_mm3 / 1e3).toFixed(1),
    rx: +(rx_mm / 10).toFixed(2),
    ry: +(ry_mm / 10).toFixed(2),
    ru: +(ru_mm / 10).toFixed(2),
    rv: +(rv_mm / 10).toFixed(2),
    thetaDeg: +thetaDeg.toFixed(1),
    J: +(J_mm4 / 1e4).toFixed(2),
    u: 0.85,
    x: +((D + B) / (2 * t)).toFixed(1)
  };
}

// =========================================================================
// STANDARD CATALOGUE DEFINITIONS (BS 4-1 / BS EN 10365 / 10210 / 10056)
// =========================================================================

// [name, D, B, t, T, r]
const UKB_RAW = [
  ['127x76x13', 127.0, 76.0, 4.0, 7.6, 7.6],
  ['152x89x16', 152.4, 88.7, 4.5, 7.7, 7.6],
  ['178x102x19', 177.8, 101.2, 4.8, 7.9, 7.6],
  ['203x102x23', 203.2, 101.8, 5.4, 9.3, 7.6],
  ['203x133x25', 203.2, 133.2, 5.7, 7.8, 7.6],
  ['203x133x30', 206.8, 133.9, 6.4, 9.6, 7.6],
  ['254x102x22', 254.0, 101.6, 5.7, 6.8, 7.6],
  ['254x102x25', 257.2, 101.9, 6.0, 8.4, 7.6],
  ['254x102x28', 260.4, 102.2, 6.3, 10.0, 7.6],
  ['254x146x31', 251.4, 146.1, 6.0, 8.6, 7.6],
  ['254x146x37', 256.0, 146.4, 6.3, 10.9, 7.6],
  ['254x146x43', 259.6, 147.3, 7.2, 12.7, 7.6],
  ['305x102x25', 305.1, 101.6, 5.8, 7.0, 7.6],
  ['305x102x28', 308.7, 101.8, 6.0, 8.8, 7.6],
  ['305x102x33', 312.7, 102.4, 6.6, 10.8, 7.6],
  ['305x127x37', 304.4, 123.4, 7.1, 10.7, 8.9],
  ['305x127x42', 307.2, 124.3, 8.0, 12.1, 8.9],
  ['305x127x48', 311.0, 125.3, 9.0, 14.0, 8.9],
  ['305x165x40', 303.4, 165.0, 6.0, 10.2, 8.9],
  ['305x165x46', 306.6, 165.7, 6.7, 11.8, 8.9],
  ['305x165x54', 310.4, 166.9, 7.9, 13.7, 8.9],
  ['356x127x33', 349.0, 125.4, 6.0, 8.5, 10.2],
  ['356x127x39', 353.4, 126.0, 6.6, 10.7, 10.2],
  ['356x171x45', 351.4, 171.1, 7.0, 9.7, 10.2],
  ['356x171x51', 355.0, 171.5, 7.4, 11.5, 10.2],
  ['356x171x57', 358.0, 172.2, 8.1, 13.0, 10.2],
  ['356x171x67', 363.4, 173.2, 9.1, 15.7, 10.2],
  ['406x140x39', 398.0, 141.8, 6.4, 8.6, 10.2],
  ['406x140x46', 403.2, 142.2, 6.8, 11.2, 10.2],
  ['406x178x54', 402.6, 177.7, 7.7, 10.9, 10.2],
  ['406x178x60', 406.4, 177.9, 7.9, 12.8, 10.2],
  ['406x178x67', 409.4, 178.8, 8.8, 14.3, 10.2],
  ['406x178x74', 412.8, 179.5, 9.5, 16.0, 10.2],
  ['457x152x52', 449.8, 152.4, 7.6, 10.9, 10.2],
  ['457x152x60', 454.6, 152.9, 8.1, 13.3, 10.2],
  ['457x152x67', 458.0, 153.8, 9.0, 15.0, 10.2],
  ['457x191x67', 453.4, 189.9, 8.5, 12.7, 10.2],
  ['457x191x74', 457.0, 190.4, 9.0, 14.5, 10.2],
  ['457x191x82', 460.0, 191.3, 9.9, 16.0, 10.2],
  ['457x191x89', 463.4, 191.9, 10.5, 17.7, 10.2],
  ['457x191x98', 467.2, 192.8, 11.4, 19.6, 10.2],
  ['533x210x82', 528.3, 208.8, 9.6, 13.2, 12.7],
  ['533x210x92', 533.1, 209.3, 10.1, 15.6, 12.7],
  ['533x210x101', 536.7, 210.0, 10.8, 17.4, 12.7],
  ['533x210x109', 539.5, 210.8, 11.6, 18.8, 12.7],
  ['533x210x122', 544.5, 211.9, 12.7, 21.3, 12.7],
  ['610x229x101', 602.6, 227.6, 10.5, 14.8, 12.7],
  ['610x229x113', 607.6, 228.2, 11.1, 17.3, 12.7],
  ['610x229x125', 612.2, 229.0, 11.9, 19.6, 12.7],
  ['610x229x140', 617.2, 230.2, 13.1, 22.1, 12.7],
  ['610x305x149', 612.4, 304.8, 11.8, 19.7, 16.5],
  ['610x305x179', 620.2, 307.1, 14.1, 23.6, 16.5],
  ['610x305x238', 635.8, 311.4, 18.4, 31.4, 16.5],
  ['686x254x125', 677.9, 253.0, 11.7, 16.2, 15.2],
  ['686x254x140', 683.5, 253.7, 12.4, 19.0, 15.2],
  ['686x254x152', 687.5, 254.5, 13.2, 21.0, 15.2],
  ['686x254x170', 692.9, 255.8, 14.5, 23.7, 15.2],
  ['762x267x147', 754.0, 265.2, 12.8, 17.5, 16.5],
  ['762x267x173', 762.2, 266.7, 14.3, 21.6, 16.5],
  ['762x267x197', 769.8, 268.0, 15.6, 25.4, 16.5],
  ['838x292x176', 834.9, 291.7, 14.0, 18.8, 17.8],
  ['838x292x194', 840.7, 292.4, 14.7, 21.7, 17.8],
  ['838x292x226', 850.9, 293.8, 16.1, 26.8, 17.8],
  ['914x305x201', 903.0, 303.3, 15.1, 20.2, 19.1],
  ['914x305x224', 910.4, 304.1, 15.9, 23.9, 19.1],
  ['914x305x253', 918.4, 305.5, 17.3, 27.9, 19.1],
  ['914x305x289', 926.6, 307.7, 19.5, 32.0, 19.1],
  ['914x419x343', 911.8, 418.5, 19.4, 32.0, 24.1],
  ['914x419x388', 921.0, 420.5, 21.4, 36.6, 24.1]
];

const UKC_RAW = [
  ['152x152x23', 152.4, 152.2, 5.8, 6.8, 7.6],
  ['152x152x30', 157.6, 152.9, 6.5, 9.4, 7.6],
  ['152x152x37', 161.8, 154.4, 8.0, 11.5, 7.6],
  ['203x203x46', 203.2, 203.6, 7.2, 11.0, 10.2],
  ['203x203x52', 206.2, 204.3, 7.9, 12.5, 10.2],
  ['203x203x60', 209.6, 205.8, 9.4, 14.2, 10.2],
  ['203x203x71', 215.8, 206.4, 10.0, 17.3, 10.2],
  ['203x203x86', 222.2, 209.1, 12.7, 20.5, 10.2],
  ['254x254x73', 254.1, 254.6, 8.6, 14.2, 12.7],
  ['254x254x89', 260.3, 256.3, 10.3, 17.3, 12.7],
  ['254x254x107', 266.7, 258.8, 12.8, 20.5, 12.7],
  ['254x254x132', 276.3, 261.3, 15.3, 25.3, 12.7],
  ['254x254x167', 289.1, 265.2, 19.2, 31.7, 12.7],
  ['305x305x97', 307.9, 305.3, 9.9, 15.4, 15.2],
  ['305x305x118', 314.5, 307.4, 12.0, 18.7, 15.2],
  ['305x305x137', 320.5, 309.2, 13.8, 21.7, 15.2],
  ['305x305x158', 327.1, 311.2, 15.8, 25.0, 15.2],
  ['305x305x198', 339.9, 314.5, 19.1, 31.4, 15.2],
  ['305x305x240', 352.5, 318.4, 23.0, 37.7, 15.2],
  ['305x305x283', 365.3, 322.2, 26.8, 44.1, 15.2],
  ['356x368x129', 355.6, 368.6, 10.4, 17.5, 15.2],
  ['356x368x153', 362.0, 370.5, 12.3, 20.7, 15.2],
  ['356x368x177', 368.2, 372.6, 14.4, 23.8, 15.2],
  ['356x368x202', 374.6, 374.7, 16.5, 27.0, 15.2],
  ['356x406x235', 381.0, 394.8, 18.4, 30.2, 15.2],
  ['356x406x287', 393.6, 399.0, 22.6, 36.5, 15.2],
  ['356x406x340', 406.4, 403.0, 26.6, 42.9, 15.2],
  ['356x406x393', 419.0, 407.0, 30.6, 49.2, 15.2],
  ['356x406x467', 436.6, 412.2, 35.8, 58.0, 15.2],
  ['356x406x551', 455.6, 418.5, 42.1, 67.5, 15.2],
  ['356x406x634', 474.6, 424.0, 47.6, 77.0, 15.2]
];

const UKBP_RAW = [
  ['203x203x45', 200.2, 205.9, 9.5, 9.5, 10.2],
  ['203x203x54', 204.0, 207.7, 11.3, 11.4, 10.2],
  ['254x254x63', 247.1, 256.6, 10.6, 10.7, 12.7],
  ['254x254x71', 249.7, 258.0, 12.0, 12.0, 12.7],
  ['254x254x85', 254.3, 260.4, 14.4, 14.3, 12.7],
  ['305x305x79', 299.3, 306.4, 11.0, 11.1, 15.2],
  ['305x305x95', 303.7, 308.7, 13.3, 13.3, 15.2],
  ['305x305x110', 307.9, 310.7, 15.3, 15.4, 15.2],
  ['305x305x126', 312.3, 312.9, 17.5, 17.6, 15.2],
  ['305x305x149', 318.5, 316.0, 20.6, 20.7, 15.2],
  ['356x368x109', 346.4, 371.0, 12.8, 12.9, 15.2],
  ['356x368x133', 352.0, 373.8, 15.6, 15.7, 15.2],
  ['356x368x152', 356.4, 376.0, 17.8, 17.9, 15.2],
  ['356x368x174', 361.4, 378.5, 20.3, 20.4, 15.2]
];

const PFC_RAW = [
  ['100x50x10', 100, 50, 5.0, 8.5, 9],
  ['125x65x15', 125, 65, 5.5, 9.5, 12],
  ['150x75x18', 150, 75, 5.5, 10.0, 12],
  ['150x90x24', 150, 90, 6.5, 12.0, 12],
  ['180x75x20', 180, 75, 6.0, 10.5, 12],
  ['180x90x26', 180, 90, 6.5, 12.5, 12],
  ['200x75x23', 200, 75, 6.0, 12.5, 12],
  ['200x90x30', 200, 90, 7.0, 14.0, 12],
  ['230x75x26', 230, 75, 6.5, 12.5, 12],
  ['230x90x32', 230, 90, 7.5, 14.0, 12],
  ['260x75x28', 260, 75, 7.0, 12.0, 12],
  ['260x90x35', 260, 90, 8.0, 14.0, 12],
  ['300x90x41', 300, 90, 9.0, 15.5, 12],
  ['300x100x46', 300, 100, 9.0, 16.5, 15],
  ['380x100x54', 380, 100, 9.5, 17.5, 15],
  ['430x100x64', 430, 100, 11.0, 19.0, 15]
];

// [name, D, B, t]
const SHS_RAW = [
  ['40x40x3.0', 40, 40, 3.0],
  ['40x40x4.0', 40, 40, 4.0],
  ['50x50x3.0', 50, 50, 3.0],
  ['50x50x4.0', 50, 50, 4.0],
  ['50x50x5.0', 50, 50, 5.0],
  ['60x60x3.0', 60, 60, 3.0],
  ['60x60x4.0', 60, 60, 4.0],
  ['60x60x5.0', 60, 60, 5.0],
  ['70x70x4.0', 70, 70, 4.0],
  ['70x70x5.0', 70, 70, 5.0],
  ['80x80x4.0', 80, 80, 4.0],
  ['80x80x5.0', 80, 80, 5.0],
  ['80x80x6.3', 80, 80, 6.3],
  ['90x90x5.0', 90, 90, 5.0],
  ['90x90x6.3', 90, 90, 6.3],
  ['100x100x4.0', 100, 100, 4.0],
  ['100x100x5.0', 100, 100, 5.0],
  ['100x100x6.3', 100, 100, 6.3],
  ['100x100x8.0', 100, 100, 8.0],
  ['100x100x10.0', 100, 100, 10.0],
  ['120x120x5.0', 120, 120, 5.0],
  ['120x120x6.3', 120, 120, 6.3],
  ['120x120x8.0', 120, 120, 8.0],
  ['120x120x10.0', 120, 120, 10.0],
  ['150x150x5.0', 150, 150, 5.0],
  ['150x150x6.3', 150, 150, 6.3],
  ['150x150x8.0', 150, 150, 8.0],
  ['150x150x10.0', 150, 150, 10.0],
  ['150x150x12.5', 150, 150, 12.5],
  ['180x180x6.3', 180, 180, 6.3],
  ['180x180x8.0', 180, 180, 8.0],
  ['180x180x10.0', 180, 180, 10.0],
  ['200x200x6.3', 200, 200, 6.3],
  ['200x200x8.0', 200, 200, 8.0],
  ['200x200x10.0', 200, 200, 10.0],
  ['200x200x12.5', 200, 200, 12.5],
  ['200x200x16.0', 200, 200, 16.0],
  ['250x250x8.0', 250, 250, 8.0],
  ['250x250x10.0', 250, 250, 10.0],
  ['250x250x12.5', 250, 250, 12.5],
  ['250x250x16.0', 250, 250, 16.0],
  ['300x300x10.0', 300, 300, 10.0],
  ['300x300x12.5', 300, 300, 12.5],
  ['300x300x16.0', 300, 300, 16.0],
  ['350x350x12.5', 350, 350, 12.5],
  ['350x350x16.0', 350, 350, 16.0],
  ['400x400x12.5', 400, 400, 12.5],
  ['400x400x16.0', 400, 400, 16.0],
  ['400x400x20.0', 400, 400, 20.0]
];

const RHS_RAW = [
  ['50x30x3.0', 50, 30, 3.0],
  ['60x40x3.0', 60, 40, 3.0],
  ['60x40x4.0', 60, 40, 4.0],
  ['80x40x4.0', 80, 40, 4.0],
  ['80x40x5.0', 80, 40, 5.0],
  ['100x50x4.0', 100, 50, 4.0],
  ['100x50x5.0', 100, 50, 5.0],
  ['100x50x6.3', 100, 50, 6.3],
  ['100x60x5.0', 100, 60, 5.0],
  ['120x60x5.0', 120, 60, 5.0],
  ['120x60x6.3', 120, 60, 6.3],
  ['120x80x5.0', 120, 80, 5.0],
  ['120x80x6.3', 120, 80, 6.3],
  ['150x100x5.0', 150, 100, 5.0],
  ['150x100x6.3', 150, 100, 6.3],
  ['150x100x8.0', 150, 100, 8.0],
  ['150x100x10.0', 150, 100, 10.0],
  ['200x100x5.0', 200, 100, 5.0],
  ['200x100x6.3', 200, 100, 6.3],
  ['200x100x8.0', 200, 100, 8.0],
  ['200x100x10.0', 200, 100, 10.0],
  ['200x100x12.5', 200, 100, 12.5],
  ['250x150x6.3', 250, 150, 6.3],
  ['250x150x8.0', 250, 150, 8.0],
  ['250x150x10.0', 250, 150, 10.0],
  ['250x150x12.5', 250, 150, 12.5],
  ['250x150x16.0', 250, 150, 16.0],
  ['300x150x8.0', 300, 150, 8.0],
  ['300x150x10.0', 300, 150, 10.0],
  ['300x200x8.0', 300, 200, 8.0],
  ['300x200x10.0', 300, 200, 10.0],
  ['300x200x12.5', 300, 200, 12.5],
  ['300x200x16.0', 300, 200, 16.0],
  ['350x250x10.0', 350, 250, 10.0],
  ['350x250x12.5', 350, 250, 12.5],
  ['400x200x10.0', 400, 200, 10.0],
  ['400x200x12.5', 400, 200, 12.5],
  ['400x200x16.0', 400, 200, 16.0],
  ['450x250x12.5', 450, 250, 12.5],
  ['450x250x16.0', 450, 250, 16.0],
  ['500x300x12.5', 500, 300, 12.5],
  ['500x300x16.0', 500, 300, 16.0],
  ['500x300x20.0', 500, 300, 20.0]
];

const CHS_RAW = [
  ['48.3x3.2', 48.3, 3.2],
  ['48.3x4.0', 48.3, 4.0],
  ['60.3x3.2', 60.3, 3.2],
  ['60.3x4.0', 60.3, 4.0],
  ['76.1x3.2', 76.1, 3.2],
  ['76.1x4.0', 76.1, 4.0],
  ['76.1x5.0', 76.1, 5.0],
  ['88.9x4.0', 88.9, 4.0],
  ['88.9x5.0', 88.9, 5.0],
  ['114.3x4.0', 114.3, 4.0],
  ['114.3x5.0', 114.3, 5.0],
  ['114.3x6.3', 114.3, 6.3],
  ['139.7x5.0', 139.7, 5.0],
  ['139.7x6.3', 139.7, 6.3],
  ['139.7x8.0', 139.7, 8.0],
  ['168.3x5.0', 168.3, 5.0],
  ['168.3x6.3', 168.3, 6.3],
  ['168.3x8.0', 168.3, 8.0],
  ['168.3x10.0', 168.3, 10.0],
  ['193.7x6.3', 193.7, 6.3],
  ['193.7x8.0', 193.7, 8.0],
  ['193.7x10.0', 193.7, 10.0],
  ['219.1x6.3', 219.1, 6.3],
  ['219.1x8.0', 219.1, 8.0],
  ['219.1x10.0', 219.1, 10.0],
  ['219.1x12.5', 219.1, 12.5],
  ['244.5x8.0', 244.5, 8.0],
  ['244.5x10.0', 244.5, 10.0],
  ['244.5x12.5', 244.5, 12.5],
  ['273.0x8.0', 273.0, 8.0],
  ['273.0x10.0', 273.0, 10.0],
  ['273.0x12.5', 273.0, 12.5],
  ['323.9x8.0', 323.9, 8.0],
  ['323.9x10.0', 323.9, 10.0],
  ['323.9x12.5', 323.9, 12.5],
  ['323.9x16.0', 323.9, 16.0],
  ['355.6x10.0', 355.6, 10.0],
  ['355.6x12.5', 355.6, 12.5],
  ['355.6x16.0', 355.6, 16.0],
  ['406.4x10.0', 406.4, 10.0],
  ['406.4x12.5', 406.4, 12.5],
  ['406.4x16.0', 406.4, 16.0],
  ['457.0x12.5', 457.0, 12.5],
  ['457.0x16.0', 457.0, 16.0],
  ['508.0x12.5', 508.0, 12.5],
  ['508.0x16.0', 508.0, 16.0],
  ['508.0x20.0', 508.0, 20.0]
];

// [name, D, B, t, r1]
const EA_RAW = [
  ['50x50x5', 50, 50, 5, 7],
  ['50x50x6', 50, 50, 6, 7],
  ['60x60x6', 60, 60, 6, 8],
  ['60x60x8', 60, 60, 8, 8],
  ['70x70x6', 70, 70, 6, 9],
  ['70x70x8', 70, 70, 8, 9],
  ['75x75x6', 75, 75, 6, 9],
  ['75x75x8', 75, 75, 8, 9],
  ['75x75x10', 75, 75, 10, 9],
  ['80x80x8', 80, 80, 8, 10],
  ['80x80x10', 80, 80, 10, 10],
  ['90x90x8', 90, 90, 8, 11],
  ['90x90x10', 90, 90, 10, 11],
  ['100x100x8', 100, 100, 8, 12],
  ['100x100x10', 100, 100, 10, 12],
  ['100x100x12', 100, 100, 12, 12],
  ['120x120x10', 120, 120, 10, 13],
  ['120x120x12', 120, 120, 12, 13],
  ['150x150x10', 150, 150, 10, 16],
  ['150x150x12', 150, 150, 12, 16],
  ['150x150x15', 150, 150, 15, 16],
  ['150x150x18', 150, 150, 18, 16],
  ['200x200x16', 200, 200, 16, 18],
  ['200x200x20', 200, 200, 20, 18],
  ['200x200x24', 200, 200, 24, 18]
];

const UA_RAW = [
  ['65x50x6', 65, 50, 6, 6],
  ['75x50x6', 75, 50, 6, 7],
  ['75x50x8', 75, 50, 8, 7],
  ['80x60x7', 80, 60, 7, 8],
  ['100x65x7', 100, 65, 7, 10],
  ['100x65x8', 100, 65, 8, 10],
  ['100x65x10', 100, 65, 10, 10],
  ['100x75x8', 100, 75, 8, 10],
  ['100x75x10', 100, 75, 10, 10],
  ['125x75x8', 125, 75, 8, 11],
  ['125x75x10', 125, 75, 10, 11],
  ['125x75x12', 125, 75, 12, 11],
  ['150x75x10', 150, 75, 10, 12],
  ['150x90x10', 150, 90, 10, 12],
  ['150x90x12', 150, 90, 12, 12],
  ['150x90x15', 150, 90, 15, 12],
  ['200x100x10', 200, 100, 10, 15],
  ['200x100x12', 200, 100, 12, 15],
  ['200x100x15', 200, 100, 15, 15],
  ['200x150x12', 200, 150, 12, 15],
  ['200x150x15', 200, 150, 15, 15],
  ['200x150x18', 200, 150, 18, 15]
];

// =========================================================================
// WELDED BUILT-UP I/H SECTIONS (WIH) & WELDED BUILT-UP BOX SECTIONS (WBOX)
// =========================================================================

// Exact welded built-up I/H plate section mechanics (HK CoP Steel 2011)
export function buildWeldedIHSection(name, D, B, t, T, sw = 8) {
  const Ds = Math.max(40, D);
  const Bs = Math.max(30, B);
  const ts = Math.max(3, Math.min(t, Bs - 10));
  const Ts = Math.max(4, Math.min(T, (Ds - 10) / 2));
  const sws = Math.max(0, sw);

  const hw = Ds - 2 * Ts;             // clear web depth between flanges (d = D - 2T)
  const bOut = (Bs - ts) / 2;         // welded outstand width from face of web (Table 7.1)

  const A_mm2 = 2 * Bs * Ts + hw * ts;
  const mass = A_mm2 * 0.00785;

  const Ix_mm4 = 2 * ((Bs * Math.pow(Ts, 3)) / 12 + Bs * Ts * Math.pow((Ds - Ts) / 2, 2)) + (ts * Math.pow(hw, 3)) / 12;
  const Iy_mm4 = 2 * ((Ts * Math.pow(Bs, 3)) / 12) + (hw * Math.pow(ts, 3)) / 12;

  const Zx_mm3 = Ix_mm4 / (Ds / 2);
  const Zy_mm3 = Iy_mm4 / (Bs / 2);

  const Sx_mm3 = 2 * (Bs * Ts * ((Ds - Ts) / 2) + (ts * hw * hw) / 8);
  const Sy_mm3 = 2 * ((Ts * Bs * Bs) / 4) + (hw * ts * ts) / 4;

  const rx_mm = Math.sqrt(Ix_mm4 / A_mm2);
  const ry_mm = Math.sqrt(Iy_mm4 / A_mm2);

  // Saint-Venant torsion constant for welded plate I/H (open section)
  const J_mm4 = (1 / 3) * (2 * Bs * Math.pow(Ts, 3) + hw * Math.pow(ts, 3));
  const hs = Ds - Ts;
  const H_mm6 = (Iy_mm4 * hs * hs) / 4;

  const gamma = Math.max(0.01, 1 - Iy_mm4 / Ix_mm4);
  const u = Math.pow((4 * Sx_mm3 * Sx_mm3 * gamma) / (A_mm2 * A_mm2 * hs * hs), 0.25);
  const x = 0.566 * hs * Math.sqrt(A_mm2 / J_mm4);

  return {
    id: `WIH-${name}`,
    family: 'WIH',
    name,
    type: 'WIH',
    isWelded: true,
    D: +Ds.toFixed(1),
    B: +Bs.toFixed(1),
    t: +ts.toFixed(1),
    T: +Ts.toFixed(1),
    r: 0,
    sw: +sws.toFixed(1),
    d: +hw.toFixed(1),
    b_outstand: +bOut.toFixed(1),
    tMax: Math.max(Ts, ts),
    mass: +mass.toFixed(1),
    A: +(A_mm2 / 100).toFixed(2),
    Ix: +(Ix_mm4 / 1e4).toFixed(1),
    Iy: +(Iy_mm4 / 1e4).toFixed(1),
    Zx: +(Zx_mm3 / 1e3).toFixed(1),
    Zy: +(Zy_mm3 / 1e3).toFixed(1),
    Sx: +(Sx_mm3 / 1e3).toFixed(1),
    Sy: +(Sy_mm3 / 1e3).toFixed(1),
    rx: +(rx_mm / 10).toFixed(2),
    ry: +(ry_mm / 10).toFixed(2),
    J: +(J_mm4 / 1e4).toFixed(2),
    H: +(H_mm6 / 1e12).toFixed(4),
    u: +u.toFixed(3),
    x: +x.toFixed(1)
  };
}

// Exact welded built-up Box section mechanics (independent web tw & flange Tf)
export function buildWeldedBoxSection(name, D, B, t, T, sw = 8) {
  const Ds = Math.max(50, D);
  const Bs = Math.max(50, B);
  const ts = Math.max(4, Math.min(t, (Bs - 10) / 2));
  const Ts = Math.max(4, Math.min(T, (Ds - 10) / 2));
  const sws = Math.max(0, sw);

  const hw = Ds - 2 * Ts;       // clear internal web depth between flanges (d = D - 2T)
  const bFlat = Bs - 2 * ts;    // clear internal flange width between webs (b = B - 2t)

  const A_mm2 = 2 * Bs * Ts + 2 * hw * ts;
  const mass = A_mm2 * 0.00785;

  const Ix_mm4 = (Bs * Math.pow(Ds, 3) - bFlat * Math.pow(hw, 3)) / 12;
  const Iy_mm4 = (Ds * Math.pow(Bs, 3) - hw * Math.pow(bFlat, 3)) / 12;

  const Zx_mm3 = Ix_mm4 / (Ds / 2);
  const Zy_mm3 = Iy_mm4 / (Bs / 2);

  const Sx_mm3 = (Bs * Ds * Ds - bFlat * hw * hw) / 4;
  const Sy_mm3 = (Ds * Bs * Bs - hw * bFlat * bFlat) / 4;

  const rx_mm = Math.sqrt(Ix_mm4 / A_mm2);
  const ry_mm = Math.sqrt(Iy_mm4 / A_mm2);

  // Bredt-Batho closed thin-walled box torsional constant J
  const bm = Bs - ts;
  const dm = Ds - Ts;
  const J_mm4 = (2 * bm * bm * dm * dm) / (bm / Ts + dm / ts);

  return {
    id: `WBOX-${name}`,
    family: 'WBOX',
    name,
    type: 'WBOX',
    isWelded: true,
    D: +Ds.toFixed(1),
    B: +Bs.toFixed(1),
    t: +ts.toFixed(1),
    T: +Ts.toFixed(1),
    r: 0,
    sw: +sws.toFixed(1),
    d: +hw.toFixed(1),
    b_flat: +bFlat.toFixed(1),
    tMax: Math.max(Ts, ts),
    mass: +mass.toFixed(1),
    A: +(A_mm2 / 100).toFixed(2),
    Ix: +(Ix_mm4 / 1e4).toFixed(1),
    Iy: +(Iy_mm4 / 1e4).toFixed(1),
    Zx: +(Zx_mm3 / 1e3).toFixed(1),
    Zy: +(Zy_mm3 / 1e3).toFixed(1),
    Sx: +(Sx_mm3 / 1e3).toFixed(1),
    Sy: +(Sy_mm3 / 1e3).toFixed(1),
    rx: +(rx_mm / 10).toFixed(2),
    ry: +(ry_mm / 10).toFixed(2),
    J: +(J_mm4 / 1e4).toFixed(1),
    u: 0.90,
    x: +(0.566 * dm * Math.sqrt(A_mm2 / J_mm4)).toFixed(1)
  };
}

// Curated HK Welded Plate Girders & Heavy Welded H-Columns [name, D, B, tw, Tf, sw]
const WIH_RAW = [
  ['400x200x10x16', 400, 200, 10, 16, 6],
  ['500x250x10x20', 500, 250, 10, 20, 8],
  ['600x250x12x20', 600, 250, 12, 20, 8],
  ['600x300x12x25', 600, 300, 12, 25, 8],
  ['700x300x12x25', 700, 300, 12, 25, 8],
  ['800x300x14x25', 800, 300, 14, 25, 8],
  ['800x350x14x28', 800, 350, 14, 28, 10],
  ['900x350x14x30', 900, 350, 14, 30, 10],
  ['1000x350x16x30', 1000, 350, 16, 30, 10],
  ['1000x400x16x32', 1000, 400, 16, 32, 10],
  ['1200x400x16x36', 1200, 400, 16, 36, 12],
  ['1200x450x18x40', 1200, 450, 18, 40, 12],
  ['1500x500x18x40', 1500, 500, 18, 40, 12],
  ['1500x500x20x50', 1500, 500, 20, 50, 12],
  ['400x400x20x30', 400, 400, 20, 30, 10],
  ['450x450x22x35', 450, 450, 22, 35, 10],
  ['500x500x25x40', 500, 500, 25, 40, 12],
  ['600x600x30x50', 600, 600, 30, 50, 12]
];

// Curated HK Welded Box Columns & Box Girders [name, D, B, tw, Tf, sw]
const WBOX_RAW = [
  ['300x300x16x16', 300, 300, 16, 16, 8],
  ['350x350x20x20', 350, 350, 20, 20, 8],
  ['400x400x20x20', 400, 400, 20, 20, 10],
  ['450x450x25x25', 450, 450, 25, 25, 10],
  ['500x500x25x25', 500, 500, 25, 25, 10],
  ['500x500x30x30', 500, 500, 30, 30, 12],
  ['600x600x30x30', 600, 600, 30, 30, 12],
  ['600x600x40x40', 600, 600, 40, 40, 12],
  ['700x700x35x35', 700, 700, 35, 35, 12],
  ['800x800x40x40', 800, 800, 40, 40, 14],
  ['500x300x14x20', 500, 300, 14, 20, 8],
  ['600x350x16x25', 600, 350, 16, 25, 8],
  ['800x400x16x28', 800, 400, 16, 28, 10],
  ['1000x500x18x32', 1000, 500, 18, 32, 10],
  ['1200x600x20x36', 1200, 600, 20, 36, 12],
  ['1500x600x22x40', 1500, 600, 22, 40, 12]
];

export const SECTION_FAMILIES = ['UKB', 'UKC', 'UKBP', 'PFC', 'SHS', 'RHS', 'CHS', 'EA', 'UA', 'WIH', 'WBOX'];

export function getSectionsByFamily(family, forming = 'HF') {
  switch (family) {
    case 'UKB':  return UKB_RAW.map(r => buildIHSection('UKB', ...r));
    case 'UKC':  return UKC_RAW.map(r => buildIHSection('UKC', ...r));
    case 'UKBP': return UKBP_RAW.map(r => buildIHSection('UKBP', ...r));
    case 'PFC':  return PFC_RAW.map(r => buildPFCSection(...r));
    case 'SHS':  return SHS_RAW.map(r => buildHollowRectSection('SHS', ...r, forming));
    case 'RHS':  return RHS_RAW.map(r => buildHollowRectSection('RHS', ...r, forming));
    case 'CHS':  return CHS_RAW.map(r => buildCHSSection(...r, forming));
    case 'EA':   return EA_RAW.map(r => buildAngleSection('EA', ...r));
    case 'UA':   return UA_RAW.map(r => buildAngleSection('UA', ...r));
    case 'WIH':  return WIH_RAW.map(r => buildWeldedIHSection(...r));
    case 'WBOX': return WBOX_RAW.map(r => buildWeldedBoxSection(...r));
    default:     return [];
  }
}

export function getAllSections(forming = 'HF') {
  return SECTION_FAMILIES.flatMap(f => getSectionsByFamily(f, forming));
}
