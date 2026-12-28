import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const source = read("frontend/global-search.js");
const host = read("frontend/global-search-react-host.js");
const component = read("frontend/apps/CrmShell/ui/GlobalSearchPalette.tsx");
const styles = read("frontend/apps/CrmShell/ui/styles.css");
const mount = read("frontend/apps/CrmShell/ui/mount.js");
const build = read("scripts/build-global-search-react-host.mjs");
const packageJson = JSON.parse(read("package.json"));
const tsconfig = read("tsconfig.json");
const cloudflare = read("scripts/package-cloudflare-assets.mjs");
const workflow = read(".github/workflows/apsyntra-frontend.yml");
const browser = read("scripts/cp-crm-global-search-02a-browser.mjs");

test("Global Search React presentation uses the shared React, TypeScript and shadcn foundation", () => {
  assert.match(component, /from "react"/);
  assert.match(component, /from "\.\.\/\.\.\/\.\.\/react\/ui\/AppIcon"/);
  assert.match(component, /from "\.\.\/\.\.\/\.\.\/react\/ui\/Button"/);
  assert.match(component, /AppIcon name=/);
  assert.match(component, /data-result-type/);
  assert.match(component, /role="dialog"/);
  assert.match(component, /role="listbox"/);
  assert.match(component, /role="option"/);
  assert.match(component, /aria-activedescendant/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML|innerHTML/);
  assert.doesNotMatch(
    component,
    /fetch\(|XMLHttpRequest|WebSocket|localStorage|sessionStorage/,
  );
  assert.match(
    mount,
    /mountReactHost\(container, GlobalSearchPalette, props\)/,
  );
  assert.match(mount, /import "\.\/styles\.css"/);
});

test("the React host loads its versioned stylesheet before the self-contained bundle", () => {
  assert.match(host, /global-search-react-host\.css/);
  assert.match(host, /global-search-react-host\.js/);
  assert.match(host, /await loadGlobalSearchReactStylesheet\(container\)/);
  assert.match(host, /stylesheetPromise/);
  assert.match(build, /tailwindcss\(\)/);
  assert.match(build, /codeSplitting: false/);
  assert.match(build, /minify: "oxc"/);
  assert.match(
    build,
    /The production bundle must include React and contain no unresolved React imports/,
  );
  assert.match(
    build,
    /entry:\s*resolve\(root,\s*"frontend\/apps\/CrmShell\/ui\/mount\.js"\)/,
    "The Vite build must use the host entry point that imports the palette stylesheet.",
  );
  assert.match(build, /assert\.match\(\s*mountSource/);
  assert.match(build, /componentSource/);
  assert.match(
    build,
    /assert\.doesNotMatch\(componentSource, \/dangerouslySetInnerHTML\/\)/,
  );
});

test("the controller preserves the existing search engine and native fallback", () => {
  assert.match(
    source,
    /import \{mountGlobalSearchReactHost\} from '\.\/global-search-react-host\.js\?v=cp-native-application-discovery-01a'/,
  );
  assert.match(source, /void mountGlobalSearchReactHost\(reactRoot/);
  assert.match(source, /fallbackBackdrop\.dataset\.globalSearchReactFallback/);
  assert.match(source, /if\(reactActive\)updateReact\(\)/);
  assert.match(
    source,
    /buildGlobalSearchResults\(query,\{boards,navigation,records\}\)/,
  );
  assert.match(source, /event\.key==='ArrowDown'\|\|event\.key==='ArrowUp'/);
  assert.match(source, /event\.key==='Enter'/);
  assert.match(source, /event\.key==='Escape'/);
  assert.match(
    source,
    /if\(active===input\)\{event\.preventDefault\(\);closeButton\.focus\(\);\}/,
  );
  assert.match(
    source,
    /else if\(active===closeButton\)\{event\.preventDefault\(\);input\.focus\(\);\}/,
  );
  assert.match(source, /serial!==requestSerial/);
  assert.match(
    source,
    /setTimeout\(\(\)=>\{debounceHandle=null;void runSearch\(\);\},180\)/,
  );
  assert.match(
    source,
    /else if\(!restoreFocus\)doc\.activeElement\?\.blur\?\.\(\);/,
  );
  assert.doesNotMatch(
    source,
    /\.innerHTML\s*=|insertAdjacentHTML|document\.write|eval\(/,
  );
});

test("the stylesheet uses prefixed Tailwind utilities without global Preflight", () => {
  assert.match(
    styles,
    /@import "tailwindcss\/theme\.css" layer\(theme\) prefix\(tw\)/,
  );
  assert.match(
    styles,
    /@import "tailwindcss\/utilities\.css" layer\(utilities\) prefix\(tw\)/,
  );
  assert.match(styles, /@source "\.\.\/\.\.\/\.\.\/react\/ui"/);
  assert.match(styles, /@source "\.\/GlobalSearchPalette\.tsx"/);
  assert.doesNotMatch(styles, /@import "tailwindcss\/index\.css"/);
  assert.match(styles, /data-aps-monday-theme="dark"/);
  assert.match(styles, /max-width: 640px/);
  assert.match(styles, /prefers-reduced-motion/);
  assert.match(styles, /prefers-contrast/);
  assert.match(styles, /forced-colors/);
});

test("the self-contained bundle is built and shipped with the Cloudflare runtime", () => {
  const cachedBuilder = read("scripts/build-hosts-if-changed.mjs");
  for (const name of ["prebuild", "predev", "pretest"]) {
    assert.match(packageJson.scripts[name], /build:global-search-react|build:hosts:cached/);
  }
  assert.equal(
    packageJson.scripts["build:global-search-react"],
    "node scripts/build-global-search-react-host.mjs",
  );
  assert.match(tsconfig, /frontend\/apps\/CrmShell\/ui\/\*\*\/\*\.tsx/);
  assert.match(cachedBuilder, /build-global-search-react-host\.mjs/);
  assert.match(cloudflare, /runCachedHostBuilds/);
  assert.match(
    cloudflare,
    /frontend\/apps\/CrmShell\/ui\/generated\/global-search-react-host\.js/,
  );
  assert.match(
    cloudflare,
    /frontend\/apps\/CrmShell\/ui\/generated\/global-search-react-host\.css/,
  );
});

test("the frontend workflow runs the dedicated Chromium interaction acceptance", () => {
  assert.match(
    workflow,
    /Verify CRM Global Search React presentation and browser interactions/,
  );
  assert.match(workflow, /cp-crm-global-search-02a-browser\.mjs/);
  assert.match(browser, /viewportWidths/);
  assert.match(browser, /focusRestored/);
});
