import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css = readFileSync(new URL('../board/presentation/monday-board.css',import.meta.url),'utf8');
const theme = readFileSync(new URL('../board/presentation/monday-board-theme.js',import.meta.url),'utf8');
test('flat item title form inherits typography from the normal title cell instead of global form typography',()=>{
 const rule = css.match(/td\.board-frozen-column > \.r137-title-form\{([^}]+)\}/)?.[1];
 assert.ok(rule);
 assert.match(rule,/font:inherit!important;/);
 assert.match(rule,/letter-spacing:inherit!important;/);
});
test('flat item editor inherits the same font, line height and letter spacing as its form',()=>{
 const rule = css.match(/td\.board-frozen-column > \.r137-title-form > input\{([^}]+)\}/)?.[1];
 assert.ok(rule);
 assert.match(rule,/font:inherit!important;/);
 assert.match(rule,/line-height:inherit!important;/);
 assert.match(rule,/letter-spacing:inherit!important;/);
 assert.match(rule,/border-radius:0!important;/);
});
test('board stylesheet cache key updated for the typography correction',()=>{
 assert.match(theme,/monday-board\.css\?v=139/);
});
