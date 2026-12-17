import test from "node:test";
import assert from "node:assert/strict";
import { createFundTrackerRegistrySolidHost } from "../fund-tracker-solid-host.js";
function fixture() {
  const attributes = new Map();
  const container = { isConnected: true, innerHTML: "native fallback", cleared: false, replaceChildren() { this.cleared = true; this.innerHTML = ""; }, querySelector: () => null, setAttribute: (name,value) => attributes.set(name,value), removeAttribute: (name) => attributes.delete(name) };
  const detailResult = { status: "PASS", detail: { title: "Synthetic" } };
  const props = { container, result: { status: "PASS" }, model: {}, detailResult, selectedRequestId: "request", view: "tracker", auth: { isSignedIn: true, userId: "user" }, api: {}, userId: "user", workspaceId: "workspace" };
  return { container, attributes, props };
}
test("SolidJS host lazily loads one bundle and disposes a signed mount exactly once", async () => {
  const { container, attributes, props } = fixture();
  let loads=0,mounts=0,disposals=0;
  const host=createFundTrackerRegistrySolidHost({loadHost:async()=>{loads+=1;return {mountFundTrackerHost:(element,received)=>{assert.equal(element.cleared,true);assert.equal(received.model,props.model);assert.equal(received.detailResult,props.detailResult);assert.equal(received.selectedRequestId,props.selectedRequestId);assert.equal(received.view,props.view);mounts+=1;element.querySelector=()=>({});return {dispose:()=>disposals+=1};}};}});
  assert.equal(host.mount(props),false);
  assert.deepEqual(await Promise.all([host.prepare(),host.prepare()]),[true,true]);
  assert.equal(loads,1);
  assert.equal(host.mount(props),true);
  assert.equal(attributes.get("data-frt-solid-root"),"true");
  assert.equal(host.mount(props),true);
  assert.equal(mounts,1);
  host.dispose();host.dispose();
  assert.equal(disposals,1);
  assert.equal(attributes.has("data-frt-solid-root"),false);
  assert.equal(container.isConnected,true);
});
test("blocked, unsigned, busy and disconnected snapshots retain the native compatibility path", async () => {
  const { container, props }=fixture();let mounts=0;
  const host=createFundTrackerRegistrySolidHost({loadHost:async()=>({mountFundTrackerHost:()=>{mounts+=1;}})});
  await host.prepare();
  assert.equal(host.mount({...props,result:{status:"BLOCKED"}}),false);
  assert.equal(host.mount({...props,auth:{isSignedIn:false}}),false);
  assert.equal(host.mount({...props,busy:true}),false);
  container.isConnected=false;
  assert.equal(host.mount(props),false);
  assert.equal(mounts,0);
});
test("an unavailable SolidJS bundle leaves the existing native fallback untouched", async () => {
  const {container,props}=fixture();
  const host=createFundTrackerRegistrySolidHost({loadHost:async()=>{throw new Error("unavailable");}});
  assert.equal(await host.prepare(),false);
  assert.equal(host.mount(props),false);
  assert.equal(container.innerHTML,"native fallback");
});
