// HK CoP Steel 2011 SVG Buckling Curve Plots (Compression Table 8.8 & LTB Table 8.3a)

import { calcCompressiveStrength, calcBendingStrengthLTB } from './copSteel.js';

export function renderCompressionCurvesSVG(result) {
  const py = result.axial.pyComp ?? result.material.pyEff;
  const curves = [
    { id: 'a0', color: '#059669', label: 'a₀ (α=1.8)' },
    { id: 'a',  color: '#0284C7', label: 'a (α=2.0)' },
    { id: 'b',  color: '#2563EB', label: 'b (α=3.5)' },
    { id: 'c',  color: '#D97706', label: 'c (α=5.5)' },
    { id: 'd',  color: '#DC2626', label: 'd (α=8.0)' }
  ];

  const W = 540, H = 310;
  const padL = 54, padR = 24, padT = 26, padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxLam = 250;
  const maxY = Math.ceil((py * 1.08) / 50) * 50;

  const sx = lam => padL + (Math.min(lam, maxLam) / maxLam) * plotW;
  const sy = val => padT + plotH - (val / maxY) * plotH;

  // Gridlines
  let grid = '';
  for (let l = 0; l <= maxLam; l += 50) {
    const x = sx(l);
    grid += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH}" stroke="#E2E8F0" stroke-width="1"/>`;
    grid += `<text x="${x}" y="${padT + plotH + 16}" text-anchor="middle" font-size="10" fill="#64748B" font-family="ui-monospace, monospace">${l}</text>`;
  }
  const yStep = maxY <= 300 ? 50 : 100;
  for (let v = 0; v <= maxY; v += yStep) {
    const y = sy(v);
    grid += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>`;
    grid += `<text x="${padL - 8}" y="${y + 3}" text-anchor="end" font-size="10" fill="#64748B" font-family="ui-monospace, monospace">${v}</text>`;
  }

  // Highlighted active curves
  const activeX = result.axial.curves.x;
  const activeY = result.axial.curves.y;

  let paths = '';
  for (const c of curves) {
    const pts = [];
    for (let lam = 0; lam <= maxLam; lam += 4) {
      const { pc } = calcCompressiveStrength(lam, py, c.id);
      pts.push(`${sx(lam).toFixed(1)},${sy(pc).toFixed(1)}`);
    }
    const isActive = c.id === activeX || c.id === activeY;
    paths += `<polyline fill="none" stroke="${c.color}" stroke-width="${isActive ? 2.6 : 1.4}" stroke-opacity="${isActive ? 1 : 0.45}" points="${pts.join(' ')}"/>`;
  }

  // Slenderness 180 guide line
  const x180 = sx(180);
  const guide180 = `
    <line x1="${x180}" y1="${padT}" x2="${x180}" y2="${padT + plotH}" stroke="#94A3B8" stroke-width="1" stroke-dasharray="4,3"/>
    <text x="${x180 + 4}" y="${padT + 14}" font-size="9.5" fill="#64748B" font-family="ui-monospace, monospace">λ=180</text>
  `;

  // Operating points
  const lx = result.axial.lambdaX;
  const ly = result.axial.lambdaY;
  const pxX = sx(lx), pyX = sy(result.axial.pcx);
  const pxY = sx(ly), pyY = sy(result.axial.pcy);

  const pins = `
    <g>
      <line x1="${pxX}" y1="${padT + plotH}" x2="${pxX}" y2="${pyX}" stroke="#1D4ED8" stroke-dasharray="2,2" stroke-width="1"/>
      <circle cx="${pxX}" cy="${pyX}" r="5" fill="#1D4ED8" stroke="#FFF" stroke-width="1.8"/>
      <text x="${Math.min(pxX + 8, W - 95)}" y="${Math.max(pyX - 8, padT + 14)}" font-size="10" font-weight="700" fill="#1E3A8A" font-family="ui-monospace, monospace">x-x (${lx}, ${result.axial.pcx})</text>
    </g>
    <g>
      <line x1="${pxY}" y1="${padT + plotH}" x2="${pxY}" y2="${pyY}" stroke="#DC2626" stroke-dasharray="2,2" stroke-width="1"/>
      <circle cx="${pxY}" cy="${pyY}" r="5" fill="#DC2626" stroke="#FFF" stroke-width="1.8"/>
      <text x="${Math.min(pxY + 8, W - 95)}" y="${Math.min(pyY + 14, padT + plotH - 6)}" font-size="10" font-weight="700" fill="#991B1B" font-family="ui-monospace, monospace">${result.axial.isAngleMinorV ? 'v-v' : 'y-y'} (${ly}, ${result.axial.pcy})</text>
    </g>
  `;

  // Legend
  const legend = curves.map((c, i) => `
    <g transform="translate(${padL + 10 + i * 92}, ${padT - 12})">
      <line x1="0" y1="0" x2="14" y2="0" stroke="${c.color}" stroke-width="2.5"/>
      <text x="18" y="3.5" font-size="9.5" font-weight="600" fill="#334155" font-family="ui-monospace, monospace">${c.label}</text>
    </g>
  `).join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart-svg">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#F8FAFC" stroke="#CBD5E1"/>
      ${grid}
      ${guide180}
      ${paths}
      ${pins}
      ${legend}
      <text x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">Slenderness λ = L_E / r</text>
      <text x="14" y="${padT + plotH / 2}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155" transform="rotate(-90 14 ${padT + plotH / 2})">Compressive Strength pc (MPa)</text>
    </svg>
  `;
}

export function renderLTBCurveSVG(result) {
  const py = result.material.pyEff;
  const W = 540, H = 310;
  const padL = 54, padR = 24, padT = 26, padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxLam = 250;
  const maxY = Math.ceil((py * 1.08) / 50) * 50;

  const sx = lam => padL + (Math.min(lam, maxLam) / maxLam) * plotW;
  const sy = val => padT + plotH - (val / maxY) * plotH;

  let grid = '';
  for (let l = 0; l <= maxLam; l += 50) {
    const x = sx(l);
    grid += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH}" stroke="#E2E8F0" stroke-width="1"/>`;
    grid += `<text x="${x}" y="${padT + plotH + 16}" text-anchor="middle" font-size="10" fill="#64748B" font-family="ui-monospace, monospace">${l}</text>`;
  }
  const yStep = maxY <= 300 ? 50 : 100;
  for (let v = 0; v <= maxY; v += yStep) {
    const y = sy(v);
    grid += `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="#E2E8F0" stroke-width="1"/>`;
    grid += `<text x="${padL - 8}" y="${y + 3}" text-anchor="end" font-size="10" fill="#64748B" font-family="ui-monospace, monospace">${v}</text>`;
  }

  const isWelded = !!result.material.isWelded;
  const ptsRolled = [];
  const ptsWelded = [];
  const sample0 = calcBendingStrengthLTB(10, py, isWelded);
  for (let lam = 0; lam <= maxLam; lam += 4) {
    const r = calcBendingStrengthLTB(lam, py, false);
    const w = calcBendingStrengthLTB(lam, py, true);
    ptsRolled.push(`${sx(lam).toFixed(1)},${sy(r.pb).toFixed(1)}`);
    ptsWelded.push(`${sx(lam).toFixed(1)},${sy(w.pb).toFixed(1)}`);
  }

  const xL0 = sx(sample0.lambdaL0);
  const plateau = `
    <line x1="${xL0}" y1="${padT}" x2="${xL0}" y2="${padT + plotH}" stroke="#059669" stroke-width="1" stroke-dasharray="4,3"/>
    <text x="${xL0 + 4}" y="${padT + 14}" font-size="9.5" fill="#047857" font-family="ui-monospace, monospace">λ_L0=${sample0.lambdaL0.toFixed(1)}</text>
  `;

  let pin = '';
  const pinColor = isWelded ? '#EA580C' : '#7C3AED';
  if (!result.ltb.exempt) {
    const px = sx(result.ltb.lambdaLT);
    const pyPt = sy(result.ltb.pb);
    pin = `
      <line x1="${px}" y1="${padT + plotH}" x2="${px}" y2="${pyPt}" stroke="${pinColor}" stroke-dasharray="2,2" stroke-width="1"/>
      <circle cx="${px}" cy="${pyPt}" r="5.5" fill="${pinColor}" stroke="#FFF" stroke-width="1.8"/>
      <text x="${Math.min(px + 8, W - 125)}" y="${Math.max(pyPt - 8, padT + 20)}" font-size="10" font-weight="700" fill="${pinColor}" font-family="ui-monospace, monospace">λ_LT=${result.ltb.lambdaLT}, pb=${result.ltb.pb} MPa</text>
    `;
  } else {
    pin = `<text x="${padL + 16}" y="${padT + 38}" font-size="10.5" font-weight="600" fill="#059669">Current section is LTB exempt (pb = py = ${py} MPa)</text>`;
  }

  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart-svg">
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#F8FAFC" stroke="#CBD5E1"/>
      ${grid}
      ${plateau}
      <polyline fill="none" stroke="#7C3AED" stroke-width="${isWelded ? 1.5 : 2.6}" stroke-opacity="${isWelded ? 0.5 : 1}" points="${ptsRolled.join(' ')}"/>
      <polyline fill="none" stroke="#EA580C" stroke-width="${isWelded ? 2.6 : 1.5}" stroke-dasharray="${isWelded ? '' : '5,3'}" stroke-opacity="${isWelded ? 1 : 0.65}" points="${ptsWelded.join(' ')}"/>
      ${pin}
      <g transform="translate(${padL + 10}, ${padT - 12})">
        <line x1="0" y1="0" x2="14" y2="0" stroke="#7C3AED" stroke-width="2.5"/>
        <text x="18" y="3.5" font-size="9.5" font-weight="600" fill="#334155" font-family="ui-monospace, monospace">Tbl 8.3a Rolled</text>
      </g>
      <g transform="translate(${padL + 145}, ${padT - 12})">
        <line x1="0" y1="0" x2="14" y2="0" stroke="#EA580C" stroke-width="2.5"/>
        <text x="18" y="3.5" font-size="9.5" font-weight="600" fill="#334155" font-family="ui-monospace, monospace">Tbl 8.3b Welded (py=${py} MPa)</text>
      </g>
      <text x="${padL + plotW / 2}" y="${H - 6}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">Equivalent Slenderness λ_LT</text>
      <text x="14" y="${padT + plotH / 2}" text-anchor="middle" font-size="11" font-weight="600" fill="#334155" transform="rotate(-90 14 ${padT + plotH / 2})">Bending Strength pb (MPa)</text>
    </svg>
  `;
}
