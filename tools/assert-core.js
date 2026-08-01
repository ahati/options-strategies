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
