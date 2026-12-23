// Transactional historical save adapter for a trusted migration runner.
// The caller supplies a signed database transaction and durable evidence storage.
// No runtime RPC, authorization change, or automatic number allocation.
export type HistoricalCommand = {
  documentId: string;
  sourceId: string;
  number: string;
  payload: Record<string, unknown>;
  evidence: Record<string, unknown>;
};
export interface MigrationTransaction {
  lockDocument(id: string): Promise<void>;
  lockSequence(type: string): Promise<void>;
  findEvidence(sourceId: string): Promise<HistoricalCommand | null>;
  numberExists(number: string): Promise<boolean>;
  validate(payload: Record<string, unknown>): Promise<Record<string, unknown>>;
  saveDraft(id: string, payload: Record<string, unknown>): Promise<{documentId: string; state: string}>;
  storeEvidence(command: HistoricalCommand): Promise<void>;
}
export interface MigrationDatabase {
  transaction<T>(work: (tx: MigrationTransaction) => Promise<T>): Promise<T>;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + canonical(record[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}
export async function persistHistorical(db: MigrationDatabase, command: HistoricalCommand) {
  const type = command.payload.documentType;
  const prefixes: Record<string,string> = {quotation:'Q',po:'PO',esi:'ESI',delivery:'DR',packing:'PL',payment:'AR'};
  if (typeof type !== 'string' || !Object.hasOwn(prefixes,type) ||
      !new RegExp('^'+prefixes[type]+'-[0-9]{6,}$').test(command.number) ||
      command.payload.documentNumber !== command.number ||
      !command.sourceId || !command.documentId) throw new Error('Invalid historical identity');
  return db.transaction(async tx => {
    await tx.lockDocument(command.documentId);
    await tx.lockSequence(type);
    const existing = await tx.findEvidence(command.sourceId);
    if (existing) {
      if (canonical(existing) !== canonical(command)) throw new Error('Historical replay conflict');
      return {documentId: command.documentId, idempotent: true};
    }
    if (await tx.numberExists(command.number)) throw new Error('Historical number collision');
    const validated = await tx.validate(command.payload);
    if (canonical(validated) !== canonical(command.payload)) throw new Error('Native validation changed payload');
    const receipt = await tx.saveDraft(command.documentId, validated);
    if (receipt.documentId !== command.documentId || receipt.state !== 'draft') throw new Error('Unexpected native save receipt');
    await tx.storeEvidence(command);
    return {documentId: command.documentId, idempotent: false};
  });
}
