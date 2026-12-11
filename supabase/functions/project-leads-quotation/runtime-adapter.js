import {QuotationIssueError} from "../_shared/project-leads-quotation-issue.js";

// This adapter declares the private transaction interface required by the
// inactive database candidate. It must not be activated until that contract
// is installed and qualified. No direct quotation table writes are performed.
export function createQuotationRuntimeAdapter({claims,scope,signedTransaction,storage,render}){
 const bound={...scope};
 function check(input){
  if(!input||input.workspaceId!==bound.workspaceId||input.leadId!==bound.leadId||input.quoteId!==bound.quoteId)
   throw new QuotationIssueError("Quotation request identity changed.",409);
 }
 function query(input,operation){
  check(input);
  return signedTransaction(claims,async tx=>{
   const rows=await operation(tx);
   if(!Array.isArray(rows)||rows.length!==1||!Object.hasOwn(rows[0],"result"))
    throw new QuotationIssueError("Invalid native quotation transaction response.",500);
   return rows[0].result;
  });
 }
 return {
  render,
  writeArtifact:storage.writeArtifact,
  readArtifact:storage.readArtifact,
  current:input=>query(input,tx=>tx`select project_leads.native_quote_current(${bound.workspaceId}::uuid,${bound.leadId}::uuid,${bound.quoteId}::uuid) as result`),
  loadSource:input=>query(input,tx=>tx`select project_leads.native_quote_prepare_new(${bound.workspaceId}::uuid,${bound.leadId}::uuid,${bound.quoteId}::uuid,${input.leadVersion}::integer,${input.quoteVersion}::integer) as result`),
  registerGeneration:(input,receipt)=>query(input,tx=>tx`select project_leads.native_quote_register_generation(${bound.workspaceId}::uuid,${bound.leadId}::uuid,${bound.quoteId}::uuid,${input.leadVersion}::integer,${input.quoteVersion}::integer,${tx.json(receipt)}::jsonb) as result`),
  loadGeneration:input=>query(input,tx=>tx`select project_leads.native_quote_load_generation(${bound.workspaceId}::uuid,${bound.leadId}::uuid,${bound.quoteId}::uuid,${input.leadVersion}::integer,${input.quoteVersion}::integer,${input.generationId}::uuid) as result`),
  registerDelivery:(input,receipt)=>query(input,tx=>tx`select project_leads.native_quote_commit_delivery(${bound.workspaceId}::uuid,${bound.leadId}::uuid,${bound.quoteId}::uuid,${input.leadVersion}::integer,${input.quoteVersion}::integer,${input.generationId}::uuid,${input.method}::text,${input.deliveredAt}::timestamptz,${input.reference}::text,${input.confirmed}::boolean,${tx.json(receipt)}::jsonb) as result`)
 };
}
