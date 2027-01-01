// CP-CRM-DARK-X-01: completes dark mode for screens whose own stylesheets
// hard-code light colours. While <html data-aps-monday-theme="dark"> is set,
// it reads computed colours and tags light surfaces, light borders and dark
// text with aps-dk-* classes; dark-adapter.css maps those classes to the
// near-black palette. It only adds or removes classes (no inline styles), keeps
// saturated controls (buttons, status fills) untouched, turns pastel status
// chips into dark tints of the same hue, and removes every tag in light mode.

const PREFIX='aps-dk-';
const SKIP_TAGS=new Set(['IMG','VIDEO','CANVAS','IFRAME','PICTURE','SOURCE','SCRIPT','STYLE','LINK','META','BR','HR','TEMPLATE','NOSCRIPT','OBJECT','EMBED','AUDIO','TRACK','DEFS','CLIPPATH','MASK','PATTERN','LINEARGRADIENT','RADIALGRADIENT','STOP','FILTER','SYMBOL','USE']);
// Content that must keep its own colours: maps, documents shown as paper, signatures.
// Board tables carry their own complete dark styles; walking their thousands of cells only cost time.
// Dashboard actions have their own high-contrast foreground and fill in both themes.
const SKIP_SELECTOR='[data-aps-dark-skip],.leaflet-container,.maplibregl-map,.mapboxgl-map,.gm-style,.aps-print-preview,.pdf-page,.signature-pad,.dash-hero .head-actions,.boards-dash-hero .boards-hero-actions,.board-updates-drawer svg.lucide,.ws-m-layer svg,.mb-board-live .board-table-custom';
const SVG_SHAPES=new Set(['rect','path','line','polyline','polygon','circle','ellipse']);
const SVG_TEXT=new Set(['text','tspan','textPath']);
const INTERACTIVE='a[href],button,summary,[role="button"],[role="tab"],[role="menuitem"],[role="option"],[role="row"],[tabindex]:not([tabindex="-1"]),tr,label';
export const HUES=Object.freeze(['red','orange','amber','green','teal','blue','indigo','pink']);

/* ---------- Colour maths (pure, unit-tested) ---------- */
function clamp01(v){return Math.min(1,Math.max(0,v));}
function oklabToRgb(L,a,b,alpha){
 const l=(L+0.3963377774*a+0.2158037573*b)**3,m=(L-0.1055613458*a-0.0638541728*b)**3,s=(L-0.0894841775*a-1.2914855480*b)**3;
 const lin=[4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.7076147010*s];
 const [r,g,bb]=lin.map(v=>{v=clamp01(v);return 255*(v<=0.0031308?12.92*v:1.055*v**(1/2.4)-0.055);});
 return {r,g,b:bb,a:alpha};
}
const num=(v,scale=1)=>String(v).trim().endsWith('%')?parseFloat(v)/100*scale:parseFloat(v);
/** Parses a computed CSS colour (rgb/rgba, color(srgb), oklch, oklab). */
const parsed=new Map();
export function parseColor(value){
 const text=String(value||'').trim().toLowerCase();
 if(!text||text==='transparent'||text==='none')return null;
 // A page uses a few dozen colours thousands of times.
 let color=parsed.get(text);
 if(color===undefined){if(parsed.size>2000)parsed.clear();color=parseColorText(text);parsed.set(text,color);}
 return color;
}
function parseColorText(text){
 let m=text.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
 if(m)return {r:+m[1],g:+m[2],b:+m[3],a:m[4]===undefined?1:num(m[4])};
 m=text.match(/^color\(srgb\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
 if(m)return {r:clamp01(+m[1])*255,g:clamp01(+m[2])*255,b:clamp01(+m[3])*255,a:m[4]===undefined?1:num(m[4])};
 m=text.match(/^oklch\(\s*([\d.]+%?)\s+([\d.]+%?)\s+([\d.]+|none)(?:deg)?(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
 if(m){const L=num(m[1]),C=num(m[2],0.4),H=m[3]==='none'?0:+m[3]*Math.PI/180;return oklabToRgb(L,C*Math.cos(H),C*Math.sin(H),m[4]===undefined?1:num(m[4]));}
 m=text.match(/^oklab\(\s*([\d.]+%?)\s+([-\d.]+%?)\s+([-\d.]+%?)(?:\s*\/\s*([\d.]+%?))?\s*\)$/);
 if(m)return oklabToRgb(num(m[1]),num(m[2],0.4),num(m[3],0.4),m[4]===undefined?1:num(m[4]));
 return null;
}
export function hsl({r,g,b}){
 const R=r/255,G=g/255,B=b/255,max=Math.max(R,G,B),min=Math.min(R,G,B),l=(max+min)/2,d=max-min;
 if(d<1e-6)return {h:0,s:0,l};
 const s=d/(1-Math.abs(2*l-1));
 let h=max===R?((G-B)/d)%6:max===G?(B-R)/d+2:(R-G)/d+4;
 h*=60;if(h<0)h+=360;
 return {h,s,l};
}
export function luminance({r,g,b}){
 const f=v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4;};
 return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);
}
export function hueName(h){
 if(h<15||h>=345)return 'red';if(h<40)return 'orange';if(h<65)return 'amber';if(h<160)return 'green';
 if(h<195)return 'teal';if(h<235)return 'blue';if(h<290)return 'indigo';return 'pink';
}
/** Perceptual lightness and chroma (OKLCH) of an sRGB colour. */
export function oklch({r,g,b}){
 const lin=v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;};
 const R=lin(r),G=lin(g),B=lin(b);
 const l=Math.cbrt(0.4122214708*R+0.5363325363*G+0.0514459929*B),m=Math.cbrt(0.2119034982*R+0.6806995451*G+0.1073969566*B),q=Math.cbrt(0.0883024619*R+0.2817188376*G+0.6299787005*B);
 const L=0.2104542553*l+0.7936177850*m-0.0040720468*q,a=1.9779984951*l-2.4285922050*m+0.4505937099*q,bb=0.0259040371*l+0.7827717662*m-0.8086757660*q;
 return {L,C:Math.hypot(a,bb)};
}
/** Greys, including blue-tinted slates; very light colours need lower chroma to count as grey. */
export function isNeutral(c){const {L,C}=oklch(c);return L>=0.9?C<0.022:C<0.05;}

/** Background: a class for a light surface, or null to keep the colour. */
export function backgroundClass(c,{large=true}={}){
 if(!c||c.a<0.35)return null;
 const {h,l}=hsl(c);
 if(isNeutral(c)){
  if(l>=0.985)return PREFIX+'s1';
  if(l>=0.93)return PREFIX+'s0';
  if(l>=0.8)return PREFIX+'s2';
  if(l>=0.62)return PREFIX+'s3';
  // Existing charcoal panels (large areas only; small chips keep their shade).
  if(large&&c.a>=0.9&&l>=0.06&&l<0.14)return PREFIX+'s0';
  if(large&&c.a>=0.9&&l>=0.14&&l<0.21)return PREFIX+'s1';
  if(large&&c.a>=0.9&&l>=0.21&&l<0.31)return PREFIX+'s2';
  return null;
 }
 if(l>=0.82)return PREFIX+'t-'+hueName(h);
 // Very dark, lightly tinted surfaces (navy/plum app backgrounds) also join the near-black scale.
 if(large&&c.a>=0.9&&l<0.21&&oklch(c).C<0.07)return l<0.14?PREFIX+'s0':PREFIX+'s1';
 return null;
}
/** Text: light ink for dark neutral text; a light tone of the same hue for dark coloured text. */
export function textClass(c){
 if(!c||c.a<0.3)return null;
 const {h,l}=hsl(c);
 if(isNeutral(c)){if(l<0.3)return PREFIX+'i1';if(l<0.56)return PREFIX+'i2';return null;}
 // 0.215 is what 4.5:1 needs on the lightest dark surface (#16181c); below it the text is hard to read.
 return luminance(c)<0.215?PREFIX+'c-'+hueName(h):null;
}
export function borderClass(c){
 if(!c||c.a<0.25)return null;
 const {h,l}=hsl(c);
 if(isNeutral(c))return l>=0.2?PREFIX+'b1':null;
 return l>=0.78?PREFIX+'bh-'+hueName(h):null;
}
/** A background-image gradient made only of light colours becomes a flat surface. */
export function gradientClass(image){
 if(!image||!image.includes('gradient('))return null;
 const colors=(image.match(/(?:rgba?|color|oklch|oklab)\([^()]*\)/g)||[]).map(parseColor).filter(Boolean);
 if(!colors.length||!colors.every(c=>c.a<0.35||hsl(c).l>=0.86))return null;
 const solid=colors.filter(c=>c.a>=0.35);
 if(!solid.length)return PREFIX+'gi';
 const avg={r:solid.reduce((n,c)=>n+c.r,0)/solid.length,g:solid.reduce((n,c)=>n+c.g,0)/solid.length,b:solid.reduce((n,c)=>n+c.b,0)/solid.length,a:1};
 return backgroundClass(avg)||PREFIX+'s1';
}
/** Light box-shadow rings (used as borders) become hairlines; soft light glows are dropped. */
export function shadowClass(shadow){
 if(!shadow||shadow==='none')return null;
 const colors=(shadow.match(/(?:rgba?|color|oklch|oklab)\([^()]*\)/g)||[]).map(parseColor).filter(Boolean);
 if(!colors.length||!colors.every(c=>isNeutral(c)&&hsl(c).l>=0.8&&c.a>=0.3))return null;
 return shadow.includes('inset')?PREFIX+'shr':PREFIX+'sh0';
}

/* ---------- DOM adapter ---------- */
function stripTags(el){
 if(!el.classList||!el.className)return false;
 const tags=[...el.classList].filter(name=>name.startsWith(PREFIX));
 if(tags.length)el.classList.remove(...tags);
 return tags.length>0;
}
function sameOutsideTags(a,b){
 const norm=v=>String(v||'').split(/\s+/).filter(x=>x&&!x.startsWith(PREFIX)).sort().join(' ');
 return norm(a)===norm(b);
}

/**
 * Starts the adapter for a document. Returns a stop function.
 * Covers the document body and any open shadow roots it meets (styles for
 * those are linked from cssHref).
 */
export function startDarkAdapter(doc=document,{cssHref=new URL('./dark-adapter.css',import.meta.url).href,budgetMs=10}={}){
 const html=doc.documentElement,win=doc.defaultView;
 const roots=new Map(); // root -> MutationObserver
 const queue=new Set();
 let effective=new WeakMap();
 let active=false,scheduled=false;

 const isDark=()=>html.dataset.apsMondayTheme==='dark';
 const skipped=el=>SKIP_TAGS.has(el.tagName?.toUpperCase())||Boolean(el.closest?.(SKIP_SELECTOR));

 function backgroundOf(el,style){
  // Original background of el, as rendered before tags (already-tagged ancestors count as dark).
  if(effective.has(el))return effective.get(el);
  const own=parseColor(style.backgroundColor);
  let result;
  if(own&&own.a>=0.35){
   const mapped=backgroundClass(own);
   result={mapped:Boolean(mapped)||luminance(own)<0.2,color:own};
  }else{
   const parent=el.parentElement||el.getRootNode?.().host;
   result=parent&&parent.nodeType===1?backgroundOf(parent,win.getComputedStyle(parent)):{mapped:true,color:null};
  }
  effective.set(el,result);
  return result;
 }

 function classify(el){
  const style=win.getComputedStyle(el);
  const out=[];
  if(el instanceof win.SVGElement){
   const tag=el.tagName;
   if(SVG_TEXT.has(tag)){const f=parseColor(style.fill);if(f&&isNeutral(f)&&hsl(f).l<0.35)out.push(PREFIX+'fi');}
   else if(SVG_SHAPES.has(tag)){
    // Gridlines have a colour of their own; a stroke in the text colour is an icon and stays legible.
    const st=style.stroke===style.color?null:parseColor(style.stroke);if(st&&isNeutral(st)&&hsl(st).l>=0.8&&parseFloat(style.strokeWidth)>0)out.push(PREFIX+'st');
    const f=parseColor(style.fill);if(tag==='rect'&&f&&f.a>=0.5&&isNeutral(f)&&hsl(f).l>=0.94)out.push(PREFIX+'fs');
   }
   return out;
  }
  const bgImage=gradientClass(style.backgroundImage);
  const fill=parseColor(style.backgroundColor);
  // Small tinted chips and icon wells keep their hue; only large tinted panels go near-black.
  const large=()=>{const r=el.getBoundingClientRect();return r.width*r.height>=9000;};
  const bg=bgImage||backgroundClass(fill,{large:Boolean(fill)&&fill.a>=0.9&&hsl(fill).l<0.31?large():true});
  if(bg){out.push(bg);if(bgImage)out.push(PREFIX+'gi');}
  const border=['Top','Right','Bottom','Left'].filter(side=>parseFloat(style['border'+side+'Width'])>0)
   .map(side=>borderClass(parseColor(style['border'+side+'Color']))).find(Boolean);
  if(border)out.push(border);
  const sh=shadowClass(style.boxShadow);if(sh)out.push(sh);
  // Text: only when the surface behind it is (or becomes) dark.
  const ink=textClass(parseColor(style.color));
  if(ink){
   const behind=backgroundOf(el,style);
   // Keep dark text on kept colour fills (a yellow button, a status bar).
   if(bg||behind.mapped)out.push(ink);
  }
  if(out.some(name=>/^aps-dk-s[0-3]$|^aps-dk-t-/.test(name))&&el.matches(INTERACTIVE))out.push(PREFIX+'ia');
  return out;
 }

 function collect(node,into,limit=Infinity){
  if(!node)return;
  if(node.nodeType===11){for(const child of node.children){collect(child,into,limit);if(into.length>=limit)return;}return;}
  if(node.nodeType!==1||skipped(node))return;
  into.push(node);
  if(node.shadowRoot)attach(node.shadowRoot);
  const walker=doc.createTreeWalker(node,1,{acceptNode:n=>SKIP_TAGS.has(n.tagName?.toUpperCase())||n.matches?.(SKIP_SELECTOR)?2:1});
  for(let n=walker.nextNode();n&&into.length<limit;n=walker.nextNode()){into.push(n);if(n.shadowRoot)attach(n.shadowRoot);}
 }

 // Work list: whole subtrees for new content; a capped subtree for state (class) changes.
 const shallow=new Set();
 let pending=[];
 function run(limitMs){
  scheduled=false;
  if(!active){queue.clear();shallow.clear();pending=[];return;}
  const start=performance.now(),plan=[];
  effective=new WeakMap();
  // Read first, write last: every write before a read makes the browser recompute styles,
  // which on a large screen cost seconds. New content has no tags yet, so it needs one pass.
  while(pending.length||queue.size||shallow.size){
   if(!pending.length){
    const [node]=queue.size?queue:shallow;
    const deep=queue.delete(node);if(!deep)shallow.delete(node);
    // Content inside another queued node is covered by that node's own walk.
    if(node.isConnected&&!(deep&&queue.has(node.parentNode)))collect(node,pending,deep?Infinity:400);
    continue;
   }
   const chunk=pending.splice(0,250).filter(el=>el.isConnected);
   for(const el of chunk)stripTags(el);
   for(const el of chunk){const names=classify(el);if(names.length)plan.push([el,names]);}
   if(performance.now()-start>limitMs)break;
  }
  for(const [el,names] of plan)el.classList.add(...names);
  if(pending.length||queue.size||shallow.size)schedule();
 }
 function schedule(){
  if(scheduled)return;scheduled=true;
  win.requestAnimationFrame(()=>run(budgetMs));
 }

 function onMutations(records){
  if(!active)return;
  for(const r of records){
   if(r.type==='childList'){for(const n of r.addedNodes)if(n.nodeType===1)queue.add(n);}
   else if(r.type==='attributes'&&r.target.nodeType===1&&!sameOutsideTags(r.oldValue,r.target.getAttribute('class'))){
    // A state change (selected, active, open) can change colours: re-check the element and its subtree.
    shallow.add(r.target);
   }
  }
  // Run inside the microtask so freshly rendered screens never paint light first;
  // very large screens finish over the next frames.
  if(queue.size||shallow.size)run(budgetMs*4);
 }

 function attach(root){
  if(roots.has(root))return;
  const observer=new win.MutationObserver(onMutations);
  observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['class'],attributeOldValue:true});
  roots.set(root,observer);
  // A stylesheet that finishes loading later can change colours: re-check that root (and its host).
  root.addEventListener('load',event=>{
   if(!active||event.target?.tagName!=='LINK')return;
   queue.add(root.nodeType===9?root.body:root);
   if(root.host)shallow.add(root.host);
   schedule();
  },true);
  if(root!==doc&&root.nodeType===11&&!root.querySelector?.('link[data-aps-dark-adapter]')){
   const link=doc.createElement('link');link.rel='stylesheet';link.href=cssHref;link.dataset.apsDarkAdapter='';
   root.prepend(link);
  }
  if(active)queue.add(root.nodeType===9?root.body:root);
 }

 function clearAll(){
  const all=[];
  for(const root of roots.keys())all.push(...root.querySelectorAll('[class*="'+PREFIX+'"]'));
  for(const el of all)stripTags(el);
 }

 function onHover(event){
  if(!active)return;
  // Light hover backgrounds appear only while hovered: check the hovered chain once.
  const path=event.composedPath?.().filter(n=>n.nodeType===1).slice(0,4)||[];
  win.requestAnimationFrame(()=>{
   for(const el of path){
    if(el.classList.contains(PREFIX+'hv')||skipped(el))continue;
    const c=parseColor(win.getComputedStyle(el).backgroundColor);
    const cls=backgroundClass(c);
    if(cls&&!el.classList.contains(cls))el.classList.add(PREFIX+'hv');
   }
  });
 }

 function setActive(on){
  if(on===active)return;
  active=on;
  if(on){attach(doc);for(const root of roots.keys())queue.add(root.nodeType===9?root.body:root);run(budgetMs*6);}
  else{queue.clear();shallow.clear();pending=[];clearAll();}
 }

 const themeObserver=new win.MutationObserver(()=>setActive(isDark()));
 themeObserver.observe(html,{attributes:true,attributeFilter:['data-aps-monday-theme']});
 doc.addEventListener('pointerover',onHover,{capture:true,passive:true});
 attach(doc);
 setActive(isDark());
 return function stop(){
  themeObserver.disconnect();doc.removeEventListener('pointerover',onHover,{capture:true});
  for(const observer of roots.values())observer.disconnect();
  clearAll();roots.clear();active=false;
 };
}
