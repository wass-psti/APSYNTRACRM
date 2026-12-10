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
