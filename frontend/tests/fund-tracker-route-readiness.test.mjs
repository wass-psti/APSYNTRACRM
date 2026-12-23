import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

test('Fund Tracker native navigation never publishes a new view with the previous signed snapshot', () => {
  const start = app.indexOf("state.frtFinanceView=selectedRecord?'tracker':frtRoute.view;");
  const end = app.indexOf(" if(parts[0]==='time-tracker'){", start);
  assert.ok(start >= 0 && end > start);
  const route = app.slice(start, end);
  assert.match(route, /await loadFRTFinance\(/);
  assert.doesNotMatch(route.slice(0, route.indexOf('await loadFRTFinance')), /\brender\s*\(/);
  const load = app.slice(app.indexOf('async function loadFRTFinance('), app.indexOf('// Reuse the existing signed collaboration contracts'));
  assert.match(load, /state\.frtFinanceBusy=true;[\s\S]*?if\(!preserveCurrent\)\{[\s\S]*?state\.frtFinance=null/);
  assert.match(load, /state\.frtFinanceBusy=false;renderBackground\(\)/);
});


test('explicit refresh retains the signed snapshot and selected detail while revalidating in the background',()=>{
 const start=app.indexOf('async function loadFRTFinance(');
 const end=app.indexOf('// Reuse the existing signed collaboration contracts',start);
 const load=app.slice(start,end);
 assert.match(load,/\{background=false\}=\{\}/);
 assert.match(load,/const preserveCurrent=background&&state\.frtFinance\?\.status==='PASS'/);
 assert.match(load,/state\.frtFinanceScopeKey===identity\+'\|'\+workspace/);
 assert.match(load,/if\(!preserveCurrent\)\{[\s\S]*?state\.frtFinanceDetailRevision\+\+/);
 assert.match(load,/if\(preserveCurrent\)renderBackground\(\);else render\(\)/);
 const refresh=app.slice(app.indexOf("case 'frt-finance-refresh':"),app.indexOf("case 'frt-finance-company':"));
 assert.match(refresh,/loadFRTFinance\([\s\S]*?\{background:true\}\)/);
});
