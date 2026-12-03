# CoP Steel 2011 — Standard & Welded Section Structural Designer

Interactive structural steel member design web application following the **Hong Kong Buildings Department Code of Practice for the Structural Use of Steel 2011**.

- **Live Web App**: https://yarinchuhk-a11y.github.io/cop-steel-2011/
- **團隊交接說明 / Project Handoff Guide**: [HANDOFF.md](./HANDOFF.md)
- **Antigravity / AI Agent Context**: [AGENTS.md](./AGENTS.md)

## Features

- **11 Section Families (350+ sections + Custom Welded Plate Builder)**:
  - Hot-rolled: `UKB/UB`, `UKC/UC`, `UKBP/UBP`, `PFC`, `EA`, `UA`
  - Structural Hollow Sections (Hot-Finished EN 10210 & Cold-Formed EN 10219): `SHS`, `RHS`, `CHS`
  - Welded Built-up Plate Sections (custom `D`, `B`, `tw`, `Tf`, `sw`): `WIH` (Plate Girders / Heavy H-Columns), `WBOX` (Welded Box Columns & Girders)
- **HK CoP Steel 2011 Verification Engine**:
  - Material strength $p_y$ (Tables 3.2 & 3.3: S275, S355, S460, Q235, Q345)
  - Section classification Class 1–4 with stress ratios $r_1, r_2$ & Class 4 reduction (Tables 7.1 & 7.2, Cl. 7.6.2)
  - Shear capacity & web shear buckling (`70ε` rolled / `62ε` welded, Cl. 8.2.1 & 8.4.4.2)
  - Cross-section moment capacity with high-shear reduction (Cl. 8.2.2)
  - Lateral-torsional buckling (`Table 8.3a` Rolled & `Table 8.3b` Welded, Cl. 8.3.5)
  - Axial tension & compression buckling (`a0, a, b, c, d`, Table 8.7 & 8.8, welded $p_y - 20\text{ N/mm}^2$ rule)
  - Combined axial & biaxial bending interaction (Cl. 8.8 & 8.9)
  - Serviceability deflection check (Table 5.1)
- **4 Interactive Views**: Member Check (with parametric CAD SVG), Section Optimizer, Full Section Catalogue, and Interactive Buckling Curves.
- **Bilingual UI**: English / 繁體中文 + Print-ready Calculation Sheet.

## Run Locally

No build step required — serve with any static file server:

```bash
python3 -m http.server 8765
```

Then open `http://127.0.0.1:8765/`.
