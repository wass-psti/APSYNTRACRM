import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {
 RICH_MARK,parseTradeLinkDescription,serializeTradeLinkDescription,renderTradeLinkDescription,
 tradeLinkPlainDescription,tradeLinkDescriptionToDoc,tradeLinkDescriptionFromDoc
} from '../tradelink/rich-description.js';
import {parseTradeLinkDraftForm,renderTradeLinkDraftLineItem,renderTradeLinkSavedDocumentPreview} from '../tradelink-draft-workspace.js';
import {renderTradeLinkSavedDocumentOutput} from '../tradelink-saved-document-output.js';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';

const roundTrip=value=>tradeLinkDescriptionFromDoc(tradeLinkDescriptionToDoc(value));
const formatted=RICH_MARK+[
 '## Control panel','{justify}Built **to order**, *tested* and __tagged__','### Specs',
 '- Voltage: **400 V**','- Enclosure','  1. Steel','  2. RAL 7035','- Drives',
 '1. Design','2. Build','1. Restarted list','','{center}{red}Not **included**{/} \\* see note'
].join('\n');

test('descriptions saved before formatting existed are never reinterpreted or rewritten',()=>{
 for(const text of ['Pump 10*20 {red} **not bold**','1. One\n- two\n## three\n\n  spaced  text','a\\nb','Tab\there']){
  assert.equal(roundTrip(text),text);
  assert.equal(tradeLinkPlainDescription(text),text);
  assert.doesNotMatch(renderTradeLinkDescription(text),/<strong|<ul|<ol|tl-rich/);
 }
 assert.equal(renderTradeLinkDescription('<b>"x"</b>'),'&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
});

test('formatting survives the editor round trip exactly',()=>{
 assert.equal(roundTrip(formatted),formatted);
 assert.equal(serializeTradeLinkDescription(parseTradeLinkDescription(formatted)),formatted);
});

test('any mix of literal symbols and marks survives storage',()=>{
 const pieces=['*','**','__','_','~~','{red}','{/}','{center}','\\','n','- ','1. ','## ',' ','a','\n','<i>','}'];
 let seed=7;
 const next=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
 for(let round=0;round<3000;round++){
  const runs=Array.from({length:1+next(4)},()=>({
   text:Array.from({length:1+next(4)},()=>pieces[next(pieces.length)]).join('').replaceAll('\n','\n'),
   ...(next(2)?{bold:true}:{}),...(next(2)?{italic:true}:{}),...(next(3)?{}:{underline:true}),...(next(3)?{}:{color:'blue'})
  }));
  const [line]=parseTradeLinkDescription(serializeTradeLinkDescription([{kind:'p',align:'right',runs:[...runs,{text:'x'}]}]));
  const flat=list=>list.flatMap(run=>[...run.text].map(char=>[char,!!run.bold,!!run.italic,!!run.underline,run.color||'']));
  assert.equal(line.align,'right');
  assert.deepEqual(flat(line.runs),flat([...runs,{text:'x'}]));
 }
});

test('output nests lists, restarts numbering and never emits raw markup or inline styles',()=>{
 const html=renderTradeLinkDescription(formatted+'\n<img src=x onerror=1> {bogus}');
 assert.match(html,/<li><p>Enclosure<\/p><ol><li><p>Steel<\/p><\/li><li><p>RAL 7035<\/p><\/li><\/ol><\/li>/);
 assert.match(html,/<\/ol><ol><li><p>Restarted list/);
 assert.match(html,/data-tl-align="center"><span data-tl-color="red">Not <\/span><span data-tl-color="red"><strong>included<\/strong><\/span> \* see note/);
 assert.match(html,/&lt;img src=x onerror=1&gt; \{bogus\}/);
 assert.doesNotMatch(html,/<img|style=|[*]{2}/);
});

test('text without any letters stays empty so the required check still applies',()=>{
 for(const doc of [{type:'doc',content:[{type:'paragraph'}]},
  {type:'doc',content:[{type:'bulletList',content:[{type:'listItem',content:[{type:'paragraph'}]}]}]}])
  assert.equal(tradeLinkDescriptionFromDoc(doc),'');
});

test('a formatted description passes through Save unchanged in the existing field',()=>{
 const draft=parseTradeLinkDraftForm(new Map([['documentType','quotation'],['documentNumber','Q-1'],
  ['lineDescription',formatted],['lineQuantity','2'],['lineUnitPrice','50'],['lineKind','item'],['lineId','line-1']]),{purpose:'save'});
 // The production validator accepts only these line keys.
 const allowed=['id','kind','description','quantity','unit','unitPrice','serialNumber'];
 assert.ok(Object.keys(draft.items[0]).every(key=>allowed.includes(key)));
 assert.equal(draft.items[0].description,formatted);
});

test('every module places figures before a full-width formatted description',()=>{
 const html=renderTradeLinkDraftLineItem({id:'a',kind:'item',description:'\nX <b>',quantity:2,unitPrice:5},'quotation');
 assert.ok(html.indexOf('lineQuantity')<html.indexOf('lineUnitPrice')&&html.indexOf('lineUnitPrice')<html.indexOf('lineDescription'));
 assert.match(html,/data-tl-rich-description[^>]*required>\n\nX &lt;b&gt;<\/textarea>/);
 assert.match(html,/data-tradelink-line-total aria-label="Line amount">10\.00 PHP/);
 assert.match(renderTradeLinkDraftLineItem({id:'a',description:'X'},'quotation'),/aria-label="Line amount">—/);
 // CP-TL-UI-COHERENCE-02: the formatting editor is the layout for all six modules.
 for(const type of ['esi','packing','delivery','payment','po']){
  const row=renderTradeLinkDraftLineItem({id:'a',description:'X'},type);
  assert.match(row,/tl-rich-line-item/,type);
  assert.match(row,/data-tl-rich-description/,type);
  assert.ok(row.indexOf('lineQuantity')<row.indexOf('lineDescription'),type);
 }
});

test('per-module item fields, required flags and hidden states are unchanged',()=>{
 const packing=renderTradeLinkDraftLineItem({id:'a',description:'X',unit:'box'},'packing');
 assert.doesNotMatch(packing,/name="lineUnitPrice"/);
 assert.match(packing,/name="lineUnit" value="box" maxlength="120"/);
 assert.doesNotMatch(packing,/data-tradelink-line-total/);
 const delivery=renderTradeLinkDraftLineItem({id:'a',description:'X'},'delivery');
 assert.match(delivery,/class="tl-draft-field tl-ref-item-price" hidden/);
 assert.match(delivery,/data-tl-delivery-serial(?! hidden)/);
 assert.match(delivery,/class="tl-rich-line-total" hidden/);
 const priced=renderTradeLinkDraftLineItem({id:'a',description:'X'},'delivery','PHP',0,true);
 assert.doesNotMatch(priced,/class="tl-draft-field tl-ref-item-price" hidden/);
 assert.match(priced,/data-tl-delivery-serial hidden/);
 const note=renderTradeLinkDraftLineItem({id:'a',kind:'note',description:'N'},'packing');
 assert.doesNotMatch(note,/name="lineUnitPrice"/);
 assert.match(note,/<input type="hidden" name="lineQuantity" value="">/);
 const esiNote=renderTradeLinkDraftLineItem({id:'a',kind:'note',description:'N'},'esi');
 assert.match(esiNote,/<input type="hidden" name="lineUnitPrice" value="">/);
});

test('reviewer view and print output show the same formatted description',()=>{
 const workspace='11111111-1111-4111-8111-111111111111',id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const row={id,board_id:TRADELINK_BOARD_ID,workspace_id:workspace,board_item_id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  document_type:'quotation',document_number:'Q-000123',workflow_state:'for-approval',revision:1,
  created_at:'2026-12-20T00:00:00Z',updated_at:'2026-12-20T00:00:00Z',
  content:{documentType:'quotation',documentNumber:'Q-000123',customerName:'Example',currency:'PHP',vatType:'12',vendorId:'watchdog-sales',
   items:[{id:'n',kind:'note',description:'Note text'},{id:'a',kind:'item',description:formatted,quantity:2,unitPrice:50}]}};
 const expected=renderTradeLinkDescription(formatted);
 const review=renderTradeLinkSavedDocumentPreview(row,workspace,id);
 assert.ok(review.includes(expected));
 assert.match(review,/<span class="tl-ref-item-index">1<\/span><dl><div><dt>Quantity<\/dt><dd>2<\/dd>/);
 assert.match(review,/Line total<\/dt><dd>100\.00 PHP/);
 assert.ok(renderTradeLinkSavedDocumentOutput(row,workspace,id).includes(expected));
});

test('styles avoid inline attributes and remain in the TradeLink bundle',()=>{
 const editor=readFileSync(new URL('../apps/TradeLink/ui/TradeLinkRichDescription.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(editor,/\bstyle=\{|dangerouslySetInnerHTML/);
 assert.match(editor,/injectCSS: false/);
 assert.match(readFileSync(new URL('../apps/TradeLink/ui/styles.css',import.meta.url),'utf8'),/tradelink-rich-description\.css/);
});
