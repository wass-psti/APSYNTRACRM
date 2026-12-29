import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const styles = readFileSync('frontend/styles.css', 'utf8');
const fonts = readFileSync('frontend/brand-fonts.js', 'utf8');

test('one typeface pair for the whole CRM: Figtree for text, Poppins for titles', () => {
  assert.match(styles, /--aps-font-ui-stack:"Figtree","Noto Sans"/);
  assert.match(styles, /--aps-font-title-stack:"Poppins","Figtree"/);
  assert.match(styles, /--aps-font-heading:var\(--aps-font-title-stack\);\n --aps-font-body:var\(--aps-font-ui-stack\);/);
  for (const [file, rule] of [
    ['frontend/apps/TradeLink/ui/styles.css', '--tl-font-ui: var(--aps-font-ui-stack);'],
    ['frontend/apps/FuelTrack/ui/styles.css', '--ft3-font-ui: var(--aps-font-ui-stack);'],
    ['frontend/apps/FundTracker/ui/reference-ui.css', '--fr-font: var(--aps-font-ui-stack);'],
    ['frontend/board/presentation/essential-monday.css', '--mb148-font: var(--aps-font-ui-stack); --mb148-title-font: var(--aps-font-title-stack);']
  ]) assert.ok(readFileSync(file, 'utf8').includes(rule), file);
});

test('no app stylesheet names Montserrat, Roboto, Inter, Plus Jakarta Sans or Barlow for UI text', () => {
  // Printed documents (TradeLink quotation, Fund Tracker voucher, stored print templates) keep their own type.
  const files = execFileSync('git', ['ls-files', 'frontend/*.css', 'frontend/**/*.css'], {encoding: 'utf8'}).split('\n')
    .filter((f) => f && !/generated|bundle|assets\/tradelink\/templates|frt-voucher|tradelink-application\.css|tradelink-quotation-redesign|Paseo/.test(f));
  const offenders = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8').replace(/@font-face\s*\{[^}]*\}/g, '');
    for (const match of text.matchAll(/font-family:[^;}]*/g)) {
      if (/Montserrat|Roboto|\bInter\b|Plus Jakarta|Barlow/.test(match[0])) offenders.push(file + ': ' + match[0]);
    }
  }
  assert.deepEqual(offenders, []);
});

test('app-level font aliases never point back at the shared tokens (no cycles)', () => {
  for (const file of ['frontend/apps/TradeLink/ui/styles.css', 'frontend/apps/FuelTrack/ui/styles.css', 'frontend/apps/FundTracker/ui/reference-ui.css', 'frontend/board/presentation/essential-monday.css']) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /--(tl-font-ui|ft3-font-ui|fr-font|mb148-font|mb148-title-font)\s*:\s*var\(--aps-font-(body|heading)\)/, file);
  }
});

test('Figtree and Poppins are registered app-wide; Roboto stays for printed documents', () => {
  for (const file of ['Figtree-Latin-Variable.woff2', 'Figtree-LatinExt-Variable.woff2', 'Poppins-Latin-400.woff2', 'Poppins-Latin-500.woff2', 'Poppins-Latin-600.woff2', 'Roboto-Variable.woff']) {
    assert.ok(fonts.includes("'" + file + "'"), file);
  }
  assert.doesNotMatch(fonts, /Montserrat-Variable/);
  assert.match(fonts, /file\.endsWith\('\.woff2'\) \? 'woff2' : 'woff'/);
});
