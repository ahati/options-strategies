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

// ---- tick math + chart builders ----
const t = niceTicks(0, 10, 4);
ok(t.ticks.join(',') === '0,2.5,5,7.5,10', 'niceTicks(0,10) -> 2.5 steps');
ok(fmtTick(2.5, 2.5) === '2.5', 'fmtTick keeps step decimals (2.5 not 3)');
ok(fmtTick(5, 1) === '5' && fmtTick(0.25, 0.25) === '0.25', 'fmtTick integer & fractional steps');
ok(fmtN(12345) === '12,345' && fmtN(3.14159) === '3.14' && fmtN(0.000123) !== '—', 'fmtN formats');
const svg = lineChartSVG({ series: [{ pts: [[0,0],[5,10],[10,4]], color: '#3987e5' }], aria: 'test chart' });
ok(svg.indexOf('role="img"') >= 0 && svg.indexOf('aria-label="test chart"') >= 0, 'lineChartSVG aria');
ok((svg.match(/text-anchor="end"/g) || []).length >= 3, 'lineChartSVG emits y tick labels');
ok((svg.match(/text-anchor="middle"/g) || []).length >= 3, 'lineChartSVG emits x tick labels');
const svg2 = lineChartSVG({ series: [{ pts: [[0,0],[10,10]] }], vlines: [{ x: 5, label: 'K' }] });
ok(/y="3[0-9]"/.test(svg2), 'vline label sits in top margin (no x-tick collision)');
const legs = [{ type:'call', strike:100, premium:5, qty:1 }];
const curve = curveData(legs);
const psvg = payoffSVG(curve, legs);
ok(psvg.indexOf('role="img"') >= 0, 'payoffSVG aria');
ok((psvg.match(/text-anchor="end"/g) || []).length >= 3, 'payoffSVG emits y tick labels');
ok((psvg.match(/text-anchor="middle"/g) || []).length >= 3, 'payoffSVG emits x tick labels');
console.log(fails === 0 ? 'ALL UI CHECKS PASS' : fails + ' UI FAILURES');
process.exit(fails ? 1 : 0);
