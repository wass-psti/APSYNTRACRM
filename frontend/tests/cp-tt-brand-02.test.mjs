/** CP-TT-BRAND-02 / CP-CRM-LOGO-02: the logo, and TimeTracker's own look with its phone layouts. */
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
test('TimeTracker keeps its own indigo look; the phone file holds layouts only',()=>{
 const phone='frontend/apps/TimeTracker/time-tracker-phone.css';
 assert.ok(STYLE_SOURCES.includes(phone));
 assert.match(read(phone).replace(/\/\*[\s\S]*?\*\//g,'').trim(),/^@media \(max-width: 720px\)/);assert.doesNotMatch(read(phone),/#[0-9a-f]{3,8}\s*[;!]/i);
 assert.match(read('frontend/settings-experience.css'),/--ttr-accent:#4c37c8/);
 assert.match(read('frontend/apps/TimeTracker/time-tracker-reference-shell.css'),/tt-page-banner-waves/);
});
test('phone tables keep their headers as labels on every value',()=>{
 const css=read('frontend/apps/TimeTracker/time-tracker-phone.css');
 assert.match(css,/content: attr\(data-label\)/);
 assert.match(read('frontend/time-tracker-reference-pages.js'),/data-label="'\+esc\(headerText\(headers\[i\]\)\)/);
 assert.match(read('frontend/apps/TimeTracker/ui/components/TimeTrackerOverview.js'),/"data-label": headers\[cellIndex\]/);
});
test('each page has its banner artwork',()=>{
 for(const name of ['waves','overview','clock','employees','log','ot','leave','reports','calendar','hours','team','monitor','gps'])
  assert.ok(existsSync(new URL('../assets/tt-banners/'+name+'.svg',import.meta.url)),name);
});
