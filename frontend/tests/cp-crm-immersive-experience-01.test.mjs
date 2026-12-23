import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STYLE_SOURCES, STYLE_BUNDLE } from "../../scripts/priority5-style-manifest.mjs";
const app = readFileSync("frontend/app.js", "utf8");
const css = readFileSync("frontend/immersive-overview.css", "utf8");
const bundle = readFileSync(STYLE_BUNDLE, "utf8");
test("immersive Overview preserves existing renderer and action contracts", () => {
 const start=app.indexOf("function overview(){"), end=app.indexOf("function boardsPage(){",start), renderer=app.slice(start,end);
 assert.ok(start>=0 && end>start);
 for(const text of ['data-overview-design data-immersive="true"','overview-immersive-kicker','overview-immersive-art','data-action="refresh"','data-action="new-board"','dashboardSearch()','dashboardApps()','boardCard)']) assert.ok(renderer.includes(text),text);
 assert.ok(renderer.includes("state.boards.filter(board=>!isStandaloneApplicationBoard(board))"));
});
test("immersive CSS is last in manifest and present in deterministic bundle",()=>{
 assert.equal(STYLE_SOURCES.at(-1),"frontend/immersive-overview.css");
 assert.ok(css.includes('#app .aps-overview[data-immersive="true"]'));
 assert.ok(bundle.includes('/* frontend/immersive-overview.css */'));
 assert.ok(bundle.endsWith(css.trimEnd()+"\n"));
 assert.ok(!css.includes("position:fixed"));
});
test("immersive hero welcome actions retain 44px touch targets",()=>{
 assert.ok(css.includes('#app .aps-overview[data-immersive="true"] .overview-hero .head-actions button{min-height:44px;'));
});
test("Overview first paint is stable while responsive styling and reduced-motion support remain",()=>{
 for(const token of ["prefers-reduced-motion:reduce","max-width:640px",'data-aps-monday-theme="dark"']) assert.ok(css.includes(token),token);
 assert.ok(!css.includes("apsyntra-rise-in"),"staggered section entrance animation is removed");
 assert.ok(!css.includes("apsyntra-orbit-reveal"),"hero artwork entrance animation is removed");
 assert.ok(css.includes(".overview-hero-art{display:block"),"hero artwork remains visible in the first frame");
 assert.ok(css.includes("transition:transform 240ms"),"interactive hover transitions remain available");
});
