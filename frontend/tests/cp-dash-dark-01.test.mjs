// CP-DASH-DARK-01 / CP-CRM-DARK-X-01: dashboard apps in one tone, and the
// near-black dark theme (palette + adapter for hard-coded light styles).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseColor,backgroundClass,textClass,borderClass,gradientClass,shadowClass,isNeutral,hueName,HUES} from '../dark-adapter.js';
import {STYLE_BUNDLE} from '../../scripts/priority5-style-manifest.mjs';
import {generateStyleBundle} from '../../scripts/build-priority5-styles.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const c=v=>parseColor(v);

test('dashboard apps use one purple/blue tone, a per-app symbol and the name beside it',()=>{
 const app=read('../app.js');
 const apps=app.slice(app.indexOf('function dashboardApps(){'),app.indexOf('function dashboardBoardResults('));
 assert.match(apps,/'<a class="dash-app" href="'/);
 assert.doesNotMatch(apps,/dash-tone-/,'no per-tile colour cycling');
 assert.match(apps,/sidebarIcon\(app\.icon\)/,'each app keeps its own symbol');
 assert.match(apps,/<span class="dash-app-name">'\+e\(app\.label\)/);
 const css=read('../overview-experience.css');
 assert.doesNotMatch(css,/dash-tone-/);
 assert.match(css,/#app \.aps-overview \.dash-app \{ --tone: var\(--dash-accent\); \}/);
 assert.match(css,/--dash-line:#2f3336; --dash-surface:#16181c; --dash-ink:#e7e9ea; --dash-muted:#8b9198/);
 const routing=read('../workspace-application-routing.js');
 for(const [id,icon] of [['timetracker','clock'],['frt','wallet'],['fueltrack','fuel'],['tradelink','link'],['talkbox','message-square'],['orders','clipboard-list']])
  assert.match(routing,new RegExp(`${id}: "${icon}"`),`${id} has its own symbol`);
});

test('colour parsing covers computed formats',()=>{
 assert.deepEqual(c('rgb(255, 255, 255)'),{r:255,g:255,b:255,a:1});
 assert.equal(c('rgba(0, 0, 0, 0)').a,0);
 assert.equal(Math.round(c('color(srgb 0.5 0.5 0.5)').r),128);
 assert.ok(c('oklch(0.97 0.01 250)').r>240);
 assert.ok(c('oklab(0.5 0 0)'));
 assert.equal(c('transparent'),null);
 assert.equal(c('lab(50 0 0)'),null,'unknown formats are left alone');
});

test('light surfaces map onto the near-black scale; accents and small tints are kept',()=>{
 assert.equal(backgroundClass(c('rgb(255, 255, 255)')),'aps-dk-s1','white card -> #16181c');
 assert.equal(backgroundClass(c('rgb(245, 246, 248)')),'aps-dk-s0','light grey page -> black');
 assert.equal(backgroundClass(c('rgb(229, 231, 235)')),'aps-dk-s2');
 assert.equal(backgroundClass(c('rgb(148, 163, 184)')),'aps-dk-s3');
 assert.equal(backgroundClass(c('rgb(220, 252, 231)')),'aps-dk-t-green','pastel status -> dark tint');
 assert.equal(backgroundClass(c('rgb(254, 226, 226)')),'aps-dk-t-red');
 assert.equal(backgroundClass(c('rgb(37, 99, 235)')),null,'saturated buttons kept');
 assert.equal(backgroundClass(c('rgb(250, 204, 21)')),null);
 assert.equal(backgroundClass(c('rgba(255, 255, 255, 0.2)')),null,'faint overlays kept');
 assert.equal(backgroundClass(c('rgb(38, 39, 43)')),'aps-dk-s1','charcoal panels join the scale');
 assert.equal(backgroundClass(c('rgb(30, 31, 35)')),'aps-dk-s0');
 assert.equal(backgroundClass(c('rgb(38, 39, 43)'),{large:false}),null,'small charcoal chips keep their shade');
 assert.equal(backgroundClass(c('rgb(42, 42, 58)'),{large:false}),null,'small accent-tinted icon wells keep their tint');
 assert.equal(backgroundClass(c('rgb(0, 0, 0)')),null);
});

test('text, borders, gradients and rings',()=>{
 assert.equal(textClass(c('rgb(31, 41, 55)')),'aps-dk-i1','slate text is neutral, not blue');
 assert.equal(textClass(c('rgb(107, 114, 128)')),'aps-dk-i2');
 assert.equal(textClass(c('rgb(22, 101, 52)')),'aps-dk-c-green');
 assert.equal(textClass(c('rgb(81, 69, 200)')),'aps-dk-c-indigo','accent purple stays purple');
 assert.equal(textClass(c('rgb(255, 255, 255)')),null);
 assert.equal(borderClass(c('rgb(229, 231, 235)')),'aps-dk-b1');
 assert.equal(borderClass(c('rgb(187, 247, 208)')),'aps-dk-bh-green');
 assert.equal(borderClass(c('rgb(37, 99, 235)')),null);
 assert.equal(gradientClass('linear-gradient(135deg, rgb(243, 246, 253) 0%, rgb(255, 255, 255) 60%)'),'aps-dk-s1');
 assert.equal(gradientClass('linear-gradient(90deg, rgb(37, 99, 235), rgb(124, 58, 237))'),null,'brand gradients kept');
 assert.equal(shadowClass('rgb(229, 231, 235) 0px 0px 0px 1px inset'),'aps-dk-shr');
 assert.equal(shadowClass('rgba(16, 24, 40, 0.1) 0px 1px 3px 0px'),null);
 assert.ok(isNeutral(c('rgb(100, 116, 139)')));
 assert.ok(!isNeutral(c('rgb(220, 252, 231)')));
 assert.deepEqual(HUES.map(h=>h),['red','orange','amber','green','teal','blue','indigo','pink']);
 assert.equal(hueName(245),'indigo');assert.equal(hueName(221),'blue');
});

test('adapter is class-only, dark-only and wired from the theme module',()=>{
 const js=read('../dark-adapter.js');
 assert.doesNotMatch(js,/\.style\.|setAttribute\('style'|cssText|insertRule|innerHTML|fetch\(|localStorage/,'no inline styles, markup or network');
 assert.match(js,/html\.dataset\.apsMondayTheme==='dark'/);
 assert.match(js,/clearAll\(\)/,'light mode removes every tag');
 assert.match(js,/SKIP_SELECTOR='\[data-aps-dark-skip\],\.leaflet-container/,'maps and opt-outs are skipped');
 const ui=read('../monday-inspired-ui.js');
 assert.match(ui,/import \{startDarkAdapter\} from '\.\/dark-adapter\.js\?v=cp-dash-dark-01-20261205';/);
 assert.match(ui,/startDarkAdapter\(document, \{cssHref: new URL\('\.\/dark-adapter\.css\?v=cp-dash-dark-01-20261205', import\.meta\.url\)\.href\}\);/);
});

test('near-black palette is the final dark token set and the bundle carries the adapter rules',()=>{
 const css=read('../dark-simplified-system.css');
 for(const token of ['--x-bg: #000000;','--x-surface: #16181c;','--x-line: #2f3336;','--x-ink: #e7e9ea;','--x-muted: #8b9198;','--x-accent: #a69cf5;',
  '--crm-dark-canvas: var(--x-bg);','--crm-native-panel: var(--x-surface);','--uv-surface: var(--x-surface);','--sm-border: var(--x-line);'])
  assert.ok(css.includes(token),token);
 assert.doesNotMatch(css,/!important|@keyframes|@import/);
 const adapter=read('../dark-adapter.css');
 const indented=adapter.trimEnd().split('\n').map(line=>line?'  '+line:line).join('\n');
 assert.ok(css.includes(indented),'bundle copy matches frontend/dark-adapter.css');
 assert.match(adapter,/\.aps-dk-s1:is\(#aps-dk,\*\):is\(#aps-dk,\*\):is\(#aps-dk,\*\) \{ background-color: var\(--x-surface, #16181c\); \}/);
 assert.doesNotMatch(adapter,/!important/);
 assert.equal(readFileSync(STYLE_BUNDLE,'utf8'),generateStyleBundle());
 const tt=read('../apps/TimeTracker/time-tracker-reference-shell.css');
 assert.match(tt,/--tt-shell-bg: #000000; --tt-shell-surface: #16181c;/);
});

test('light !important surfaces have dark counterparts; print output stays white',()=>{
 assert.match(read('../tradelink-reference-ui.css'),/html\[data-aps-monday-theme="dark"\] \.tl-reference-portal \.tl-reference-totals \.tl-ref-total-discount\{background:var\(--tl-ui-soft,#16181c\)!important;border-color:var\(--tl-ui-border,#2f3336\)!important/);
 assert.match(read('../tradelink-reference-ui.css'),/tl-reference-document-filter-tabs>button\[aria-current="true"\]\{background:rgba\(139,124,246,\.16\)!important/);
 assert.match(read('../fueltrack-v3-application.css'),/html\[data-aps-monday-theme="dark"\] #app \.ft3-signed-status-rejected\{background:rgba\(248,81,73,\.16\)!important/);
 assert.match(read('../styles.css'),/html\[data-aps-monday-theme="dark"\] \.tt-log-map-unavailable/);
 assert.match(read('../tradelink-application.css'),/@media print\{/);
 assert.doesNotMatch(read('../tradelink-ui-refresh.css'),/data-aps-monday-theme/,'refresh stylesheet stays light-only');
});
