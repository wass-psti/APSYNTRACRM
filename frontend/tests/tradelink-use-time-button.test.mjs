import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {UseTimeNowButton} from '../../scripts/tradelink/UseTimeNowButton.mjs';
import {USE_TIME_NOW_BUTTON_MARKUP} from '../tradelink/use-time-now-button-markup.js';

test('React presentation matches the shipped native-action template',()=>{
 assert.equal(renderToStaticMarkup(React.createElement(UseTimeNowButton)),USE_TIME_NOW_BUTTON_MARKUP);
 assert.match(USE_TIME_NOW_BUTTON_MARKUP,/<button type="button" data-tl-use-time-now=""[^>]*>Use Time Now<\/button>/);
});
test('TradeLink action has independent active, disabled, focus and hidden styles',()=>{
 const css=readFileSync(new URL('../tradelink-shell-reference.css',import.meta.url),'utf8');
 const scoped=css.slice(css.indexOf('/* CP-TL-USE-TIME-UI-01:'));
 for(const token of ['#2563eb','min-height:44px',':hover:not(:disabled)',':focus-visible',':is(:disabled,[aria-disabled="true"])','[hidden]{display:none!important}']){
  assert.ok(scoped.includes(token),token);
 }
 assert.match(scoped,/data-aps-monday-theme="dark"/);
});

test('new appearance matrix is mandatory on candidate and deployed Worker, not predeployment baseline',()=>{
 const workflow=readFileSync(new URL('../../.github/workflows/apsyntra-frontend.yml',import.meta.url),'utf8');
 const script=readFileSync(new URL('../../scripts/verify-cloudflare-responsive-browser.mjs',import.meta.url),'utf8');
 const calls=workflow.split('\n').filter(line=>line.includes('node scripts/verify-cloudflare-responsive-browser.mjs'));
 assert.equal(calls.length,3);
 assert.match(calls[0],/"\$base"$/);
 assert.match(calls[1],/--pre-deployment-baseline$/);
 assert.match(calls[2],/https:\/\/apsyntracrm\.watchdog-521\.workers\.dev"$/);
 const pre=workflow.indexOf('name: Verify the existing production Worker browser baseline');
 const fueltrans=workflow.indexOf('name: Verify FuelTrans two-session');
 const deploy=workflow.indexOf('name: Deploy the validated package');
 const hosted=workflow.indexOf('name: Verify shared responsive shell');
 assert.ok(pre<workflow.indexOf('--pre-deployment-baseline')&&workflow.indexOf('--pre-deployment-baseline')<deploy&&deploy<hosted);
 assert.ok(pre<fueltrans&&fueltrans<deploy);
 assert.match(workflow.slice(pre,workflow.indexOf('run: |',pre)),/if: github\.ref == 'refs\/heads\/main'/);
 assert.match(workflow.slice(fueltrans,workflow.indexOf('run: |',fueltrans)),/github\.event_name == 'workflow_dispatch'/);
 assert.match(workflow.slice(fueltrans,workflow.indexOf('run: |',fueltrans)),/startsWith\(github\.ref, 'refs\/heads\/feat\/cp-frt-route-company-'\)/);
 assert.match(script,/const preDeploymentBaseline = mode === '--pre-deployment-baseline'/);
 assert.match(script,/if \(preDeploymentBaseline\) \{[\s\S]*?\} else \{[\s\S]*?PASS CP-TL-USE-TIME-UI-01/);
 assert.match(script,/assert\.equal\(control\.background, 'rgb\(37, 99, 235\)'\)/);
});
