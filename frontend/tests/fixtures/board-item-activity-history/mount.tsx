import React from "react";
import {createRoot} from "react-dom/client";
import {BoardItemActivityLog,type ItemWorkspaceEvent} from "../../../board/collaboration/ui/BoardItemActivityLog";

const owner="11111111-1111-4111-8111-111111111111",editor="22222222-2222-4222-8222-222222222222";
const common={
  actorName:"QA Owner",actorId:owner,createdAt:"2026-12-23T16:00:00.123456Z",
  eventType:"item.cell_updated",message:"QA column change",columnName:"Status",groupName:"QA group",
};
const events:ItemWorkspaceEvent[]=[
  ...Array.from({length:54},(_,i)=>({...common,id:String(i+2),...(i===53?{}:{change:{before:null,after:""}})})),
  {...common,id:"56",actorName:"QA Editor",actorId:editor,columnName:"Notes",createdAt:"2026-12-23T16:00:00.123457Z",
    change:{before:"=SUM(1,2)",after:[false,0,{note:"<script>bad</script>",number:9007199254740992}],beforeJson:'"=SUM(1,2)"',afterJson:'[false, 0, {"note": "<script>bad</script>", "number": 9007199254740993}]'}},
  {...common,id:"57",actorName:"QA Editor",actorId:editor,createdAt:"2026-12-23T15:59:59Z",
    eventType:"item.updated",columnName:undefined,message:"QA full-item edit",change:{before:{title:"Old item"},after:{title:"New item"}}},
];
createRoot(document.getElementById("activity-root")!).render(<BoardItemActivityLog events={events} board={{title:"QA item",groups:[{title:"QA group",color:"#579bfc"}],columns:[{name:"Status",type:"status"},{name:"Notes",type:"text"}]}} refresh={()=>{(window as {refreshed?:number}).refreshed=((window as {refreshed?:number}).refreshed??0)+1;}} current={()=>true}/>);
