import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const moduleSource = readFileSync('frontend/application-shell-dom.js', 'utf8');
const html = "<!doctype html>\n<html lang=\"en\">\n<head><meta charset=\"utf-8\"><title>CRM Sidebar scroll preservation acceptance</title></head>\n<body>\n  <div class=\"shell\">\n    <aside class=\"aps-sidebar\">\n      <div class=\"sidebar-nav-scroll\" style=\"height:100px;overflow-y:auto\">\n        <div style=\"height:700px\">\n          <a class=\"nav-link\" href=\"#/boards\">Boards</a>\n          <a class=\"nav-link\" href=\"#/settings\">Settings</a>\n        </div>\n      </div>\n    </aside>\n    <header class=\"breadcrumb\"><strong>Overview</strong></header>\n    <a class=\"top-avatar\"></a>\n    <main class=\"main-content\">Overview content</main>\n  </div>\n  <script type=\"module\">\n    import { updateExistingApplicationShell } from '/application-shell-dom.js';\n    const shell = document.querySelector('.shell');\n    const sidebarMarkup = () =>\n      '<aside class=\"aps-sidebar\"><div class=\"sidebar-nav-scroll\" style=\"height:100px;overflow-y:auto\">' +\n      '<div style=\"height:700px\"><a class=\"nav-link\" href=\"#/boards\">Boards</a>' +\n      '<a class=\"nav-link\" href=\"#/settings\">Settings</a></div></div></aside>';\n    const originalScroll = shell.querySelector('.sidebar-nav-scroll');\n    originalScroll.scrollTop = 160;\n    const beforeReplacement = originalScroll.scrollTop;\n    updateExistingApplicationShell({\n      existing: shell,\n      renderedSidebarSignature: 'initial',\n      sidebarSignature: 'changed',\n      renderSidebar: sidebarMarkup,\n      selectedNavigation: 'boards',\n      breadcrumb: 'Boards',\n      avatarMarkup: '<span>AB</span>',\n      body: '<p>Boards content</p>'\n    });\n    const replacementScroll = shell.querySelector('.sidebar-nav-scroll');\n    const afterReplacement = replacementScroll.scrollTop;\n    replacementScroll.scrollTop = 90;\n    updateExistingApplicationShell({\n      existing: shell,\n      renderedSidebarSignature: 'changed',\n      sidebarSignature: 'changed',\n      renderSidebar: sidebarMarkup,\n      selectedNavigation: 'settings',\n      breadcrumb: 'Settings',\n      avatarMarkup: '<span>CD</span>',\n      body: '<p>Settings content</p>'\n    });\n    window.__sidebarScrollResult = {\n      beforeReplacement,\n      afterReplacement,\n      afterSameSidebarRefresh: shell.querySelector('.sidebar-nav-scroll').scrollTop,\n      sameSidebarNodeRetained: replacementScroll === shell.querySelector('.sidebar-nav-scroll'),\n      activeRoute: shell.querySelector('.nav-link[aria-current=\"page\"]')?.getAttribute('href'),\n      breadcrumb: shell.querySelector('.breadcrumb strong')?.textContent,\n      content: shell.querySelector('.main-content')?.textContent\n    };\n  </script>\n</body>\n</html>";
const server = createServer((req, res) => {
  if (req.url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  if (req.url === '/application-shell-dom.js') {
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
    res.end(moduleSource);
    return;
  }
  res.writeHead(404);
  res.end('not found');
});
const executablePath = process.env.CHROME_BIN;
if (!executablePath) throw new Error('CHROME_BIN must identify the hosted Chromium executable');
const browser = await chromium.launch({ headless: true, executablePath, args: ['--no-sandbox'] });
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  await page.waitForFunction(() => window.__sidebarScrollResult !== undefined);
  const result = await page.evaluate(() => window.__sidebarScrollResult);
  assert.equal(result.beforeReplacement, 160);
  assert.equal(result.afterReplacement, 160, 'sidebar replacement must restore the prior navigation scroll position');
  assert.equal(result.afterSameSidebarRefresh, 90, 'same-sidebar refresh must preserve the current navigation scroll position');
  assert.equal(result.sameSidebarNodeRetained, true);
  assert.equal(result.activeRoute, '#/settings');
  assert.equal(result.breadcrumb, 'Settings');
  assert.equal(result.content, 'Settings content');
  console.log('CP_CRM_SIDEBAR_SCROLL_PRESERVATION_CHROMIUM_PASS ' + JSON.stringify(result));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
