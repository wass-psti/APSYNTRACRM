/** Read-only native Paseo management projection. The existing Paseo API enforces staff membership. */
const API='https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1/pdl-guest-api';

export async function readPaseoManagement(token,{request=fetch,signal,cursor=null,query=''}={}){
 if(typeof token!=='string'||!token.trim())return {status:'DENIED'};
 const get=async path=>request(API+path,{
   method:'GET',cache:'no-store',credentials:'omit',signal:signal??AbortSignal.timeout(12000),
   headers:{authorization:'Bearer '+token},
 });
 const session=await get('/v1/admin/session');
 if(session.status===401||session.status===403)return {status:'DENIED'};
 if(!session.ok)throw Error('Paseo management session could not be verified.');
 const search=String(query??'').trim();
 if(search.length>120)throw Error('Paseo search query is too long.');
 const params=new URLSearchParams({q:search,limit:'25'});
 if(cursor){
   params.set('beforeCreatedAt',cursor.beforeCreatedAt);
   params.set('beforeId',cursor.beforeId);
 }
 const [courts,reservations]=await Promise.all([
   get('/v1/admin/courts'),get('/v1/admin/reservations/page?'+params),
 ]);
 if([401,403].includes(courts.status)||[401,403].includes(reservations.status))return {status:'DENIED'};
 if(!courts.ok||!reservations.ok)throw Error('Paseo management records could not be retrieved.');
 const courtData=await courts.json(),bookingData=await reservations.json();
 if(!Array.isArray(courtData.courts)||!Array.isArray(bookingData.reservations))
   throw Error('Paseo management response is not in the expected format.');
 return {
  status:'VERIFIED',
  courtCount:courtData.courts.length,
  enabledCourtCount:courtData.courts.filter(court=>court.enabled===true).length,
  nextCursor:bookingData.nextCursor??null,
  reservations:bookingData.reservations.map(item=>({
   id:String(item.id||''),name:String(item.full_name||''),
   bookingStatus:String(item.booking_status||''),
   paymentStatus:String(item.payment_status||''),
  })),
 };
}

// Use signed CRM entry when the access context advertises it. No legacy fallback
// is allowed after a signed denial.
export async function readSignedPaseoEntry(api,{workspaceId,userId,cursor=null,query=''}={}){
 const result=await api.rpc('paseo_crm_entry_v1',{
  p_workspace_id:workspaceId,p_query:String(query).trim(),
  p_before_created_at:cursor?.beforeCreatedAt??null,p_before_id:cursor?.beforeId??null
 });
 if(result?.contract!=='paseo-crm-entry-v1'||result.workspaceId!==workspaceId||result.userId!==userId)
  throw Error('Invalid signed Paseo response.');
 if(result.status==='GUEST'){
  if(Object.hasOwn(result,'reservations')||Object.hasOwn(result,'courtCount'))
   throw Error('Invalid guest booking projection.');
  return {status:'GUEST'};
 }
 if(result.status!=='VERIFIED'||!Number.isInteger(result.courtCount)||result.courtCount<0||
  !Number.isInteger(result.enabledCourtCount)||result.enabledCourtCount<0||
  result.enabledCourtCount>result.courtCount||!Array.isArray(result.reservations)||
  !result.reservations.every(r=>['id','name','bookingStatus','paymentStatus'].every(k=>typeof r[k]==='string'))||
  (result.nextCursor!=null&&(typeof result.nextCursor.beforeCreatedAt!=='string'||typeof result.nextCursor.beforeId!=='string')))
   throw Error('Invalid signed Paseo management projection.');
 return {status:'VERIFIED',courtCount:result.courtCount,enabledCourtCount:result.enabledCourtCount,
  reservations:result.reservations.map(({id,name,bookingStatus,paymentStatus})=>({id,name,bookingStatus,paymentStatus})),
  nextCursor:result.nextCursor??null};
}
