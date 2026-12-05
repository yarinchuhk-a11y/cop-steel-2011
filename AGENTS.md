# AGENTS.md — HK CoP Steel 2011 Structural Section Designer

This file provides project context, engineering invariants, and workflow instructions for Antigravity (and other coding agents) working on this repository from any machine.

## 1. Project Overview
- **Goal**: Zero-build, offline-capable static web application for structural steel member design according to the **Hong Kong Buildings Department Code of Practice for the Structural Use of Steel 2011 (HKBD CoP Steel 2011)**.
- **Live Site (GitHub Pages)**: https://yarinchuhk-a11y.github.io/cop-steel-2011/
- **Repository**: https://github.com/yarinchuhk-a11y/cop-steel-2011
- **Tech Stack**: Pure HTML5, CSS3, ES Modules JavaScript (zero npm/bundler dependencies). Runs directly on GitHub Pages or locally via `python3 -m http.server 8765`.
- **UI Languages**: Bilingual English (`en`) and Traditional Chinese (`zh` — Hong Kong structural terminology). Maintain 100% key parity between `I18N.en` and `I18N.zh` in `js/i18n.js`.

## 2. File Architecture
- `index.html` — Application shell, sidebar inputs (including custom welded plate editor `#weldedDimsWrap`), 4 view panels (`Member Check`, `Section Optimizer`, `Section Catalogue`, `Buckling Curves`), and print header.
- `styles.css` — Engineering workbench stylesheet + `@media print` formal HK calculation sheet styles.
- `js/sections.js` — Standard & welded section database (**350 sections across 11 families**):
  - Hot-rolled (`BS 4-1 / BS EN 10365`): `UKB`, `UKC`, `UKBP`, `PFC`
  - Structural Hollow (`EN 10210` HF / `EN 10219` CF toggle): `SHS`, `RHS`, `CHS`
  - Angles (`BS EN 10056-1`, including principal axes `ru`/`rv`): `EA`, `UA`
  - Welded Built-up Plate Sections (preset catalogue + live custom builder `buildWeldedIHSection`, `buildWeldedBoxSection`): `WIH`, `WBOX`
- `js/copSteel.js` — Pure HK CoP Steel 2011 design verification engine (`checkMemberCoP2011`).
- `js/sectionSvg.js` — Parametric CAD-style SVG cross-section renderer (dimensions, axes, fillets, and fillet weld triangles `sw` for `WIH`/`WBOX`).
- `js/chartsSvg.js` — Interactive SVG plots for Compression Strut Curves (`a0, a, b, c, d` — Table 8.8) and dual LTB Curves (`Table 8.3a` Rolled + `Table 8.3b` Welded).
- `js/i18n.js` — Bilingual EN / 繁體中文 dictionary.
- `js/exportExcel.js` — Zero-dependency native Excel (`.xlsx` OOXML) calculation sheet exporter with live Excel formulas, A4 portrait print layout, and copy-ready schedule tab.
- `js/app.js` — UI controller, state management, 8 HK design presets, custom welded plate bindings, Section Optimizer, Section Catalogue, Excel export, and Print Calc Sheet trigger.
- `verify_suite.mjs` — Automated verification suite (64 assertions) covering section mechanics, CoP Steel 2011 benchmark tables, SVG rendering, and i18n parity.

## 3. Critical HK CoP Steel 2011 Engineering Invariants
When modifying `js/copSteel.js` or `js/sections.js`, preserve these code rules:
1. **Elastic Modulus**: $E = 205{,}000\text{ N/mm}^2$ (Clause 3.1.6), $\varepsilon = \sqrt{275 / p_y}$.
2. **Design Strength ($p_y$)**: Thickness-dependent lookup via Table 3.2 (`S275`, `S355`, `S460`) and Table 3.3 (`Q235`, `Q345`).
3. **Section Classification (Tables 7.1 & 7.2)**:
   - Rolled I/H/PFC flange outstand: `9ε / 10ε / 15ε`.
   - Welded `WIH` flange outstand `b = (B - tw)/2`: stricter **`8ε / 9ε / 13ε`**.
   - Welded `WBOX` internal flange `b = B - 2tw`: `28ε / 32ε / 40ε`.
   - Hollow `SHS`/`RHS`: HF (`28/32/40ε`) vs CF (`26/28/35ε`).
   - Class 4 slender sections apply reduced design strength $p_{yr}$ (Clause 7.6.2).
4. **Shear & Web Buckling (Cl. 8.2.1 & 8.4.4.2 / 8.4.6)**:
   - Rolled web shear buckling threshold: **`70ε`** ($A_{vy} = t D$).
   - Welded `WIH`/`WBOX` web shear buckling threshold: **`62ε`** ($A_{vy} = t_w d$ for `WIH`, $2 t_w d$ for `WBOX`, where $d = D - 2 T_f$).
   - High shear ($V > 0.6 P_v$) reduces moment capacity per Clause 8.2.2.2.
5. **Lateral-Torsional Buckling (Cl. 8.3.5, Tables 8.3a & 8.3b, Appendix 8.2)**:
   - Rolled sections use **Table 8.3a** ($\alpha_{LT} = 7.0$).
   - Welded sections use **Table 8.3b** piecewise $\eta_{LT}$ (between $\lambda_{L0}$, $2\lambda_{L0}$, $3\lambda_{L0}$).
   - Closed `CHS`, `SHS`, and stocky `RHS`/`WBOX` are LTB-exempt.
6. **Compression Buckling (Cl. 8.7, Tables 8.7 & 8.8)**:
   - Perry-Robertson constants: `a0=1.8, a=2.0, b=3.5, c=5.5, d=8.0`.
   - Welded `WIH` and `WBOX` reduce $p_y$ by **$20\text{ N/mm}^2$** (`pyComp = pyEff - 20`) when determining $p_c$ per Clause 8.7.6 / Table 8.7.
   - Single angles (`EA`, `UA`) check minor principal axis $r_v$.

## 4. Verification & Deployment Workflow
Always run verification before committing and pushing:

```bash
# macOS (JavaScriptCore ES module runner)
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m verify_suite.mjs
```
*(On Windows/Linux with Node.js installed, `verify_suite.mjs` uses `print()` from JSC; adapt or run `node` with `globalThis.print = console.log`.)*

Check DOM ID parity between `index.html` and `js/app.js`, then push to `main`:
```bash
git add -A
git commit -m "Describe engineering or UI update"
git push origin main
```
GitHub Pages deploys automatically from `main` (`/`) within ~30–60 seconds.

## 5. Planned / Suggested Future Enhancements
- High-strength steel **S690** (HK CoP Steel 2011 — 2023 Amendments)
- **Web bearing & web buckling** checks at supports / concentrated loads (Cl. 8.4.8 / 8.4.9)
- **Bolted & welded connection design** (Section 9 — Grade 8.8 / 10.9 bolts, HSFG, fillet welds)
- **Asymmetric / mono-symmetric welded plate girders** (different top & bottom flange sizes)
- **Calculation sheet export to PDF / Word / JSON save-load**
