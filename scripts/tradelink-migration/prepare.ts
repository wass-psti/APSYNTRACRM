// Read-only historical recovery. No database or network access.
type Item = {description?: string; quantity?: number; unitPrice?: number; amount?: number};
type Revision = {updateId: string; createdAt: string; dataBackupStatus: string; dataBackup: {items: Item[]}};
type Source = {itemId: string; itemName: string; revisions: Revision[]; storedPayloads: {status: string; payload?: unknown}[]; companyInformation: unknown; boardSummary: {boardAmount: string | null}; drBackup: unknown};
export function mapCompany(company: unknown, nativeIds: readonly string[]): string | null {
 if (!company || typeof company !== 'object' || !('id' in company)) return null;
 const id = company.id;
 return typeof id === 'string' && nativeIds.includes(id) ? id : null;
}
const types: Record<string,string> = {Q:'quotation',PO:'po',ESI:'esi',DR:'delivery',PL:'packing',AR:'payment',PV:'payment'};
// Same integer rounding rule as native tradeLinkExactCents.
export function exactCents(quantity: unknown, unitPrice: unknown): bigint | null {
 const parse = (value: unknown) => {
  const match = String(value ?? '').match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) return null;
  const fraction = match[2] || '';
  return {digits: BigInt(match[1] + fraction), scale: fraction.length};
 };
 const q = parse(quantity), p = parse(unitPrice);
 if (!q || !p) return null;
 const denominator = 10n ** BigInt(q.scale + p.scale);
 return (q.digits * p.digits * 100n + denominator / 2n) / denominator;
}
export function reconcile(items: Item[], boardAmount: string | null) {
 const lines = items.map(item => ({calculated: exactCents(item.quantity,item.unitPrice), recorded: exactCents(1,item.amount)}));
 const complete = lines.every(line => line.recorded !== null);
 const subtotal = complete ? lines.reduce((sum,line)=>sum + line.recorded!,0n) : null;
 const board = exactCents(1,boardAmount);
 const vatCandidate = subtotal === null ? null : (subtotal * 112n + 50n) / 100n;
 const classification = boardAmount === null ? 'missing-board-amount' : board === null || subtotal === null ? 'incomplete' : board === subtotal ? 'subtotal-match' : board === vatCandidate ? 'vat-consistent-not-confirmed' : 'unresolved';
 return {classification, boardCents:board?.toString()??null, subtotalCents:subtotal?.toString()??null, lines:lines.map(line=>({calculatedCents:line.calculated?.toString()??null,recordedCents:line.recorded?.toString()??null,match:line.calculated!==null&&line.recorded!==null&&line.calculated===line.recorded}))};
}
export function prepare(input: {documents: Source[]}, nativeNumbers: string[], nextNumbers: Record<string,number>, nativeCompanyIds: readonly string[] = []) {
 const ids = new Set<string>(); const numbers = new Set<string>(); const existing = new Set(nativeNumbers.map(n=>n.trim().toUpperCase()));
 const sequences = {...nextNumbers};
 const documents = [...input.documents].sort((a,b)=>a.itemId.localeCompare(b.itemId,'en')).map(source=>{
  const number = source.itemName.trim().split(/\s+-\s+/)[0].toUpperCase();
  if(ids.has(source.itemId)||numbers.has(number)) throw new Error('Duplicate source identity');
  ids.add(source.itemId); numbers.add(number);
  const match = /^([A-Z]+)-(\d+)$/.exec(number);
  if(!match || !types[match[1]]) throw new Error('Unknown document number');
  const type = types[match[1]];
  const suffix = Number(match[2]);
  if(!Number.isSafeInteger(suffix+1)) throw new Error('Invalid sequence');
  sequences[type] = Math.max(sequences[type] ?? 0,suffix+1);
  const revisions = source.revisions.filter(r=>r.dataBackupStatus==='parsed');
  if(revisions.some(r=>!Number.isFinite(Date.parse(r.createdAt))||!Array.isArray(r.dataBackup?.items))) throw new Error('Invalid backup');
  revisions.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.updateId.localeCompare(b.updateId,'en'));
  const latest = revisions[0];
  const issues: string[] = [];
  if(!latest) issues.push('missing-backup');
  if(latest && revisions.slice(1).some(r=>Date.parse(r.createdAt)===Date.parse(latest.createdAt))) issues.push('ambiguous-latest');
  const vendorId = mapCompany(source.companyInformation, nativeCompanyIds);
  if(!vendorId) issues.push('company-unresolved');
  if(!source.storedPayloads.some(p=>p.status==='ok'&&p.payload)) issues.push('original-payload-unavailable');
  if(type==='delivery'&&!source.drBackup&&!source.storedPayloads.some(p=>p.status==='ok'&&p.payload)) issues.push('delivery-pricing-unresolved');
  if(existing.has(number)) issues.push('native-number-collision');
  const items=latest?.dataBackup.items??[];
  if(items.some(i=>i.quantity==null||i.unitPrice==null||i.amount==null)) issues.push('item-kind-or-numeric-fields-unresolved');
  return {sourceId:source.itemId,number,type,vendorId,latestUpdateId:latest?.updateId??null,items,issues,financial:reconcile(items,source.boardSummary.boardAmount),source,importReady:false};
 });
 return {documents,sequences,counts:{documents:documents.length,items:documents.reduce((n,d)=>n+d.items.length,0),backups:documents.reduce((n,d)=>n+d.source.revisions.filter(r=>r.dataBackupStatus==='parsed').length,0),originalPayloads:documents.filter(d=>d.source.storedPayloads.some(p=>p.status==='ok'&&p.payload)).length}};
}
