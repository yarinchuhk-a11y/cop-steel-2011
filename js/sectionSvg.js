// Parametric CAD-Style SVG Cross-Section Renderer for All Standard Steel Sections

export function renderSectionSVG(section, result) {
  const W = 320;
  const H = 260;
  const padX = 64;
  const padY = 44;
  const availW = W - padX * 2;
  const availH = H - padY * 2;

  const D = section.D;
  const B = section.B;
  const scale = Math.min(availW / Math.max(B, 1), availH / Math.max(D, 1));
  const cxSvg = W / 2;
  const cySvg = H / 2;

  const wPx = B * scale;
  const hPx = D * scale;
  const left = cxSvg - wPx / 2;
  const top = cySvg - hPx / 2;
  const right = cxSvg + wPx / 2;
  const bottom = cySvg + hPx / 2;

  const pass = result?.summary?.pass ?? true;
  const strokeMain = '#0F172A';
  const fillSteel = pass ? 'url(#steelFillPass)' : 'url(#steelFillFail)';
  const accent = pass ? '#1D4ED8' : '#DC2626';

  let shapeSvg = '';
  let axisSvg = '';
  let dimsSvg = '';

  const dimLine = (x1, y1, x2, y2, label, lx, ly, anchor = 'middle') => `
    <g class="cad-dim">
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#475569" stroke-width="1" marker-start="url(#arrowStart)" marker-end="url(#arrowEnd)"/>
      <text x="${lx}" y="${ly}" text-anchor="${anchor}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="10.5" font-weight="600" fill="#1E293B">${label}</text>
    </g>
  `;

  if (section.family === 'UKB' || section.family === 'UKC' || section.family === 'UKBP') {
    const tPx = Math.max(2.5, section.t * scale);
    const TPx = Math.max(3, section.T * scale);
    const rPx = Math.min(section.r * scale, (wPx - tPx) / 2 - 1, (hPx - 2 * TPx) / 2 - 1);

    const xL = left;
    const xR = right;
    const yT = top;
    const yB = bottom;
    const xWL = cxSvg - tPx / 2;
    const xWR = cxSvg + tPx / 2;
    const yFT = yT + TPx;
    const yFB = yB - TPx;

    // Closed SVG path with accurate quadratic fillets
    const dPath = [
      `M ${xL} ${yT}`,
      `L ${xR} ${yT}`,
      `L ${xR} ${yFT}`,
      `L ${xWR + rPx} ${yFT}`,
      `Q ${xWR} ${yFT} ${xWR} ${yFT + rPx}`,
      `L ${xWR} ${yFB - rPx}`,
      `Q ${xWR} ${yFB} ${xWR + rPx} ${yFB}`,
      `L ${xR} ${yFB}`,
      `L ${xR} ${yB}`,
      `L ${xL} ${yB}`,
      `L ${xL} ${yFB}`,
      `L ${xWL - rPx} ${yFB}`,
      `Q ${xWL} ${yFB} ${xWL} ${yFB - rPx}`,
      `L ${xWL} ${yFT + rPx}`,
      `Q ${xWL} ${yFT} ${xWL - rPx} ${yFT}`,
      `L ${xL} ${yFT}`,
      'Z'
    ].join(' ');

    shapeSvg = `<path d="${dPath}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5" stroke-linejoin="round"/>`;

    // Axes x-x and y-y
    axisSvg = `
      <line x1="${left - 24}" y1="${cySvg}" x2="${right + 24}" y2="${cySvg}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${right + 28}" y="${cySvg + 3}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">x</text>
      <line x1="${cxSvg}" y1="${top - 18}" x2="${cxSvg}" y2="${bottom + 18}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${cxSvg + 4}" y="${top - 12}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">y</text>
    `;

    dimsSvg = `
      ${dimLine(left - 22, top, left - 22, bottom, `D=${section.D}`, left - 26, cySvg + 3, 'end')}
      ${dimLine(left, bottom + 22, right, bottom + 22, `B=${section.B}`, cxSvg, bottom + 36, 'middle')}
      <text x="${right + 12}" y="${yT + TPx / 2 + 3}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">T=${section.T}</text>
      <text x="${xWR + 12}" y="${cySvg - 10}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">t=${section.t}</text>
      <text x="${right + 12}" y="${bottom - 4}" font-size="9.5" font-family="ui-monospace, monospace" fill="#64748B">r=${section.r}</text>
    `;
  } else if (section.family === 'PFC') {
    const tPx = Math.max(2.5, section.t * scale);
    const TPx = Math.max(3, section.T * scale);
    const rPx = Math.min(section.r * scale, (wPx - tPx) - 1, (hPx - 2 * TPx) / 2 - 1);

    const xWL = left;
    const xWR = left + tPx;
    const yFT = top + TPx;
    const yFB = bottom - TPx;

    const dPath = [
      `M ${xWL} ${top}`,
      `L ${right} ${top}`,
      `L ${right} ${yFT}`,
      `L ${xWR + rPx} ${yFT}`,
      `Q ${xWR} ${yFT} ${xWR} ${yFT + rPx}`,
      `L ${xWR} ${yFB - rPx}`,
      `Q ${xWR} ${yFB} ${xWR + rPx} ${yFB}`,
      `L ${right} ${yFB}`,
      `L ${right} ${bottom}`,
      `L ${xWL} ${bottom}`,
      'Z'
    ].join(' ');

    const cyAxisX = left + (section.cy || B * 0.3) * scale;
    shapeSvg = `<path d="${dPath}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>`;
    axisSvg = `
      <line x1="${left - 24}" y1="${cySvg}" x2="${right + 24}" y2="${cySvg}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${right + 28}" y="${cySvg + 3}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">x</text>
      <line x1="${cyAxisX}" y1="${top - 18}" x2="${cyAxisX}" y2="${bottom + 18}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${cyAxisX + 4}" y="${top - 12}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">y</text>
      <circle cx="${cyAxisX}" cy="${cySvg}" r="2.5" fill="${accent}"/>
    `;
    dimsSvg = `
      ${dimLine(left - 22, top, left - 22, bottom, `D=${section.D}`, left - 26, cySvg + 3, 'end')}
      ${dimLine(left, bottom + 22, right, bottom + 22, `B=${section.B}`, cxSvg, bottom + 36, 'middle')}
      <text x="${right + 10}" y="${top + 10}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">T=${section.T}</text>
      <text x="${right + 10}" y="${cySvg - 12}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">t=${section.t}</text>
      <text x="${right + 10}" y="${bottom - 4}" font-size="9.5" font-family="ui-monospace, monospace" fill="#64748B">cy=${section.cy}</text>
    `;
  } else if (section.family === 'SHS' || section.family === 'RHS') {
    const tPx = Math.max(3, section.t * scale);
    const roPx = Math.min((section.ro || 1.5 * section.t) * scale, wPx / 3, hPx / 3);
    const riPx = Math.max(1, roPx - tPx);

    shapeSvg = `
      <rect x="${left}" y="${top}" width="${wPx}" height="${hPx}" rx="${roPx}" ry="${roPx}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <rect x="${left + tPx}" y="${top + tPx}" width="${Math.max(2, wPx - 2 * tPx)}" height="${Math.max(2, hPx - 2 * tPx)}" rx="${riPx}" ry="${riPx}" fill="#FFFFFF" stroke="${strokeMain}" stroke-width="1.2"/>
    `;
    axisSvg = `
      <line x1="${left - 24}" y1="${cySvg}" x2="${right + 24}" y2="${cySvg}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${right + 28}" y="${cySvg + 3}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">x</text>
      <line x1="${cxSvg}" y1="${top - 18}" x2="${cxSvg}" y2="${bottom + 18}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${cxSvg + 4}" y="${top - 12}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">y</text>
    `;
    dimsSvg = `
      ${dimLine(left - 22, top, left - 22, bottom, `D=${section.D}`, left - 26, cySvg + 3, 'end')}
      ${dimLine(left, bottom + 22, right, bottom + 22, `B=${section.B}`, cxSvg, bottom + 36, 'middle')}
      <text x="${right + 12}" y="${top + 16}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">t=${section.t}</text>
      <text x="${right + 12}" y="${top + 30}" font-size="9" font-family="ui-monospace, monospace" fill="#64748B">${section.forming || 'HF'}</text>
    `;
  } else if (section.family === 'WIH') {
    // Welded Built-up I/H Section (3 distinct steel plates + 4 fillet weld triangles)
    const tPx = Math.max(3, section.t * scale);
    const TPx = Math.max(3.5, section.T * scale);
    const xWL = cxSvg - tPx / 2;
    const xWR = cxSvg + tPx / 2;
    const yFT = top + TPx;
    const yFB = bottom - TPx;
    const swPx = section.sw > 0 ? Math.max(3.5, Math.min(section.sw * scale * 1.4, (wPx - tPx) * 0.22, (hPx - 2 * TPx) * 0.16)) : 0;

    const welds = swPx > 0 ? `
      <polygon points="${xWL},${yFT} ${xWL - swPx},${yFT} ${xWL},${yFT + swPx}" fill="#1E293B"/>
      <polygon points="${xWR},${yFT} ${xWR + swPx},${yFT} ${xWR},${yFT + swPx}" fill="#1E293B"/>
      <polygon points="${xWL},${yFB} ${xWL - swPx},${yFB} ${xWL},${yFB - swPx}" fill="#1E293B"/>
      <polygon points="${xWR},${yFB} ${xWR + swPx},${yFB} ${xWR},${yFB - swPx}" fill="#1E293B"/>
    ` : '';

    shapeSvg = `
      <rect x="${left}" y="${top}" width="${wPx}" height="${TPx}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <rect x="${left}" y="${yFB}" width="${wPx}" height="${TPx}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <rect x="${xWL}" y="${yFT}" width="${tPx}" height="${Math.max(2, yFB - yFT)}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      ${welds}
    `;
    axisSvg = `
      <line x1="${left - 24}" y1="${cySvg}" x2="${right + 24}" y2="${cySvg}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${right + 28}" y="${cySvg + 3}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">x</text>
      <line x1="${cxSvg}" y1="${top - 18}" x2="${cxSvg}" y2="${bottom + 18}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${cxSvg + 4}" y="${top - 12}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">y</text>
    `;
    dimsSvg = `
      ${dimLine(left - 22, top, left - 22, bottom, `D=${section.D}`, left - 26, cySvg + 3, 'end')}
      ${dimLine(left, bottom + 22, right, bottom + 22, `B=${section.B}`, cxSvg, bottom + 36, 'middle')}
      <text x="${right + 10}" y="${top + TPx / 2 + 3}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">Tf=${section.T}</text>
      <text x="${xWR + 10}" y="${cySvg - 10}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">tw=${section.t}</text>
      <text x="${right + 10}" y="${bottom - 4}" font-size="9" font-family="ui-monospace, monospace" fill="#1E293B">sw=${section.sw || 0}</text>
    `;
  } else if (section.family === 'WBOX') {
    // Welded Built-up Box Section (2 flange plates + 2 web plates + corner welds)
    const tPx = Math.max(3, section.t * scale);
    const TPx = Math.max(3, section.T * scale);
    const yFT = top + TPx;
    const yFB = bottom - TPx;
    const xIL = left + tPx;
    const xIR = right - tPx;
    const swPx = section.sw > 0 ? Math.max(3, Math.min(section.sw * scale * 1.3, (xIR - xIL) * 0.16, (yFB - yFT) * 0.16)) : 0;

    const welds = swPx > 0 ? `
      <polygon points="${xIL},${yFT} ${xIL + swPx},${yFT} ${xIL},${yFT + swPx}" fill="#1E293B"/>
      <polygon points="${xIR},${yFT} ${xIR - swPx},${yFT} ${xIR},${yFT + swPx}" fill="#1E293B"/>
      <polygon points="${xIL},${yFB} ${xIL + swPx},${yFB} ${xIL},${yFB - swPx}" fill="#1E293B"/>
      <polygon points="${xIR},${yFB} ${xIR - swPx},${yFB} ${xIR},${yFB - swPx}" fill="#1E293B"/>
    ` : '';

    shapeSvg = `
      <rect x="${left}" y="${top}" width="${wPx}" height="${TPx}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <rect x="${left}" y="${yFB}" width="${wPx}" height="${TPx}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <rect x="${left}" y="${yFT}" width="${tPx}" height="${Math.max(2, yFB - yFT)}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <rect x="${xIR}" y="${yFT}" width="${tPx}" height="${Math.max(2, yFB - yFT)}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <rect x="${xIL}" y="${yFT}" width="${Math.max(2, xIR - xIL)}" height="${Math.max(2, yFB - yFT)}" fill="#FFFFFF"/>
      ${welds}
    `;
    axisSvg = `
      <line x1="${left - 24}" y1="${cySvg}" x2="${right + 24}" y2="${cySvg}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${right + 28}" y="${cySvg + 3}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">x</text>
      <line x1="${cxSvg}" y1="${top - 18}" x2="${cxSvg}" y2="${bottom + 18}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${cxSvg + 4}" y="${top - 12}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">y</text>
    `;
    dimsSvg = `
      ${dimLine(left - 22, top, left - 22, bottom, `D=${section.D}`, left - 26, cySvg + 3, 'end')}
      ${dimLine(left, bottom + 22, right, bottom + 22, `B=${section.B}`, cxSvg, bottom + 36, 'middle')}
      <text x="${right + 10}" y="${top + TPx / 2 + 3}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">Tf=${section.T}</text>
      <text x="${right + 10}" y="${cySvg - 10}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">tw=${section.t}</text>
      <text x="${right + 10}" y="${bottom - 4}" font-size="9" font-family="ui-monospace, monospace" fill="#1E293B">WELD</text>
    `;
  } else if (section.family === 'CHS') {
    const rOut = (D * scale) / 2;
    const tPx = Math.max(3, section.t * scale);
    const rIn = Math.max(2, rOut - tPx);

    shapeSvg = `
      <circle cx="${cxSvg}" cy="${cySvg}" r="${rOut}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>
      <circle cx="${cxSvg}" cy="${cySvg}" r="${rIn}" fill="#FFFFFF" stroke="${strokeMain}" stroke-width="1.2"/>
    `;
    axisSvg = `
      <line x1="${cxSvg - rOut - 22}" y1="${cySvg}" x2="${cxSvg + rOut + 22}" y2="${cySvg}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${cxSvg + rOut + 26}" y="${cySvg + 3}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">x</text>
      <line x1="${cxSvg}" y1="${cySvg - rOut - 18}" x2="${cxSvg}" y2="${cySvg + rOut + 18}" stroke="${accent}" stroke-width="1" stroke-dasharray="6,3,1.5,3" opacity="0.8"/>
      <text x="${cxSvg + 4}" y="${cySvg - rOut - 12}" font-size="10" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">y</text>
    `;
    dimsSvg = `
      ${dimLine(cxSvg - rOut, cySvg + rOut + 20, cxSvg + rOut, cySvg + rOut + 20, `ØD=${section.D}`, cxSvg, cySvg + rOut + 34, 'middle')}
      <text x="${cxSvg + rOut + 10}" y="${cySvg - rOut + 16}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">t=${section.t}</text>
      <text x="${cxSvg + rOut + 10}" y="${cySvg - rOut + 30}" font-size="9" font-family="ui-monospace, monospace" fill="#64748B">${section.forming || 'HF'}</text>
    `;
  } else {
    // EA / UA Angles
    const tPx = Math.max(3, section.t * scale);
    const rPx = Math.min(section.r * scale, (wPx - tPx) * 0.5, (hPx - tPx) * 0.5);

    const dPath = [
      `M ${left} ${top}`,
      `L ${left + tPx} ${top}`,
      `L ${left + tPx} ${bottom - tPx - rPx}`,
      `Q ${left + tPx} ${bottom - tPx} ${left + tPx + rPx} ${bottom - tPx}`,
      `L ${right} ${bottom - tPx}`,
      `L ${right} ${bottom}`,
      `L ${left} ${bottom}`,
      'Z'
    ].join(' ');

    const gx = left + (section.cx || B * 0.28) * scale;
    const gy = bottom - (section.cy || D * 0.28) * scale;
    const thetaRad = ((section.thetaDeg || 45) * Math.PI) / 180;
    const len = 62;
    const ux = Math.cos(thetaRad) * len;
    const uy = -Math.sin(thetaRad) * len;

    shapeSvg = `<path d="${dPath}" fill="${fillSteel}" stroke="${strokeMain}" stroke-width="1.5"/>`;
    axisSvg = `
      <line x1="${left - 18}" y1="${gy}" x2="${right + 18}" y2="${gy}" stroke="${accent}" stroke-width="1" stroke-dasharray="5,3" opacity="0.7"/>
      <text x="${right + 22}" y="${gy + 3}" font-size="9.5" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">x</text>
      <line x1="${gx}" y1="${top - 14}" x2="${gx}" y2="${bottom + 14}" stroke="${accent}" stroke-width="1" stroke-dasharray="5,3" opacity="0.7"/>
      <text x="${gx + 4}" y="${top - 8}" font-size="9.5" font-weight="700" fill="${accent}" font-family="ui-monospace, monospace">y</text>
      <line x1="${gx - ux}" y1="${gy - uy}" x2="${gx + ux}" y2="${gy + uy}" stroke="#D97706" stroke-width="1" stroke-dasharray="3,2"/>
      <text x="${gx + ux + 3}" y="${gy + uy}" font-size="9.5" font-weight="700" fill="#B45309" font-family="ui-monospace, monospace">v</text>
      <circle cx="${gx}" cy="${gy}" r="2.8" fill="${accent}"/>
    `;
    dimsSvg = `
      ${dimLine(left - 22, top, left - 22, bottom, `D=${section.D}`, left - 26, cySvg + 3, 'end')}
      ${dimLine(left, bottom + 22, right, bottom + 22, `B=${section.B}`, cxSvg, bottom + 36, 'middle')}
      <text x="${right + 6}" y="${top + 14}" font-size="9.5" font-family="ui-monospace, monospace" fill="#475569">t=${section.t}</text>
      <text x="${right + 6}" y="${top + 28}" font-size="9" font-family="ui-monospace, monospace" fill="#B45309">rv=${section.rv}cm</text>
    `;
  }

  return `
    <svg viewBox="0 0 ${W} ${H}" class="section-svg" role="img" aria-label="${section.family} ${section.name} cross-section">
      <defs>
        <linearGradient id="steelFillPass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#DBEAFE"/>
          <stop offset="50%" stop-color="#BFDBFE"/>
          <stop offset="100%" stop-color="#93C5FD"/>
        </linearGradient>
        <linearGradient id="steelFillFail" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FEE2E2"/>
          <stop offset="100%" stop-color="#FCA5A5"/>
        </linearGradient>
        <pattern id="gridPat" width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#E2E8F0" stroke-width="0.6"/>
        </pattern>
        <marker id="arrowStart" markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto">
          <path d="M 6 0 L 0 3 L 6 6 Z" fill="#475569"/>
        </marker>
        <marker id="arrowEnd" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M 0 0 L 6 3 L 0 6 Z" fill="#475569"/>
        </marker>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#gridPat)" rx="6"/>
      ${shapeSvg}
      ${axisSvg}
      ${dimsSvg}
    </svg>
  `;
}
