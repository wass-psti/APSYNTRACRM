// Invoke only on the approved private host while document uploads are quiesced.
// No deletion, journal completion, storage credentials or public HTTP endpoint.
import postgres from "postgres";
import {createDocumentJournal} from "./journal.mjs";
import {reviewDocumentRecovery} from "./recovery-review.mjs";
if(!process.env.DOCUMENT_DATABASE_URL||!process.env.DOCUMENT_JOURNAL_DIR)throw Error("Private recovery configuration required.");
const sql=postgres(process.env.DOCUMENT_DATABASE_URL,{prepare:false,max:1,idle_timeout:3,connect_timeout:5});
try{
 const journal=await createDocumentJournal(process.env.DOCUMENT_JOURNAL_DIR);
 const rows=await reviewDocumentRecovery(journal,sql);
 console.log(JSON.stringify(rows,null,2));
}catch{
 console.error("Recovery review could not complete. No object deletion attempted.");
 process.exitCode=1;
}finally{await sql.end({timeout:5});}
