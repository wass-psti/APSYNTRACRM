import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash,createHmac} from "node:crypto";
import {presign} from "./storage.mts";

const config={endpoint:"https://internal.example.test",publicEndpoint:"https://public.example.test/storage/v1/s3",bucket:"private-documents",region:"us-east-1",accessKey:"disposable-id",secretKey:"disposable-secret"};
const now=new Date("2026-12-09T03:00:00Z");
const key="library_client/1234/abcd";
const digest=v=>createHash("sha256").update(v).digest("hex");
const hmac=(k,v)=>createHmac("sha256",k).update(v).digest();
function expected(method,origin,path,extra={}){
 const day="20261209",stamp="20261209T030000Z",scope=day+"/us-east-1/s3/aws4_request";
 const params={...extra,"X-Amz-Algorithm":"AWS4-HMAC-SHA256","X-Amz-Credential":"disposable-id/"+scope,"X-Amz-Date":stamp,"X-Amz-Expires":"300","X-Amz-SignedHeaders":"host"};
 const query=Object.keys(params).sort().map(k=>encodeURIComponent(k)+"="+encodeURIComponent(params[k])).join("&");
 const canonical=method+"\n"+path+"\n"+query+"\nhost:"+new URL(origin).host+"\n\nhost\nUNSIGNED-PAYLOAD";
 const signing=hmac(hmac(hmac(hmac("AWS4disposable-secret",day),"us-east-1"),"s3"),"aws4_request");
 return origin+path+"?"+query+"&X-Amz-Signature="+hmac(signing,"AWS4-HMAC-SHA256\n"+stamp+"\n"+scope+"\n"+digest(canonical)).toString("hex");
}
test("root PUT and DELETE remain byte-identical canonical signatures",()=>{
 for(const method of ["PUT","DELETE"])assert.equal(presign(config,method,key,now),expected(method,config.endpoint,"/private-documents/"+key));
});
test("prefixed GET includes exact public host, prefix and disposition in canonical signature",()=>{
 const extra={"response-content-disposition":"inline; filename=\"test.pdf\""};
 assert.equal(presign(config,"GET",key,now,300,extra),expected("GET","https://public.example.test","/storage/v1/s3/private-documents/"+key,extra));
});
test("prefixed PUT and DELETE include the internal prefix; trailing slash is normalized",()=>{
 const settings={...config,endpoint:"https://internal.example.test/storage/v1/s3/"};
 for(const method of ["PUT","DELETE"])assert.equal(presign(settings,method,key,now),expected(method,"https://internal.example.test","/storage/v1/s3/private-documents/"+key));
});
test("unexpected endpoint paths, URL credentials and query strings remain invalid",()=>{
 for(const endpoint of ["https://internal.example.test/other","https://internal.example.test/storage/v1","https://user:pass@internal.example.test/storage/v1/s3","https://internal.example.test/storage/v1/s3?q=x","https://internal.example.test/storage/v1/s3#fragment"]){
  assert.throws(()=>presign({...config,endpoint},"PUT",key,now),/endpoint configuration/);
 }
});
