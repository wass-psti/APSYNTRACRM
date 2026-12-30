/** Safe display formatting for partially available board group aggregates. */
export function boardGroupArchiveSuffix(activeCount,archivedCount){
 if(!Number.isSafeInteger(archivedCount)||archivedCount<=0)return '';
 const archived=archivedCount.toLocaleString('en-US');
 if(!Number.isSafeInteger(activeCount)||activeCount<0)
  return ' · '+archived+' archived';
 return ' · '+activeCount.toLocaleString('en-US')+' active · '+archived+' archived';
}

/** Ordinary boards call their rows "Board name" until someone renames the first
 * column. "Item" and "Record" are the defaults the server stored for them. */
export const ORDINARY_ITEM_TITLE='Board name';
export function ordinaryBoardItemTitle(label){
 const text=String(label??'').trim();
 return !text||/^(?:item|record)$/i.test(text)?ORDINARY_ITEM_TITLE:text;
}

/** Apply the board's existing item terminology without changing stored labels. */
export function boardGroupItemTerm(label,count){
 const term=String(label??'').trim()||'Item';
 const [,prefix,word]=term.match(/^(.*?)(\S+)$/su);
 const lower=word.toLowerCase();
 const pairs=[
  ['person','people'],['child','children'],['status','statuses'],
  ['employee','employees'],['analysis','analyses']
 ];
 const pair=pairs.find(([single,many])=>lower===single||lower===many);
 let noun=word;
 if(pair){
  const chosen=pair[count===1?0:1];
  noun=word===word.toUpperCase()?chosen.toUpperCase():
   /^[A-Z]/.test(word)?chosen[0].toUpperCase()+chosen.slice(1):chosen;
 }else if(count===1){
  if(/[^aeiou]ies$/i.test(word))noun=word.slice(0,-3)+(word.endsWith('IES')?'Y':'y');
  else if(/(?:ches|shes|xes|zes|sses)$/i.test(word))noun=word.slice(0,-2);
  else if(/s$/i.test(word)&&!/(?:ss|us|is)$/i.test(word))noun=word.slice(0,-1);
 }else if(/[^aeiou]y$/i.test(word)){
  noun=word.slice(0,-1)+(word.endsWith('Y')?'IES':'ies');
 }else if(/(?:ss|sh|ch|x|z|us)$/i.test(word)){
  noun=word+(word===word.toUpperCase()?'ES':'es');
 }else if(!/s$/i.test(word)){
  noun=word+(word===word.toUpperCase()?'S':'s');
 }
 const result=prefix+noun;
 return result[0].toUpperCase()+result.slice(1);
}

export function boardGroupCountLabel({count,persistedCount=null,partial=false,label='Item',archiveSuffix='',subitemCount=null}){
 const known=Number.isSafeInteger(persistedCount)&&persistedCount>=count;
 const total=known?persistedCount:count;
 const countText=count.toLocaleString('en-US');
 const noun=boardGroupItemTerm(label,total);
 // CP-BOARD-ROWS-01: an empty group reads "No Items" ("No Board names"), as in Monday.
 if(total===0&&count===0&&!partial)return 'No '+noun+archiveSuffix;
 // A stale total must not imply that fewer records exist than are already visible.
 const prefix=known&&count<total?'Showing '+countText+' of '+total.toLocaleString('en-US'):countText;
 const shown=!known&&(partial||persistedCount!==null)?' shown':'';
 const sub=Number.isSafeInteger(subitemCount)&&subitemCount>0?' / '+subitemCount.toLocaleString('en-US')+' Subitem'+(subitemCount===1?'':'s'):'';
 return prefix+' '+noun+shown+sub+archiveSuffix;
}
