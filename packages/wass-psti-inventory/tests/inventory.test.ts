import assert from "node:assert/strict";
import test from "node:test";
import { demoStock, filterStock, summarize, validateTransfer, stockCsv, csvCell } from "../lib/inventory.ts";
test("company filter preserves attribution and same SKU remains separate",()=>{
  assert.equal(filterStock(demoStock,"ALL","LAB-0231","All items").length,2);
  assert.equal(filterStock(demoStock,"WASS","LAB-0231","All items")[0].quantity,60);
  assert.equal(filterStock(demoStock,"PSTI","LAB-0231","All items")[0].quantity,18);
});
test("KPIs reconcile across company filters",()=>{
  const all=summarize(demoStock), wass=summarize(filterStock(demoStock,"WASS","","All items")), psti=summarize(filterStock(demoStock,"PSTI","","All items"));
  assert.equal(all.value,wass.value+psti.value);
  assert.equal(all.low,4);
  assert.equal(all.skus,7);
});
test("transfer validation rejects same company, fractions, zero, invalid destination and overdraw",()=>{
  const stock=demoStock[6];
  assert.equal(validateTransfer(stock,"psti-lab","30"),null);
  for(const quantity of ["0","-1","1.5","61","NaN",""]) assert.ok(validateTransfer(stock,"psti-lab",quantity));
  assert.ok(validateTransfer(stock,"wass-main","1"));
  assert.ok(validateTransfer(stock,"unknown","1"));
  assert.ok(validateTransfer(stock,"psti-lab","31",30));
  assert.equal(validateTransfer(stock,"psti-lab","30",30),null);
});
test("CSV preserves company, escapes quotes and mitigates formulas",()=>{
  assert.match(stockCsv(demoStock),/"WASS"/);
  assert.match(stockCsv(demoStock),/"PSTI"/);
  assert.equal(csvCell('a"b'),'"a""b"');
  assert.equal(csvCell("=1+1"),'"\'=1+1"');
});
