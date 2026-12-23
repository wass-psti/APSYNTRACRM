import {LUCIDE_ICON_NAMES,lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';

const AVAILABLE_ICONS=new Set(LUCIDE_ICON_NAMES);
const FALLBACK_ICON='layout-dashboard';

const BOARD_ICON_RULES=Object.freeze([
 ['users',/\b(?:employees?|personnel|staff|teams?|contacts?|human resources|hr|recruitment|directory)\b/i],
 ['clock',/\b(?:attendance|time\s?tracker|timekeeping|timesheets?|shifts?|overtime|clock\s?in|clock\s?out|work\s?tracer)\b/i],
 ['package-search',/\b(?:inventory|stocks?|materials?|warehouse|supplies|equipment|assets?|procurement|purchasing|tools?|tool traceability)\b/i],
 ['wallet',/\b(?:finance|financial|funds?|budgets?|cash|expenses?|payments?|accounting|payroll|reimbursements?)\b/i],
 ['truck',/\b(?:logistics|deliver(?:y|ies)|transport(?:ation)?|fleet|vehicles?|fuel(?:trans|track)?|shipments?|shipping|dispatch|courier)\b/i],
 ['chart-no-axes-column',/\b(?:sales|pipeline|revenue|opportunities|kpis?|performance|analytics|metrics)\b/i],
 ['messages-square',/\b(?:communications?|messages?|chat|talkbox|support|helpdesk|inbox)\b/i],
 ['file-text',/\b(?:documents?|files?|quotations?|quotes?|purchase\s+orders?|requests?|approvals?|contracts?|order intake|trade[\s-]?link)\b/i],
 ['list-checks',/\b(?:projects?|tasks?|work management|issues?|trackers?)\b/i]
]);

export function boardIconName(board){
 const name=typeof board?.name==='string'?board.name:'';
 const description=typeof board?.description==='string'?board.description:'';
 const searchable=(name+' '+description).trim();
 const match=BOARD_ICON_RULES.find(([,pattern])=>pattern.test(searchable));
 const candidate=match?.[0]||FALLBACK_ICON;
 return AVAILABLE_ICONS.has(candidate)?candidate:FALLBACK_ICON;
}

export function boardIcon(board){
 const name=boardIconName(board);
 return '<svg class="board-lucide-icon" data-lucide-name="'+name+
  '" xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24"'+
  ' fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"'+
  ' stroke-linejoin="round" aria-hidden="true" focusable="false">'+
  lucideMarkup(name)+'</svg>';
}
