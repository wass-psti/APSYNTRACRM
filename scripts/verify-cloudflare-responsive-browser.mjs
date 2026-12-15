import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { USE_TIME_NOW_BUTTON_MARKUP } from '../frontend/tradelink/use-time-now-button-markup.js';

const base = String(process.argv[2] || 'http://127.0.0.1:8791').replace(/\/+$/, '');
// Only the predeployment baseline checks an older, already-hosted release.
// Local candidate and postdeployment verification always require the new matrix.
const mode = process.argv[3];
assert.ok(mode === undefined || mode === '--pre-deployment-baseline', 'Unknown responsive acceptance mode');
const preDeploymentBaseline = mode === '--pre-deployment-baseline';
const sanitizeAuthDiagnosticText = value => String(value || '')
  .replace(/([?&](?:access_token|refresh_token|token|code|invite_token|invitation_token)=)[^&\\s"'<>]+/gi, '$1[redacted]')
  .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi, '[redacted-email]');
const executablePath = process.env.CHROME_BIN;
assert.ok(executablePath, 'CHROME_BIN must point to an installed Chromium browser');

const browser = await chromium.launch({
  headless: true,
  executablePath,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  const viewports = [
    { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
    { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ];

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.deviceScaleFactor,
      isMobile: viewport.isMobile,
      hasTouch: viewport.hasTouch,
    });
    const page = await context.newPage();
    const authPageErrors = [];
    page.on('pageerror', error => authPageErrors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') authPageErrors.push(message.text());
    });
    page.on('requestfailed', request => {
      if (request.url().includes('/frontend/')) {
        authPageErrors.push('REQUEST_FAILED ' + request.url() + ' ' + (request.failure()?.errorText || 'unknown'));
      }
    });
    page.on('response', response => {
      if (response.status() >= 400 && response.url().includes('/frontend/')) {
        authPageErrors.push('HTTP_' + response.status() + ' ' + response.url());
      }
    });
    const response = await page.goto(base + '/APSYNTRACRM/', { waitUntil: 'domcontentloaded' });
    assert.equal(response?.status(), 200, viewport.name + ' CRM entry must return HTTP 200');
    try {
      await page.locator('#app .aps-auth-v2').waitFor({ state: 'visible', timeout: 20000 });
      await page.locator('#app .aps-auth-v2 #login-form input#email[type="email"]').waitFor({
        state: 'visible',
        timeout: 20000,
      });
    } catch (error) {
      const diagnostic = await page.evaluate(() => ({
        pathname: location.pathname,
        title: document.title,
        authRootCount: document.querySelectorAll('#app .aps-auth-v2').length,
        authForms: Array.from(document.querySelectorAll('#app .aps-auth-v2 form')).map(form => ({
          id: form.id,
          visible: !!(form.getClientRects().length && getComputedStyle(form).visibility !== 'hidden'),
          fields: Array.from(form.querySelectorAll('input')).map(input => ({
            id: input.id,
            name: input.name,
            type: input.type,
            visible: !!(input.getClientRects().length && getComputedStyle(input).visibility !== 'hidden'),
            hasValue: Boolean(input.value),
          })),
        })),
      }));
      console.error('RESPONSIVE_AUTH_DIAGNOSTIC ' + JSON.stringify({
        viewport: viewport.name,
        error: sanitizeAuthDiagnosticText(error.message),
        pageErrors: authPageErrors.map(sanitizeAuthDiagnosticText),
        ...diagnostic,
      }));
      throw error;
    }

    const layout = await page.evaluate(() => ({
      title: document.title,
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body?.scrollWidth ?? document.documentElement.scrollWidth,
      viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
      loginFormVisible: !!document.querySelector('#app .aps-auth-v2 #login-form input#email'),
      signInVisible: Array.from(document.querySelectorAll('button'))
        .some(button => /sign in to workspace/i.test(button.textContent ?? '')),
    }));

    assert.equal(layout.title, 'APSYNTRA CRM — Workspace');
    assert.match(layout.viewportMeta, /width=device-width/i);
    assert.ok(layout.documentWidth <= layout.viewportWidth + 1,
      viewport.name + ' CRM document has horizontal overflow: ' + JSON.stringify(layout));
    assert.ok(layout.bodyWidth <= layout.viewportWidth + 1,
      viewport.name + ' CRM body has horizontal overflow: ' + JSON.stringify(layout));
    assert.ok(layout.signInVisible, viewport.name + ' sign-in action must remain visible');

    console.log('PASS ' + viewport.name + ' CRM entry ' +
      viewport.width + 'x' + viewport.height + ', document width ' + layout.documentWidth);
    await context.close();
  }


  // CP-CRM-FE-RESP-01A: exercise the real bundled shell styles independently
  // of authentication, using the same topbar structure rendered by app.js.
  const topbarFixture = (theme, includeRoleTabs, includeOjtSwitch) => {
    const roleTabs = includeRoleTabs
      ? '<div class="application-role-tabs" aria-label="Application sections">' +
        '<button type="button" class="application-role-tab" aria-selected="true">Application</button>' +
        '<button type="button" class="application-role-tab" aria-selected="false">Role Configuration</button>' +
        '</div>'
      : '';
    const ojtSwitch = includeOjtSwitch
      ? '<button type="button" class="secondary" data-action="ojt-app-switch" aria-label="Switch intern">Intern · Switch intern</button>'
      : '';
    return '<!doctype html>' +
      '<html lang="en" data-aps-monday-theme="' + theme + '">' +
      '<head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<link rel="stylesheet" href="' + base + '/APSYNTRACRM/frontend/apsyntra-styles.bundle.css">' +
      '</head><body><div id="app"><div class="shell">' +
      '<aside class="aps-sidebar"><div class="sidebar-brand-wrap">' +
      '<a class="brand" href="#/overview">APSYNTRA CRM</a></div>' +
      '<nav class="nav-list" aria-label="Primary navigation">' +
      '<a class="nav-link" href="#/overview">Dashboard</a>' +
      '<a class="nav-link" href="#/boards">Boards</a></nav></aside>' +
      '<main class="main"><header class="topbar" aria-label="Application header">' +
      '<div class="breadcrumb"><span>Workspace</span><span aria-hidden="true">›</span>' +
      '<strong>Order Intake</strong>' + roleTabs + '</div>' +
      '<div class="top-actions">' +
      '<button type="button" class="aps-global-search-trigger" hidden aria-label="Search APSYNTRA CRM"></button>' +
      '<span class="top-pill"><span class="online-dot"></span> Secure session</span>' +
      '<button type="button" class="aps-sync" data-sync-state="synchronized" aria-label="Workspace synchronization status" title="Workspace synchronization status">' +
      '<span class="aps-sync-orbit" aria-hidden="true"></span><span class="aps-sync-caption">Synchronized</span></button>' +
      ojtSwitch +
      '<div class="aps-monday-top-tools">' +
      '<button type="button" class="aps-monday-top-icon" aria-label="Board activity history">A</button>' +
      '<button type="button" class="aps-monday-top-icon" aria-label="Notifications">N</button>' +
      '</div><a href="#/settings" class="avatar top-avatar" aria-label="Account">LS</a>' +
      '</div></header><div class="main-content"><h1>Order Intake</h1>' +
      '<p>Responsive shell acceptance fixture.</p></div></main></div></div></body></html>';
  };

  const shellPage = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  // The Worker is mounted under /APSYNTRACRM/ and has no root favicon route.
  // Intercept Chromium's automatic favicon probe so it cannot pollute the
  // top-bar fixture's browser-error assertions.
  await shellPage.route('**/favicon.ico', route => route.fulfill({ status: 204, body: '' }));
  const shellErrors = [];
  shellPage.on('pageerror', error => shellErrors.push(error.message));
  shellPage.on('console', message => {
    if (message.type() === 'error') shellErrors.push(message.text());
  });
  shellPage.on('requestfailed', request => {
    if (request.url().includes('apsyntra-styles.bundle.css')) {
      shellErrors.push('stylesheet request failed: ' + request.failure()?.errorText);
    }
  });
  await shellPage.goto(base + '/APSYNTRACRM/', { waitUntil: 'domcontentloaded' });
  shellErrors.length = 0;

  const topbarThemes = ['light', 'dark'];
  const topbarWidths = [320, 375, 390, 768, 837, 1024, 1280, 1440];
  for (const theme of topbarThemes) {
    for (const includeRoleTabs of [false, true]) {
      for (const includeOjtSwitch of [false, true]) {
        await shellPage.setContent(topbarFixture(theme, includeRoleTabs, includeOjtSwitch), {
          waitUntil: 'networkidle',
        });
        await shellPage.waitForFunction(() =>
          getComputedStyle(document.querySelector('.topbar')).display !== 'none'
        );

        const widths = includeRoleTabs
          ? [837, 1024, 1280, 1440]
          : topbarWidths;
        for (const width of widths) {
          await shellPage.setViewportSize({ width, height: 900 });
          const layout = await shellPage.evaluate(() => {
            const topbar = document.querySelector('.topbar');
            const actions = topbar?.querySelector('.top-actions');
            const breadcrumb = topbar?.querySelector('.breadcrumb');
            const sessionPill = actions?.querySelector('.top-pill');
            const syncButton = actions?.querySelector('.aps-sync');
            const syncCaption = syncButton?.querySelector('.aps-sync-caption');
            const syncCaptionRect = syncCaption?.getBoundingClientRect();
            const ojtSwitch = actions?.querySelector('[data-action="ojt-app-switch"]');
            const ojtSwitchRect = ojtSwitch?.getBoundingClientRect();
            const topbarRect = topbar?.getBoundingClientRect();
            const actionsRect = actions?.getBoundingClientRect();
            const breadcrumbRect = breadcrumb?.getBoundingClientRect();
            const controls = Array.from(
              actions?.querySelectorAll('.aps-sync, .aps-monday-top-icon, .top-avatar, [data-action="ojt-app-switch"]') ?? []
            ).map(element => {
              const rect = element.getBoundingClientRect();
              return {
                label: element.getAttribute('aria-label') || element.title || element.className,
                visible: getComputedStyle(element).display !== 'none' && rect.width > 0 && rect.height > 0,
                insideTopbar: !!topbarRect &&
                  rect.left >= topbarRect.left - 1 &&
                  rect.right <= topbarRect.right + 1 &&
                  rect.top >= topbarRect.top - 1 &&
                  rect.bottom <= topbarRect.bottom + 1,
              };
            });
            const roleTabs = breadcrumb?.querySelector('.application-role-tabs');
            let roleTabAccess = null;
            if (roleTabs) {
              roleTabs.scrollLeft = roleTabs.scrollWidth;
              const lastTab = roleTabs.querySelector('.application-role-tab:last-child');
              const tabsRect = roleTabs.getBoundingClientRect();
              const lastRect = lastTab?.getBoundingClientRect();
              roleTabAccess = {
                width: roleTabs.clientWidth,
                insideBreadcrumb: !!breadcrumbRect &&
                  tabsRect.left >= breadcrumbRect.left - 1 &&
                  tabsRect.right <= breadcrumbRect.right + 1,
                lastTabReachable: !!lastRect &&
                  lastRect.left >= tabsRect.left - 1 &&
                  lastRect.right <= tabsRect.right + 1,
              };
            }
            return {
              viewportWidth: innerWidth,
              documentWidth: document.documentElement.scrollWidth,
              bodyWidth: document.body.scrollWidth,
              topbarWidth: topbar?.clientWidth ?? 0,
              topbarScrollWidth: topbar?.scrollWidth ?? 0,
              sessionPillDisplay: sessionPill ? getComputedStyle(sessionPill).display : 'missing',
              syncCaptionWidth: syncCaptionRect?.width ?? 0,
              syncCaptionHeight: syncCaptionRect?.height ?? 0,
              syncAccessibleLabel: Boolean(syncButton?.getAttribute('aria-label') || syncButton?.title),
              ojtSwitchWidth: ojtSwitchRect?.width ?? 0,
              ojtSwitchAccessibleLabel: Boolean(ojtSwitch?.getAttribute('aria-label')),
              ojtSwitchIconContent: ojtSwitch ? getComputedStyle(ojtSwitch, '::before').content : 'missing',
              breadcrumbWidth: breadcrumb?.clientWidth ?? 0,
              breadcrumbRight: breadcrumbRect?.right ?? 0,
              actionsLeft: actionsRect?.left ?? 0,
              actionsRight: actionsRect?.right ?? 0,
              topbarRight: topbarRect?.right ?? 0,
              breadcrumbPrefixVisible: Array.from(breadcrumb?.querySelectorAll(':scope > span') ?? [])
                .some(element => getComputedStyle(element).display !== 'none'),
              currentRouteVisible: !!breadcrumb?.querySelector(':scope > strong') &&
                getComputedStyle(breadcrumb.querySelector(':scope > strong')).display !== 'none',
              controls,
              roleTabAccess,
            };
          });

          assert.ok(layout.documentWidth <= width + 1,
            theme + ' ' + width + 'px global shell document overflow: ' + JSON.stringify(layout));
          assert.ok(layout.bodyWidth <= width + 1,
            theme + ' ' + width + 'px global shell body overflow: ' + JSON.stringify(layout));
          assert.ok(layout.topbarScrollWidth <= layout.topbarWidth + 1,
            theme + ' ' + width + 'px topbar content overflow: ' + JSON.stringify(layout));
          assert.ok(layout.breadcrumbWidth > 0 && layout.currentRouteVisible,
            theme + ' ' + width + 'px current route breadcrumb must remain visible');
          assert.ok(layout.breadcrumbRight <= layout.actionsLeft + 1,
            theme + ' ' + width + 'px breadcrumb and top actions must not overlap: ' + JSON.stringify(layout));
          assert.ok(layout.actionsRight <= layout.topbarRight + 1,
            theme + ' ' + width + 'px top actions must remain inside the topbar: ' + JSON.stringify(layout));
          assert.equal(layout.sessionPillDisplay === 'none', width <= 1100,
            theme + ' ' + width + 'px informational session pill must follow the compact breakpoint');
          if (width <= 1100) {
            assert.ok(layout.syncCaptionWidth <= 1 && layout.syncCaptionHeight <= 1 && layout.syncAccessibleLabel,
              theme + ' ' + width + 'px compact synchronization control must retain its accessible label: ' + JSON.stringify(layout));
          } else {
            assert.ok(layout.syncCaptionWidth > 1,
              theme + ' ' + width + 'px full synchronization status must remain visible at desktop widths');
          }
          assert.ok(layout.controls.length === (includeOjtSwitch ? 5 : 4) &&
            layout.controls.every(control => control.visible && control.insideTopbar),
            theme + ' ' + width + 'px interactive topbar controls must remain visible and contained: ' + JSON.stringify(layout));
          if (includeOjtSwitch) {
            assert.ok(layout.ojtSwitchAccessibleLabel && layout.ojtSwitchWidth > 0,
              theme + ' ' + width + 'px OJT switch must retain its accessible label: ' + JSON.stringify(layout));
            if (width <= 1300) {
              assert.ok(layout.ojtSwitchWidth <= 96,
                theme + ' ' + width + 'px OJT switch must yield width to other topbar controls: ' + JSON.stringify(layout));
            }
          }
          if (includeOjtSwitch && width <= 600) {
            assert.ok(layout.ojtSwitchWidth <= 30 && layout.ojtSwitchIconContent !== 'none',
              theme + ' ' + width + 'px OJT switch must remain a compact labeled control: ' + JSON.stringify(layout));
          }
          if (width <= 600) {
            assert.equal(layout.breadcrumbPrefixVisible, false,
              theme + ' ' + width + 'px workspace prefix should yield to the current route label');
          }
          if (layout.roleTabAccess) {
            assert.ok(layout.roleTabAccess.width > 0 &&
              layout.roleTabAccess.insideBreadcrumb &&
              layout.roleTabAccess.lastTabReachable,
              theme + ' ' + width + 'px application role tabs must remain reachable: ' + JSON.stringify(layout));
          }
          console.log('PASS global topbar ' + theme + ' ' + width + 'px' +
            (includeRoleTabs ? ' with application role tabs' : '') +
            (includeOjtSwitch ? ' with OJT switch' : ''));
        }
      }
    }
  }
  assert.deepEqual(shellErrors, [], 'Global topbar fixture must not produce browser errors');
  await shellPage.close();


  if (preDeploymentBaseline) {
    console.log('BASELINE ONLY: TradeLink new button appearance is required on candidate and postdeployment Worker, not the previous hosted release.');
  } else {
    // CP-TL-USE-TIME-UI-01: actual bundled styles with the shared React-generated
    // native button. This disposable fixture has no authenticated data or RPCs.
    const reviewPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await reviewPage.route('**/favicon.ico', route => route.fulfill({ status: 204, body: '' }));
    await reviewPage.goto(base + '/APSYNTRACRM/', { waitUntil: 'domcontentloaded' });
    const reviewButton = (attrs) => USE_TIME_NOW_BUTTON_MARKUP.replace('data-tl-use-time-props=""', () => attrs);
    for (const theme of ['light', 'dark']) {
      for (const width of [390, 1440]) {
        await reviewPage.setViewportSize({ width, height: 900 });
        await reviewPage.setContent('<!doctype html><html data-aps-monday-theme="' + theme + '">' +
          '<head><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<link rel="stylesheet" href="' + base + '/APSYNTRACRM/frontend/apsyntra-styles.bundle.css"></head>' +
          '<body><div id="app"><main class="aps-app-reference"><section class="aps-tradelink-app tl-reference-portal">' +
          '<div class="tl-reference-approval-stage"><div class="tl-reference-approval-timestamp">' +
          '<input aria-label="Review timestamp" disabled value="Not yet validated">' +
          reviewButton('id="review-active" data-action="tradelink-document-review-stage" data-stage="primary"') +
          reviewButton('id="review-disabled" disabled aria-disabled="true"') +
          reviewButton('id="review-hidden" hidden disabled') +
          '</div></div><div class="tl-ref-actions-menu" popover="manual" id="review-menu">' +
          reviewButton('id="review-menu-active" class="primary" data-action="tradelink-document-review-stage" data-stage="secondary"') +
          '</div></section></main></div></body></html>', { waitUntil: 'load' });
        await reviewPage.locator('#review-menu').evaluate(node => node.showPopover());
        const appearance = await reviewPage.evaluate(() => {
          const snapshot = (id) => {
            const node = document.getElementById(id);
            const style = getComputedStyle(node);
            return { background: style.backgroundColor, color: style.color, cursor: style.cursor,
              display: style.display, height: node.getBoundingClientRect().height,
              width: node.getBoundingClientRect().width, disabled: node.disabled,
              icon: getComputedStyle(node, '::before').content };
          };
          const active = snapshot('review-active');
          const menu = snapshot('review-menu-active');
          const disabled = snapshot('review-disabled');
          const hidden = snapshot('review-hidden');
          let events = 0;
          document.getElementById('app').addEventListener('click', event => {
            if (event.target.closest('[data-tl-use-time-now]')) events++;
          });
          document.getElementById('review-disabled').click();
          document.getElementById('review-active').click();
          return { active, menu, disabled, hidden, events, viewport: innerWidth,
            documentWidth: document.documentElement.scrollWidth };
        });
        for (const control of [appearance.active, appearance.menu]) {
          assert.equal(control.background, 'rgb(37, 99, 235)');
          assert.equal(control.color, 'rgb(255, 255, 255)');
          assert.equal(control.cursor, 'pointer');
          assert.ok(!control.disabled && control.height >= 44 && control.width > 0);
          assert.notEqual(control.icon, 'none');
        }
        assert.ok(appearance.disabled.disabled && appearance.disabled.background !== appearance.active.background);
        assert.equal(appearance.disabled.cursor, 'not-allowed');
        assert.equal(appearance.hidden.display, 'none');
        assert.equal(appearance.events, 1, 'native disabled control must not delegate a click');
        assert.ok(appearance.documentWidth <= appearance.viewport + 1, JSON.stringify(appearance));
        await reviewPage.locator('#review-menu').evaluate(node => node.hidePopover());
        await reviewPage.locator('#review-active').hover();
        assert.equal(await reviewPage.locator('#review-active').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(29, 78, 216)');
        await reviewPage.keyboard.press('Tab');
        await reviewPage.locator('#review-active').focus();
        assert.equal(await reviewPage.locator('#review-active').evaluate(node => getComputedStyle(node).outlineStyle), 'solid');
        console.log('PASS CP-TL-USE-TIME-UI-01 ' + theme + ' ' + width + 'px editor and repository');
      }
    }
    await reviewPage.close();
  }

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const paseo = await mobile.newPage();
  const response = await paseo.goto(base + '/APSYNTRACRM/paseo/', { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, 'Mobile Paseo entry must return HTTP 200');
  const paseoLayout = await paseo.evaluate(() => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
  }));
  assert.match(paseoLayout.viewportMeta, /width=device-width/i);
  assert.ok(paseoLayout.documentWidth <= paseoLayout.viewportWidth + 1,
    'Mobile Paseo entry has horizontal overflow: ' + JSON.stringify(paseoLayout));
  console.log('PASS mobile Paseo entry 390x844, document width ' + paseoLayout.documentWidth);
  await mobile.close();
} finally {
  await browser.close();
}
