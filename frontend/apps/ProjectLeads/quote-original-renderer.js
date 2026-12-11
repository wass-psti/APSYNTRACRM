import {buildQuotePdfDefinition,quoteReference} from "./lead-quotes.js";
import {quoteDocxBytes} from "./quote-docx.js";

// Runtime-neutral renderer using the canonical customer-only document models.
// ORIGINAL is a document label, not a persisted quotation status or delivery claim.
export function createOriginalQuoteRenderer(pdfMake){
 if(typeof pdfMake?.createPdf!=="function")throw Error("Quotation PDF engine unavailable.");
 return async function renderOriginal(record,format){
  if(record?.status!=="DRAFT"||record.sentAt||!Number.isSafeInteger(record.revision)||record.revision<1||typeof record.quoteNo!=="string")
   throw Error("Current unsent quotation draft required.");
  if(format!=="pdf"&&format!=="docx")throw Error("Unsupported quotation original format.");
  const reference=quoteReference(record);
  if(!/^[A-Za-z0-9_-]{1,180}-R[1-9]\d*$/.test(reference))throw Error("Invalid quotation reference.");
  const original={...record,status:"ORIGINAL"};
  const mimeType=format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const bytes=format==="pdf"?new Uint8Array(await (await pdfMake.createPdf(buildQuotePdfDefinition(original)).getBlob()).arrayBuffer()):quoteDocxBytes(original);
  return {filename:reference+"."+format,mimeType,bytes};
 };
}
