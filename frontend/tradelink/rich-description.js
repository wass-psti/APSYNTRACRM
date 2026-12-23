/**
 * CP-TL-RICH-DESC-01 — formatted Quotation item descriptions.
 *
 * The production validator accepts a closed list of line-item keys, so the
 * formatting travels inside the existing `description` string and no database
 * change is needed. Only strings that start with RICH_MARK are interpreted.
 * A description without formatting is stored exactly as typed, and every
 * description saved before this feature keeps rendering literally.
 *
 * Grammar, one block per line after RICH_MARK:
 *   "## " heading · "### " subheading · "- " bullet · "1. " number
 *   (two leading spaces per list level) · {center} {right} {justify} alignment
 *   **bold** *italic* __underline__ ~~strike~~ {red}colour{/} · "\n" line break
 * A backslash makes the next character literal. All output is escaped.
 */
export const RICH_MARK='\u2063';
export const RICH_COLORS=Object.freeze([
 ['gray','Gray'],['red','Red'],['orange','Orange'],
 ['green','Green'],['blue','Blue'],['purple','Purple']
]);
export const RICH_ALIGNMENTS=Object.freeze(['center','right','justify']);
const COLORS=new Set(RICH_COLORS.map(([id])=>id));
const MARKS=Object.freeze([['bold','**'],['underline','__'],['strike','~~'],['italic','*']]);
const MAX_LEVEL=4;
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({
 '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));
const clean=value=>String(value??'').replaceAll(RICH_MARK,'');
export const isTradeLinkRichDescription=value=>typeof value==='string'&&value.startsWith(RICH_MARK);

/* ---------- text -> lines ---------- */
function parseInline(source){
 const runs=[],on={};
 let text='',color='';
 const flush=()=>{
  if(text)runs.push({text,...on,...(color?{color}:{})});
  text='';
 };
 const toggle=name=>{flush();if(on[name])delete on[name];else on[name]=true;};
 for(let i=0;i<source.length;i++){
  const char=source[i];
  if(char==='\\'&&i+1<source.length){
   i++;text+=source[i]==='n'?'\n':source[i];continue;
  }
  const mark=MARKS.find(([,token])=>source.startsWith(token,i));
  if(mark){toggle(mark[0]);i+=mark[1].length-1;continue;}
  if(char==='{'){
   const token=/^\{(\/|[a-z]+)\}/.exec(source.slice(i,i+12));
   if(token&&(token[1]==='/'||COLORS.has(token[1]))){
    flush();color=token[1]==='/'?'':token[1];i+=token[0].length-1;continue;
   }
  }
  text+=char;
 }
 flush();
 return runs;
}
/** Flat, bounded representation shared by the editor, screen and print output. */
export function parseTradeLinkDescription(value){
 const source=String(value??'').replace(/\r\n?/g,'\n');
 if(!isTradeLinkRichDescription(source))
  return source.split('\n').map(text=>({kind:'p',runs:text?[{text}]:[]}));
 let level=-1;
 return source.slice(RICH_MARK.length).split('\n').map(raw=>{
  let rest=raw,line={kind:'p'};
  const list=/^( *)(?:(-)|(\d{1,6})\.)(?: |$)/.exec(rest);
  const heading=/^(###?)(?: |$)/.exec(rest);
  if(list){
   level=Math.min(Math.floor(list[1].length/2),level+1,MAX_LEVEL);
   line=list[2]?{kind:'li',ordered:false,level}:{kind:'li',ordered:true,number:Number(list[3]),level};
   rest=rest.slice(list[0].length);
  }else{
   level=-1;
   if(heading){line={kind:heading[1]==='##'?'h2':'h3'};rest=rest.slice(heading[0].length);}
  }
  const align=/^\{(center|right|justify)\}/.exec(rest);
  if(align){line.align=align[1];rest=rest.slice(align[0].length);}
  return {...line,runs:parseInline(rest)};
 });
}

/* ---------- lines -> text ---------- */
const escapeInline=text=>text.replace(/[\\*_~{}]/g,'\\$&').replaceAll('\n','\\n');
function serializeInline(runs){
 let output='',active={},color='';
 const move=(next,nextColor)=>{
  for(const [name,token] of MARKS)if(!!active[name]!==!!next[name])output+=token;
  if(color!==nextColor)output+=nextColor?'{'+nextColor+'}':'{/}';
  active=next;color=nextColor;
 };
 for(const run of runs){
  if(!run.text)continue;
  move(run,COLORS.has(run.color)?run.color:'');
  output+=escapeInline(run.text);
 }
 move({},'');
 return output;
}
const lineText=line=>line.runs.map(run=>run.text).join('');
const plainLine=line=>line.kind==='p'&&!line.align&&line.runs.every(run=>
 !run.color&&MARKS.every(([name])=>!run[name]));
export function serializeTradeLinkDescription(lines){
 if(!lines.some(line=>lineText(line).trim()))return '';
 if(lines.every(plainLine))return lines.map(lineText).join('\n');
 return RICH_MARK+lines.map(line=>{
  const align=line.align?'{'+line.align+'}':'';
  const text=align+serializeInline(line.runs);
  if(line.kind==='li')return '  '.repeat(line.level)+(line.ordered?line.number+'. ':'- ')+text;
  if(line.kind==='h2')return '## '+text;
  if(line.kind==='h3')return '### '+text;
  // Typed text that merely looks like a list or heading stays literal text.
  return text.replace(/^( *\d{1,6})(?=\.(?: |$))/,'$1\\').replace(/^( *)(?=(?:-|###?)(?: |$))/,'$1\\');
 }).join('\n');
}

/* ---------- lists ---------- */
/** Group flat list lines into nested lists; a numbered restart is a new list. */
function group(lines){
 const blocks=[],stack=[];
 for(const line of lines){
  if(line.kind!=='li'){stack.length=0;blocks.push(line);continue;}
  stack.length=Math.min(stack.length,line.level+1);
  let list=stack[line.level];
  if(!list||list.ordered!==line.ordered||
    (line.ordered&&line.number!==list.start+list.items.length)){
   list={kind:'list',ordered:line.ordered,start:line.ordered?line.number:1,items:[]};
   const parent=line.level?stack[line.level-1]:null;
   if(parent)parent.items.at(-1).lists.push(list);else blocks.push(list);
   stack.length=line.level;stack[line.level]=list;
  }
  list.items.push({line,lists:[]});
 }
 return blocks;
}

/* ---------- output ---------- */
function inlineHtml(runs){
 return runs.map(run=>{
  let html=escapeHtml(run.text).replaceAll('\n','<br>');
  if(run.strike)html='<s>'+html+'</s>';
  if(run.underline)html='<u>'+html+'</u>';
  if(run.italic)html='<em>'+html+'</em>';
  if(run.bold)html='<strong>'+html+'</strong>';
  if(COLORS.has(run.color))html='<span data-tl-color="'+run.color+'">'+html+'</span>';
  return html;
 }).join('');
}
const alignAttribute=line=>line.align?' data-tl-align="'+line.align+'"':'';
function blockHtml(block){
 if(block.kind==='list'){
  const tag=block.ordered?'ol':'ul';
  return '<'+tag+(block.ordered&&block.start!==1?' start="'+block.start+'"':'')+'>'+
   block.items.map(({line,lists})=>'<li><p'+alignAttribute(line)+'>'+(inlineHtml(line.runs)||'<br>')+
    '</p>'+lists.map(blockHtml).join('')+'</li>').join('')+'</'+tag+'>';
 }
 const heading=block.kind==='h2'?' class="tl-rich-h2" role="heading" aria-level="4"':
  block.kind==='h3'?' class="tl-rich-h3" role="heading" aria-level="5"':'';
 return '<p'+heading+alignAttribute(block)+'>'+(inlineHtml(block.runs)||'<br>')+'</p>';
}
/** Escaped HTML. Unformatted text returns only its escaped characters. */
export function renderTradeLinkDescription(value){
 if(!isTradeLinkRichDescription(value))return escapeHtml(value);
 return '<div class="tl-rich">'+group(parseTradeLinkDescription(value)).map(blockHtml).join('')+'</div>';
}
/** Words only, for one-line summaries and exports. */
export function tradeLinkPlainDescription(value){
 if(!isTradeLinkRichDescription(value))return String(value??'');
 return parseTradeLinkDescription(value).map(line=>
  (line.kind==='li'?'  '.repeat(line.level)+(line.ordered?line.number+'. ':'- '):'')+lineText(line)).join('\n');
}

/* ---------- editor document (ProseMirror JSON) ---------- */
function inlineNodes(runs){
 return runs.flatMap(run=>{
  const marks=MARKS.filter(([name])=>run[name]).map(([type])=>({type}));
  if(COLORS.has(run.color))marks.push({type:'textColor',attrs:{color:run.color}});
  return run.text.split('\n').flatMap((text,index)=>[
   ...(index?[{type:'hardBreak'}]:[]),
   ...(text?[{type:'text',text,...(marks.length?{marks}:{})}]:[])
  ]);
 });
}
function blockNode(block){
 if(block.kind==='list')return {
  type:block.ordered?'orderedList':'bulletList',
  ...(block.ordered?{attrs:{start:block.start}}:{}),
  content:block.items.map(({line,lists})=>({type:'listItem',content:[
   blockNode({...line,kind:'p'}),...lists.map(blockNode)]}))
 };
 const heading=block.kind==='h2'?2:block.kind==='h3'?3:0;
 return {type:heading?'heading':'paragraph',
  attrs:{textAlign:block.align||null,...(heading?{level:heading}:{})},
  content:inlineNodes(block.runs)};
}
export function tradeLinkDescriptionToDoc(value){
 return {type:'doc',content:group(parseTradeLinkDescription(value)).map(blockNode)};
}
function nodeRuns(node){
 return (node.content||[]).map(child=>{
  if(child.type==='hardBreak')return {text:'\n'};
  const run={text:clean(child.text)};
  for(const mark of child.marks||[]){
   if(mark.type==='textColor')run.color=mark.attrs?.color;
   else run[mark.type]=true;
  }
  return run;
 });
}
export function tradeLinkDescriptionFromDoc(doc){
 const lines=[];
 const visit=(node,level)=>{
  if(node.type==='bulletList'||node.type==='orderedList'){
   const ordered=node.type==='orderedList';
   (node.content||[]).forEach((item,index)=>{
    const [first,...rest]=item.content||[];
    lines.push({kind:'li',ordered,number:(node.attrs?.start??1)+index,
     level:Math.min(level,MAX_LEVEL),
     ...(first?.attrs?.textAlign?{align:first.attrs.textAlign}:{}),runs:nodeRuns(first||{})});
    rest.forEach(child=>visit(child,level+1));
   });
   return;
  }
  lines.push({kind:node.type==='heading'?(node.attrs?.level===2?'h2':'h3'):'p',
   ...(RICH_ALIGNMENTS.includes(node.attrs?.textAlign)?{align:node.attrs.textAlign}:{}),
   runs:nodeRuns(node)});
 };
 (doc?.content||[]).forEach(node=>visit(node,0));
 return serializeTradeLinkDescription(lines);
}
