import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../global-search-auxiliary-chatroom.js',import.meta.url),'utf8');

test('Chatroom search uses browser-loadable JavaScript and read-only conversation RPCs',()=>{
 assert.doesNotMatch(source,/messaging-service\.ts/);
 assert.match(source,/chatroom_list_conversations_v1/);
 assert.match(source,/chatroom_list_messages_v1/);
 assert.doesNotMatch(source,/chatroom_mark_read_v1|chatroom_mark_delivered_v1|chatroom_send_message_v1|chatroom_edit_message_v1|chatroom_delete_message_v1/);
});
