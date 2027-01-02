/**
 * Pure mutation-lifetime coordinator. Domain adapters own authorization,
 * server contracts, receipt verification and the decision that a replay is safe.
 * Not wired into any application.
 */
export type MutationKind = 'keyed' | 'cas' | 'hold';
export type MutationIntent = Readonly<{
  actorId: string;
  workspaceId: string;
  application: string;
  operation: string;
  resource: string;
  kind: MutationKind;
}>;
export type MutationMetadata = Readonly<{
  intent: MutationIntent;
  requestId: string;
  fingerprint: string;
}>;
export type MutationResult<R> =
  | { status: 'ready' | 'pending' | 'unknown' }
  | { status: 'confirmed'; value: R; journalWarning?: boolean }
  | { status: 'rejected'; reason: string; journalWarning?: boolean }
  | { status: 'blocked'; reason: string };

export type Readback<R> =
  | { status: 'confirmed'; value: R }
  | { status: 'rejected'; reason: string }
  | { status: 'unknown' };

export interface MutationJournal {
  load(slot: string): Promise<MutationMetadata | null>;
  save(slot: string, metadata: MutationMetadata): Promise<void>;
  clear(slot: string, requestId: string): Promise<void>;
}
export interface MutationAdapter<P, Receipt, R> {
  /** Cheap local signed-principal/workspace check; deliberately not tied to a token or view. */
  scopeCurrent(intent: MutationIntent): boolean;
  /** Existing authoritative operation scope check, only at dispatch/readback boundaries. */
  authorize(intent: MutationIntent): Promise<boolean>;
  /** Existing domain canonical digest; never a raw draft or serialized body. */
  fingerprint(payload: P): string;
  /** Adapter must use the supplied stable key for keyed operations. */
  dispatch(metadata: MutationMetadata, payload: P): Promise<Receipt>;
  /** Domain adapter verifies exact receipt/readback, not mere visibility. */
  readback(metadata: MutationMetadata, payload: P, receipt?: Receipt): Promise<Readback<R>>;
  /** Only definitive, proven non-commit rejection can be classified here. */
  rejected(error: unknown): string | null;
}
export type MutationObserver<R> = Readonly<{
  current: () => boolean;
  report: (result: MutationResult<R>) => void;
}>;
export interface MutationHandle<R> {
  readonly metadata: MutationMetadata;
  status(): MutationResult<R>['status'];
  /** Abandon only an undispatched intent. Never cancel an in-flight write. */
  discard(): boolean;
  execute(observer?: MutationObserver<R>): Promise<MutationResult<R>>;
  reconcile(observer?: MutationObserver<R>): Promise<MutationResult<R>>;
  retry(observer?: MutationObserver<R>): Promise<MutationResult<R>>;
}
type Options = Readonly<{ newId: () => string; journal?: MutationJournal; durable?: boolean }>;
type Entry<R> = { handle: MutationHandle<R>; fingerprint: string; adapter: object };

const text = (value: unknown) => typeof value === 'string' && value.length > 0 && value.length <= 512;
const digest = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);
const kinds = new Set<MutationKind>(['keyed','cas','hold']);
function validateIntent(value: MutationIntent): MutationIntent {
  if (!value || ![value.actorId, value.workspaceId, value.application, value.operation, value.resource].every(text) || !kinds.has(value.kind))
    throw Error('Invalid mutation intent');
  return Object.freeze({ actorId: value.actorId, workspaceId: value.workspaceId,
    application: value.application, operation: value.operation, resource: value.resource, kind: value.kind });
}
function slotOf(intent: MutationIntent) {
  // Do not include kind: changing replay policy cannot evade an unresolved operation.
  return JSON.stringify([intent.actorId,intent.workspaceId,intent.application,intent.operation,intent.resource]);
}
function sameIntent(a: MutationIntent,b: MutationIntent) {
  return slotOf(a) === slotOf(b) && a.kind === b.kind;
}
function publish<R>(observer: MutationObserver<R> | undefined, result: MutationResult<R>) {
  try { if (observer?.current()) observer.report(result); }
  catch { /* A detached caller cannot alter the operation's result. */ }
}

export function createMutationCoordinator({newId,journal,durable=false}: Options) {
  if (durable && !journal) throw Error('Durable mutation journal required');
  // The coordinator stores metadata and private in-memory immutable snapshots only.
  // No timers, raw-payload persistence or automatic retry.
  const entries = new Map<string, Entry<unknown>>();
  const opening = new Map<string, Promise<Entry<unknown>>>();
  const usedIds = new Map<string, string>();

  async function begin<P, Receipt, R>(raw: MutationIntent, input: P, adapter: MutationAdapter<P,Receipt,R>): Promise<MutationHandle<R>> {
    const intent = validateIntent(raw), slot = slotOf(intent);
    let payload: P|undefined = structuredClone(input);
    const fingerprint = adapter.fingerprint(structuredClone(payload));
    if (!digest(fingerprint)) throw Error('Invalid mutation digest');
    const current=()=>{try{return adapter.scopeCurrent(intent)===true;}catch{return false;}};
    if (!current()) throw Error('Mutation scope changed');
    const match = (entry: Entry<unknown>) => {
      if (entry.fingerprint !== fingerprint || !sameIntent(entry.handle.metadata.intent,intent) || entry.adapter !== adapter)
        throw Error('An unresolved mutation already owns this operation. Reconcile it before changing the draft.');
      return entry.handle as MutationHandle<R>;
    };
    const existing = entries.get(slot);
    if (existing && !['confirmed','rejected'].includes(existing.handle.status())) return match(existing);
    const active = opening.get(slot);
    if (active) return match(await active);

    const initialize = async (): Promise<Entry<unknown>> => {
      let previous: MutationMetadata|null = null;
      if (journal) {
        try { previous = await journal.load(slot); }
        catch { if (durable) throw Error('Mutation journal could not be read'); }
      }
      if (!current()) throw Error('Mutation scope changed');
      // Metadata loaded after reload is always an unknown outcome, never a new write.
      if (previous && (!sameIntent(validateIntent(previous.intent),intent) ||
        previous.fingerprint !== fingerprint || !text(previous.requestId)))
        throw Error('Saved mutation metadata does not match this intent and draft');
      const requestId = previous?.requestId ?? newId();
      if (!text(requestId) || (usedIds.has(requestId) && (!previous || usedIds.get(requestId)!==slot)))
        throw Error('Mutation request identity collision');
      usedIds.set(requestId,slot);
      const metadata: MutationMetadata = Object.freeze({intent,requestId,fingerprint});
      let state: MutationResult<R> = {status:previous?'unknown':'ready'};
      let nativeReceipt: Receipt|undefined;
      let received = false;
      let inFlight: Promise<MutationResult<R>>|null = null;
      let discarded=false;
      const snapshot=()=>structuredClone(payload as P);
      const authorized = async () => {
        try { return current() && await adapter.authorize(intent) === true && current(); }
        catch { return false; }
      };
      const settle = async (outcome: Readback<R>): Promise<MutationResult<R>> => {
        if (outcome.status === 'unknown') return state = {status:'unknown'};
        let journalWarning = false;
        if (journal) {
          try { await journal.clear(slot,requestId); }
          catch { journalWarning = true; }
        }
        // Release the private receipt only after authoritative settlement.
        nativeReceipt = undefined; received = false; payload=undefined;
        if (entries.get(slot)?.handle===handle) entries.delete(slot);
        state = {...outcome,...(journalWarning?{journalWarning:true}:{})};
        return state;
      };
      const read = async (): Promise<MutationResult<R>> => {
        if (!await authorized()) return state = {status:'unknown'};
        try {
          const outcome = await adapter.readback(metadata,snapshot(),nativeReceipt);
          if (!current()) return state = {status:'unknown'};
          return await settle(outcome);
        } catch { return state = {status:'unknown'}; }
      };
      const perform = async (action:'execute'|'reconcile'|'retry'): Promise<MutationResult<R>> => {
        if (discarded) return {status:'blocked',reason:'Mutation intent was discarded'};
        if (state.status==='confirmed'||state.status==='rejected') {
          return current()?state:{status:'blocked',reason:'Mutation scope changed'};
        }
        const prior = state.status;
        if (action==='reconcile') {
          if (prior!=='unknown') return {status:'blocked',reason:'No unresolved outcome'};
          state={status:'pending'};return read();
        }
        if (action==='retry') {
          if (prior!=='unknown' || intent.kind!=='keyed')
            return {status:'blocked',reason:'Only a keyed unresolved operation can be replayed'};
          // A successfully received native receipt only needs readback, never replay.
          if (received) {state={status:'pending'};return read();}
        } else if (prior!=='ready') {
          return {status:'blocked',reason:'Reconcile the unresolved outcome before another dispatch'};
        }
        if (!current()) return {status:'blocked',reason:'Mutation scope changed'};
        state={status:'pending'};
        if (!await authorized()) {
          state={status:prior==='unknown'?'unknown':'ready'};
          return {status:'blocked',reason:'Mutation scope changed before dispatch'};
        }
        if (journal) {
          try { await journal.save(slot,metadata); }
          catch {
            if (durable) {
              state={status:prior==='unknown'?'unknown':'ready'};
              return {status:'blocked',reason:'Mutation journal could not be saved before dispatch'};
            }
          }
        }
        // Awaiting the journal may have crossed a real account/workspace switch.
        if (!current()) {
          // No write was attempted, even though recovery metadata may have been saved.
          state={status:prior==='unknown'?'unknown':'ready'};
          return {status:'blocked',reason:'Mutation scope changed before dispatch'};
        }
        try {
          nativeReceipt=await adapter.dispatch(metadata,snapshot());
          received=true;
        } catch (error) {
          // A rejected retry cannot prove that the earlier ambiguous write did not commit.
          if (prior==='ready' && current()) {
            let reason:string|null=null;
            try {reason=adapter.rejected(error);} catch {/* Unknown by default. */}
            if (reason) return settle({status:'rejected',reason});
          }
          return state={status:'unknown'};
        }
        return read();
      };
      const run = (action:'execute'|'reconcile'|'retry',observer?:MutationObserver<R>) => {
        if (!inFlight) {
          const operation=perform(action);
          inFlight=operation.finally(()=>{inFlight=null;});
        }
        return inFlight.then(async result=>{
          // The durable operation can settle even if its old view disappeared.
          const visible=(result.status==='confirmed'||result.status==='rejected')&&!current()
            ? {status:'blocked',reason:'Mutation scope changed'} as const : result;
          publish(observer,visible);return visible;
        });
      };
      const handle:MutationHandle<R>=Object.freeze({
        metadata,status:()=>state.status,
        discard:()=>{
          if(discarded||state.status!=='ready'||inFlight)return false;
          discarded=true;state={status:'blocked',reason:'Mutation intent was discarded'};payload=undefined;
          if(entries.get(slot)?.handle===handle)entries.delete(slot);
          return true;
        },
        execute:(observer?:MutationObserver<R>)=>run('execute',observer),
        reconcile:(observer?:MutationObserver<R>)=>run('reconcile',observer),
        retry:(observer?:MutationObserver<R>)=>run('retry',observer)
      });
      return {handle:handle as MutationHandle<unknown>,fingerprint,adapter};
    };
    const pending=initialize();
    opening.set(slot,pending);
    try {
      const entry=await pending;
      entries.set(slot,entry);
      return match(entry);
    } finally {
      if(opening.get(slot)===pending)opening.delete(slot);
    }
  }
  return Object.freeze({begin});
}
