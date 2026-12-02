import {dateInManila,participation} from './domain.js';
export const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Limited formatting; all raw HTML remains text.
export function formattedText(value) {
  const tokens=/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g;
  return String(value??'').split(tokens).map(part=>{
    if(part.startsWith('**')&&part.endsWith('**')&&part.length>4)return '<strong>'+escape(part.slice(2,-2))+'</strong>';
    if(part.startsWith('*')&&part.endsWith('*')&&part.length>2)return '<em>'+escape(part.slice(1,-1))+'</em>';
    const link=part.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if(link){
      try{
        const url=new URL(link[2]);
        if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password)
          return '<a href="'+escape(url.href)+'" target="_blank" rel="noopener noreferrer">'+escape(link[1])+'</a>';
      }catch{}
    }
    return escape(part);
  }).join('');
}
export function searchMatches(thread,query){
  const needle=String(query??'').trim().toLowerCase();
  if(!needle)return [];
  const fields=[{label:'Reference',text:thread.reference},{label:'Title',text:thread.title},{label:'Description',text:thread.body},
    ...thread.tags.map(text=>({label:'Tag',text})),
    ...thread.replies.filter(r=>!r.hidden).map(r=>({label:'Reply',text:r.body,target:r.id})),
    ...thread.resolutions.map(r=>({label:'Resolution',text:r.summary,target:r.id}))];
  return fields.filter(f=>f.text.toLowerCase().includes(needle)).map(f=>{
    const index=f.text.toLowerCase().indexOf(needle),start=Math.max(0,index-45),end=Math.min(f.text.length,index+needle.length+65);
    return {...f,excerpt:(start?'…':'')+f.text.slice(start,end)+(end<f.text.length?'…':'')};
  });
}
export function daysWaiting(thread,asOf=new Date()){
  if(thread.status!=='Waiting for Input'||!thread.waitingSince)return 0;
  return Math.max(0,Math.round((Date.parse(dateInManila(asOf))-Date.parse(dateInManila(thread.waitingSince)))/86400000));
}
export function dueLabel(thread,asOf=new Date()){
  if(thread.status==='Closed'||!thread.targetDate)return '';
  const day=dateInManila(asOf);
  return thread.targetDate<day?'Overdue':thread.targetDate===day?'Due today':'';
}
export function weeklyActivity(threads,filters){
  if(!filters.start||!filters.end||filters.start>filters.end)return [];
  const d=new Date(filters.start+'T00:00:00Z');
  if(!Number.isFinite(d.getTime())||!Number.isFinite(Date.parse(filters.end)))return [];
  d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
  const weeks=[];
  while(d.toISOString().slice(0,10)<=filters.end){
    const week=d.toISOString().slice(0,10);
    d.setUTCDate(d.getUTCDate()+6);
    const stop=d.toISOString().slice(0,10);
    const rows=participation(threads,{...filters,start:week<filters.start?filters.start:week,end:stop>filters.end?filters.end:stop});
    weeks.push({week,threads:rows.reduce((n,r)=>n+r.threads,0),replies:rows.reduce((n,r)=>n+r.replies,0)});
    d.setUTCDate(d.getUTCDate()+1);
  }
  return weeks;
}
export function departmentGroups(threads){
  return {pinned:threads.filter(t=>t.pinned),active:threads.filter(t=>!t.pinned&&t.status!=='Closed'),closed:threads.filter(t=>!t.pinned&&t.status==='Closed')};
}
