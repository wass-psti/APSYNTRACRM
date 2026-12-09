import { isActiveCall, type CallAction, type CallRecord, type CallService, type VoiceDescription } from "./call-service.ts";
import { VoicePeer, type VoicePeerOptions } from "./webrtc-peer.ts";

export interface CallView {
  available: boolean;
  call: CallRecord | null;
  busy: boolean;
  muted: boolean;
  remote: MediaStream | null;
  error: string;
}

type Peer = Pick<VoicePeer, "open" | "offer" | "answer" | "acceptAnswer" | "setMuted" | "close">;
type Service = Pick<CallService, "userId" | "endpointId" | "active" | "start" | "get" | "action" | "signal" | "signals">;
interface Options {
  service: Service;
  onChange: (view: CallView) => void;
  createPeer?: (options: VoicePeerOptions) => Peer;
  microphoneBusy?: () => boolean;
  isCurrent?: () => boolean;
}

export class CallController {
  private options: Options;
  private view: CallView = {available:false,call:null,busy:false,muted:false,remote:null,error:""};
  private disposed = false;
  private peer: Peer | null = null;
  private generation = 0;
  private ready = false;
  private description: VoiceDescription | null = null;
  private remoteApplied = false;
  private negotiating = false;
  private acknowledged = false;
  private pendingConnection = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private reading = false;
  private pending = false;
  private lastLease = 0;
  private closing = false;
  private abandoned = new Set<string>();
  private disconnectedAt = 0;

  constructor(options: Options) { this.options = options; }
  get endpointId() { return this.options.service.endpointId; }
  private get service() { return this.options.service; }
  private current(generation = this.generation) {
    return !this.disposed && generation === this.generation && (this.options.isCurrent?.() ?? true);
  }
  private publish(patch: Partial<CallView>) {
    this.view = {...this.view,...patch};
    if (!this.disposed) this.options.onChange({...this.view});
  }
  private error(error: unknown) {
    const message = error instanceof Error ? error.message : "Voice call failed.";
    this.publish({error:message});
  }
  private caller(call: CallRecord) { return call.callerId === this.service.userId; }
  private owns(call: CallRecord) {
    return this.caller(call) ? call.callerEndpoint === this.service.endpointId : call.calleeEndpoint === this.service.endpointId;
  }
  private clearTimer() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
  private release() {
    this.generation++;
    this.clearTimer();
    this.peer?.close();
    this.peer = null;
    this.ready = false;
    this.description = null;
    this.remoteApplied = false;
    this.negotiating = false;
    this.acknowledged = false;
    this.pendingConnection = false;
    this.lastLease = 0;
    this.disconnectedAt = 0;
    this.publish({remote:null,muted:false});
  }
  private schedule() {
    this.clearTimer();
    const call = this.view.call;
    if (!call || !isActiveCall(call) || !this.current() || this.closing) return;
    // Active calls only: recover missed hints while ringing/negotiating; renew the lease when connected.
    const delay = call.status === "connected" && !this.disconnectedAt ? 25000 : 2000;
    this.timer = setTimeout(() => { this.timer = null; void this.refresh(); }, delay);
  }

  async initialize() {
    try {
      const call = await this.service.active();
      if (!this.current()) return;
      this.publish({available:true,error:""});
      this.adopt(call);
    } catch {
      // The production SQL candidates are intentionally inactive. Never expose a broken call button.
      if (this.current()) this.publish({available:false});
    }
  }

  hint() { if (this.view.available) void this.refresh(); }

  private adopt(call: CallRecord | null) {
    const prior = this.view.call;
    if (call && prior?.id === call.id && ((!isActiveCall(prior) && isActiveCall(call)) || (prior.status === "connected" && call.status === "accepted") || (prior.status === "accepted" && call.status === "ringing"))) return;
    if (!call || !isActiveCall(call)) {
      if (prior) this.abandoned.delete(prior.id);
      this.release();
      this.publish({call,busy:false});
      return;
    }
    if (prior?.id !== call.id) this.release();
    this.publish({call});
    if (this.abandoned.has(call.id)) { this.schedule(); return; }
    if (call.status !== "ringing" && !this.owns(call)) {
      // First accepting device wins; all other devices stop ringing without opening a microphone.
      this.release();
      this.publish({busy:false});
    } else if (call.status === "accepted" && this.owns(call)) {
      this.ensurePeer(call);
    } else if (call.status === "connected" && this.owns(call) && !this.peer) {
      // A page reload cannot reconstruct an existing peer after negotiation descriptions are removed.
      void this.finish("fail");
      return;
    }
    this.schedule();
  }

  async refresh() {
    if (!this.current() || !this.view.available || this.closing) return;
    if (this.reading || this.view.busy) { this.pending = true; return; }
    this.reading = true;
    const generation = this.generation;
    try {
      const prior = this.view.call;
      const call = prior && isActiveCall(prior) ? await this.service.get(prior.id) : await this.service.active();
      if (!this.current(generation) || this.closing || this.view.busy) return;
      this.adopt(call);
      if (this.disconnectedAt && Date.now()-this.disconnectedAt >= 10000) { void this.finish("fail"); return; }
      if (call?.status === "connected" && this.owns(call) && this.peer && !this.disconnectedAt && Date.now()-this.lastLease >= 24000) {
        this.lastLease = Date.now();
        const renewed = await this.service.action(call.id,"keepalive");
        if (this.current(generation) && !this.closing && this.view.call?.id === call.id && this.view.call.status === "connected") this.adopt(renewed);
      }
      if (call?.status === "accepted") void this.negotiate();
    } catch (error) {
      if (this.current(generation)) this.error(error);
    } finally {
      this.reading = false;
      if (this.current() && this.pending && !this.view.busy && !this.closing) {
        this.pending = false;
        void this.refresh();
      } else if (this.current()) this.schedule();
    }
  }

  async start(conversationId: string) {
    if (!this.current() || !this.view.available || this.view.busy || this.closing ||
        (this.view.call && isActiveCall(this.view.call)) || this.options.microphoneBusy?.()) return;
    this.publish({busy:true,error:""});
    const generation = ++this.generation;
    const requestId = crypto.randomUUID();
    try {
      const call = await this.service.start(conversationId,requestId);
      if (this.current(generation)) this.adopt(call);
    } catch (error) {
      if (this.current(generation)) this.error(error);
    } finally {
      if (this.current()) { this.publish({busy:false}); this.hint(); }
    }
  }

  async accept() {
    const call = this.view.call;
    if (!call || call.status !== "ringing" || this.caller(call) || this.view.busy || this.closing ||
        !this.current() || this.options.microphoneBusy?.()) return;
    this.publish({busy:true,error:""});
    const generation = ++this.generation;
    try {
      const accepted = await this.service.action(call.id,"accept");
      if (this.current(generation)) this.adopt(accepted);
    } catch (error) {
      if (this.current(generation)) this.error(error);
    } finally {
      if (this.current()) {this.publish({busy:false}); this.hint();}
    }
  }

  private ensurePeer(call: CallRecord) {
    if (this.peer || this.closing || !this.current()) return;
    if (this.options.microphoneBusy?.()) { void this.finish("fail"); return; }
    const generation = this.generation;
    const factory = this.options.createPeer ?? (options => new VoicePeer(options));
    const peer = factory({
      onRemote: remote => {if (this.current(generation) && !this.closing) this.publish({remote});},
      onState: state => {
        if (!this.current(generation) || this.closing) return;
        if (state === "connected") {this.disconnectedAt = 0;this.pendingConnection = true; void this.acknowledge();this.schedule();}
        else if (state === "disconnected") {this.disconnectedAt ||= Date.now();this.schedule();}
        else if (state === "failed" || state === "closed") void this.finish("fail");
      },
    });
    this.peer = peer;
    void peer.open().then(() => {
      if (!this.current(generation) || this.closing) return;
      this.ready = true;
      void this.negotiate();
    }).catch(error => {
      if (this.current(generation) && !this.closing) {this.error(error); void this.finish("fail");}
    });
  }

  private async negotiate() {
    const call = this.view.call, peer = this.peer;
    if (!call || call.status !== "accepted" || !peer || !this.ready ||
        this.negotiating || this.closing || !this.current() || !this.owns(call)) return;
    const generation = this.generation;
    const valid = () => this.current(generation) && !this.closing;
    this.negotiating = true;
    try {
      if (this.caller(call)) {
        if (!this.description) {
          const offer = await peer.offer();
          if (!valid()) return;
          await this.service.signal(call.id,offer);
          if (!valid()) return;
          this.description = offer;
        }
        if (!this.remoteApplied) {
          const answer = (await this.service.signals(call.id)).find(s => s.kind === "answer");
          if (!valid()) return;
          if (answer) {await peer.acceptAnswer(answer); if (valid()) this.remoteApplied = true;}
        }
      } else if (!this.description) {
        const offer = (await this.service.signals(call.id)).find(s => s.kind === "offer");
        if (!valid() || !offer) return;
        const answer = await peer.answer(offer);
        if (!valid()) return;
        await this.service.signal(call.id,answer);
        if (!valid()) return;
        this.description = answer;
        this.remoteApplied = true;
      }
    } catch (error) {
      if (valid()) {this.error(error); void this.finish("fail");}
    } finally {
      if (valid()) {this.negotiating = false; void this.acknowledge();}
    }
  }

  private async acknowledge() {
    const call = this.view.call;
    if (!call || call.status !== "accepted" || !this.pendingConnection || !this.description ||
        !this.remoteApplied || this.acknowledged || this.negotiating || this.closing || !this.current()) return;
    this.acknowledged = true;
    const generation = this.generation;
    try {
      const result = await this.service.action(call.id,"connect");
      if (this.current(generation) && !this.closing && this.view.call?.status === "accepted") this.adopt(result);
    } catch (error) {
      if (this.current(generation) && !this.closing) {this.error(error); void this.finish("fail");}
    }
  }

  async finish(action?: CallAction) {
    const call = this.view.call;
    if (!call || !isActiveCall(call) || this.closing || !this.current()) return;
    const command = action ?? (call.status === "ringing" ? (this.caller(call) ? "cancel" : "decline") : "end");
    if (call.status !== "ringing" && !this.owns(call)) return;
    if (call.status === "ringing" && this.caller(call) && !this.owns(call)) return;
    this.closing = true;
    this.abandoned.add(call.id);
    this.release();
    this.publish({busy:true});
    try {
      const ended = await this.service.action(call.id,command);
      if (this.current()) {this.abandoned.delete(call.id); this.publish({call:ended});}
    } catch (error) {
      if (this.current()) this.error(error);
    } finally {
      this.closing = false;
      if (this.current()) {this.publish({busy:false}); this.hint();}
    }
  }

  toggleMute() {
    if (!this.peer || !this.current() || this.closing) return;
    try {this.peer.setMuted(!this.view.muted); this.publish({muted:!this.view.muted});}
    catch (error) {this.error(error);}
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.release();
    // Unmount/logout always closes local media immediately. The server lease bounds stale state.
  }
}
