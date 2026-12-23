import { createHash, randomUUID } from "node:crypto";
import { BadRequestException } from "./errors.mjs";

export const documentLimit = 5 * 1024 * 1024;
const categories = ["DATASHEET", "DRAWING", "QUOTATION", "PHOTO", "CORRESPONDENCE", "OTHER"];
const previewTypes = ["application/pdf", "image/png", "image/jpeg"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Original document-library.service.ts validation, adapted for the private client gateway.
export function validateDocument(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.size !== file.buffer.length ||
      file.size < 8 || file.size > documentLimit || typeof file.originalname !== "string") {
    throw new BadRequestException("Select a supported file up to 5 MiB.");
  }
  const filename = [...file.originalname.replace(/[\\/]/g, "_")]
    .filter(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127).join("").trim().slice(0, 255);
  // Own the buffer throughout the asynchronous scanning and upload steps.
  const bytes = Buffer.from(file.buffer);
  const signature = bytes.subarray(0, 8).toString("hex");
  const mimeType = file.mimetype;
  const pdf = mimeType === "application/pdf" && /\.pdf$/i.test(filename) && bytes.toString("ascii", 0, 5) === "%PDF-";
  const office = signature.startsWith("504b0304") &&
    ((mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" && /\.docx$/i.test(filename)) ||
     (mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" && /\.xlsx$/i.test(filename)));
  const image = (mimeType === "image/png" && /\.png$/i.test(filename) && signature === "89504e470d0a1a0a") ||
    (mimeType === "image/jpeg" && /\.jpe?g$/i.test(filename) && signature.startsWith("ffd8ff"));
  if (!pdf && !office && !image) throw new BadRequestException("Select PDF, DOCX, XLSX, PNG or JPEG with matching file signature.");
  return { filename, mimeType, bytes, checksum: createHash("sha256").update(bytes).digest("hex") };
}

function clientId(value) {
  if (typeof value !== "string" || !uuid.test(value)) throw new BadRequestException("Invalid document owner.");
  return value.toLowerCase();
}

// The database object MUST be bound to an independently verified existing CRM session.
// It is supplied only by a trusted server, never constructed from a request actor header.
// There is deliberately no production listener or client-side commit endpoint in this candidate.
export function createClientDocumentGateway({ database, scanner, storage, extractText, reconcile, journal = null, ownerType = "library_client" }) {
  if (!["library_client","rfq","pre_bid"].includes(ownerType)) throw new TypeError("Invalid document owner type.");
  if (!journal && typeof reconcile !== "function") throw new TypeError("A private reconciliation sink is required.");
  async function report(key, reason) {
    if (journal) await journal.report({ key, reason });
    else await reconcile({ key, reason });
  }
  async function cleanup(key, settle = true) {
    try { await storage.remove(key); }
    catch { await report(key, "storage-cleanup-failed"); return; }
    if (journal && settle) await journal.complete(key);
    else if (journal) await journal.report({key,reason:"put-outcome-unknown"});
  }

  return {
    async upload(owner, category, expectedVersion, file) {
      const id = clientId(owner);
      if (!categories.includes(category) || (ownerType==="rfq"&&category!=="QUOTATION") || !Number.isInteger(expectedVersion) ||
          expectedVersion < 0 || expectedVersion >= 2147483647) {
        throw new BadRequestException("Invalid category or document version.");
      }
      const document = validateDocument(file);
      if(ownerType==='pre_bid'&&(category!=='OTHER'||document.bytes.length<12||!['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(document.mimeType)))throw new BadRequestException('Select PDF, DOCX or XLSX.');
      await database.scope(id, true);
      await scanner.scan(document.bytes);
      const extracted = await extractText(document.bytes, document.mimeType);
      const key = ownerType + "/" + id + "/" + randomUUID();
      if (journal) await journal.begin(key);
      try { await storage.put(key, document.bytes, document.mimeType); }
      catch (error) {
        // No metadata transaction was started. A timed-out PUT may still have stored the bytes.
        await cleanup(key, false);
        throw error;
      }

      let receipt;
      try {
        receipt = await database.commit({
          owner: id, category, expectedVersion, filename: document.filename,
          mimeType: document.mimeType, sizeBytes: document.bytes.length,
          checksum: document.checksum, storageKey: key, extracted
        });
      } catch (error) {
        // An ambiguous commit may already reference the object. Never delete it in that case.
        // Only the database adapter can classify a definitely rolled-back transaction.
        if (error?.definitelyRolledBack === true) await cleanup(key);
        else await report(key, "commit-outcome-unknown");
        throw error;
      }
      // A journal failure after COMMIT must never trigger storage cleanup.
      if (journal) await journal.complete(key);
      return receipt;
    },

    async search(owner, query = "", limit = 25, cursor = null) {
      const id = clientId(owner);
      if (typeof query !== "string" || query.length > 120 || !Number.isInteger(limit) || limit < 1 || limit > 100 ||
          (cursor !== null && (!uuid.test(cursor?.id ?? "") || !Number.isInteger(cursor.fileVersion) ||
            cursor.fileVersion < 1 || typeof cursor.createdAt !== "string" || !Number.isFinite(Date.parse(cursor.createdAt))))) {
        throw new BadRequestException("Invalid document page.");
      }
      return database.search(id, query, limit, cursor);
    },

    async download(owner, attachment, preview = false) {
      const id = clientId(owner);
      if (typeof attachment !== "string" || !uuid.test(attachment) || typeof preview !== "boolean") {
        throw new BadRequestException("Invalid document retrieval.");
      }
      const object = await database.object(id, attachment, preview);
      if (preview && !previewTypes.includes(object.mimeType)) throw new BadRequestException("Preview is available for PDF and images.");
      return { url: storage.downloadUrl(object.storageKey, object.filename, preview), expiresInSeconds: 300 };
    }
  };
}
