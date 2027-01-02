import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewAuthorSuppliedDoc } from '../board/import/spreadsheet-doc-review.ts';
import { BOARD_DOC_BYTES, normalizeBoardDoc } from '../board/collaboration/ui/board-update-document.ts';

const literal = (source, title = 'Reviewed Doc') => reviewAuthorSuppliedDoc({mode:'literal',title,source});
const native = (tree, title = 'Reviewed Doc') => reviewAuthorSuppliedDoc({mode:'native-json',title,source:JSON.stringify(tree)});

test('explicit blank and skipped cells produce no Doc value',()=>{
 assert.deepEqual(reviewAuthorSuppliedDoc({mode:'skip'}),{kind:'none',reason:'skip'});
 assert.deepEqual(literal(''),{kind:'none',reason:'blank'});
 assert.deepEqual(literal(' \r\n\t'),{kind:'none',reason:'blank'});
 assert.deepEqual(reviewAuthorSuppliedDoc({mode:'native-json',title:'Unused',source:'\n'}),{kind:'none',reason:'blank'});
});
test('literal review preserves exact spaces, Unicode and trailing or empty lines in the native tree',()=>{
 const value='  First 😀\n\nSecond\tline  \n';
 const result=literal(value,'  Explicit title  ');
 assert.equal(result.kind,'doc');
 assert.equal(result.title,'Explicit title');
 assert.equal(result.plainText,value);
 assert.deepEqual(result.content,{type:'doc',content:[
  {type:'paragraph',content:[{type:'text',text:'  First 😀'}]},
  {type:'paragraph',content:[]},
  {type:'paragraph',content:[{type:'text',text:'Second\tline  '}]},
  {type:'paragraph',content:[]}
 ]});
 assert.deepEqual(result.content,normalizeBoardDoc(result.content).document);
 assert.equal(result.utf8Bytes,new TextEncoder().encode(JSON.stringify(result.content)).length);
 assert.equal(result.lineEndingsNormalized,false);
 assert.deepEqual(literal(value,'  Explicit title  '),result);
 assert.deepEqual(Object.keys(result).sort(),['content','format','kind','lineEndingsNormalized','plainText','title','utf8Bytes']);
});
test('CRLF and CR convert to the same visible native breaks with explicit normalization',()=>{
 const result=literal('A\r\n\rB\r');
 assert.equal(result.plainText,'A\n\nB\n');
 assert.equal(result.lineEndingsNormalized,true);
 assert.deepEqual(result.content,literal('A\n\nB\n').content);
});
test('literal text that looks like JSON or a URL remains literal, never inferred',()=>{
 const value='{"type":"doc"}\nhttps://example.invalid/source';
 const result=literal(value);
 assert.equal(result.plainText,value);
 assert.equal(result.content.content[0].content[0].text,'{"type":"doc"}');
 assert.equal(result.content.content[1].content[0].text,'https://example.invalid/source');
});
test('explicit native JSON retains normalized block, inline marks, link and table tree exactly',()=>{
 const tree={type:'doc',content:[
  {type:'heading',attrs:{level:2},content:[{type:'text',text:'Heading'}]},
  {type:'paragraph',attrs:{textAlign:'left'},content:[{type:'text',text:'Bold',marks:[{type:'bold'}]},
   {type:'hardBreak'},{type:'text',text:'Link',marks:[{type:'link',attrs:{href:'https://example.invalid/',target:'_blank',rel:null,class:null}}]}]},
  {type:'table',content:[{type:'tableRow',content:[{type:'tableCell',content:[{type:'paragraph',content:[{type:'text',text:'Cell'}]}]}]}]}
 ]};
 const input=structuredClone(tree),expected=normalizeBoardDoc(tree).document;
 const result=native(tree);
 assert.deepEqual(result.content,expected);
 assert.deepEqual(tree,input);
 assert.equal(result.plainText,'Heading\nBold\nLink\nCell');
 assert.equal(result.lineEndingsNormalized,false);
 assert.deepEqual(native(tree),result);
});
test('an explicitly supplied valid empty native JSON tree remains a reviewed Doc',()=>{
 const result=native({type:'doc',content:[{type:'paragraph'}]});
 assert.equal(result.kind,'doc');
 assert.deepEqual(result.content,{type:'doc',content:[{type:'paragraph',content:[]}]});
 assert.equal(result.plainText,'');
});
test('valid native JSON and literal review respect the exact UTF8 document byte limit',()=>{
 const overhead=literal('a').utf8Bytes-1;
 const source='x'.repeat(BOARD_DOC_BYTES-overhead);
 const result=literal(source);
 assert.equal(result.utf8Bytes,BOARD_DOC_BYTES);
 assert.equal(result.plainText.length,source.length);
 assert.deepEqual(native(result.content).content,result.content);
 assert.throws(()=>literal(source+'x'),/too long|too large/);
 const emoji='😀'.repeat(Math.floor((BOARD_DOC_BYTES-overhead)/4));
 assert.ok(literal(emoji).utf8Bytes<=BOARD_DOC_BYTES);
 assert.throws(()=>literal(emoji+'😀'),/too long|too large/);
});
test('compact native JSON within the client cap still respects the server JSONB byte ceiling',()=>{
 const tree={type:'doc',content:Array.from({length:9999},()=>({type:'paragraph',content:[{type:'text',text:'x'}]}))};
 const size=new TextEncoder().encode(JSON.stringify(normalizeBoardDoc(tree).document)).length;
 tree.content[0].content[0].text+='x'.repeat(BOARD_DOC_BYTES-size);
 const normalized=normalizeBoardDoc(tree).document;
 assert.equal(new TextEncoder().encode(JSON.stringify(normalized)).length,BOARD_DOC_BYTES);
 assert.throws(()=>native(tree),/too large to save/);
});
test('native 20,000-node capacity accepts the exact boundary and rejects excess',()=>{
 const source=Array(9999).fill('x').join('\n')+'\n';
 const result=literal(source);
 assert.equal(result.content.content.length,10000);
 assert.equal(result.plainText,source);
 assert.throws(()=>literal(source+'x'),/oversized/);
});
test('unsupported source or content is rejected without modifying the supplied value',()=>{
 assert.throws(()=>literal('text',''),/title/);
 assert.throws(()=>literal('text','x'.repeat(241)),/title/);
 assert.throws(()=>literal('a\u0000b'),/Invalid rich text/);
 assert.throws(()=>literal('bad\ud800'),/Unicode/);
 assert.throws(()=>reviewAuthorSuppliedDoc({mode:'native-json',title:'Doc',source:'not JSON'}),/valid native document JSON/);
 const image={type:'doc',content:[{type:'paragraph',content:[{type:'attachmentImage',attrs:{fileKey:'10000000-0000-4000-8000-000000000001',width:100,alt:'Image'}}]}]};
 const mention={type:'doc',content:[{type:'paragraph',content:[{type:'mention',attrs:{id:'board',label:'Board'}}]}]};
 const original=structuredClone({image,mention});
 assert.throws(()=>native(image),/separate review/);
 assert.throws(()=>native(mention),/separate review/);
 assert.deepEqual({image,mention},original);
 assert.throws(()=>native({type:'doc',content:[{type:'unknown'}]}),/Unsupported/);
});
