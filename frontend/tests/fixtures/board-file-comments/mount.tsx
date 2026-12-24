import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BoardFileComments,type FileComment,type FileCommentsSnapshot,type FileCommentsCallbacks} from '../../../board/collaboration/ui/BoardFileComments';
const boardId='11111111-1111-4111-8111-111111111111',itemId='22222222-2222-4222-8222-222222222222',fileId='33333333-3333-4333-8333-333333333333',actorId='44444444-4444-4444-8444-444444444444';
const viewOnly=new URLSearchParams(location.search).has('viewer');let comments:FileComment[]=[],reads=0,writes=0,lost=true;const receipts=new Set<string>();
function snapshot():FileCommentsSnapshot{return {boardId,itemId,fileId,actorId,canComment:!viewOnly,comments:structuredClone(comments)};}
const file={id:fileId,storagePath:boardId+'/'+itemId+'/qa.png',fileName:'qa.png',sizeBytes:10,mimeType:'image/png',createdAt:'2026-12-24T00:00:00Z',authorName:'Owner'};
const url='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="420"><rect width="720" height="420" fill="#cddff9"/><rect x="40" y="50" width="280" height="310" fill="#2367b0"/><rect x="380" y="50" width="280" height="310" fill="#e9a829"/></svg>');
const callbacks:FileCommentsCallbacks={load:async()=>{reads++;return snapshot();},mutate:async(_,id,action,data)=>{writes++;if(!receipts.has(id)){
 receipts.add(id);const row=comments.find(x=>x.id===data.id);
 if(action==='post'||action==='reply'){const x=typeof data.x==='number'?data.x:null,y=typeof data.y==='number'?data.y:null;comments.push({id,parentId:action==='reply'?String(data.id):null,authorId:actorId,authorName:'QA Owner',body:String(data.body),x,y,pin:x===null?null:1+Math.max(0,...comments.map(c=>c.pin??0)),resolved:false,likes:0,liked:false,revision:1,createdAt:new Date().toISOString()});}
 else if(row&&action==='like'){row.liked=Boolean(data.desired);row.likes=row.liked?1:0;}else if(row&&action==='resolve')row.resolved=Boolean(data.desired);else if(row&&action==='edit'){row.body=String(data.body);row.revision++;}else if(row&&action==='delete')comments=comments.filter(c=>c.id!==row.id&&c.parentId!==row.id);
 }if(lost&&action==='post'){lost=false;throw Error('Lost receipt');}return snapshot();}};
Object.assign(window,{qaFileCounters:()=>({reads,writes,count:comments.length})});
function Fixture(){const [open,setOpen]=useState(true);return <>{open?<BoardFileComments file={file} url={url} current={()=>true} close={()=>setOpen(false)} callbacks={callbacks} canEdit={!viewOnly}/>:<button type="button" onClick={()=>setOpen(true)}>Reopen file</button>}</>;}
createRoot(document.getElementById('root')!).render(<Fixture/>);
