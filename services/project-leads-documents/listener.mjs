import {createServer} from "node:http";
import {Readable} from "node:stream";
export const documentRoute="/APSYNTRACRM/api/project-leads/documents";
export function createDocumentListener(handle){
 if(typeof handle!=="function")throw Error("Document runtime required.");
 return createServer({requestTimeout:65000,headersTimeout:10000},async(req,res)=>{
  let url;
  try{url=new URL(req.url,"http://127.0.0.1");}catch{res.writeHead(400,{"cache-control":"no-store"});res.end();return;}
  if(url.pathname!==documentRoute||url.origin!=="http://127.0.0.1"){res.writeHead(404,{"cache-control":"no-store"});res.end();return;}
  if(req.method!=="POST"){res.writeHead(405,{"allow":"POST","cache-control":"no-store"});res.end();return;}
  try{
   const request=new Request(url,{method:req.method,headers:req.headers,body:Readable.toWeb(req),duplex:"half"});
   const reply=await handle(request);
   res.writeHead(reply.status,Object.fromEntries(reply.headers));
   res.end(await reply.text());
  }catch{
   if(!res.headersSent)res.writeHead(503,{"content-type":"application/json","cache-control":"no-store"});
   res.end('{"message":"Document service unavailable. Refresh before retrying."}');
  }
 });
}
