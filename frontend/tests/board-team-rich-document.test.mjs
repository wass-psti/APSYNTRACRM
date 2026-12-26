import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBoardUpdateDocument as normalize} from '../board/collaboration/ui/board-update-document.ts';
const text=(value,marks)=>({type:'text',text:value,...(marks?{marks}:{})});
const paragraph=(...content)=>({type:'paragraph',content});
const doc=(...content)=>({type:'doc',content});
test('text and formatting retain an exact plain fallback',()=>{
 const value=normalize(doc(
  {type:'heading',attrs:{level:2,textAlign:'center'},content:[text('Progress')]},
  paragraph(text('Check <b>literal</b>',[{type:'bold'},{type:'textColor',attrs:{color:'blue'}}]),{type:'hardBreak'},text('today')),
  {type:'taskList',content:[{type:'taskItem',attrs:{checked:true},content:[paragraph(text('Ready'))]},
   {type:'taskItem',attrs:{checked:false},content:[paragraph(text('Pending'))]}]}));
 assert.equal(value.plainText,'Progress\nCheck <b>literal</b>\ntoday\nReady\nPending');
 assert.deepEqual(normalize(value.document),value);
 assert.equal(value.document.content[2].content[0].attrs.checked,true);
});
test('link normalization keeps only the safe href',()=>{
 const value=normalize(doc(paragraph(text('Reference',[{type:'link',attrs:{href:'https://example.com/a?b=1',target:'_blank',rel:'noopener',class:null}}]))));
 assert.deepEqual(value.document.content[0].content[0].marks,[{type:'link',attrs:{href:'https://example.com/a?b=1'}}]);
 for(const href of ['javascript:alert(1)','data:text/html,x','//example.com','https://user:secret@example.com','https://example.com/\nfoo'])
  assert.throws(()=>normalize(doc(paragraph(text('Link',[{type:'link',attrs:{href}}])))));
});
test('unknown markup, event attributes, invalid list state and custom inline styles are rejected',()=>{
 for(const raw of [
  doc({type:'rawHtml',content:[text('x')]}),
  doc(paragraph({type:'text',text:'x',onclick:'alert(1)'})),
  doc(paragraph(text('x',[{type:'textColor',attrs:{color:'url(evil)'}}]))),
  doc({type:'taskList',content:[{type:'taskItem',attrs:{checked:'yes'},content:[paragraph(text('x'))]}]}),
  doc({type:'heading',attrs:{level:99},content:[text('x')]}),
  doc(paragraph(text('x',[{type:'bold'},{type:'bold'}]))),
  doc({type:'codeBlock',content:[text('x',[{type:'italic'}])]}),
  doc({type:'paragraph',attrs:{style:'position:fixed'},content:[text('x')]})
 ]) assert.throws(()=>normalize(raw));
});
test('46000 Unicode code points allowed, 46001 rejected, blank and huge document rejected',()=>{
 assert.equal(Array.from(normalize(doc(paragraph(text('😀'.repeat(46000))))).plainText).length,46000);
 assert.throws(()=>normalize(doc(paragraph(text('😀'.repeat(46001))))));
 assert.throws(()=>normalize(doc(paragraph(text('  ')))));
 assert.throws(()=>normalize(doc(...Array.from({length:1501},()=>paragraph(text('x'))))));
 assert.throws(()=>normalize(doc(paragraph(...Array.from({length:250},()=>text('x',[{type:'link',attrs:{href:'https://example.com/'+ 'a'.repeat(1900)}}]))))));
});

test('inline image is an ordered private attachment reference, never an external URL',()=>{
 const key='12345678-1234-4234-8234-123456789abc';
 const image={type:'attachmentImage',attrs:{fileKey:key,width:65,alt:'Evidence.png'}};
 const value=normalize(doc(paragraph(text('Before'),image,text('After'))));
 assert.equal(value.plainText,'Before[Image]After');
 assert.deepEqual(value.document.content[0].content[1],image);
 assert.equal(normalize(doc(paragraph(image))).plainText,'[Image]');
 for(const bad of [
  {...image,attrs:{...image.attrs,src:'https://example.com/image.png'}},
  {...image,attrs:{...image.attrs,width:101}},
  {...image,attrs:{...image.attrs,width:25.5}},
  {...image,attrs:{...image.attrs,fileKey:'blob:abc'}},
  {...image,attrs:{...image.attrs,alt:'Bad\nname'}},
 ]) assert.throws(()=>normalize(doc(paragraph(bad))));
 assert.throws(()=>normalize(doc(paragraph(image,image))));
 assert.throws(()=>normalize(doc({type:'codeBlock',content:[image]})));
});

test('font size, text direction and typed rectangular tables preserve fallback and canonical shape',()=>{
 const header=(name)=>({type:'tableHeader',content:[paragraph(text(name))]});
 const cell=(...children)=>({type:'tableCell',attrs:{colspan:1,rowspan:1,colwidth:null},content:children});
 const table={type:'table',content:[
  {type:'tableRow',content:[header('Task'),header('Owner')]},
  {type:'tableRow',content:[cell(paragraph(text('Ready',[{type:'textSize',attrs:{size:24}}]))),cell({type:'paragraph',attrs:{direction:'rtl'},content:[text('مرحبا')]})]}
 ]};
 const value=normalize(doc(table,paragraph(text('Thank you 🎉'))));
 assert.equal(value.plainText,'Task\tOwner\nReady\tمرحبا\nThank you 🎉');
 assert.equal(value.document.content[0].content[1].content[0].attrs,undefined);
 assert.equal(value.document.content[0].content[1].content[0].content[0].content[0].marks[0].attrs.size,24);
 assert.equal(value.document.content[0].content[1].content[1].content[0].attrs.direction,'rtl');
 assert.deepEqual(normalize(value.document),value);
});
test('rich tables reject nested, ragged, oversized, merged and nonparagraph cells, unsafe styles and directions',()=>{
 const c={type:'tableCell',content:[paragraph(text('x'))]};
 const r={type:'tableRow',content:[c]};
 const t={type:'table',content:[r]};
 for(const invalid of [
  doc(paragraph(text('x',[{type:'textSize',attrs:{size:999}}]))),
  doc(paragraph(text('x',[{type:'textSize',attrs:{size:'12px'}}]))),
  doc({type:'paragraph',attrs:{direction:'auto'},content:[text('x')]}),
  doc({type:'blockquote',content:[t]}),
  doc({...t,content:[r,{...r,content:[c,c]}]}),
  doc({...t,content:Array.from({length:11},()=>r)}),
  doc({...t,content:[{...r,content:Array.from({length:11},()=>c)}]}),
  doc({...t,content:[{...r,content:[{...c,attrs:{colspan:2}}]}]}),
  doc({...t,content:[{...r,content:[{...c,content:[t]}]}]})
 ]) assert.throws(()=>normalize(invalid));
});

test('M10E highlight accepts only fixed palette, leaves plain text exact and rejects invalid properties',()=>{
 const mark={type:'highlight',attrs:{color:'#ffcb00'}};
 const value=normalize(doc(paragraph(text('Important',[{type:'bold'},mark]))));
 assert.equal(value.plainText,'Important');assert.deepEqual(value.document.content[0].content[0].marks,[{type:'bold'},mark]);
 assert.deepEqual(normalize(value.document),value);
 for(const attrs of [{color:'url(evil)'},{color:'#abcdef'},{color:'#ffcb00',style:'x'},{color:null}])assert.throws(()=>normalize(doc(paragraph(text('x',[{type:'highlight',attrs}])))));
 assert.throws(()=>normalize(doc(paragraph(text('😀'.repeat(5001)))),5000));
});
