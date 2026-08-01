# Options Math Guide — Corrections & Full Visual Rebrand

**Date:** 2026-08-01
**Target:** `/home/hati/workspace/product-analysis/options-strategies.html` (single self-contained file, 2,163 lines)
**Constraint:** remains ONE self-contained HTML file, zero dependencies, no network, vanilla JS. The P-CORE math engine (`/*P-CORE*/` block, lines ~978–1328) is **untouched**.

## Background

The page is a complete options-math guide (11 chapters + appendix): primer, Black–Scholes, Greeks, IV, Monte Carlo, delta hedging, 3 American-option chapters, execution, a 20-strategy configurable payoff catalog, and a formula appendix. All numeric claims were **verified by running the embedded engine** (BS 10.4506/5.5735, CRR 9.54→10.25→10.44, deep-ITM put 45.13, Greeks identity −2.6616 both sides, IV round-trip 0.2000) — the math is sound; corrections are textual inconsistencies and readability/UX gaps.

---

## §1 — Content corrections (8 fixes)

1. **Ch 4.1 (Newton–Raphson)** — `fsteps` currently says "Start from σ₀ = 0.2" while the worked calc starts at σ₀ = 0.300, and claims the implementation "brackets σ ∈ (0, 5) and uses bisection, then Newton-refines" (that describes the unused `impliedVol`). Rewrite: the hand example starts at σ₀ = 0.30 *to show convergence*; the live calculator (`ivWithLog`) starts Newton at σ₀ = 0.20 and falls back to bisection when |vega| is tiny (deep OTM). Fix the calc trace: σ₁ = 0.2003 (was 0.2004) and σ₂ = 0.2000 (was "0.2005 − …"). Reword the try-it so the promised multi-iteration log is real: keep price = 10.45 (converges immediately, boring) **and** suggest price = 14.23 → lands on ≈ 30% in several logged steps.
2. **Ch 7.3** — "$50 today grows to $52.50 at 5%" → **$52.56** (50·e^0.05; the doc compounds continuously everywhere else).
3. **Ch 7.4** — the lower-bound line "C_A ≥ S − K and P_A ≥ 0 → C_A − P_A ≥ S − K" is not a valid derivation. Replace with the two-portfolio argument: Portfolio A = American call + K cash; Portfolio B = American put + 1 share. If the put is exercised early at time τ, B = K while A ≥ K·e^{rτ} ≥ K; if never exercised, at T, A = max(S_T−K,0) + K·e^{rT} ≥ max(S_T, K) = B. Hence C_A + K ≥ P_A + S, i.e. C_A − P_A ≥ S − K.
4. **Ch 6.2** — the identity Θ + ½σ²S²Γ = r(V − ΔS) holds for q = 0 only; add "(q = 0 — the general form with qS·Δ is in Ch 3)".
5. **Counts** — KPI chip "20 strategy payoff charts, all configurable" → "20 strategy payoff diagrams — 19 configurable + 1 illustrative". Catalog `sec-sub` "Every strategy below has a full control panel" → "Every strategy except the illustrative calendar has a full control panel". TOC entry → "Strategy catalog — 20 payoff diagrams (19 configurable)".
6. **Header nav** — add the missing **Execution** link (`#execution`) between "American III" and "Catalog".
7. **Ch 9.2** — "put-call parity then fails in the usual direction" → "…exercise just before the ex-date if the dividend exceeds the remaining time value; put–call parity then needs the early-exercise adjustment (the American bounds of Ch 7.4)".
8. **Ch 9.3 note** — heatmap description "blue low → red high" updated to match the new sequential ramp: "pale = low → deep blue = high" (see §3).

## §2 — Design system

- **Theme toggle** in the header (sun/moon button, `aria-pressed`): sets `data-theme="light"|"dark"` on `<html>`, persists to `localStorage` (wrapped in try/catch for private mode), falls back to `prefers-color-scheme`, then dark. `color-scheme` set per theme so native form controls match.
- **Palette (validated** with the dataviz validator, both modes pass; worst adjacent CVD ΔE 9.1 light / 8.4 dark, normal-vision ≥ 19**)**:

| Role | Light | Dark |
|---|---|---|
| call / accent (series 1) | `#2a78d6` | `#3987e5` |
| put (series 2) | `#1baf7a` | `#199e70` |
| breakeven / marks | `#eda100` | `#c98500` |
| volatility / "why" violet | `#4a3aa7` | `#9085e9` |
| loss / bear red | `#e34948` | `#e66767` |
| profit / good (status) | `#0ca30c` | `#0ca30c` |
| serious/critical (status) | `#d03b3b` | `#d03b3b` |
| page surface | `#f9f9f7` | `#0d0d0d` |
| card/chart surface | `#fcfcfb` | `#1a1a19` |
| card-2 surface | `#f3f2ee` | `#232322` |
| primary ink | `#0b0b0b` | `#ffffff` |
| secondary ink | `#52514e` | `#c3c2b7` |
| muted (axis/labels) | `#898781` | `#898781` |
| gridline hairline | `#e1e0d9` | `#2c2c2a` |
| baseline/axis | `#c3c2b7` | `#383835` |
| hairline border | rgba(11,11,11,.10) | rgba(255,255,255,.10) |

  Aqua and yellow are < 3:1 on the light surface → **relief rule applies**: every chart ships legends + direct labels + numeric ticks (already in §3), so identity never rides on color alone.
- **Sequential ramp (heatmap, histogram wash, IV-surface maturities):** single-hue blue, low→high value mapped so the low end recedes toward the surface — light mode: `#cde2fb` (low) → `#104281` (high); dark mode: `#0d366b` (low) → `#3987e5` (high). No rainbow ramps.
- **Typography:** system sans (`system-ui, -apple-system, "Segoe UI", sans-serif`) everywhere including hero and stat tiles; math blocks (`.f`) keep Georgia serif; proportional figures for hero/stat values, `tabular-nums` only for axis ticks and numeric table columns.
- **Chips & callouts:** icon + text label (bull ▲, bear ▼, neutral ■, vol ◆, why ?, try-it ▶); color is never the only channel.

## §3 — Chart engine upgrades

All in the UI layer (`lineChartSVG`, `payoffSVG`, `fdHeatSVG`, `treeSVG`, MC histogram inline SVG):

1. **Numeric tick labels on every axis** — x and y, ~4–5 clean rounded ticks, muted ink, `tabular-nums`, 9–10px. Margins computed to fit tick width (left margin grows as needed). Gridlines stay solid hairlines.
2. **Crosshair + tooltip on all line charts** — vertical hairline tracks the pointer, snaps to nearest data x; one tooltip lists every series at that x (value strong/primary ink, series name secondary, short line-key swatch in series color). Tooltip content written with `textContent` only. Same readout on keyboard focus (container `tabindex="0"`). Hit layer is the full plot rect (≥ 24px targets). Tooltip enhances — ticks/legends already carry values.
3. **Payoff diagrams** — add P&L-$ y-ticks and spot x-ticks; keep strike dashes, breakeven dots+labels, spot slider dot; hover tooltip shows `S → P&L`.
4. **Heatmap** — replace the hue-rotating `hsl(215→0)` rainbow (anti-pattern) with the blue sequential ramp; add a labeled colorbar (min / mid / max values, muted ink).
5. **MC histogram** — 2px surface gaps between bins, x/y ticks, per-bin hover tooltip (range + count).
6. **IV surface** — direct end-labels (1m / 12m / 36m) at line ends; keep legend.
7. **Accessibility** — every generated SVG gets `role="img"` + `aria-label`; each chart container gets an auto-generated visually-hidden text summary (series names, axis ranges, key values). The existing numeric pills/outboxes next to each explorer remain the exact-value channel. (A full data-table toggle per chart — 30+ charts — is out of scope.)
8. Theta chart legend distinguishes solid (price) vs dashed (intrinsic) via dash swatch + label.

## §4 — Layout & structure

- **Header:** brand, nav (with Execution added), theme toggle; nav horizontally scrollable on narrow screens.
- **Hero:** title, one-line value prop, 3 KPI stat tiles (label sentence-case, large proportional value): "10 — interactive explorers", "20 — strategy payoff diagrams", "3 — American-option chapters".
- **Sidebar TOC:** on viewports ≥ 1100px, a sticky left sidebar lists the 12 TOC entries with scroll-spy active highlighting (IntersectionObserver); below 1100px the existing TOC card renders instead. Content column keeps ~860px max reading width.
- **Chapter banners:** big chapter number + title + one-liner, hairline rule, consistent rhythm.
- **Catalog:** grouped with subheads — **Directional** (6: long/short call, long/short put, bull call spread, bear put spread) · **Income & hedging** (4: covered call, protective put, collar, calendar) · **Volatility** (8: long/short straddle, long/short strangle, iron condor, iron butterfly, long call butterfly, call backspread) · **Arbitrage** (2: box, conversion). **One filter row above the catalog** (All / Bullish / Bearish / Neutral / Volatility / Arbitrage) shows/hides cards by substring match on their existing `view` string (`bull`, `bear`, `neutral`, `vol`, `arb`; case-insensitive) — a card matching several filters (e.g. "Neutral-bullish") appears under each; "All" shows everything. The filter never recolors cards (color follows entity). Group subhead hides when all its cards are filtered out. Calendar card stays illustrative-only.
- **Chrome:** hover-# anchor links on section headings; "Back to top" in footer; restyled note/warn/why/tryit callouts (icon + label).
- **Print stylesheet:** forces light theme, expands `details` solutions, hides config panels/sliders/filter row/nav, avoids page-break inside cards, charts at full width.
- **`prefers-reduced-motion`:** disables smooth scroll and transitions.
- **Focus:** visible `:focus-visible` rings on all interactive elements (links, inputs, summary, filter chips, toggle).

## §5 — Engineering & verification

- Single file, zero deps. P-CORE untouched (byte-identical). All changes: `<style>` block, HTML body markup, and the UI `<script>` (chart functions refactored in place; new small `theme` and `tooltip` modules; catalog gains `group` field per strategy + filter logic; boot sequence adds sidebar scroll-spy and toggle init).
- **Verification before completion:**
  1. Re-run the numeric harness against the final file (extraction + the 16 assertions from analysis) — must stay all-PASS (guards against accidental P-CORE edits).
  2. `node --check`-style syntax validation of both script blocks.
  3. Re-run the dataviz palette validator on the final hex sets (light + dark).
  4. Manual checklist: theme toggle persists across reload; catalog filter + groups; one tooltip + one payoff hover; sidebar scroll-spy; print preview; reduced-motion; tab through controls.
- **Not in scope:** splitting into multiple files, external libraries, light-theme-only redesign, per-chart data-table toggles, changes to the P-CORE math.
