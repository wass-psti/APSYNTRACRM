// Server-verified internal board observations, not market quotes.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateForexBoardRates(pair,workspaceId){
 if(pair?.boardId!=='3419881a-a980-4df4-89de-28a467955148'||pair.workspaceId!==workspaceId||pair.provider!=='CRM FOREX board')throw Error('FOREX scope mismatch');
 for(const key of ['usd','eur']){
  const row=pair[key];
  if(!row||!uuid.test(row.itemId)||!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||!Number.isFinite(Date.parse(row.date))||
   new Date(row.date).toISOString().slice(0,10)!==row.date||typeof row.rate!=='string'||!/^(0|[1-9][0-9]{0,11})\.[0-9]{8}$/.test(row.rate)||!/[1-9]/.test(row.rate))throw Error('Invalid FOREX observation');
 }
 return pair;
}
export async function readForexBoardRates(api,boardId,workspaceId){
 return validateForexBoardRates(await api.rpc('mrh_read_forex_board_rates',{p_board_id:boardId}),workspaceId);
}
export function forexObservationRef(pair){
 return 'forex-board:USD:'+pair.usd.itemId+':'+pair.usd.date+':EUR:'+pair.eur.itemId+':'+pair.eur.date;
}
export function describeForexBoard(pair){
 return 'FOREX board · USD '+pair.usd.date+' · EUR '+pair.eur.date;
}
export function describeBoardSnapshot(snapshot){
 const parts=String(snapshot.observationRef||'').match(/^forex-board:USD:([0-9a-f-]{36}):(\d{4}-\d{2}-\d{2}):EUR:([0-9a-f-]{36}):(\d{4}-\d{2}-\d{2})$/);
 return parts?'FOREX board · USD '+parts[2]+' · EUR '+parts[4]:'FOREX board snapshot';
}
