import {buildTicketQuery} from './ticket-domain.js';

export const QUEUE_SCOPES=Object.freeze(['all']);
/** Server-side shift-handover queue; never filter a truncated first page in memory.
 * The former Global L1 / Local L2 queues were retired in favour of My Claimed Tickets. */
export function buildWorkflowQuery({workspaceId,route,scope='all',page=0,limit=25}) {
  if (route!=='handover') throw Error('Unknown queue.');
  if (scope!=='all') throw Error('Assignment filter unavailable for handover.');
  const q=new URLSearchParams(buildTicketQuery({workspaceId,page,limit}));
  q.set('payload->>handoverFlag','eq.true');
  return q.toString();
}
