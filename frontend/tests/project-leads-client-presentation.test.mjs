import test from "node:test";
import assert from "node:assert/strict";
import {clientInitialValues,contactLanguage,duplicateClientDescription,clientRegistryColumns,clientRegistryValue,currencyAmount} from "../apps/ProjectLeads/ClientPresentation.js";
test("original new client defaults never overwrite existing explicit or missing values",()=>{
 assert.deepEqual(clientInitialValues(),{name:"",industry:"",address:"",notes:"",preferredCurrencyCode:"PHP",preferredLanguage:"en-PH"});
 assert.equal(clientInitialValues({preferredCurrencyCode:"USD",preferredLanguage:"de-DE"}).preferredCurrencyCode,"USD");
 assert.equal(clientInitialValues({preferredCurrencyCode:"USD",preferredLanguage:"de-DE"}).preferredLanguage,"de-DE");
 assert.equal(clientInitialValues({preferredCurrencyCode:null,preferredLanguage:null}).preferredCurrencyCode,"");
 assert.equal(clientInitialValues({preferredCurrencyCode:null,preferredLanguage:null}).preferredLanguage,"");
 assert.equal(contactLanguage(),"en-PH");assert.equal(contactLanguage({preferredLanguage:null}),"");
});
test("duplicate review presents actual server score and industry",()=>{
 assert.equal(duplicateClientDescription({industry:"Automation",similarityPercent:100}),"Automation · 100% match");
 assert.equal(duplicateClientDescription({industry:null,similarityPercent:91}),"Industry not set · 91% match");
 assert.equal(duplicateClientDescription({industry:null}),"Industry not set");
});
test("original registry uses signed counts and seven source columns",()=>{
 assert.deepEqual(clientRegistryColumns,["Client","Industry","Contacts","Sites","Leads","Currency","Language"]);
 assert.equal(clientRegistryValue({_count:{contacts:0}},"Contacts"),0);
 assert.equal(clientRegistryValue({preferredCurrencyCode:"EUR"},"Currency"),"EUR");
 assert.equal(clientRegistryValue({},"Leads"),undefined);
});
test("commercial records retain exact decimal amounts and currency",()=>{
 assert.equal(currencyAmount("123456789012345.6789","USD"),"123456789012345.6789 USD");
 assert.equal(currencyAmount("0.0000","PHP"),"0.0000 PHP");assert.equal(currencyAmount(null,"USD"),"—");
});
