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
 if(!value)return null;
 return h('small',{className:'tl-revision-review-time'},[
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
   className:'tl-revision-state'+(state.approved?' is-approved':'')
  },state.label),
  ...reviewTimes
 ]);
}

export function TradeLinkRevisionHistory({
 documentId,
 selectedRevision,
 revisions=[],
 canManage=false,
 busy=false,
 onReady
}){
 useEffect(()=>{
  if(typeof onReady==='function')onReady();
 },[onReady]);

 if(!documentId||!Array.isArray(revisions)||revisions.length===0)return null;

 const selected=Number(selectedRevision);
 return h('section',{
  className:'tl-document-revision-history',
  'aria-labelledby':'tl-revision-history-title',
  'data-document-id':documentId
 },[
  h('div',{className:'tl-section-heading'},[
   h('div',null,[
    h('h3',{id:'tl-revision-history-title'},'Revision history & details'),
    h('p',null,'Open a prior signed snapshot without changing the current document.')
   ]),
   h('span',{className:'tl-document-count'},
    revisions.length+' revision'+(revisions.length===1?'':'s'))
  ]),
  h('ul',{className:'tl-document-revision-list'},revisions.map(revision=>{
   const revisionNumber=Number(revision.revision);
   const current=revision.current===true;
   const isSelected=revisionNumber===selected;
   const warning=revision.snapshotSource==='baseline';
   return h('li',{
    key:revisionNumber,
    className:'tl-document-revision-row'+
     (current?' is-current':'')+(isSelected?' is-selected':'')
   },[
    h('div',{className:'tl-revision-history-meta'},[
     h('strong',null,'Revision '+revisionNumber),
     h(TradeLinkApprovalStatus,{revision}),
     current?h('span',{className:'tl-revision-current'},'Current'):null,
     h('small',null,h('time',{
      dateTime:revision.revisionAt,
      title:TRADELINK_TIME_ZONE_LABEL
     },formatTradeLinkTimestamp(revision.revisionAt)))
    ]),
    warning?h('p',{className:'tl-revision-warning'},
     'This revision is a baseline snapshot retained for document history.'):null,
    h('div',{className:'tl-revision-actions'},[
     h('button',{
      type:'button',
      className:'secondary',
      'data-action':'tradelink-document-revision-open',
      'data-id':documentId,
      'data-revision':String(revisionNumber),
      'aria-label':'View revision '+revisionNumber,
      disabled:busy||isSelected
     },'View'),
     canManage&&revision.approved===true?h('button',{
      type:'button',
      className:'secondary',
      'data-action':'tradelink-document-revision-print',
      'data-id':documentId,
      'data-revision':String(revisionNumber),
      'aria-label':'Print approved revision '+revisionNumber,
      disabled:busy
     },'Print PDF'):null
    ])
   ]);
  }))
 ]);
}
