import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBoardOptions} from '../presentation/board-options.js';

test('recovery submenu provides descriptions and retains the existing tab commands',()=>{
 const html=renderBoardOptions();
 const submenu=html.slice(html.indexOf('id="mb-options-archive"'));
 assert.match(submenu, /data-mb-option-local="archived-history" aria-describedby="mb-option-tip-archive"/);
 assert.match(submenu, /id="mb-option-tip-archive" role="tooltip">View and restore archived boards or items\./);
 assert.match(submenu, /data-mb-option-local="trash-history" aria-describedby="mb-option-tip-trash"/);
 assert.match(submenu, /id="mb-option-tip-trash" role="tooltip">View and restore boards you have moved to Trash\./);
 assert.doesNotMatch(submenu,/30 days|group/);
});
