import {PEOPLE} from './domain.js';
// All recipient IDs belong to the fictional fixture roster. Nothing is delivered externally.
export function eventRecipients(thread,event,actor,{previous=null,preferences={}}={}){
  const recipients=new Set();
  const direct=id=>{if(id&&id!==actor&&PEOPLE.some(p=>p.id===id))recipients.add(id);};
  const triage=()=>PEOPLE.filter(p=>p.department===thread.department).forEach(p=>direct(p.id));
  if(event==='Published'){triage();direct(thread.owner);thread.mentions.forEach(direct);}
  if(event==='Reply'){
    const reply=thread.replies.at(-1);
    reply?.mentions.forEach(direct);
    if(reply?.quote)direct(thread.replies.find(r=>r.id===reply.quote)?.author);
  }
  if(event==='Transferred'||previous&&previous.owner!==thread.owner){direct(thread.owner);direct(previous?.owner);triage();}
  if(['Closed','Reopened'].includes(event)){direct(thread.author);direct(thread.owner);}
  if(['Closure requested','Reopening requested'].includes(event))triage();
  if(event!=='Published'){
    thread.followers.filter(id=>!thread.muted.includes(id)&&!preferences[id]?.mute).forEach(direct);
  }
  return [...recipients].sort();
}
