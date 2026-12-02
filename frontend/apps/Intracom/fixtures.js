import {DEPARTMENTS,HR,makeThread,addReply,changeThread,dateInManila} from './domain.js';
export const DEMO_ACTOR='demo-2';
export function createFixtures(now=new Date()) {
  const day=dateInManila(now), at=new Date(day+'T00:00:00+08:00');
  const make=(id,department,type,title,body,actor,owner='',priority='Normal')=>makeThread({
    department,type,title,body,owner,priority,targetDate:day,tags:'demo'
  },{id,actor,now:at});
  const update=(thread,input)=>changeThread(thread,input,{actor:DEMO_ACTOR,now:at});
  const resolved=(id,title)=> {
    let thread=make(id,DEPARTMENTS[2],'Issue',title,'Synthetic demonstration only.',DEMO_ACTOR,DEMO_ACTOR);
    for(let i=1;i<=3;i++)thread=addReply(thread,{body:'Demo progress update '+i},DEMO_ACTOR,at);
    return update(thread,{action:'close',outcome:'Resolved',summary:'Sample outcome recorded.',credited:DEMO_ACTOR});
  };
  return [
    make('0001',DEPARTMENTS[1],'Issue','Site survey information missing','Sample request for site photos.','demo-1','','High'),
    update(make('0002',DEPARTMENTS[2],'Issue','Prepare installation plan','Synthetic installation discussion.','demo-1',DEMO_ACTOR),{action:'update',status:'In Progress',nextAction:'Review sample drawing'}),
    update(make('0003','IT','Request','Demo device inventory','Synthetic inventory question.','demo-3','demo-3'),{action:'update',status:'Waiting for Input',waitingOn:'Demo Sales',waitingFor:'Sample device list'}),
    resolved('0004','Review sample survey plan'),
    resolved('0005','Complete sample equipment checklist'),
    make('0006',HR,'Topic','Fictional HR sample','No real employee information.','demo-4','demo-4')
  ];
}
