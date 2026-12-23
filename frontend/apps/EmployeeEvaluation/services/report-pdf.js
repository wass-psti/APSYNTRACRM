// Load the existing CRM PDF engine only on request.
import {reportDate} from '../domain/reporting.js';
const line=text=>({text:String(text),margin:[0,0,0,5]});
const title=text=>({text,bold:true,fontSize:12,margin:[0,12,0,6]});
const number=value=>value===null?'Not available':Number(value).toFixed(2);
const table=(headers,rows,widths)=>({table:{headerRows:1,widths,body:[headers.map(text=>({text,bold:true,fillColor:'#eef2f6'})),...rows.map(row=>row.map(value=>String(value??'—')))]},layout:'lightHorizontalLines',margin:[0,3,0,8]});
// A4 landscape provides 771.89 pt between 35 pt side margins.
// Fixed roster content widths leave room for all five cells' padding and borders.
const rosterWidths=[170,120,215,140,65];
const rosterTable=rows=>{
 const definition=table(['Employee / ID','Recorded department','Current organization','Evaluation date / status','Score'],rows,rosterWidths);
 definition.table.dontBreakRows=true;
 return definition;
};
const identity=row=>[line(row.name+' · '+row.code),line('Recorded evaluation department: '+row.department),line('Position: '+row.position),line(row.organization)];
export function buildEvaluationReportDefinition(report,{generatedAt=new Date().toISOString()}={}){
 const content=[{text:report.title,fontSize:19,bold:true,margin:[0,0,0,8]},line('Generated: '+reportDate(generatedAt)+' (Asia/Manila, UTC+8)'),line('Current organizational context is not historical evaluation attribution.')];
 if(report.kind==='individual'){
  content.push(...identity(report.employee),line('Selection: '+(report.filtered?'Filtered evaluation history':'All matching completed evaluations')),line('Excluded records (filters, draft, returned, other framework or unsupported scoring): '+report.excluded));
  for(const group of report.groups){
   content.push(title(group.framework+' · '+group.version),line('Historical average: '+number(group.average)+' · Completed records: '+group.records.length),
    table(['Period / status','Date','Historical department','Evaluator','Score'],group.records.map(row=>[row.period+' / '+row.status,row.date,row.department,row.evaluator,number(row.score)+' · '+row.classification]),['auto','auto','*','*','auto']));
   for(const row of group.records){
    content.push(title('Evaluation detail · '+row.period+' · '+row.status),line('Record: '+row.id),line(row.employee+' · '+row.employeeCode),line('Historical position: '+row.position),line('Historical department: '+row.department),line('Historical supervisor: '+row.supervisor),line('Evaluator: '+row.evaluator),line('Created: '+row.date),line('Submitted: '+row.submitted+' · Reviewed: '+row.reviewed+' · Finalized: '+row.finalized),line('Stored score: '+number(row.score)+' · '+row.classification));
    if(row.criteria.length)content.push(table(['Criterion','Rating'],row.criteria.map(c=>[c.title,c.rating]),['*','auto']));
    else content.push(line('Historical criterion snapshot unavailable.'));
    for(const [key,value] of row.remarks)content.push(line(key.replaceAll('_',' ')+': '+value));
   }
  }
 }else if(report.kind==='roster'){
  content.push(line('Period: '+report.period+' · '+report.framework),line('Scope: currently selected employees; direct reports where applicable.'));
  if(report.supervisor)content.push(title('Supervisor'),...identity(report.supervisor));
  content.push(line('Active: '+report.active+' · Evaluated: '+report.evaluated+' · Pending: '+report.pending),line('Average: '+number(report.average)+(report.mixedVersions?' (criteria versions differ)':'')),
   rosterTable(report.rows.map(row=>[row.name+' / '+row.code+(row.active?'':' (inactive)'),row.department,row.organization,row.date+' / '+row.status,number(row.score)])));
 }else throw Error('Unsupported report.');
 return {pageSize:'A4',pageOrientation:report.kind==='roster'?'landscape':'portrait',pageMargins:[35,35,35,40],defaultStyle:{font:'Roboto',fontSize:9},content,footer:(page,total)=>({text:'Page '+page+' of '+total,alignment:'right',margin:[0,8,35,0],fontSize:8})};
}
export async function createEvaluationReportBlob(report){
 const {default:pdfMake}=await import('../../../vendor/frt-pdf-engine.js');
 return pdfMake.createPdf(buildEvaluationReportDefinition(report)).getBlob();
}
export async function downloadEvaluationReport(report,isCurrent){
 if(!isCurrent())throw Error('Evaluation view changed. Refresh and retry.');
 const blob=await createEvaluationReportBlob(report);
 if(!isCurrent())throw Error('Evaluation view changed. Refresh and retry.');
 const url=URL.createObjectURL(blob),anchor=document.createElement('a');
 anchor.href=url;anchor.download=report.kind==='individual'?'Employee-Evaluation-Report.pdf':'Evaluation-Roster-Report.pdf';
 document.body.append(anchor);
 try{anchor.click();}finally{anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}

export async function downloadEvaluationManual(sections,isCurrent,{title:documentTitle='Employee Evaluation System — User Manual',filename='Employee-Evaluation-Manual.pdf'}={}){
 if(!isCurrent())return;
 const {default:pdfMake}=await import('../../../vendor/frt-pdf-engine.js');
 const definition={pageSize:'A4',pageMargins:[35,35,35,40],defaultStyle:{font:'Roboto',fontSize:11},content:[{text:documentTitle,fontSize:19,bold:true},...sections.flatMap(([heading,body])=>[title(heading),line(body)])]};
 const blob=await pdfMake.createPdf(definition).getBlob();if(!isCurrent())return;
 const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=filename;document.body.append(anchor);try{anchor.click();}finally{anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
