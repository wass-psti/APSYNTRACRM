/** A database without CP-FRT-REQUEST-CONTROLS-02A: PostgREST reports its RPCs as missing. */
const names=new Set(['frt_register_page','frt_archive_page','frt_opex_analytics','frt_file_request','frt_revise_request','frt_delete_request','frt_archive_request','frt_bulk_import_requests']);
export function rejectRequestControls(name){
 if(names.has(name))throw Object.assign(new Error('Could not find the function public.'+name+' in the schema cache'),{status:404,code:'PGRST202'});
}
