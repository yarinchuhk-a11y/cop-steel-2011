# 專案交接說明 / Project Handoff Guide

本文件協助團隊同事喺任何電腦（公司 Windows / Mac 電腦）快速接手、試用同繼續開發 **CoP Steel 2011 鋼結構標準及焊接截面設計系統**。

---

## 1. 重要連結 (Links)

| 項目 | 網址 |
| :--- | :--- |
| **線上網頁 App（即時使用）** | https://yarinchuhk-a11y.github.io/cop-steel-2011/ |
| **GitHub 程式碼庫 (Repository)** | https://github.com/yarinchuhk-a11y/cop-steel-2011 |

---

## 2. 點解喺公司電腦 Antigravity 見唔到原本對話？

Antigravity 屬於**本機優先（Local-First）**桌面程式：登入同一個 Google 帳號只會共用帳號與額度，對話歷史同檔案只儲存喺本機電腦，唔會自動跨裝置同步。

**正確跨電腦協作方式**係透過 GitHub 同步程式碼同本專案根目錄嘅 **`AGENTS.md`**（Antigravity 一打開呢個資料夾就會自動讀取 `AGENTS.md`，即刻掌握晒所有架構同香港鋼結構規範細節）。

---

## 3. 公司電腦快速上手步驟 (Colleague Quick Start)

### 步驟 A — 下載專案到公司電腦
喺公司電腦 Terminal / PowerShell（或 Antigravity 內置終端機）執行：
```bash
git clone https://github.com/yarinchuhk-a11y/cop-steel-2011.git
cd cop-steel-2011
```

### 步驟 B — 喺 Antigravity 打開專案
1. 喺公司電腦打開 **Antigravity**
2. 揀選 **Open Project / Workspace**，指向啱啱 clone 落嚟嘅 `cop-steel-2011` 資料夾
3. Antigravity 會自動載入根目錄嘅 `AGENTS.md` —— 直接開新對話就可以繼續加功能或改設計！

### 步驟 C — 本機即時預覽（唔使安裝 Node / npm）
```bash
python3 -m http.server 8765
# Windows 如無 python3 可用：
python -m http.server 8765
```
然後喺瀏覽器打開 `http://127.0.0.1:8765/`。

### 步驟 D — 修改後同步回 GitHub 及自動更新線上網頁
```bash
git pull origin main
# （進行修改及驗證後）
git add -A
git commit -m "Update: 描述修改內容"
git push origin main
```
Push 上 `main` 後，**GitHub Pages** 約 30–60 秒內會自動更新 https://yarinchuhk-a11y.github.io/cop-steel-2011/ 。

---

## 4. 目前已完成功能摘要 (Current Scope — HK CoP Steel 2011)

- **11 大截面系列（共 350 個預設截面 + 自訂焊接鋼板輸入）**
  - 熱軋標準型鋼：`UKB/UB`、`UKC/UC`、`UKBP/UBP`、`PFC`、`EA`、`UA`
  - 空心結構鋼管（支援熱軋 EN 10210 `HF` / 冷彎 EN 10219 `CF` 切換）：`SHS`、`RHS`、`CHS`
  - 焊接組合截面（支援自由輸入 $D, B, t_w, T_f, s_w$）：`WIH`（焊接工字梁／H柱）、`WBOX`（焊接箱梁／箱柱）
- **核心規範驗算（香港屋宇署《鋼結構作業守則 2011》）**
  - 表 3.2 / 3.3 鋼材設計強度 $p_y$（S275 / S355 / S460 / Q235 / Q345）
  - 表 7.1 / 7.2 截面分類（Class 1–4，含焊接翼緣 `8/9/13ε` 及 Class 4 折減 $p_{yr}$）
  - 第 8.2.1 / 8.4.4.2 條抗剪及腹板剪切屈曲（熱軋 `70ε`／焊接 `62ε`）與高剪折減抗彎
  - 第 8.3.5 條側向扭轉屈曲（同時支援表 8.3a 熱軋及表 8.3b 焊接曲線）
  - 第 8.6 / 8.7 條軸心受拉／受壓屈曲（表 8.7 柱子曲線 `a0, a, b, c, d`，焊接截面自動套用 $p_y - 20\text{ N/mm}^2$）
  - 第 8.8 / 8.9 條壓彎／拉彎組合效應驗算
  - 表 5.1 正常使用極限狀態撓度驗算（SLS）
- **介面與輔助工具**
  - 4 大分頁：構件驗算（含參數化 CAD SVG 截面圖）、經濟截面智能選型器、標準型鋼庫、穩定屈曲曲線圖
  - 英文 / 繁體中文即時切換 + 可列印結構計算書（Print Calc Sheet）
  - 自動化驗證套件 `verify_suite.mjs`（64 項自動化工程與公式驗證全數通過）

---

## 5. 後續建議擴充方向 (Roadmap)

- 支援 **S690 高強鋼**（HK CoP Steel 2011 — 2023 修訂版）
- **腹板局部承壓與屈曲驗算**（Web Bearing & Web Buckling，Cl. 8.4.8 / 8.4.9）
- **螺栓與焊縫連接設計模組**（Section 9：8.8 / 10.9 級螺栓、高強摩擦螺栓、角焊縫）
- **非對稱上下翼緣焊接工字梁**（Mono-symmetric plate girders）
- **計算專案檔案匯出／匯入（JSON）及批次多構件設計表**
