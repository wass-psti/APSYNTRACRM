import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeFeedBadge,newerFeedBadge,renderFeedBadge} from '../board-feed-badge.js';
const workspaceId='11111111-1111-4111-8111-111111111111',userId='22222222-2222-4222-8222-222222222222',asOf='2026-12-24T08:55:00.000001+00:00';
const badge={workspaceId,userId,asOf,unreadCount:'123'};
test('validate actor scope, exact decimal and monotonic snapshots',()=>{
 assert.deepEqual(normalizeFeedBadge(badge,workspaceId,userId),badge);
 assert.equal(normalizeFeedBadge({...badge,userId:workspaceId},workspaceId,userId),null);
 assert.equal(normalizeFeedBadge({...badge,unreadCount:123},workspaceId,userId),null);
 const newer={...badge,asOf:'2026-12-24T08:55:00.000002+00:00',unreadCount:'1'};
 assert.equal(newerFeedBadge(newer,badge),newer);
 assert.equal(newerFeedBadge(badge,newer),newer);
});
test('all existing Feed triggers share one count, cap visually and clear on reset',()=>{
 function button(){let child=null;return {attrs:{},querySelector:()=>child,append(el){child=el;el.remove=()=>{child=null;};},setAttribute(k,v){this.attrs[k]=v;}};}
 const buttons=[button(),button(),button()];
 const doc={querySelectorAll:()=>buttons,createElement:()=>({setAttribute(){},textContent:''})};
 renderFeedBadge(doc,badge);
 for(const b of buttons){assert.equal(b.querySelector().textContent,'99+');assert.equal(b.attrs['aria-label'],'Update Feed, 123 unread updates');}
 renderFeedBadge(doc,null);
 for(const b of buttons){assert.equal(b.querySelector(),null);assert.equal(b.attrs['aria-label'],'Update Feed');}
});
