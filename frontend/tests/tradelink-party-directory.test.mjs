import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createTradeLinkPartyDirectory } from "../apps/TradeLink/party-directory.js";

test("lookup enforces a two-character threshold and only returns active supplier options", async () => {
  const calls=[];
  const adapter=createTradeLinkPartyDirectory(work=>work({
    async catalog(kind,opts) {
      calls.push([kind,opts]);
      return {items:[
        {id:"a",name:"Fixture One",status:"active",notes:"must not leave adapter"},
        {id:"b",name:"Inactive Fixture",status:"inactive"},
      ]};
    },
  }));
  assert.deepEqual(await adapter.search("supplier"," Z "),[]);
  assert.deepEqual(await adapter.search("unavailable","any"),[]);
  assert.deepEqual(calls,[]);
  assert.deepEqual(await adapter.search("supplier"," Fixture "),[
    {id:"a",name:"Fixture One",secondary:""},
  ]);
  assert.deepEqual(calls,[["suppliers",{query:"Fixture",limit:25,offset:0}]]);
});

test("supplier lookup continues past a page of inactive results", async () => {
  const offsets = [];
  const adapter = createTradeLinkPartyDirectory(work => work({
    async catalog(kind, { offset, limit }) {
      offsets.push(offset);
      return offset === 0 ? {
        count: limit + 1,
        items: Array.from({ length: limit }, (_, index) => ({ id: String(index), status: "inactive" })),
      } : { count: limit + 1, items: [{ id: "active", name: "Active supplier", status: "active" }] };
    },
  }));
  assert.deepEqual(await adapter.search("supplier", "Example"), [
    { id: "active", name: "Active supplier", secondary: "" },
  ]);
  assert.deepEqual(offsets, [0, 25]);
});

test("an incomplete bounded supplier scan is not reported as no matches", async () => {
  const offsets = [];
  const adapter = createTradeLinkPartyDirectory(work => work({
    async catalog(kind, { offset, limit }) {
      offsets.push(offset);
      return { count: 101, items: Array.from({ length: limit }, () => ({ status: "inactive" })) };
    },
  }));
  await assert.rejects(adapter.search("supplier", "Example"), { code: "TL_SUPPLIER_SEARCH_LIMIT" });
  assert.deepEqual(offsets, [0, 25, 50, 75]);
});

test("client lookup returns allowed contact fields and only a unique primary contact", async () => {
  const primary={isPrimary:true,name:"Example Contact",email:"contact@example.test",phone:"09170000000"};
  let contacts={items:[{name:"Other Contact",isPrimary:false},primary],nextCursor:null};
  const adapter=createTradeLinkPartyDirectory(work=>work({
    async clients(input) {
      assert.deepEqual(input,{query:"Example",limit:12});
      return {items:[{id:"client-1",name:"Example",address:"Example Street",notes:"not part of projection"}]};
    },
    async clientDetail(id) {
      return {client:{id,name:"Example",address:"Example Street",preferredCurrencyCode:"USD"}};
    },
    async clientRecords(id,kind) {assert.equal(id,"client-1");assert.equal(kind,"contacts");return contacts;},
  }));
  assert.deepEqual(await adapter.search("client","Example"),[{id:"client-1",name:"Example",secondary:"Example Street"}]);
  assert.deepEqual(await adapter.read("client","client-1"),{
    id:"client-1",name:"Example",address:"Example Street",contact:primary.name,email:primary.email,phone:primary.phone,
  });
  contacts={items:[primary,{...primary}],nextCursor:null};
  assert.equal((await adapter.read("client","client-1")).email,"");
  contacts={items:[primary],nextCursor:{id:"more"}};
  assert.equal((await adapter.read("client","client-1")).email,undefined);
});

test("signed directory denial never falls back to a broader source", async () => {
  const adapter=createTradeLinkPartyDirectory(()=>Promise.reject(Error("Signed directory access denied")));
  await assert.rejects(adapter.search("client","Example"),/denied/);
  await assert.rejects(adapter.read("supplier","supplier-1"),/denied/);
});

test("a stale, mismatched or inactive supplier cannot populate a draft", async () => {
  const adapter=createTradeLinkPartyDirectory(work=>work({
    async catalog(kind,opts){
      assert.deepEqual([kind,opts],["suppliers",{id:"one",limit:1}]);
      return {items:[{id:"different",status:"active",name:"Different"}]};
    },
  }));
  await assert.rejects(adapter.read("supplier","one"),/no longer active/);
});

test("production directory is wired read-only and only on signed new draft forms", () => {
  const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
  const gate=app.slice(app.indexOf("async function withTradeLinkPartyDirectory"),app.indexOf("const tradeLinkPartyDirectory"));
  assert.match(gate,/auth\.accessToken===token/);
  assert.match(gate,/tradeLinkDraftRoute\(\)/);
  assert.match(gate,/state\.tradeLinkDraft\.mode==='create'/);
  assert.match(gate,/tradeLinkCanCreate\(\)/);
  assert.match(gate,/createProjectLeadsRepository\(\{auth,api:db,workspaceId:workspace,isCurrent\}\)/);
  assert.match(gate,/finally\{repository\.close\(\);\}/);
  const draft=readFileSync(new URL("../tradelink-draft-workspace.js",import.meta.url),"utf8");
  assert.match(draft,/mode==='create'&&live\?'<div data-tl-party-picker=/);
});
