/** CP-TT-BRAND-02 / CP-CRM-LOGO-02: logo colours in TimeTracker and its phone layouts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {STYLE_SOURCES} from '../../scripts/priority5-style-manifest.mjs';
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8');

test('the logo is the A with a white outline and no dark tile',()=>{
 const svg=read('frontend/apsyntra-logo.svg');
 assert.match(svg,/stroke="#fff" stroke-width="29"/);
 assert.doesNotMatch(svg,/<rect/);
 for(const colour of ['#7c4dff','#1fddb0','#1e8bff'])assert.ok(svg.includes(colour),colour);
});
test('TimeTracker no longer uses its old indigo and beige',()=>{
 const sources=STYLE_SOURCES.filter(path=>/time-tracker|TimeTracker/.test(path));
 assert.ok(sources.includes('frontend/apps/TimeTracker/time-tracker-brand.css'));
 for(const path of sources)assert.doesNotMatch(read(path),/#(?:4f3fb8|4c37c8|5036c8|4f43b1|4a3cc4|f6f4f1|faf8f6)\b/i,path);
 const pages=read('frontend/settings-experience.css');
 assert.match(pages,/--ttr-time:#7c4dff;--ttr-on-time:#14b892/);
});
test('phone tables keep their headers as labels on every value',()=>{
 const css=read('frontend/apps/TimeTracker/time-tracker-brand.css');
 assert.match(css,/content: attr\(data-label\)/);
 assert.match(read('frontend/time-tracker-reference-pages.js'),/data-label="'\+esc\(headerText\(headers\[i\]\)\)/);
 assert.match(read('frontend/apps/TimeTracker/ui/components/TimeTrackerOverview.js'),/"data-label": headers\[cellIndex\]/);
});
test('each page icon exists; the old wave artwork is gone',()=>{
 for(const name of ['overview','clock','employees','log','ot','leave','reports','calendar','hours','team','monitor','gps'])
  assert.match(read('frontend/assets/tt-banners/'+name+'.svg'),/viewBox="0 0 56 56"/,name);
 assert.equal(existsSync(new URL('../assets/tt-banners/waves.svg',import.meta.url)),false);
});
