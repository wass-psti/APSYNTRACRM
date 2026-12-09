import { parseVoiceDescription, type VoiceDescription } from "./call-service.ts";

export interface VoicePeerOptions {
  iceServers?: RTCIceServer[];
  capture?: () => Promise<MediaStream>;
  onRemote: (stream: MediaStream) => void;
  onState: (state: RTCPeerConnectionState) => void;
}

export class VoicePeer {
  private connection: RTCPeerConnection | null = null;
  private local: MediaStream | null = null;
  private closed = false;
  private abort = new AbortController();
  private opening: Promise<void> | null = null;

  private options: VoicePeerOptions;

  constructor(options: VoicePeerOptions) { this.options = options; }

  open(): Promise<void> {
    if (this.closed) return Promise.reject(new Error("Call already closed."));
    this.opening ??= this.openMedia();
    return this.opening;
  }

  private async openMedia() {
    try {
      if (!isSecureContext || typeof RTCPeerConnection !== "function")
        throw new Error("Voice calls require a supported secure browser.");
      const stream = await (this.options.capture ?? (() => navigator.mediaDevices.getUserMedia({
        audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}, video: false,
      })))();
      this.local = stream;
      if (this.closed || stream.getAudioTracks().length !== 1 || stream.getVideoTracks().length)
        throw new Error("Audio capture unavailable or cancelled.");
      const peer = new RTCPeerConnection({
        iceServers: this.options.iceServers ?? [{urls: "stun:stun.cloudflare.com:3478"}],
      });
      this.connection = peer;
      peer.onconnectionstatechange = () => {
        if (!this.closed) this.options.onState(peer.connectionState);
      };
      peer.ontrack = event => {
        if (!this.closed && event.track.kind === "audio")
          this.options.onRemote(event.streams[0] ?? new MediaStream([event.track]));
      };
      const track = stream.getAudioTracks()[0];
      if (track.readyState !== "live") throw new Error("Microphone track is unavailable.");
      track.onended = () => { if (!this.closed) this.options.onState("failed"); };
      peer.addTrack(track, stream);
    } catch (error) {
      // A cancelled permission request may resolve after close(); stop the late stream too.
      this.local?.getTracks().forEach(track => track.stop());
      this.close();
      throw error;
    }
  }

  private requirePeer() {
    if (this.closed || !this.connection) throw new Error("Voice connection is unavailable.");
    return this.connection;
  }

  async offer() {
    const peer = this.requirePeer();
    await peer.setLocalDescription(await peer.createOffer());
    return this.gather("offer");
  }

  async answer(offer: VoiceDescription) {
    if (parseVoiceDescription(offer).kind !== "offer") throw new Error("Expected call offer.");
    const peer = this.requirePeer();
    await peer.setRemoteDescription({type: "offer", sdp: offer.sdp});
    await peer.setLocalDescription(await peer.createAnswer());
    return this.gather("answer");
  }

  async acceptAnswer(answer: VoiceDescription) {
    if (parseVoiceDescription(answer).kind !== "answer") throw new Error("Expected call answer.");
    await this.requirePeer().setRemoteDescription({type: "answer", sdp: answer.sdp});
  }

  private async gather(kind: VoiceDescription["kind"]): Promise<VoiceDescription> {
    const peer = this.requirePeer();
    const signal = this.abort.signal;
    if (peer.iceGatheringState !== "complete") {
      await new Promise<void>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout>;
        let settled = false;
        let grace = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          peer.removeEventListener("icegatheringstatechange", changed);
          signal.removeEventListener("abort", cancelled);
          if (error) reject(error); else resolve();
        };
        const changed = () => { if (peer.iceGatheringState === "complete") finish(); };
        const cancelled = () => finish(new Error("Call cancelled."));
        const deadline = () => {
          // A slow STUN transaction must not discard candidates already gathered.
          // Send only the native SDP snapshot; the existing validator still applies.
          if (peer.iceGatheringState === "complete" ||
              peer.localDescription?.sdp.includes("a=candidate:")) {
            finish();
          } else if (!grace) {
            // Keep both endpoints within the existing 45-second acceptance lease.
            grace = true;
            timer = setTimeout(deadline, 5000);
          } else {
            finish(new Error("Network candidate gathering timed out. Try another supported browser or network."));
          }
        };
        timer = setTimeout(deadline, 10000);
        peer.addEventListener("icegatheringstatechange", changed);
        signal.addEventListener("abort", cancelled, {once: true});
        if (signal.aborted) cancelled(); else changed();
      });
    }
    const sdp = this.requirePeer().localDescription?.sdp;
    // Some browsers complete ICE gathering without exposing a usable candidate.
    // Do not send an empty candidate set or weaken the remote SDP contract.
    if (sdp && !sdp.includes("a=candidate:"))
      throw new Error("No WebRTC network candidates were gathered by this browser. Try another supported browser or network.");
    return parseVoiceDescription({kind, sdp});
  }

  setMuted(muted: boolean) {
    const track = this.local?.getAudioTracks()[0];
    if (this.closed || !track || track.readyState !== "live") throw new Error("Microphone unavailable.");
    track.enabled = !muted;
  }

  stats() { return this.requirePeer().getStats(); }

  close() {
    this.closed = true;
    this.abort.abort();
    this.local?.getTracks().forEach(track => { track.onended = null; track.stop(); });
    this.local = null;
    const peer = this.connection;
    this.connection = null;
    if (peer) {
      peer.onconnectionstatechange = null;
      peer.ontrack = null;
      peer.close();
    }
  }
}
