import {createElement as h,useEffect} from 'react';
import {
 formatTradeLinkTimestamp,
 TRADELINK_TIME_ZONE_LABEL
} from '../../../tradelink/time.js';

function revisionState(revision){
 if(revision.approved===true)return {label:'Approved',approved:true};
 const state=typeof revision.workflowState==='string'?revision.workflowState:'unknown';
 return {label:state.replaceAll('-',' '),approved:false};
}

function reviewTime(label,value){
 if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))return null;
 return h('small',{
  key:label,
  className:'tl-revision-history-review-time'
 },[
  label+': ',
  h('time',{
   dateTime:value,
   title:TRADELINK_TIME_ZONE_LABEL
  },formatTradeLinkTimestamp(value))
 ]);
}

export function TradeLinkApprovalStatus({revision}){
 const state=revisionState(revision);
 const reviewTimes=[
  reviewTime('Primary review',revision.primaryAt),
  reviewTime('Secondary review',revision.secondaryAt)
 ].filter(Boolean);
 return h('div',{className:'tl-revision-approval-summary'},[
  h('span',{
   key:'approval-state',
   className:'tl-revision-state'+(state.approved?' is-approved':'')
  },state.label),
  ...reviewTimes
 ]);
}

export function TradeLinkRevisionHistory({
 documentId,
 selectedRevision,
 revisions=[],
 canPrint=false,
 busy=false,
 onReady
}){
 useEffect(()=>{
  if(typeof onReady==='function')onReady();
 },[onReady]);

 if(!documentId||!Array.isArray(revisions)||revisions.length===0)return null;

 return h('section',{
  className:'tl-document-revision-history',
  'aria-labelledby':'tl-revision-history-title',
  'data-document-id':documentId
 },[
  h('div',{className:'tl-revision-history-heading'},[
   h('h3',{id:'tl-revision-history-title'},'Revision history'),
   h('span',null,revisions.length+' saved '+(revisions.length===1?'revision':'revisions'))
  ]),
  h('ol',null,revisions.map(revision=>{
   const revisionNumber=Number(revision.revision);
   const isSelected=revisionNumber===Number(selectedRevision);
   const warning=revision.snapshotSource==='baseline'&&revisionNumber>1;
   return h('li',{
    key:revisionNumber,
    className:'tl-revision-history-item'+(isSelected?' is-selected':'')
   },[
    h('div',{className:'tl-revision-history-meta'},[
     h('strong',null,'Revision '+revisionNumber),
     h(TradeLinkApprovalStatus,{revision}),
     revision.current===true?h('span',{className:'tl-revision-current'},'Current'):null,
     h('small',null,h('time',{
      dateTime:revision.revisionAt,
      title:TRADELINK_TIME_ZONE_LABEL
     },formatTradeLinkTimestamp(revision.revisionAt)))
    ]),
    h('div',{className:'tl-revision-history-actions'},[
     h('button',{
      type:'button',
      className:'secondary',
      'data-action':'tradelink-document-revision-open',
      'data-id':documentId,
      'data-revision':String(revisionNumber),
      'aria-label':'View revision '+revisionNumber,
      disabled:busy||isSelected
     },'View'),
     canPrint&&revision.approved===true?h('button',{
      type:'button',
      className:'secondary',
      'data-action':'tradelink-document-revision-print',
      'data-id':documentId,
      'data-revision':String(revisionNumber),
      'aria-label':'Print approved revision '+revisionNumber,
      disabled:busy
     },'Print PDF'):null
    ]),
    warning?h('p',{className:'tl-revision-history-warning'},
     'Earlier revisions were not retained before revision history activation.'):null
   ]);
  }))
 ]);
}
