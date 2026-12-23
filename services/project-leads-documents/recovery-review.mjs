// Operator-only, read-only reconciliation. Use the existing private runtime connection.
// Includes archived records: any stored-file reference protects the object.
import {inspectDocumentJournal} from "./journal.mjs";

export async function reviewDocumentRecovery(journal,sql){
 return sql.begin(async tx=>{
  await tx`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`;
  return inspectDocumentJournal(journal,async key=>{
   const [row]=await tx`SELECT EXISTS(SELECT 1 FROM project_leads.stored_files WHERE "storageKey"=${key}) AS referenced`;
   if(typeof row?.referenced!=="boolean")throw Error("Document reference lookup failed.");
   return row.referenced;
  });
 });
}
