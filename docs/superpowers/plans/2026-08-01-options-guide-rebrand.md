# Options Math Guide — Rebrand & Corrections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply 8 content corrections and a full validated light/dark visual rebrand to `options-strategies.html` (axis ticks everywhere, chart tooltips, sequential heatmap, sidebar TOC, catalog grouping+filter, print/a11y), keeping it one self-contained dependency-free HTML file with the P-CORE math engine byte-identical.

**Architecture:** Single HTML file. All design values live in CSS custom properties under `:root` / `:root[data-theme="light"]`; chart JS reads them via a `pal()` helper (`getComputedStyle`) so one palette drives both themes. Chart builders (`lineChartSVG`, `payoffSVG`, `fdHeatSVG`, `treeSVG`) are pure string functions — they get numeric ticks, aria, and (via new `renderLineChart`/`attachCrosshair`) a crosshair+tooltip layer. Layout gains a sticky sidebar TOC (≥1100px) and a grouped, filterable catalog.

**Tech Stack:** Vanilla HTML/CSS/JS, Node.js (test harness only), git.

**Anchoring:** Line numbers below are from the original 2,163-line file and drift as edits land — always match on the quoted content, never on line numbers alone.

**Spec:** `docs/superpowers/specs/2026-08-01-options-guide-rebrand-design.md`

---

### Task 0: Repo init + test harness

**Files:**
- Create: `tools/verify.sh`, `tools/assert-core.js`, `tools/test-ui.js`, `.gitignore`

The directory is not a git repo — initialize one so every task gets a checkpoint commit. Build the harness FIRST: it extracts P-CORE and asserts 16 numeric facts (guards against accidental math edits), syntax-checks both script blocks, and evals the DOM-free prefix of the UI script so pure chart functions are unit-testable in Node.

- [ ] **Step 1: git init + baseline commit**

```bash
cd /home/hati/workspace/product-analysis
git init && git add options-strategies.html docs/
git commit -m "chore: baseline — original options-strategies.html + spec"
```

- [ ] **Step 2: write `tools/assert-core.js`** (numeric guard rails — must print ALL PASS)

```js
/* P-CORE assertions — appended after the extracted engine by verify.sh */
var fails = 0;
function eq(label, actual, expected, tol){
  tol = tol == null ? 0.01 : tol;
  var ok = Math.abs(actual - expected) <= tol;
  if (!ok) fails++;
  console.log((ok ? 'PASS' : 'FAIL') + '  ' + label + '  got=' + (+actual).toFixed(4) + '  want~' + expected);
}
var C = bsPrice(100,100,1,0.05,0.20,0,true), P = bsPrice(100,100,1,0.05,0.20,0,false);
eq('BS call', C, 10.4506, 0.001);
eq('BS put', P, 5.5735, 0.001);
var g = bsGreeks(100,100,1,0.05,0.20,0,true);
eq('theta', g.theta, -6.414, 0.02);
eq('gamma', g.gamma, 0.0188, 0.0005);
eq('delta', g.delta, 0.6368, 0.001);
eq('identity', g.theta + 0.5*0.04*10000*g.gamma, 0.05*(C - 100*g.delta), 1e-9);
eq('C(sig=.30)', bsPrice(100,100,1,0.05,0.30,0,true), 14.2312, 0.02);
eq('vega(.30)', bsGreeks(100,100,1,0.05,0.30,0,true).vega, 37.9433, 0.1);
eq('deep put', bsPrice(50,100,1,0.05,0.20,0,false), 45.1253, 0.02);
eq('CRR n=2', binomialTree(100,100,1,0.05,0.20,0,true,2,false,false).european, 9.5405, 0.02);
eq('CRR n=10', binomialTree(100,100,1,0.05,0.20,0,true,10,false,false).european, 10.2534, 0.03);
eq('CRR n=300', binomialTree(100,100,1,0.05,0.20,0,true,300,false,false).european, 10.4439, 0.02);
eq('FD euro put', fdPrice(95,100,180/365,0.05,0.25,0,false,false,200).european, 8.0942, 0.05);
eq('FD amer put', fdPrice(95,100,180/365,0.05,0.25,0,false,true,200).american, 8.4770, 0.05);
eq('IV round-trip', impliedVol(10.4506,100,100,1,0.05,0,true), 0.20, 0.001);
eq('MC seed42', monteCarlo(100,100,180/365,0.05,0.20,0,true,20000,42).price, 6.8057, 0.05);
console.log(fails === 0 ? 'ALL CORE ASSERTIONS PASS' : fails + ' CORE FAILURES');
process.exit(fails ? 1 : 0);
```

- [ ] **Step 3: write `tools/verify.sh`**

```bash
#!/usr/bin/env bash
# Numeric + syntax + UI unit checks for options-strategies.html
set -e
cd "$(dirname "$0")/.."
sed -n '/P-CORE-START/,/P-CORE-END/p' options-strategies.html > /tmp/pcore-check.js
cat /tmp/pcore-check.js tools/assert-core.js > /tmp/pcore-run.js
node /tmp/pcore-run.js
# concatenate both <script> blocks, syntax-check, then trim the boot section for UI tests
awk '/<script>/{f=1;next}/<\/script>/{f=0}f' options-strategies.html > /tmp/ui-full.js
node --check /tmp/ui-full.js && echo "JS SYNTAX OK"
sed '/---------- boot/,$d' /tmp/ui-full.js > /tmp/ui-trim.js
node tools/test-ui.js
echo "VERIFY OK"
```
`chmod +x tools/verify.sh`

- [ ] **Step 4: write `tools/test-ui.js`** (starts empty-green; chart tasks add failing assertions here first)

```js
/* Unit checks for pure UI functions (SVG string builders + tick math).
   Reads /tmp/ui-trim.js (P-CORE + UI minus boot) produced by verify.sh. */
const fs = require('fs');
const PAL = { '--accent':'#3987e5','--accent2':'#86b6ef','--put':'#199e70','--be':'#c98500',
  '--violet':'#9085e9','--red':'#e66767','--green':'#0ca30c','--crit':'#d03b3b',
  '--text':'#ffffff','--muted':'#c3c2b7','--dim':'#898781','--line':'#2c2c2a',
  '--line2':'#383835','--card':'#1a1a19','--card2':'#232322',
  '--seq0':'#0d366b','--seq1':'#184f95','--seq2':'#256abf','--seq3':'#3987e5' };
global.getComputedStyle = () => ({ getPropertyValue: n => PAL[n] || '' });
global.document = { documentElement: {} };
eval(fs.readFileSync('/tmp/ui-trim.js', 'utf8'));

let fails = 0;
function ok(cond, label){ console.log((cond ? 'PASS' : 'FAIL') + '  ' + label); if (!cond) fails++; }

// ---- Task 5+: tick math ----
if (typeof niceTicks === 'function') {
  const t = niceTicks(0, 10, 4);
  ok(t.ticks.join(',') === '0,2.5,5,7.5,10', 'niceTicks(0,10) -> 2.5 steps');
  ok(typeof fmtTick === 'function' && fmtTick(2.5, 2.5) === '2.5', 'fmtTick decimals');
  ok(typeof fmtN === 'function' && fmtN(12345) === '12,345' && fmtN(3.14159) === '3.14', 'fmtN formats');
  const svg = lineChartSVG({ series: [{ pts: [[0,0],[5,10],[10,4]], color: '#3987e5' }], aria: 'test chart' });
  ok(svg.indexOf('role="img"') >= 0 && svg.indexOf('aria-label="test chart"') >= 0, 'lineChartSVG aria');
  ok((svg.match(/text-anchor="end"/g) || []).length >= 3, 'lineChartSVG emits y tick labels');
  const legs = [{ type:'call', strike:100, premium:5, qty:1 }];
  const curve = curveData(legs);
  const psvg = payoffSVG(curve, legs);
  ok(psvg.indexOf('role="img"') >= 0, 'payoffSVG aria');
  ok((psvg.match(/text-anchor="end"/g) || []).length >= 3, 'payoffSVG emits y tick labels');
}
console.log(fails === 0 ? 'ALL UI CHECKS PASS' : fails + ' UI FAILURES');
process.exit(fails ? 1 : 0);
```

- [ ] **Step 5: `.gitignore` + first run + commit**

```
# .gitignore
/tmp
```

Run: `bash tools/verify.sh`
Expected: 16 PASS lines, `ALL CORE ASSERTIONS PASS`, `JS SYNTAX OK`, `ALL UI CHECKS PASS` (tick assertions skipped — guarded by `typeof niceTicks === 'function'`), `VERIFY OK`.

```bash
git add tools/ .gitignore
git commit -m "test: numeric + syntax + UI harness for options guide"
```

---

### Task 1: Content corrections — math chapters (spec §1.1–1.4)

**Files:** Modify: `options-strategies.html`

Four text edits in chapters 4, 6, 7. Match on quoted content.

- [ ] **Step 1: Ch 4.1 — fix the σ₀ inconsistency, the trace, the solver description, and the try-it**

Edit A — the `fsteps` paragraph (~line 499). Old:
```
          ν(σ) = vega = S·e<sup>−qT</sup>φ(d₁)√T is the derivative of price w.r.t. σ, so Newton's method takes a tangent step to
          the root. Start from σ₀ = 0.2 and iterate until |V_BS − V_mkt| &lt; 1e-8. The iteration log in the calculator below shows
          convergence in ~4–6 steps (quadratic convergence: digits double each step).
          <br><b>Pitfall:</b> deep OTM options have tiny vega → the correction blows up; practical solvers fall back to bisection
          when |ν| is small. The implementation here brackets σ ∈ (0, 5) and uses bisection, then Newton-refines.
```
New:
```
          ν(σ) = vega = S·e<sup>−qT</sup>φ(d₁)√T is the derivative of price w.r.t. σ, so Newton's method takes a tangent step to
          the root. The hand example below starts at σ₀ = 0.30 to show the convergence; iterate until |V_BS − V_mkt| &lt; 1e-8
          (quadratic convergence: correct digits roughly double each step).
          <br><b>Pitfall:</b> deep OTM options have tiny vega → the correction blows up. The live calculator (4.4) therefore
          starts Newton from σ₀ = 0.20 and falls back to bisection over σ ∈ (0, 5) whenever |ν| is too small to take a safe step.
```

Edit B — the calc trace (~line 507). Old:
```
step 1   σ₁ = 0.300 − 3.78 / 37.94 = <b>0.2004</b>   C ≈ 10.46   diff = +0.01
step 2   σ₂ = 0.2005 − 0.01 / 37.5 ≈ <b>0.2000</b>   diff ≈ 0   ✓
```
New:
```
step 1   σ₁ = 0.300 − 3.78 / 37.94 = <b>0.2003</b>   C ≈ 10.46   diff = +0.01
step 2   σ₂ = 0.2003 − 0.01 / 37.5 ≈ <b>0.2000</b>   diff ≈ 0   ✓
```

Edit C — the try-it (~line 511). Old:
```
<div class="tryit">In the IV calculator (4.4) set S=100, K=100, T=365d, price=10.45, Call → watch it land on ≈ 20.00% in
a handful of iterations, logged step by step.</div>
```
New:
```
<div class="tryit">In the IV calculator (4.4) set S=100, K=100, T=365d, price=14.23, Call → watch Newton walk from
σ₀=20% to ≈30% in several logged steps. Then set price=10.45: it lands on ≈20.00% almost immediately, because the
solver starts at σ₀ = 20%.</div>
```

- [ ] **Step 2: Ch 7.3 — continuous compounding**

Old (~line 702):
```
<span class="c">// $50 today grows to $52.50 at 5% — waiting only hands you $45.13 now, so exercise wins</span>
```
New:
```
<span class="c">// $50 today grows to 50·e^0.05 = $52.56 in a year — waiting only hands you $45.13 now, so exercise wins</span>
```

- [ ] **Step 3: Ch 7.4 — valid lower-bound proof**

Old (~line 713):
```
          Lower bound: C<sub>A</sub> ≥ S − K and P<sub>A</sub> ≥ 0 → C<sub>A</sub> − P<sub>A</sub> ≥ S − K.
          Upper bound: C<sub>A</sub> = C<sub>E</sub> (q=0) and P<sub>A</sub> ≥ P<sub>E</sub> → C<sub>A</sub> − P<sub>A</sub> ≤
          C<sub>E</sub> − P<sub>E</sub> = S − K·e<sup>−rT</sup>. This is why "conversion" arb on American options has a
          <em>band</em>, not a point.
```
New:
```
          <b>Lower bound</b> — two portfolios. A = American call + K in cash; B = American put + 1 share. If the put is
          exercised early at time τ, B is worth K while A ≥ K·e<sup>rτ</sup> ≥ K (call kept alive, cash compounded). If the
          put is never exercised, at expiry A = max(S<sub>T</sub>−K, 0) + K·e<sup>rT</sup> ≥ max(S<sub>T</sub>, K) = B. A always
          dominates ⇒ C<sub>A</sub> + K ≥ P<sub>A</sub> + S ⇒ C<sub>A</sub> − P<sub>A</sub> ≥ S − K.
          <br><b>Upper bound:</b> C<sub>A</sub> = C<sub>E</sub> (q=0) and P<sub>A</sub> ≥ P<sub>E</sub> → C<sub>A</sub> − P<sub>A</sub> ≤
          C<sub>E</sub> − P<sub>E</sub> = S − K·e<sup>−rT</sup>. This is why "conversion" arb on American options has a
          <em>band</em>, not a point.
```

- [ ] **Step 4: Ch 6.2 — flag the q=0 assumption**

Old (~line 623):
```
        <div class="f">
          Θ + ½σ²S²Γ = r(V − ΔS)
        </div>
```
New:
```
        <div class="f">
          Θ + ½σ²S²Γ = r(V − ΔS) &nbsp;&nbsp;<span class="dim">(q = 0 — the general form with qS·Δ is in Ch 3)</span>
        </div>
```

- [ ] **Step 5: verify + commit**

Run: `bash tools/verify.sh` → all PASS (content edits must not touch the engine).
Run: `grep -c "52.56\|0.2003\|K·e<sup>rτ</sup>\|falls back to bisection" options-strategies.html` → expect `4` (or more).
```bash
git add options-strategies.html
git commit -m "fix(content): IV solver description, compounding, American parity proof, q=0 identity note"
```

---

### Task 2: Content corrections — counts, nav, wording (spec §1.5–1.8)

**Files:** Modify: `options-strategies.html`

- [ ] **Step 1: KPI + catalog intro + TOC say 19 configurable + 1 illustrative**

Edit A — KPI chip (~line 157). Old:
```
    <div class="kpi"><b>20</b>strategy payoff charts, all configurable</div>
```
New:
```
    <div class="kpi"><b>20</b><span>payoff diagrams — 19 configurable + 1 illustrative</span></div>
```

Edit B — catalog `sec-sub` (~line 915). Old:
```
    <p class="sec-sub">Every strategy below has a <strong>full control panel</strong>: edit each leg's strike (and premium), then
```
New:
```
    <p class="sec-sub">Every strategy except the illustrative calendar has a <strong>full control panel</strong>: edit each leg's strike (and premium), then
```

Edit C — TOC (~line 174). Old:
```
      <li><a href="#catalog">Strategy catalog — 20 configurable payoff diagrams</a></li>
```
New:
```
      <li><a href="#catalog">Strategy catalog — 20 payoff diagrams (19 configurable)</a></li>
```

- [ ] **Step 2: nav gains the Execution link**

Old (~line 143):
```
      <a href="#amer-3">American III</a>
      <a href="#catalog">Catalog</a>
```
New:
```
      <a href="#amer-3">American III</a>
      <a href="#execution">Execution</a>
      <a href="#catalog">Catalog</a>
```

- [ ] **Step 3: Ch 9.2 — precise ex-dividend wording**

Old (~line 843):
```
          <li><b>Ex-dividend behavior:</b> for calls, exercise just before the ex-date if the dividend exceeds the remaining time
          value; put-call parity then fails in the usual direction.</li>
```
New:
```
          <li><b>Ex-dividend behavior:</b> for calls, exercise just before the ex-date if the dividend exceeds the remaining time
          value; put–call parity then needs the early-exercise adjustment (the American bounds of Ch 7.4).</li>
```

- [ ] **Step 4: Ch 9.3 — heatmap note matches the new ramp (JS string in `initFD`)**

Old (~line 1884):
```
    $('fd-out2').innerHTML = '<div class="note">Heatmap: option value on the (S, τ) grid (blue low → red high). White curve = the exercise boundary where V touches intrinsic. The dashed vertical line is your chosen S. 200-point log-spot grid, explicit scheme, stability enforced by automatic time-step selection.</div>';
```
New:
```
    $('fd-out2').innerHTML = '<div class="note">Heatmap: option value on the (S, τ) grid (pale = low → deep blue = high). The light curve = the exercise boundary where V touches intrinsic. The dashed vertical line is your chosen S. 200-point log-spot grid, explicit scheme, stability enforced by automatic time-step selection.</div>';
```

- [ ] **Step 5: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Run: `grep -c "19 configurable\|#execution\|early-exercise adjustment\|deep blue = high" options-strategies.html` → expect `4+` (note `#execution` also matches the section id; use `grep -c 'href="#execution"'` → expect `2`: nav + TOC).
```bash
git add options-strategies.html
git commit -m "fix(content): configurability counts, Execution nav link, ex-dividend + heatmap wording"
```

---

### Task 3: Theme tokens, light/dark foundation + toggle

**Files:** Modify: `options-strategies.html` (`<style>` `:root` block; header markup; UI script top + boot)

Replace the single dark `:root` with a dual-theme token set (validated hexes, spec §2), add `color-scheme`, add the header toggle button, and add `initTheme()` + the chart-palette helpers (`pal`, `hexA`, `hexToRgb`, `mixHex`, `seqColor`). Charts re-render on toggle by re-dispatching `input` on every config panel + re-running `stratRedraw`.

- [ ] **Step 1: replace the `:root{…}` block (~lines 8–14)**

Old:
```
  :root{
    --bg:#0d1117; --bg2:#0a0e14; --card:#151c28; --card2:#10151f;
    --line:#263144; --line2:#33405a;
    --text:#e6ebf5; --muted:#93a0b8; --dim:#6b7a94;
    --accent:#4ea1ff; --accent2:#7cc0ff;
    --green:#2ecc71; --red:#ff5d5d; --amber:#ffc857; --violet:#b48cff; --cyan:#3ddbd9;
  }
```
New:
```
  :root{
    --font:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
    --serif:Georgia,"Times New Roman",serif;
    --mono:ui-monospace,Menlo,Consolas,monospace;
  }
  :root, :root[data-theme="dark"]{
    color-scheme:dark;
    --bg:#0d0d0d; --bg2:#111110; --card:#1a1a19; --card2:#232322;
    --line:#2c2c2a; --line2:#383835;
    --text:#ffffff; --muted:#c3c2b7; --dim:#898781;
    --accent:#3987e5; --accent2:#86b6ef; --put:#199e70; --put2:#1baf7a;
    --be:#c98500; --violet:#9085e9; --red:#e66767; --green:#0ca30c; --crit:#d03b3b;
    --seq0:#0d366b; --seq1:#184f95; --seq2:#256abf; --seq3:#3987e5;
    --border:rgba(255,255,255,.10);
    --amber:var(--be); --cyan:#3ddbd9; --profit:rgba(12,163,12,.18); --loss:rgba(230,103,103,.16);
  }
  :root[data-theme="light"]{
    color-scheme:light;
    --bg:#f9f9f7; --bg2:#f3f2ee; --card:#fcfcfb; --card2:#f3f2ee;
    --line:#e1e0d9; --line2:#c3c2b7;
    --text:#0b0b0b; --muted:#52514e; --dim:#898781;
    --accent:#2a78d6; --accent2:#1c5cab; --put:#1baf7a; --put2:#199e70;
    --be:#eda100; --violet:#4a3aa7; --red:#e34948; --green:#0ca30c; --crit:#d03b3b;
    --seq0:#cde2fb; --seq1:#6da7ec; --seq2:#256abf; --seq3:#104281;
    --border:rgba(11,11,11,.10);
    --amber:var(--be); --cyan:#0e7c7b; --profit:rgba(12,163,12,.16); --loss:rgba(227,73,72,.14);
  }
```
(`--amber`/`--cyan` kept as aliases so untouched rules keep working; `--profit`/`--loss` are the payoff zone fills.)

- [ ] **Step 2: header gains the theme toggle**

Old (~line 133):
```
    <div class="brand">Options<span>Math</span></div>
    <nav>
```
New:
```
    <div class="brand">Options<span>Math</span></div>
    <button id="theme-toggle" class="icon-btn" aria-label="Toggle light/dark theme" aria-pressed="false">☀</button>
    <nav>
```

- [ ] **Step 3: add CSS for `.icon-btn` (append after the `nav a:hover` rule, ~line 26)**

```css
  .icon-btn{background:var(--card);border:1px solid var(--line2);border-radius:9px;color:var(--text);
     font-size:.9rem;padding:4px 10px;cursor:pointer;line-height:1.2}
  .icon-btn:hover{border-color:var(--accent)}
```

- [ ] **Step 4: UI script — palette helpers + theme module**

Insert at the top of the UI `<script>`, right after the `/* ===... UI layer ...=== */` banner and before `function $(id)` (~line 1335):

```js
/* ---------- theme + chart palette ---------- */
function cssVar(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
function pal(){
  return {
    call: cssVar('--accent'), accent2: cssVar('--accent2'), put: cssVar('--put'),
    be: cssVar('--be'), violet: cssVar('--violet'), red: cssVar('--red'),
    green: cssVar('--green'), crit: cssVar('--crit'),
    text: cssVar('--text'), muted: cssVar('--muted'), dim: cssVar('--dim'),
    grid: cssVar('--line'), axis: cssVar('--line2'), surface: cssVar('--card2'),
    seq: [cssVar('--seq0'), cssVar('--seq1'), cssVar('--seq2'), cssVar('--seq3')]
  };
}
function hexToRgb(h){
  h = h.replace('#','');
  if (h.length === 3) h = h.split('').map(function(c){ return c+c; }).join('');
  var n = parseInt(h, 16);
  return [(n>>16)&255, (n>>8)&255, n&255];
}
function hexA(hex, a){ var c = hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
function mixHex(a, b, f){
  var pa = hexToRgb(a), pb = hexToRgb(b);
  return 'rgb(' + Math.round(pa[0]+(pb[0]-pa[0])*f) + ',' + Math.round(pa[1]+(pb[1]-pa[1])*f) + ',' + Math.round(pa[2]+(pb[2]-pa[2])*f) + ')';
}
function seqColor(t){
  var p = pal().seq;
  t = Math.min(1, Math.max(0, t));
  var x = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(x)), f = x - i;
  return mixHex(p[i], p[i+1], f);
}
function initTheme(){
  var root = document.documentElement, btn = $('theme-toggle'), cur = 'dark';
  try {
    cur = localStorage.getItem('om-theme') ||
      (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  } catch(e){}
  function apply(t){
    cur = t;
    root.setAttribute('data-theme', t);
    if (btn){
      btn.textContent = t === 'dark' ? '☀' : '🌙';
      btn.setAttribute('aria-pressed', t === 'light' ? 'true' : 'false');
    }
    try { localStorage.setItem('om-theme', t); } catch(e){}
  }
  apply(cur);
  if (btn) btn.addEventListener('click', function(){
    apply(cur === 'dark' ? 'light' : 'dark');
    // charts read the palette at draw time — force every explorer + card to re-render
    document.querySelectorAll('[id$="-cfg"]').forEach(function(c){
      c.dispatchEvent(new Event('input', { bubbles: true }));
    });
    STRATEGIES.forEach(stratRedraw);
  });
}
```

- [ ] **Step 5: boot order — `initTheme()` first**

Old (~line 2149):
```
/* ---------- boot ---------- */
initBS();
```
New:
```
/* ---------- boot ---------- */
initTheme();
initBS();
```

- [ ] **Step 6: verify + commit**

Run: `bash tools/verify.sh` → all PASS (helpers are pure; `initTheme` is DOM-bound and only runs in the browser).
Run: `grep -c 'data-theme="light"\|function pal()\|initTheme()' options-strategies.html` → expect `3+`.
Manual: open the file, click ☀ — page tokens flip to light; click again — back to dark; reload — choice persists.
```bash
git add options-strategies.html
git commit -m "feat(theme): dual light/dark tokens, palette helpers, persistent theme toggle"
```

---

### Task 4: Chart color indirection sweep

**Files:** Modify: `options-strategies.html` (UI script chart functions; static SVGs in Ch 10; legend/callout CSS)

Every hardcoded hex in the chart JS becomes a `pal()` lookup so charts follow the theme. Static inline SVGs use `style="stroke:var(--token)"`. CSS rgba literals switch to tokens/`color-mix`. No behavior change in dark default beyond hue values.

- [ ] **Step 1: JS replacements in the UI script (chart functions only, NOT P-CORE)**

Apply these substitutions throughout the UI `<script>` (each chart function starts with `var P = pal();` where many are used — add as the first line of `lineChartSVG`, `payoffSVG`, `treeSVG`, `fdHeatSVG`, `initBS.draw`, `initGreeksExp.draw`, `initTheta.draw`, `initIVSurface.draw`, `initMC.draw`, `initHedge.draw`, `initBin.draw`, `initBound.draw`, `initFD.draw`, `stratRedraw`):

| Old literal | New |
|---|---|
| `'#4ea1ff'` | `P.call` (or `pal().call` in one-shot spots) |
| `'#7cc0ff'` | `P.accent2` |
| `'#2ecc71'` | `P.put` |
| `'#ffc857'` | `P.be` |
| `'#ff5d5d'` | `P.red` |
| `'#b48cff'` | `P.violet` |
| `'#93a0b8'` | `P.muted` |
| `'#6b7a94'` | `P.dim` |
| `'#e6ebf5'` | `P.text` |
| `'#1c2433'` | `P.grid` |
| `'#33405a'` | `P.axis` |
| `'#55607a'` | `P.dim` |
| `'#2a3550'` | `P.axis` |
| `'#0d1117'` | `P.surface` |
| `'rgba(46,204,113,.16)'` | `hexA(P.green, .16)` |
| `'rgba(255,93,93,.16)'` | `hexA(P.red, .16)` |
| `'rgba(78,161,255,.7)'` | `hexA(P.call, .75)` |
| `'#ffffff'` (heatmap boundary) | `P.text` |

Also in `fdHeatSVG`: `fill="hsl(' + hue + ',70%,45%)"` logic (the two lines computing `hue`) becomes `fill="' + seqColor((w - mn)/(mx - mn)) + '"` (delete the `var hue = 215 - 215 * h;` line and the `var h = ...` line, compute inline). Full heatmap rewrite including colorbar lands in Task 8 — this step is only the ramp swap.

- [ ] **Step 2: static inline SVGs (Ch 10 market-making + TWAP, ~lines 875–904)**

Replace presentation attributes with token styles, e.g.:
`<line ... stroke="#4ea1ff" stroke-width="1.6"/>` → `<line ... style="stroke:var(--accent)" stroke-width="1.6"/>`
Map: `#4ea1ff`→`var(--accent)`, `#2ecc71`→`var(--put)`, `#ff5d5d`→`var(--red)`, `#33405a`→`var(--line2)`, and the `fill` equivalents on the arrow paths (`fill="#2ecc71"` → `style="fill:var(--put)"`, etc.). The `.alg-svg text`/`lbl` CSS rules already use `--muted`/`--dim` — leave them.

- [ ] **Step 3: CSS rgba literals → tokens (in `<style>`)**

- `.chip.bull/.bear/.neutral/.vol` backgrounds+borders (~lines 42–45) → `color-mix(in srgb, var(--green) 15%, transparent)` style backgrounds, `border:1px solid color-mix(in srgb, var(--green) 40%, transparent)`; text `var(--green)` / `var(--red)` / `var(--be)` / `var(--violet)` respectively.
- `.note` (~line 92): `background:color-mix(in srgb, var(--accent) 8%, transparent);border:1px solid color-mix(in srgb, var(--accent) 35%, transparent)`.
- `.warn` (~line 93): same with `var(--be)`.
- `.why` (~line 95): `background:color-mix(in srgb, var(--violet) 7%, transparent);border:1px solid color-mix(in srgb, var(--violet) 30%, transparent);border-left:3px solid var(--violet)`.
- `.tryit` (~line 98): same pattern with `var(--put)`.
- Catalog legend swatches (~lines 919–925): `background:rgba(46,204,113,.35)` → `background:var(--profit)`; `rgba(255,93,93,.35)` → `var(--loss)`; `background:var(--accent)` stays; `var(--amber)` stays (aliased); `border-bottom:2px dashed var(--dim)` stays.

- [ ] **Step 4: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Run: `grep -n "#4ea1ff\|#2ecc71\|#ffc857\|#ff5d5d\|#93a0b8\|#6b7a94\|#1c2433\|#33405a\|#0d1117\|rgba(46,204,113\|rgba(255,93,93" options-strategies.html` → expect no output (zero remaining).
Manual: open page; every chart still renders in dark; toggle light — charts flip too.
```bash
git add options-strategies.html
git commit -m "refactor(charts): route all chart colors through pal() tokens"
```

---

### Task 5: Numeric axis ticks on all charts (TDD)

**Files:** Modify: `options-strategies.html` (UI script: new `chartRanges`/`niceTicks`/`fmtTick`/`fmtN`; `lineChartSVG`; `payoffSVG`), `tools/test-ui.js`

The test harness from Task 0 already asserts tick behavior and currently SKIPS (guarded). Unguard it — the assertions fail, then implement.

- [ ] **Step 1: make the tick assertions mandatory (failing test)**

In `tools/test-ui.js` remove the `if (typeof niceTicks === 'function') {` wrapper and its closing brace so the tick assertions always run. Also append:

```js
// vline labels must move to the top margin (no collision with x ticks)
const svg2 = lineChartSVG({ series: [{ pts: [[0,0],[10,10]] }], vlines: [{ x: 5, label: 'K' }] });
ok(svg2.indexOf('y="38"') >= 0 || /y="3[0-9]"/.test(svg2), 'vline label sits in top margin');
```

Run: `bash tools/verify.sh` → expect FAIL lines on tick assertions (functions undefined).

- [ ] **Step 2: implement tick math + shared ranges**

Insert before `lineChartSVG` (~line 1356):

```js
/* ---------- tick math + shared ranges ---------- */
function chartRanges(o){
  var x0 = o.xmin, x1 = o.xmax, y0 = o.ymin, y1 = o.ymax;
  if (x0 == null || x1 == null){
    x0 = 1e18; x1 = -1e18;
    o.series.forEach(function(se){ se.pts.forEach(function(p){ if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; }); });
    if (x1 <= x0){ x1 = x0 + 1; }
    var px = (x1 - x0) * 0.06; x0 -= px; x1 += px;
  }
  if (y0 == null || y1 == null){
    y0 = 1e18; y1 = -1e18;
    o.series.forEach(function(se){ se.pts.forEach(function(p){ if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); });
    if (y1 <= y0){ y1 = y0 + 1; }
    var py = (y1 - y0) * 0.08; y0 -= py; y1 += py;
  }
  if (o.hline != null){ if (y0 > o.hline) y0 = o.hline; if (y1 < o.hline) y1 = o.hline; }
  return { x0: x0, x1: x1, y0: y0, y1: y1 };
}
function niceTicks(v0, v1, count){
  count = count || 4;
  if (!(isFinite(v0) && isFinite(v1)) || v1 <= v0) return { ticks: [], step: 1 };
  var raw = (v1 - v0) / count;
  var mag = Math.pow(10, Math.floor(Math.log10(raw)));
  var steps = [1, 2, 2.5, 5, 10], step = 10 * mag;
  for (var i = 0; i < steps.length; i++){ if (steps[i] * mag >= raw * 0.999){ step = steps[i] * mag; break; } }
  var out = [];
  for (var t = Math.ceil(v0 / step - 1e-9) * step; t <= v1 + 1e-9; t += step) out.push(t);
  return { ticks: out, step: step };
}
function fmtTick(t, step){
  var d = step >= 1 ? 0 : Math.min(6, Math.ceil(-Math.log10(step) + 1e-9));
  return t.toFixed(d);
}
function fmtN(x){
  if (!isFinite(x)) return '—';
  var ax = Math.abs(x);
  if (ax >= 10000) return x.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (ax >= 100) return x.toFixed(1);
  if (ax >= 1) return x.toFixed(2);
  if (ax >= 0.001) return x.toFixed(4);
  return x.toExponential(1);
}
```

- [ ] **Step 3: rewrite `lineChartSVG` with ticks, aria, endLabels**

Replace the whole function (~lines 1357–1420) with:

```js
/* ---------- generic line chart ---------- */
function lineChartSVG(o){
  var P = pal();
  var W = o.W || 470, H = o.H || 300, M = o.M || 44;
  var R = chartRanges(o), x0 = R.x0, x1 = R.x1, y0 = R.y0, y1 = R.y1;
  var X = function(x){ return M + (x - x0)/(x1 - x0) * (W - 2*M); };
  var Y = function(y){ return (H - M) - (y - y0)/(y1 - y0) * (H - 2*M); };
  var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.aria || 'Line chart') + '">';
  var yt = niceTicks(y0, y1, 4), xt = niceTicks(x0, x1, 4);
  yt.ticks.forEach(function(t){
    s += '<line x1="' + M + '" y1="' + Y(t).toFixed(1) + '" x2="' + (W-M) + '" y2="' + Y(t).toFixed(1) + '" stroke="' + P.grid + '"/>';
  });
  xt.ticks.forEach(function(t){
    s += '<line x1="' + X(t).toFixed(1) + '" y1="' + M + '" x2="' + X(t).toFixed(1) + '" y2="' + (H-M) + '" stroke="' + P.grid + '"/>';
  });
  s += '<line x1="' + M + '" y1="' + M + '" x2="' + M + '" y2="' + (H-M) + '" stroke="' + P.axis + '"/>';
  s += '<line x1="' + M + '" y1="' + (H-M) + '" x2="' + (W-M) + '" y2="' + (H-M) + '" stroke="' + P.axis + '"/>';
  yt.ticks.forEach(function(t){
    s += '<text x="' + (M-6) + '" y="' + (Y(t)+3).toFixed(1) + '" fill="' + P.dim + '" font-size="9" text-anchor="end">' + fmtTick(t, yt.step) + '</text>';
  });
  xt.ticks.forEach(function(t){
    s += '<text x="' + X(t).toFixed(1) + '" y="' + (H-M+13) + '" fill="' + P.dim + '" font-size="9" text-anchor="middle">' + fmtTick(t, xt.step) + '</text>';
  });
  if (o.hline != null){
    s += '<line x1="' + M + '" y1="' + Y(o.hline).toFixed(1) + '" x2="' + (W-M) + '" y2="' + Y(o.hline).toFixed(1) + '" stroke="' + P.dim + '" stroke-dasharray="3 3"/>';
  }
  o.series.forEach(function(se){
    if (!se.pts || se.pts.length === 0) return;
    if (se.pts.length === 1){
      s += '<circle cx="' + X(se.pts[0][0]).toFixed(1) + '" cy="' + Y(se.pts[0][1]).toFixed(1) + '" r="3.5" fill="' + (se.color || P.call) + '"/>';
      return;
    }
    var d = 'M ' + X(se.pts[0][0]).toFixed(1) + ' ' + Y(se.pts[0][1]).toFixed(1);
    for (var i = 1; i < se.pts.length; i++) d += ' L ' + X(se.pts[i][0]).toFixed(1) + ' ' + Y(se.pts[i][1]).toFixed(1);
    s += '<path d="' + d + '" fill="none" stroke="' + (se.color || P.call) + '" stroke-width="' + (se.width || 2) + '"' +
         (se.dash ? ' stroke-dasharray="' + se.dash + '"' : '') + ' stroke-linejoin="round"/>';
  });
  (o.vlines || []).forEach(function(vl){
    var lx = X(vl.x), anchor = 'middle';
    if (lx > W - M - 24) anchor = 'end'; else if (lx < M + 24) anchor = 'start';
    s += '<line x1="' + lx.toFixed(1) + '" y1="' + M + '" x2="' + lx.toFixed(1) + '" y2="' + (H-M) + '" stroke="' + (vl.color || P.dim) + '" stroke-dasharray="4 3"/>';
    if (vl.label) s += '<text x="' + lx.toFixed(1) + '" y="' + (M-6) + '" fill="' + (vl.color || P.dim) + '" font-size="9" text-anchor="' + anchor + '">' + vl.label + '</text>';
  });
  (o.marks || []).forEach(function(m){
    s += '<circle cx="' + X(m.x).toFixed(1) + '" cy="' + Y(m.y).toFixed(1) + '" r="' + (m.r || 4) + '" fill="' + (m.color || P.be) + '" stroke="' + P.surface + '" stroke-width="1.5"/>';
    if (m.label) s += '<text x="' + X(m.x).toFixed(1) + '" y="' + (Y(m.y)-8) + '" fill="' + P.muted + '" font-size="9" text-anchor="middle">' + m.label + '</text>';
  });
  if (o.legend){
    var lx = M + 8;
    o.legend.forEach(function(l){
      s += '<line x1="' + lx + '" y1="' + (M+12) + '" x2="' + (lx+16) + '" y2="' + (M+12) + '" stroke="' + l.color + '" stroke-width="2.5"' + (l.dash ? ' stroke-dasharray="' + l.dash + '"' : '') + '/>';
      s += '<text x="' + (lx+20) + '" y="' + (M+16) + '" fill="' + P.muted + '" font-size="9">' + l.label + '</text>';
      lx += 22 + l.label.length * 5.2;
    });
  }
  if (o.endLabels && o.legend){
    o.series.forEach(function(se, i){
      if (!se.pts || se.pts.length < 2) return;
      var lp = se.pts[se.pts.length - 1], lbl = (o.legend[i] || {}).label || '';
      s += '<line x1="' + X(lp[0]).toFixed(1) + '" y1="' + Y(lp[1]).toFixed(1) + '" x2="' + (X(lp[0])+6).toFixed(1) + '" y2="' + Y(lp[1]).toFixed(1) + '" stroke="' + (se.color || P.call) + '" stroke-width="2.5"/>';
      s += '<text x="' + (X(lp[0])+9).toFixed(1) + '" y="' + (Y(lp[1])+3).toFixed(1) + '" fill="' + P.muted + '" font-size="9">' + lbl + '</text>';
    });
  }
  if (o.xLabel) s += '<text x="' + (W/2) + '" y="' + (H-6) + '" fill="' + P.dim + '" font-size="9" text-anchor="middle">' + o.xLabel + '</text>';
  if (o.yLabel) s += '<text x="10" y="' + (H/2) + '" fill="' + P.dim + '" font-size="9" transform="rotate(-90 10 ' + (H/2) + ')">' + o.yLabel + '</text>';
  s += '</svg>';
  return s;
}
```

- [ ] **Step 4: rewrite `payoffSVG` with ticks + aria**

Replace the whole function (~lines 1423–1467) with:

```js
/* ---------- payoff diagram (strategy cards) ---------- */
function payoffSVG(curve, legs){
  var P = pal();
  var W = 470, H = 300, M = 44;
  var x0 = curve.x0, x1 = curve.x1, y0 = curve.y0, y1 = curve.y1;
  var X = function(x){ return M + (x - x0)/(x1 - x0) * (W - 2*M); };
  var Y = function(y){ return (H - M) - (y - y0)/(y1 - y0) * (H - 2*M); };
  var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Payoff diagram at expiry">';
  var yt = niceTicks(y0, y1, 4), xt = niceTicks(x0, x1, 4);
  yt.ticks.forEach(function(t){
    s += '<line x1="' + M + '" y1="' + Y(t).toFixed(1) + '" x2="' + (W-M) + '" y2="' + Y(t).toFixed(1) + '" stroke="' + P.grid + '"/>';
  });
  xt.ticks.forEach(function(t){
    s += '<line x1="' + X(t).toFixed(1) + '" y1="' + M + '" x2="' + X(t).toFixed(1) + '" y2="' + (H-M) + '" stroke="' + P.grid + '"/>';
  });
  var zeroY = Y(0);
  for (var i = 0; i < curve.pts.length - 1; i++){
    var ax = X(curve.pts[i][0]), bx = X(curve.pts[i+1][0]);
    var ay = Y(curve.pts[i][1]), by = Y(curve.pts[i+1][1]);
    var mid = (curve.pts[i][1] + curve.pts[i+1][1]) / 2;
    var col = mid >= 0 ? hexA(P.green, .16) : hexA(P.red, .16);
    s += '<polygon points="' + ax.toFixed(1) + ',' + zeroY.toFixed(1) + ' ' + bx.toFixed(1) + ',' + zeroY.toFixed(1) + ' ' + bx.toFixed(1) + ',' + by.toFixed(1) + ' ' + ax.toFixed(1) + ',' + ay.toFixed(1) + '" fill="' + col + '"/>';
  }
  s += '<line x1="' + M + '" y1="' + Y(y0).toFixed(1) + '" x2="' + M + '" y2="' + Y(y1).toFixed(1) + '" stroke="' + P.axis + '"/>';
  s += '<line x1="' + X(x0).toFixed(1) + '" y1="' + (H-M) + '" x2="' + X(x1).toFixed(1) + '" y2="' + (H-M) + '" stroke="' + P.axis + '"/>';
  s += '<line x1="' + M + '" y1="' + zeroY.toFixed(1) + '" x2="' + (W-M) + '" y2="' + zeroY.toFixed(1) + '" stroke="' + P.dim + '" stroke-width="1.4"/>';
  yt.ticks.forEach(function(t){
    s += '<text x="' + (M-6) + '" y="' + (Y(t)+3).toFixed(1) + '" fill="' + P.dim + '" font-size="9" text-anchor="end">' + fmtTick(t, yt.step) + '</text>';
  });
  xt.ticks.forEach(function(t){
    s += '<text x="' + X(t).toFixed(1) + '" y="' + (H-M+13) + '" fill="' + P.dim + '" font-size="9" text-anchor="middle">' + fmtTick(t, xt.step) + '</text>';
  });
  s += '<text x="' + (M-6) + '" y="' + (zeroY+3).toFixed(1) + '" fill="' + P.dim + '" font-size="9" text-anchor="end">0</text>';
  var d = 'M ' + X(curve.pts[0][0]).toFixed(1) + ' ' + Y(curve.pts[0][1]).toFixed(1);
  for (var p = 1; p < curve.pts.length; p++) d += ' L ' + X(curve.pts[p][0]).toFixed(1) + ' ' + Y(curve.pts[p][1]).toFixed(1);
  s += '<path d="' + d + '" fill="none" stroke="' + P.call + '" stroke-width="2.4" stroke-linejoin="round"/>';
  var strikes = {};
  for (var l = 0; l < legs.length; l++) if (legs[l].strike != null) strikes[legs[l].strike] = true;
  for (var k in strikes){
    var kx = X(parseFloat(k)), anchor = 'middle', lx = kx;
    if (kx > W - M - 24){ anchor = 'end'; lx = W - M + 4; } else if (kx < M + 24){ anchor = 'start'; lx = M - 4; }
    s += '<line x1="' + kx.toFixed(1) + '" y1="' + M + '" x2="' + kx.toFixed(1) + '" y2="' + (H-M) + '" stroke="' + P.dim + '" stroke-dasharray="4 3" stroke-width="1.2"/>';
    s += '<text x="' + lx.toFixed(1) + '" y="' + (M-6) + '" fill="' + P.dim + '" font-size="9" text-anchor="' + anchor + '">K ' + parseFloat(k) + '</text>';
  }
  var bes = breakevens(curve.pts);
  for (var b = 0; b < bes.length; b++){
    var bx0 = X(bes[b]);
    s += '<circle cx="' + bx0.toFixed(1) + '" cy="' + zeroY.toFixed(1) + '" r="4" fill="' + P.be + '" stroke="' + P.surface + '" stroke-width="1.5"/>';
    s += '<text x="' + bx0.toFixed(1) + '" y="' + (zeroY-7) + '" fill="' + P.muted + '" font-size="9" text-anchor="middle">' + bes[b].toFixed(2) + '</text>';
  }
  s += '</svg>';
  return s;
}
```

- [ ] **Step 5: bump mini-chart margins + aria at existing call sites**

In `initBS` and `initGreeksExp` mini-chart options: change `M: 30` → `M: 36` (tick labels need room) and add `aria: ch[0] + ' vs spot'` / `aria: ch[0] + ' vs implied σ'` respectively.

- [ ] **Step 6: run tests → PASS, then commit**

Run: `bash tools/verify.sh` → all PASS including the tick assertions.
Manual: every chart now shows numeric x/y tick labels; strike/vline labels sit in the top margin.
```bash
git add options-strategies.html tools/test-ui.js
git commit -m "feat(charts): numeric axis ticks on all line charts and payoff diagrams"
```

---

### Task 6: Tooltip module + crosshair on all line charts

**Files:** Modify: `options-strategies.html` (`<style>`; UI script: new tooltip/crosshair module; every `innerHTML = lineChartSVG(...)` call site)

- [ ] **Step 1: tooltip + sr-only CSS (append to `<style>`)**

```css
  .chart-tip{position:fixed;z-index:90;background:var(--card);border:1px solid var(--line2);border-radius:9px;
     padding:7px 10px;font-size:.76rem;pointer-events:none;box-shadow:0 6px 22px rgba(0,0,0,.28);min-width:110px}
  .chart-tip-row{display:flex;align-items:center;gap:7px;margin:2px 0;color:var(--muted)}
  .chart-tip-key{width:12px;height:3px;border-radius:2px;flex:none}
  .chart-tip-row b{margin-left:auto;color:var(--text);font-variant-numeric:tabular-nums;padding-left:10px}
  .chart-tip-head{color:var(--dim);font-size:.68rem;text-transform:uppercase;letter-spacing:.5px;margin-bottom:3px}
  .chart-hit{position:absolute;inset:0;cursor:crosshair}
  .chart-hit:focus-visible{outline:2px solid var(--accent);outline-offset:-2px;border-radius:10px}
  .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
```

- [ ] **Step 2: tooltip + crosshair JS module**

Insert after `lineChartSVG` (before `payoffSVG`):

```js
/* ---------- tooltip + crosshair ---------- */
var tipEl = null;
function tooltip(){
  if (!tipEl){ tipEl = document.createElement('div'); tipEl.className = 'chart-tip'; tipEl.style.display = 'none'; document.body.appendChild(tipEl); }
  return tipEl;
}
function showTip(x, y, rows){
  var t = tooltip();
  t.textContent = '';
  rows.forEach(function(r){
    if (r.head){
      var h = document.createElement('div'); h.className = 'chart-tip-head'; h.textContent = r.label; t.appendChild(h); return;
    }
    var div = document.createElement('div'); div.className = 'chart-tip-row';
    var key = document.createElement('span'); key.className = 'chart-tip-key'; key.style.background = r.color;
    var name = document.createElement('span'); name.textContent = r.label;
    var val = document.createElement('b'); val.textContent = r.value;
    div.appendChild(key); div.appendChild(name); div.appendChild(val); t.appendChild(div);
  });
  t.style.display = 'block';
  var w = t.offsetWidth, h2 = t.offsetHeight;
  t.style.left = Math.min(Math.max(8, x + 14), window.innerWidth - w - 8) + 'px';
  t.style.top = Math.min(Math.max(8, y - h2 - 10), window.innerHeight - h2 - 8) + 'px';
}
function hideTip(){ if (tipEl) tipEl.style.display = 'none'; }

function attachCrosshair(el, o){
  if (!el) return;
  var svg = el.querySelector('svg'); if (!svg) return;
  var W = o.W || 470, H = o.H || 300, M = o.M || 44;
  var R = chartRanges(o), x0 = R.x0, x1 = R.x1;
  var P = pal(), NS = 'http://www.w3.org/2000/svg';
  var cross = document.createElementNS(NS, 'line');
  cross.setAttribute('stroke', P.dim); cross.setAttribute('stroke-dasharray', '3 3'); cross.setAttribute('visibility', 'hidden');
  svg.appendChild(cross);
  var dotEls = o.series.map(function(se){
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('r', '3.5'); c.setAttribute('fill', se.color || P.call);
    c.setAttribute('stroke', P.surface); c.setAttribute('stroke-width', '2'); c.setAttribute('visibility', 'hidden');
    svg.appendChild(c); return c;
  });
  el.style.position = 'relative';
  var ov = document.createElement('div');
  ov.className = 'chart-hit'; ov.setAttribute('tabindex', '0');
  el.appendChild(ov);
  function X(x){ return M + (x - x0)/(x1 - x0) * (W - 2*M); }
  function Y(y){ return (H - M) - (y - R.y0)/(R.y1 - R.y0) * (H - 2*M); }
  function snap(dx){
    var best = null;
    o.series.forEach(function(se){ se.pts.forEach(function(p){ if (!best || Math.abs(p[0]-dx) < Math.abs(best[0]-dx)) best = p; }); });
    return best ? best[0] : null;
  }
  function show(bx, cx, cy){
    cross.setAttribute('x1', X(bx)); cross.setAttribute('x2', X(bx));
    cross.setAttribute('y1', M); cross.setAttribute('y2', H - M);
    cross.setAttribute('visibility', 'visible');
    var rows = [{ head: true, label: (o.fmtX || fmtN)(bx) }];
    o.series.forEach(function(se, i){
      var bp = null;
      se.pts.forEach(function(p){ if (!bp || Math.abs(p[0]-bx) < Math.abs(bp[0]-bx)) bp = p; });
      if (bp){
        if (dotEls[i]){ dotEls[i].setAttribute('cx', X(bp[0])); dotEls[i].setAttribute('cy', Y(bp[1])); dotEls[i].setAttribute('visibility', 'visible'); }
        var lbl = se.label || (o.legend && o.legend[i] ? o.legend[i].label : 'value');
        rows.push({ color: se.color || P.call, label: lbl, value: (o.fmtY || fmtN)(bp[1]) });
      }
    });
    showTip(cx, cy, rows);
  }
  function hide(){
    cross.setAttribute('visibility', 'hidden');
    dotEls.forEach(function(c){ c.setAttribute('visibility', 'hidden'); });
    hideTip();
  }
  ov.addEventListener('pointermove', function(ev){
    var r = svg.getBoundingClientRect();
    var dx = x0 + (((ev.clientX - r.left) * (W / r.width)) - M) / (W - 2*M) * (x1 - x0);
    var bx = snap(dx); if (bx == null) return;
    show(bx, ev.clientX, ev.clientY);
  });
  ov.addEventListener('pointerleave', hide);
  ov.addEventListener('focus', function(){
    var bx = snap((x0 + x1) / 2); if (bx == null) return;
    var r = el.getBoundingClientRect();
    show(bx, r.left + r.width/2, r.top + 24);
  });
  ov.addEventListener('blur', hide);
  ov.addEventListener('keydown', function(ev){ if (ev.key === 'Escape'){ hide(); ov.blur(); } });
}
function chartSummary(o){
  var R = chartRanges(o);
  var parts = ['Chart. X from ' + fmtN(R.x0) + ' to ' + fmtN(R.x1) + '; Y from ' + fmtN(R.y0) + ' to ' + fmtN(R.y1) + '.'];
  o.series.forEach(function(se, i){
    if (!se.pts || !se.pts.length) return;
    var lbl = se.label || (o.legend && o.legend[i] ? o.legend[i].label : 'series ' + (i+1));
    var last = se.pts[se.pts.length - 1];
    parts.push(lbl + ': ' + se.pts.length + ' points, last value ' + fmtN(last[1]) + ' at x ' + fmtN(last[0]) + '.');
  });
  return parts.join(' ');
}
function renderLineChart(el, o){
  if (!el) return;
  el.innerHTML = lineChartSVG(o);
  var sr = document.createElement('div');
  sr.className = 'sr-only'; sr.textContent = chartSummary(o);
  el.appendChild(sr);
  attachCrosshair(el, o);
}
```

- [ ] **Step 3: swap every `innerHTML = lineChartSVG(...)` call site to `renderLineChart(...)`**

Sites (match on the `$('...').innerHTML = lineChartSVG({` prefix):
1. `initBS` — `$('bs-price-chart').innerHTML = lineChartSVG({` → `renderLineChart($('bs-price-chart'), {` and close with `})` unchanged. Add `aria: 'Call and put prices vs spot'` to the options object.
2. `initBS` greek minis — restructure the loop (string concat can't attach events). Old:
```js
    var h = '';
    charts.forEach(function(ch){
      h += '<div><div style="font-size:.7rem;color:var(--dim);margin:2px 0">' + ch[0] + ' <span style="color:var(--muted)">(' + ch[2] + ')</span></div>' +
           lineChartSVG({ series: [{ pts: ch[1][0][0], color: ch[1][0][1] }, { pts: ch[1][1][0], color: ch[1][1][1] }],
             W: 240, H: 150, M: 36, legend: [{ color: '#4ea1ff', label: 'C' }, { color: '#2ecc71', label: 'P' }] }) + '</div>';
    });
    $('bs-greek-charts').innerHTML = h;
```
New:
```js
    var host = $('bs-greek-charts');
    host.innerHTML = '';
    charts.forEach(function(ch){
      var d = document.createElement('div');
      d.innerHTML = '<div style="font-size:.7rem;color:var(--dim);margin:2px 0">' + ch[0] + ' <span style="color:var(--muted)">(' + ch[2] + ')</span></div>';
      var c = document.createElement('div');
      renderLineChart(c, { series: [
          { pts: ch[1][0][0], color: pal().call, label: 'Call' },
          { pts: ch[1][1][0], color: pal().put, label: 'Put' }],
        W: 240, H: 150, M: 36, aria: ch[0] + ' vs spot',
        legend: [{ color: pal().call, label: 'C' }, { color: pal().put, label: 'P' }] });
      d.appendChild(c);
      host.appendChild(d);
    });
```
3. `initGreeksExp` — same restructure for its loop (its `$('greeks-exp').innerHTML = '<div class="mini-grid">' + h + '</div>'` becomes building divs inside a `mini-grid` wrapper), with series labels 'Call'/'Put', `M: 36`, `aria: ch[0] + ' vs implied σ'`.
4. `initTheta` — `$('theta-exp').innerHTML = lineChartSVG({` → `renderLineChart($('theta-exp'), {`; add series labels `Call`, `Put`, `Call intrinsic`, `Put intrinsic`; legend gains dash swatches: `legend: [{ color: pal().call, label: 'Call' }, { color: pal().put, label: 'Put' }, { color: pal().call, label: 'intrinsic', dash: '4 3' }]`; add `aria: 'Option price vs days to expiry'`.
5. `initIVSurface` — swap to `renderLineChart($('iv-surface'), {`, add `endLabels: true`, `aria: 'Implied volatility smile by strike'`, and give each series `label` = the same `Math.round(Ty*12) + 'm'` string used in the legend.
6. `initMC` convergence — `$('mc-conv').innerHTML = '<div ...>Running mean → BS (dashed)</div>' + lineChartSVG({...})` becomes:
```js
    $('mc-conv').innerHTML = '<div style="font-size:.7rem;color:var(--dim)">Running mean → BS (dashed)</div>';
    var mcConvHost = document.createElement('div');
    $('mc-conv').appendChild(mcConvHost);
    renderLineChart(mcConvHost, { series: [
        { pts: conv, color: pal().call, width: 1.8, label: 'MC running mean' },
        { pts: [[conv[0][0], bs], [last[0], bs]], color: pal().be, width: 1.6, dash: '5 3', label: 'Black–Scholes' }],
      W: 470, H: 200, M: 36, xLabel: 'number of paths', yLabel: 'MC price', aria: 'Monte Carlo convergence' });
```
7. `initHedge` — both charts: spot path chart (`renderLineChart` with series label 'spot', `aria: 'Simulated spot path'`) and P&L chart (series labels 'delta-hedged' / 'unhedged', legend as before, `aria: 'Hedged vs unhedged P&L'`).
8. `initBound` — swap to `renderLineChart($('bound-exp'), {`, series `label: 'exercise boundary'`, `aria: 'Early-exercise boundary over time'`. Keep `xmin/xmax/ymin/ymax` + `marks` as-is.
9. `initFD` — `$('fd-payoff').innerHTML = ... + lineChartSVG({...})` follows the same pattern as #6 (heading div + host div), series labels 'FD value' / 'intrinsic', `aria: 'Option value vs spot at today'`.

- [ ] **Step 4: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Run: `grep -c "renderLineChart(\$" options-strategies.html` → expect `>= 5`; `grep -c "innerHTML = lineChartSVG" options-strategies.html` → expect `0`.
Manual: hover any line chart — crosshair + tooltip follows, lists every series; Tab to a chart — focus ring + tooltip at mid-range; Esc dismisses.
```bash
git add options-strategies.html
git commit -m "feat(charts): crosshair + tooltip layer on all line charts, sr-only summaries"
```

---

### Task 7: Payoff diagram hover (strategy cards)

**Files:** Modify: `options-strategies.html` (`stratRedraw`)

- [ ] **Step 1: attach the crosshair after the spot dot is drawn**

In `stratRedraw`, after the block that positions `dot`/`vline` and before the final `out.textContent` line (~line 2145), insert:

```js
  attachCrosshair(chart, {
    series: [{ pts: curve.pts, color: pal().call, label: 'P&L at expiry' }],
    W: 470, H: 300, M: 44,
    xmin: curve.x0, xmax: curve.x1, ymin: curve.y0, ymax: curve.y1,
    fmtX: function(x){ return 'S = $' + fmtN(x); },
    fmtY: function(y){ return (y < 0 ? '−$' : '$') + fmtN(Math.abs(y)); }
  });
```

(The overlay is wiped on every redraw because `chart.innerHTML = payoffSVG(...)` replaces all children before the dot/vline/crosshair are re-appended — order matters, keep this insert after them.)

- [ ] **Step 2: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Manual: hover a strategy payoff chart — hairline + `S = $… → P&L $…` tooltip; the slider-driven spot dot still works.
```bash
git add options-strategies.html
git commit -m "feat(catalog): hover readout on payoff diagrams"
```

---

### Task 8: Heatmap sequential ramp + colorbar

**Files:** Modify: `options-strategies.html` (`fdHeatSVG`)

- [ ] **Step 1: rewrite the cell-fill and add a labeled colorbar**

In `fdHeatSVG` (~lines 1506–1537), start the function with `var P = pal();`. Replace the cell-render loop:
```js
  rows.forEach(function(r, ri){
    r.values.forEach(function(w, ci){
      var h = (w - mn)/(mx - mn);
      var hue = 215 - 215 * h;
      s += '<rect x="' + X(Sgrid[Math.min(ci*stepC, Sgrid.length-1)]).toFixed(1) + '" y="' + Y(r.tau).toFixed(1) + '" width="' + (cellW + 0.6).toFixed(1) + '" height="' + (cellH + 0.6).toFixed(1) + '" fill="hsl(' + hue + ',70%,45%)"/>';
    });
  });
```
with:
```js
  rows.forEach(function(r, ri){
    r.values.forEach(function(w, ci){
      s += '<rect x="' + X(Sgrid[Math.min(ci*stepC, Sgrid.length-1)]).toFixed(1) + '" y="' + Y(r.tau).toFixed(1) + '" width="' + (cellW + 0.6).toFixed(1) + '" height="' + (cellH + 0.6).toFixed(1) + '" fill="' + seqColor((w - mn)/(mx - mn)) + '"/>';
    });
  });
  // colorbar: vertical sequential ramp with min / mid / max labels
  s += '<defs><linearGradient id="fdgrad" x1="0" y1="1" x2="0" y2="0">' +
       '<stop offset="0" stop-color="' + P.seq[0] + '"/>' +
       '<stop offset="0.33" stop-color="' + P.seq[1] + '"/>' +
       '<stop offset="0.67" stop-color="' + P.seq[2] + '"/>' +
       '<stop offset="1" stop-color="' + P.seq[3] + '"/></linearGradient></defs>';
  var bx = W - M + 16;
  s += '<rect x="' + bx + '" y="' + M + '" width="10" height="' + (H - 2*M) + '" rx="2" fill="url(#fdgrad)"/>';
  s += '<text x="' + (bx+14) + '" y="' + (M+8) + '" fill="' + P.dim + '" font-size="8">' + fmtN(mx) + '</text>';
  s += '<text x="' + (bx+14) + '" y="' + (H/2+3) + '" fill="' + P.dim + '" font-size="8">' + fmtN((mn+mx)/2) + '</text>';
  s += '<text x="' + (bx+14) + '" y="' + (H-M) + '" fill="' + P.dim + '" font-size="8">' + fmtN(mn) + '</text>';
```
Also: the opening svg tag gains aria — `<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Option value heatmap with exercise boundary">`; the boundary path stroke `'#ffffff'` → `P.text`; the dashed chosen-S line stroke `'#0d1117'` → `P.text` with `stroke-dasharray="3 3"` (keep); the two caption texts fill `'#e6ebf5'` → `P.muted`.

- [ ] **Step 2: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Manual: FD explorer heatmap is a blue single-hue ramp (dark = low, light = high in dark mode; pale = low, deep blue = high in light), colorbar shows min/mid/max; no rainbow.
```bash
git add options-strategies.html
git commit -m "feat(fd): sequential blue heatmap ramp + labeled colorbar (replaces rainbow)"
```

---

### Task 9: Monte Carlo histogram — gaps, ticks, per-bin hover

**Files:** Modify: `options-strategies.html` (`initMC.draw`)

- [ ] **Step 1: rewrite the histogram block**

Replace the histogram string-building section (from `var bw = 280 / (bins + 1), hs = '';` through the `$('mc-hist').innerHTML = ...` assignment, ~lines 1747–1755) with:

```js
    var P = pal();
    var bw = 280 / (bins + 1), hs = '';
    [0, 0.5, 1].forEach(function(f){
      var yy = 180 - f * 150;
      hs += '<line x1="30" y1="' + yy + '" x2="310" y2="' + yy + '" stroke="' + P.grid + '"/>';
      hs += '<text x="26" y="' + (yy + 3) + '" fill="' + P.dim + '" font-size="8" text-anchor="end">' + Math.round(maxC * f) + '</text>';
    });
    for (var b2 = 0; b2 <= bins; b2++){
      var hh = counts[b2] / maxC * 150;
      hs += '<rect data-b="' + b2 + '" x="' + (30 + b2*bw + 1) + '" y="' + (180 - hh) + '" width="' + Math.max(1, bw - 2) + '" height="' + hh + '" fill="' + hexA(P.call, 0.75) + '"/>';
    }
    hs += '<line x1="30" y1="30" x2="30" y2="180" stroke="' + P.axis + '"/>';
    hs += '<line x1="30" y1="180" x2="310" y2="180" stroke="' + P.axis + '"/>';
    hs += '<text x="30" y="196" fill="' + P.dim + '" font-size="9">$0</text><text x="310" y="196" fill="' + P.dim + '" font-size="9" text-anchor="end">$' + fmtN(mx) + ' max</text>';
    $('mc-hist').innerHTML = '<div style="font-size:.7rem;color:var(--dim)">Payoff distribution (' + n.toLocaleString() + ' paths)</div>' +
      '<svg viewBox="0 0 320 200" role="img" aria-label="Histogram of simulated payoffs">' + hs + '</svg>';
    $('mc-hist').querySelectorAll('rect[data-b]').forEach(function(rc){
      var bi = +rc.getAttribute('data-b');
      rc.addEventListener('pointerenter', function(ev){
        showTip(ev.clientX, ev.clientY, [
          { head: true, label: '$' + fmtN(bi / bins * mx) + ' – $' + fmtN((bi + 1) / bins * mx) },
          { color: P.call, label: 'paths', value: String(counts[bi]) }]);
      });
      rc.addEventListener('pointerleave', hideTip);
    });
```
(The earlier `fill="rgba(78,161,255,.7)"` line is gone — bins now use `hexA(P.call, .75)` with 2px surface gaps and hover hit targets are the bins themselves.)

- [ ] **Step 2: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Manual: MC explorer — histogram has count ticks, payoff range labels, and per-bin hover tooltips.
```bash
git add options-strategies.html
git commit -m "feat(mc): histogram gaps, axis ticks, per-bin hover tooltips"
```

---

### Task 10: Aria + text summaries on remaining charts

**Files:** Modify: `options-strategies.html` (`treeSVG`, calendar `customSvg`, `stratRedraw`)

- [ ] **Step 1: treeSVG aria**

Old opening (~line 1478): `var s = '<svg viewBox="0 0 ' + W + ' ' + H + '">';` (in `treeSVG`)
New: `var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Binomial tree; red nodes mark optimal early exercise">';`

- [ ] **Step 2: calendar customSvg already has `role="img"` + `aria-label` — no change.** (Verify with grep, expected already present.)

- [ ] **Step 3: strategy payoff cards get an sr-only summary**

In `stratRedraw`, right after `chart.innerHTML = payoffSVG(curve, legs);` (~line 2099), insert:

```js
  var sr = document.createElement('div');
  sr.className = 'sr-only';
  sr.textContent = 'Payoff diagram. ' + netTxtSummary(legs, curve);
  chart.appendChild(sr);
```
And add this helper next to `fmtPL`:
```js
function netTxtSummary(legs, curve){
  var bes = breakevens(curve.pts);
  var ext = positionExtremes(legs);
  return 'Spot range $' + fmtN(curve.x0) + ' to $' + fmtN(curve.x1) +
    '. Breakevens: ' + (bes.length ? bes.map(function(b){ return '$' + b.toFixed(2); }).join(', ') : 'none') +
    '. Max profit ' + fmtPL(ext.maxProfit) + ', max loss ' + fmtPL(ext.maxLoss) + '.';
}
```
NOTE: this insert must appear AFTER `var net = netCashflow(legs);`/`ext` are computed in the function — if the insert point lands before them, move it below the `$('meta-' + st.id).innerHTML = ...` block instead (still inside `stratRedraw`).

- [ ] **Step 4: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Run: `grep -c 'role="img"' options-strategies.html` → expect `>= 6`; `grep -c "sr-only" options-strategies.html` → expect `>= 3`.
```bash
git add options-strategies.html
git commit -m "feat(a11y): aria labels + text summaries on tree, payoff, and strategy charts"
```

---

### Task 11: Hero stat tiles, chapter banners, heading anchors, back-to-top

**Files:** Modify: `options-strategies.html` (hero markup; `<style>`; footer; boot script)

- [ ] **Step 1: hero KPI markup → stat tiles**

Old (~lines 155–159):
```
  <div class="kpis">
    <div class="kpi"><b>10</b>interactive explorers</div>
    <div class="kpi"><b>20</b><span>payoff diagrams — 19 configurable + 1 illustrative</span></div>
    <div class="kpi"><b>3</b>American-options chapters</div>
  </div>
```
New:
```
  <div class="kpis">
    <div class="kpi"><b>10</b><span>interactive explorers</span></div>
    <div class="kpi"><b>20</b><span>payoff diagrams · 19 configurable + 1 illustrative</span></div>
    <div class="kpi"><b>3</b><span>American-option chapters</span></div>
  </div>
```

- [ ] **Step 2: CSS — stat tiles + banner-style chapter headers + anchors**

Replace the `.kpi` rules (~lines 30–32) and the `h2`/`section` rules (~lines 33–36):

```css
  .kpis{display:flex;gap:12px;flex-wrap:wrap;margin:22px 0 8px}
  .kpi{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 20px;min-width:150px}
  .kpi b{display:block;font-size:1.7rem;font-weight:700;color:var(--text);letter-spacing:-.5px}
  .kpi span{color:var(--muted);font-size:.78rem}
  section{margin:0 0 20px;scroll-margin-top:64px;border-top:1px solid var(--line);padding-top:34px}
  h2{font-size:1.65rem;letter-spacing:-.4px;margin:0 0 4px}
  .chap{color:var(--accent);font-size:.76rem;font-weight:700;text-transform:uppercase;letter-spacing:2.5px;margin:0 0 4px}
  .sec-sub{color:var(--muted);margin:4px 0 20px;max-width:1000px}
  .h-anchor{opacity:0;margin-left:8px;color:var(--dim);text-decoration:none;font-size:.75em;font-weight:400}
  h2:hover .h-anchor,.h-anchor:focus-visible{opacity:1}
```
(Delete the old `h2{...border-left:4px solid var(--accent);padding-left:12px...}` rule — banners replace the bar.)

- [ ] **Step 3: heading anchor JS + back-to-top**

Add to the boot script (before `initTheme();`):
```js
function initAnchors(){
  document.querySelectorAll('section[id] h2').forEach(function(h){
    var id = h.parentElement.id;
    var a = document.createElement('a');
    a.className = 'h-anchor'; a.href = '#' + id; a.textContent = '#';
    a.setAttribute('aria-label', 'Link to this section');
    h.appendChild(a);
  });
}
```
Call `initAnchors();` right after `initTheme();` in boot. In the footer (~line 973), append before `</div>`:
```
    <p><a href="#top">↑ Back to top</a></p>
```
And add `id="top"` to the `<body>` tag (~line 129): `<body id="top">`.

- [ ] **Step 4: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Manual: hero tiles are large-number stat tiles; chapters have hairline-top banners with accent eyebrows; hovering an h2 shows a `#` anchor; footer has back-to-top.
```bash
git add options-strategies.html
git commit -m "feat(layout): hero stat tiles, chapter banners, heading anchors, back-to-top"
```

---

### Task 12: Sidebar TOC with scroll-spy

**Files:** Modify: `options-strategies.html` (wrap/layout markup; `<style>`; boot script)

- [ ] **Step 1: restructure the wrap into sidebar + main**

Old (~lines 178–180):
```
  <!-- ============ CH 1 · PRIMER ============ -->
  <section id="primer">
```
New:
```
  <div class="layout">
  <aside class="side">
    <nav class="side-toc" id="side-toc" aria-label="Chapters">
      <a href="#primer">1 · Math primer</a>
      <a href="#bs">2 · Black–Scholes</a>
      <a href="#greeks">3 · The Greeks</a>
      <a href="#iv">4 · Implied volatility</a>
      <a href="#numerics">5 · Numerical methods</a>
      <a href="#hedging">6 · Delta hedging</a>
      <a href="#amer-1">7 · American I</a>
      <a href="#amer-2">8 · American II</a>
      <a href="#amer-3">9 · American III</a>
      <a href="#execution">10 · Execution</a>
      <a href="#catalog">11 · Strategy catalog</a>
      <a href="#appendix">A · Appendix</a>
    </nav>
  </aside>
  <div class="main">
  <!-- ============ CH 1 · PRIMER ============ -->
  <section id="primer">
```
And close the wrapper: old (~lines 971–975):
```
  <footer>
    <p>Self-contained HTML — no network needed. The mathematical core (<code>/*P-CORE*/</code>) is pure JavaScript, unit-tested
    (Black–Scholes against published values, IV round-trips, tree convergence, parity, Monte Carlo).</p>
    <p><a href="#top">↑ Back to top</a></p>
  </footer>
</div>
```
New:
```
  <footer>
    <p>Self-contained HTML — no network needed. The mathematical core (<code>/*P-CORE*/</code>) is pure JavaScript, unit-tested
    (Black–Scholes against published values, IV round-trips, tree convergence, parity, Monte Carlo).</p>
    <p><a href="#top">↑ Back to top</a></p>
  </footer>
  </div><!-- /main -->
  </div><!-- /layout -->
</div>
```

- [ ] **Step 2: layout CSS + hide inline TOC on wide screens**

Append to `<style>`:
```css
  .layout{display:grid;grid-template-columns:225px minmax(0,1fr);gap:30px;align-items:start}
  .side{position:sticky;top:64px;max-height:calc(100vh - 84px);overflow:auto;padding:34px 0 20px}
  .side-toc a{display:block;padding:5px 10px;border-left:2px solid var(--line);color:var(--muted);
     font-size:.79rem;text-decoration:none;border-radius:0 6px 6px 0}
  .side-toc a:hover{color:var(--text);background:var(--card)}
  .side-toc a.active{color:var(--accent);border-left-color:var(--accent);font-weight:600;background:var(--card)}
  @media (min-width:1100px){.toc{display:none}}
  @media (max-width:1099px){.layout{display:block}.side{display:none}}
  .main{min-width:0}
```

- [ ] **Step 3: scroll-spy JS**

Boot script, before `initTheme();`:
```js
function initScrollSpy(){
  var links = Array.prototype.slice.call(document.querySelectorAll('#side-toc a'));
  if (!links.length || !('IntersectionObserver' in window)) return;
  var map = {};
  links.forEach(function(a){ map[a.getAttribute('href').slice(1)] = a; });
  var obs = new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if (en.isIntersecting){
        links.forEach(function(a){ a.classList.remove('active'); });
        var a = map[en.target.id]; if (a) a.classList.add('active');
      }
    });
  }, { rootMargin: '-15% 0px -75% 0px' });
  Object.keys(map).forEach(function(id){ var s = document.getElementById(id); if (s) obs.observe(s); });
}
```
Call `initScrollSpy();` after `initAnchors();` in boot.

- [ ] **Step 4: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Run: `grep -c 'side-toc\|class="layout"\|initScrollSpy' options-strategies.html` → expect `>= 5`.
Manual: ≥1100px — sticky sidebar, active chapter highlights while scrolling, inline TOC card hidden; narrow — sidebar gone, TOC card back.
```bash
git add options-strategies.html
git commit -m "feat(layout): sticky sidebar TOC with scroll-spy on wide screens"
```

---

### Task 13: Catalog grouping + filter row

**Files:** Modify: `options-strategies.html` (catalog section markup; `STRATEGIES`; `buildStrategyCard`; boot; `<style>`)

- [ ] **Step 1: `group` field on every strategy**

Add to each `STRATEGIES` entry (after the `view:` line):
- `group:'dir'` — long-call, short-call, long-put, short-put, bull-call-spread, bear-put-spread
- `group:'inc'` — covered-call, protective-put, collar, calendar
- `group:'vol'` — long-straddle, short-straddle, long-strangle, short-strangle, iron-condor, iron-butterfly, call-butterfly, backspread
- `group:'arb'` — box, conversion

Example: `{ id:'long-call',  name:'Long Call',  view:'Bullish', group:'dir',`

- [ ] **Step 2: catalog markup — filter row + group containers**

Old (~line 926): `    <div class="grid" id="cards"></div>`
New:
```
    <div class="filter-row" id="cat-filter" role="group" aria-label="Filter strategies">
      <button class="fchip active" data-f="all">All</button>
      <button class="fchip" data-f="bull">Bullish</button>
      <button class="fchip" data-f="bear">Bearish</button>
      <button class="fchip" data-f="neutral">Neutral</button>
      <button class="fchip" data-f="vol">Volatility</button>
      <button class="fchip" data-f="arb">Arbitrage</button>
    </div>
    <div id="cards">
      <div class="cat-group" data-g="dir"><h3 class="group-h">Directional</h3><div class="grid" id="g-dir"></div></div>
      <div class="cat-group" data-g="inc"><h3 class="group-h">Income &amp; hedging</h3><div class="grid" id="g-inc"></div></div>
      <div class="cat-group" data-g="vol"><h3 class="group-h">Volatility</h3><div class="grid" id="g-vol"></div></div>
      <div class="cat-group" data-g="arb"><h3 class="group-h">Arbitrage</h3><div class="grid" id="g-arb"></div></div>
    </div>
```

- [ ] **Step 3: `buildStrategyCard` targets the group grid + tags the card**

In `buildStrategyCard`, replace both `$('cards').appendChild(cc);` (custom branch) and `$('cards').appendChild(card);` with:
```js
    $(('g-' + st.group) ).appendChild(cc);   // custom branch — variable is named cc there
```
and respectively:
```js
  card.setAttribute('data-view', st.view);
  $('g-' + st.group).appendChild(card);
```
Also in the custom branch: `cc.setAttribute('data-view', st.view);` before appending.

- [ ] **Step 4: filter logic + CSS**

Boot script:
```js
function initCatalogFilter(){
  var row = $('cat-filter'); if (!row) return;
  row.addEventListener('click', function(ev){
    var b = ev.target.closest('button'); if (!b) return;
    row.querySelectorAll('button').forEach(function(x){ x.classList.toggle('active', x === b); });
    var f = b.getAttribute('data-f');
    document.querySelectorAll('#cards .card').forEach(function(c){
      var v = (c.getAttribute('data-view') || '').toLowerCase();
      c.style.display = (f === 'all' || v.indexOf(f) >= 0) ? '' : 'none';
    });
    document.querySelectorAll('.cat-group').forEach(function(g){
      var any = Array.prototype.some.call(g.querySelectorAll('.card'), function(c){ return c.style.display !== 'none'; });
      g.style.display = any ? '' : 'none';
    });
  });
}
```
Call `initCatalogFilter();` in boot (before the `STRATEGIES.forEach(buildStrategyCard);` line is fine — it binds to the row, not the cards).

CSS (append to `<style>`):
```css
  .filter-row{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 20px}
  .fchip{background:var(--card);border:1px solid var(--line2);color:var(--muted);border-radius:20px;
     padding:5px 14px;font-size:.78rem;cursor:pointer;font-family:inherit}
  .fchip:hover{color:var(--text);border-color:var(--accent)}
  .fchip.active{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
  .group-h{font-size:1.02rem;margin:26px 0 12px;display:flex;align-items:center;gap:12px;color:var(--text)}
  .group-h::after{content:"";flex:1;height:1px;background:var(--line)}
```

- [ ] **Step 5: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Run: `grep -c "group:'" options-strategies.html` → expect `20`; `grep -c 'data-f=' options-strategies.html` → expect `6`.
Manual: filter row shows/hides cards by outlook; empty groups disappear; "All" restores; card colors unchanged by filtering.
```bash
git add options-strategies.html
git commit -m "feat(catalog): four strategy groups + outlook filter row"
```

---

### Task 14: Callout/chip icons, print CSS, reduced motion, focus rings

**Files:** Modify: `options-strategies.html` (`<style>`; chip markup in `buildStrategyCard` + legend)

- [ ] **Step 1: chips get symbolic icons (never color alone)**

In `buildStrategyCard`, the chip span is built as `'<span class="chip ' + chipCls + '">' + st.view + '</span>'`. Add an icon map above `buildStrategyCard`:
```js
var CHIP_ICONS = { bull: '▲ ', bear: '▼ ', neutral: '■ ', vol: '◆ ' };
```
and change the chip markup to `'<span class="chip ' + chipCls + '">' + (CHIP_ICONS[chipCls] || '') + st.view + '</span>'`.
Same for the custom branch: `'<span class="chip neutral">■ ' + st.view + '</span>'`.

- [ ] **Step 2: callout labels gain icons (CSS only)**

Update the `::before` rules (~lines 96–99):
```css
  .why::before{content:"?  why · ";color:var(--violet);font-weight:700;text-transform:uppercase;letter-spacing:.6px;font-size:.72rem}
  .tryit::before{content:"▶  try it · ";color:var(--put);font-weight:700;text-transform:uppercase;letter-spacing:.6px;font-size:.72rem}
```

- [ ] **Step 3: focus rings + reduced motion + print**

Append to `<style>`:
```css
  :focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
  @media (prefers-reduced-motion: reduce){
    html{scroll-behavior:auto}
    *,*::before,*::after{transition:none !important;animation:none !important}
  }
  @media print{
    :root,:root[data-theme="dark"]{
      color-scheme:light;
      --bg:#fff; --bg2:#fff; --card:#fff; --card2:#f5f5f4;
      --line:#ddd; --line2:#bbb; --text:#111; --muted:#444; --dim:#777;
      --accent:#2a78d6; --accent2:#1c5cab; --put:#1baf7a; --be:#eda100;
      --violet:#4a3aa7; --red:#e34948; --seq0:#cde2fb; --seq1:#6da7ec; --seq2:#256abf; --seq3:#104281;
    }
    header,.side,.toc,.filter-row,.slider-wrap,details.cfg,#theme-toggle,.h-anchor{display:none !important}
    details > div,details > .sol-body,details > .cfg-body{display:block !important}
    details.sol summary{pointer-events:none}
    .layout{display:block}
    section{break-inside:auto;border-top:none}
    .card{break-inside:avoid}
  }
```
(The print block re-declares light tokens so charts — which read `pal()` at draw time — still print legibly: before printing, the toggle handler isn't needed because CSS print vars only affect print rendering; SVG fills were baked at draw time, so note in the commit that print uses the drawn palette with light-token chrome.)

- [ ] **Step 4: verify + commit**

Run: `bash tools/verify.sh` → all PASS.
Run: `grep -c "prefers-reduced-motion\|@media print\|focus-visible\|CHIP_ICONS" options-strategies.html` → expect `>= 5`.
Manual: Tab through nav/filters/cards — visible rings; print preview — light, controls hidden, solutions expanded.
```bash
git add options-strategies.html
git commit -m "feat(a11y): chip icons, callout icons, focus rings, reduced-motion, print sheet"
```

---

### Task 15: Final verification + anti-pattern review

**Files:** Modify: `options-strategies.html` (only if a check fails)

- [ ] **Step 1: full harness**

Run: `bash tools/verify.sh` → 16 core PASS + `JS SYNTAX OK` + UI checks PASS + `VERIFY OK`. If anything fails, fix and re-run before continuing.

- [ ] **Step 2: re-validate the shipped palette**

Extract the chart hexes actually in the CSS and re-run the dataviz validator:
```bash
cd /tmp/claude-1000/bundled-skills/2.1.220/9d8500e67204d4fb92623f409a3f197a/dataviz
node scripts/validate_palette.js "#2a78d6,#1baf7a,#eda100,#4a3aa7,#e34948" --mode light
node scripts/validate_palette.js "#3987e5,#199e70,#c98500,#9085e9,#e66767" --mode dark
```
Expected: ALL CHECKS PASS both modes (light keeps the documented aqua/yellow contrast WARN — mitigated by legends + direct labels + ticks per the relief rule).

- [ ] **Step 3: P-CORE integrity**

Run: `git diff HEAD~15 --stat -- options-strategies.html` and confirm via `sed -n '/P-CORE-START/,/P-CORE-END/p' options-strategies.html | md5sum` equals the baseline hash (record it in Task 0 Step 5 output: `sed -n '/P-CORE-START/,/P-CORE-END/p' options-strategies.html | md5sum` — compare against the value from before any edits; retrieve via `git show HEAD~15:options-strategies.html | sed -n '/P-CORE-START/,/P-CORE-END/p' | md5sum`). Expected: identical hashes.

- [ ] **Step 4: dataviz anti-pattern checklist** (confirm each — no code change expected; if one trips, fix it)

- No dual-axis chart anywhere (payoff P&L and Greeks are separate charts) ✓
- No recolor-on-filter (catalog filter only shows/hides) ✓
- ≤ 3 categorical series per chart; IV surface uses ordered blue ramp for maturity ✓
- No rainbow sequential (heatmap = single-hue blue) ✓
- Profit/loss use status green/red with icons/text elsewhere; identity (call/put) uses blue/aqua ✓
- Legends on every ≥2-series chart; single-series charts (boundary, spot path, histogram) have no legend box ✓
- No number on every point — only ticks + selective labels (breakevens, strikes, end labels) ✓
- Gridlines solid hairlines; dashes reserved for strike/zero/intrinsic/boundary semantics ✓
- Tooltip is an enhancement — ticks, legends, pills, sr-only summaries carry values without it ✓
- Hit targets: full-plot overlay (line charts) and whole bins (histogram) ✓
- Hero/stat tiles: proportional figures, system sans, no `tabular-nums` on `.kpi b` ✓

- [ ] **Step 5: manual smoke list (record results)**

- Theme toggle flips page + charts; persists across reload; respects OS preference on first visit
- Sidebar scroll-spy highlights current chapter; hidden < 1100px
- Catalog filter + groups; calendar card illustrative-only (no config panel)
- One tooltip per chart family (line, payoff, histogram)
- Print preview: light, controls hidden, solutions expanded
- Reduced-motion: `prefers-reduced-motion` disables smooth scroll (DevTools emulation)
- Corrections spot-check: Ch 4.1 σ₀ text, Ch 7.3 $52.56, Ch 7.4 proof, KPI "19 configurable + 1 illustrative", nav Execution link

- [ ] **Step 6: final commit**

```bash
git add -A
git commit -m "chore: final verification — harness green, palette validated, P-CORE untouched" || true
```

---

## Self-review notes (done at plan time)

- **Spec coverage:** §1.1–1.4 → Task 1; §1.5–1.8 → Task 2 (incl. 9.3 note); §2 → Tasks 3, 4, 14; §3.1 ticks → Task 5; §3.2 crosshair → Task 6; §3.3 payoff → Tasks 5+7; §3.4 heatmap → Task 8; §3.5 histogram → Task 9; §3.6 IV end-labels → Task 5 (engine) + Task 6 step 3.5 (enable); §3.7 aria/summaries → Tasks 5, 6, 10; §3.8 theta dash legend → Task 6 step 3.4; §4 hero → 11; §4 sidebar → 12; §4 banners → 11; §4 catalog → 13; §4 anchors/back-to-top → 11; §4 print/reduced-motion/focus → 14; §5 verification → 0 + 15.
- **Type consistency:** `pal()` keys (call, accent2, put, be, violet, red, green, crit, text, muted, dim, grid, axis, surface, seq[0..3]) are identical in Task 3 definition, Task 0 test PAL map, and every later use. `niceTicks` returns `{ticks, step}` — used that way in Tasks 5 and asserted in test-ui. `renderLineChart(el, o)` / `attachCrosshair(el, o)` signatures consistent between Task 6 definition and all call-site swaps incl. Task 7. `netTxtSummary(legs, curve)` defined and called with the same args in Task 10.
