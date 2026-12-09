import test from "node:test";
import assert from "node:assert/strict";
import {parseBoqClipboard} from "../apps/ProjectLeads/boq-clipboard.js";
test("quoted TSV retains tabs, CRLF, multiline cells and doubled quotes",()=>{
 assert.deepEqual(parseBoqClipboard('Name\tQty\r\n"Panel\tA"\t2\r\n"Line\n""B"""\t1\r\n'),[["Name","Qty"],["Panel\tA","2"],['Line\n"B"',"1"]]);
});
test("invalid quotation and limits",()=>{
 for(const text of ['"unclosed','"closed"x','a"b',Array(82).join("\t"),Array(203).fill("a").join("\n"),"x".repeat(500001)])assert.throws(()=>parseBoqClipboard(text));
 assert.equal(parseBoqClipboard(Array(201).fill("a").join("\n")).length,201);
 assert.equal(parseBoqClipboard(Array(80).fill("a").join("\t"))[0].length,80);
 assert.deepEqual(parseBoqClipboard("\r\n\t\nA\t\tB\t"),[["A","","B",""]]);
});
