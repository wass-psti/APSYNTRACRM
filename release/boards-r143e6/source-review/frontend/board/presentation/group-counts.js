/** Safe display formatting for partially available board group aggregates. */
export function boardGroupArchiveSuffix(activeCount,archivedCount){
 if(!Number.isSafeInteger(archivedCount)||archivedCount<=0)return '';
 const archived=archivedCount.toLocaleString('en-US');
 if(!Number.isSafeInteger(activeCount)||activeCount<0)
  return ' · '+archived+' archived';
 return ' · '+activeCount.toLocaleString('en-US')+' active · '+archived+' archived';
}


/** Format the board's configured item terminology, without changing its stored label. */
export function boardGroupItemTerm(label,count){
 const term=String(label??'').trim()||'Item';
 const match=term.match(/^(.*?)([^\s]+)$/u);
 const lead=match[1],word=match[2];
 const lower=word.toLowerCase();
 const irregular={people:'person',children:'child',employees:'employee',statuses:'status'};
 let singular=word,plural=word;
 const preserveCase=(value)=>word===word.toUpperCase()?value.toUpperCase():/^[A-Z]/.test(word)?value[0].toUpperCase()+value.slice(1):value;
 if(Object.hasOwn(irregular,lower))singular=preserveCase(irregular[lower]);
 else if(lower==='person'||lower==='child')plural=preserveCase(lower==='person'?'people':'children');
 else if(/[^aeiou]ies$/i.test(word))singular=word.slice(0,-3)+(word.endsWith('IES')?'Y':'y');
 else if(/(?:ches|shes|xes|zes|sses)$/i.test(word))singular=word.slice(0,-2);
 else if(/s$/i.test(word)&&!/(?:ss|us|is)$/i.test(word))singular=word.slice(0,-1);
 else if(/[^aeiou]y$/i.test(word))plural=word.slice(0,-1)+(word.endsWith('Y')?'IES':'ies');
 else if(/(?:ss|sh|ch|x|z|us)$/i.test(word))plural=word+'es';
 else plural=word+'s';
 const result=lead+(count===1?singular:plural);
 return result[0].toUpperCase()+result.slice(1);
}

/** Subitem counts must be supplied by an authorized data source, never inferred from item count. */
export function boardGroupCountLabel({count,persistedCount=null,partial=false,label='Item',archiveSuffix='',subitemCount=null}={}){
 const unit=n=>boardGroupItemTerm(label,n);
 const primary=persistedCount===null
  ?`${count} ${unit(count)}${partial?' shown':''}`
  :count===persistedCount?`${persistedCount} ${unit(persistedCount)}`:`Showing ${count} of ${persistedCount} ${unit(persistedCount)}`;
 const sub=Number.isSafeInteger(subitemCount)&&subitemCount>0?` / ${subitemCount} Subitem${subitemCount===1?'':'s'}`:'';
 return primary+sub+archiveSuffix;
}

export function boardGroupChevron(collapsed=false){
 return `<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${collapsed?'m6 3.5 4.5 4.5L6 12.5':'m3.5 6 4.5 4.5L12.5 6'}"/></svg>`;
}
