import test from "node:test";
import assert from "node:assert/strict";
import {mergeVisibleStock} from "../lib/inventory-quiet-refresh.ts";
import type {StockOverview} from "../lib/native-inventory.ts";

function stock(id:string,quantity="5.000"):StockOverview{
  return {item_id:id,company_code:"WASS",on_hand:quantity,reserved:"0.000",available:quantity,inbound_in_transit:"0.000",outbound_in_transit:"0.000"};
}
test("unchanged visible projection preserves array and row identity regardless of receipt order",()=>{
  const previous=[stock("a"),stock("b"),stock("c")];
  assert.equal(mergeVisibleStock(previous,[stock("c"),stock("a")]),previous);
  assert.equal(mergeVisibleStock(previous,[]),previous);
});
test("changed quantity replaces only the changed row preserving exact decimal strings",()=>{
  const previous=[stock("a"),stock("b"),stock("c")];
  const next=mergeVisibleStock(previous,[stock("a","6.125"),stock("c")]);
  assert.notEqual(next,previous);
  assert.equal(next[0].on_hand,"6.125");
  assert.equal(next[1],previous[1]);assert.equal(next[2],previous[2]);
});
test("new visible projection fills missing quantities while retaining earlier pages",()=>{
  const previous=[stock("a")];
  const changed=mergeVisibleStock(previous,[stock("b")]);
  assert.equal(changed[0],previous[0]);assert.deepEqual(changed[1],stock("b"));
});
test("transfer-only changes update inbound/outbound without changing on-hand quantities",()=>{
  const previous=[stock("a"),stock("b")];
  const inbound={...previous[0],inbound_in_transit:"3.125"};
  const first=mergeVisibleStock(previous,[inbound]);
  assert.deepEqual(first[0],inbound);
  assert.equal(first[0].on_hand,"5.000");
  assert.equal(first[0].available,"5.000");
  assert.equal(first[1],previous[1]);
  const outbound={...inbound,outbound_in_transit:"2.375"};
  const second=mergeVisibleStock(first,[outbound]);
  assert.deepEqual(second[0],outbound);
  assert.equal(second[1],previous[1]);
});
