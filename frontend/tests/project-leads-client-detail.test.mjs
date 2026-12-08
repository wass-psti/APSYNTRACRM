import test from "node:test";
import assert from "node:assert/strict";
import {clientSectionLabel,clientAssigneeLabel,clientCoordinates,clientDateLabel,clientCurrencyTotals} from "../apps/ProjectLeads/ClientPresentation.js";
test("counts distinguish all active revisions from KPI and absent fields",()=>{
 assert.equal(clientSectionLabel("Quotes","quotes",{quotes:5}),"Quotes · 5");assert.equal(clientSectionLabel("Sites","sites",{sites:0}),"Sites · 0");assert.equal(clientSectionLabel("Quotes","quotes",undefined),"Quotes");assert.equal(clientSectionLabel("Quotes","quotes",{quotes:-1}),"Quotes");
});
test("missing assignee projection never means unassigned",()=>{
 assert.equal(clientAssigneeLabel({}),"Not available");assert.equal(clientAssigneeLabel({assignees:[],assigneeCount:0}),"Unassigned");assert.equal(clientAssigneeLabel({assignees:[{name:"Engineer"}],assigneeCount:2}),"Engineer · +1 more");
});
test("coordinates retain zero and decimal text; invalid dates are explicit",()=>{
 assert.equal(clientCoordinates({latitude:0,longitude:"123.1000"}),"0, 123.1000");assert.equal(clientCoordinates({latitude:null,longitude:0}),"—");assert.equal(clientDateLabel(null),"Not recorded");assert.equal(clientDateLabel("invalid"),"Not recorded");assert.match(clientDateLabel("2026-12-08"),/2026/);
});
test("currency totals are never numerically combined",()=>{assert.equal(clientCurrencyTotals([{currencyCode:"PHP",quotedValue:"100.0000"},{currencyCode:"USD",quotedValue:"40.0000"}],"quotedValue"),"PHP 100.0000 · USD 40.0000");assert.equal(clientCurrencyTotals([],"quotedValue"),"—");});
