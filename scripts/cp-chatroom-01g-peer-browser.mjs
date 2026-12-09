import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright";
import ts from "typescript";
const modules = new Map(["webrtc-peer.ts", "call-service.ts", "protocol.ts"].map(name => {
  const path = name === "protocol.ts" ? "../frontend/apps/Chatroom/ui/protocol.ts" : "../frontend/apps/Chatroom/ui/calls/" + name;
  return [name, ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText];
}));

// Disposable media proof only. No CRM account, microphone recording or backend writes.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const csp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert.ok(csp, "Production CSP missing");
const server = createServer((request, response) => {
  if (modules.has(request.url.slice(1))) {
    response.writeHead(200, {"Content-Type":"application/javascript"});
    response.end(modules.get(request.url.slice(1))); return;
  }
  if (request.url === "/../protocol.ts" || request.url === "/protocol.ts") {response.end(modules.get("protocol.ts"));return;}
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": csp,
  });
  response.end("<!doctype html><html><body><audio autoplay></audio></body></html>");
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browsers = [];
const pages = [];

async function startPeer(frequency) {
  const browser = await chromium.launch({
    headless: true,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  browsers.push(browser);
  const context = await browser.newContext({ permissions: ["microphone"] });
  const page = await context.newPage();
  pages.push(page);
  await page.goto(origin);
  await page.evaluate(async frequency => {
    if (!isSecureContext) throw Error("Secure context unavailable");
    const microphone = await navigator.mediaDevices.getUserMedia({audio: true, video: false});
    if (microphone.getAudioTracks().length !== 1) throw Error("Fake microphone unavailable");
    microphone.getTracks().forEach(track => track.stop());
    // Deterministic non-silent tones: no real employee microphone access.
    const audio = new AudioContext();
    await audio.resume();
    const oscillator = audio.createOscillator();
    oscillator.frequency.value = frequency;
    const gain = audio.createGain();
    gain.gain.value = 0.2;
    const destination = audio.createMediaStreamDestination();
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    const { VoicePeer } = await import("/webrtc-peer.ts");
    let remoteTrack = null;
    let state = "new";
    const adapter = new VoicePeer({
      iceServers: [],
      capture: async () => destination.stream,
      onRemote: stream => {remoteTrack = stream.getAudioTracks()[0];document.querySelector("audio").srcObject = stream;},
      onState: next => {state = next;},
    });
    await adapter.open();
    window.proof = {adapter, track: destination.stream.getAudioTracks()[0], audio, oscillator, remote: () => remoteTrack, state: () => state};
  }, frequency);
  return page;
}

async function sample(page) {
  return page.evaluate(async () => {
    const {adapter, remote, state} = window.proof;
    const stats = await adapter.stats();
    const inbound = [...stats.values()].find(s => s.type === "inbound-rtp" && s.kind === "audio");
    const outbound = [...stats.values()].find(s => s.type === "outbound-rtp" && s.kind === "audio");
    const transport = [...stats.values()].find(s => s.type === "transport" && s.selectedCandidatePairId);
    const pair = transport && stats.get(transport.selectedCandidatePairId);
    return {
      state: state(),
      remote: remote()?.readyState,
      received: inbound?.packetsReceived ?? 0,
      sent: outbound?.packetsSent ?? 0,
      energy: inbound?.totalAudioEnergy ?? 0,
      duration: inbound?.totalSamplesDuration ?? 0,
      localCandidate: pair && stats.get(pair.localCandidateId)?.candidateType,
      remoteCandidate: pair && stats.get(pair.remoteCandidateId)?.candidateType,
    };
  });
}

try {
  const a = await startPeer(440);
  const b = await startPeer(660);
  const offer = await a.evaluate(() => window.proof.adapter.offer());
  const answer = await b.evaluate(value => window.proof.adapter.answer(value), offer);
  await a.evaluate(value => window.proof.adapter.acceptAnswer(value), answer);
  await Promise.all(pages.map(p => p.waitForFunction(() => window.proof.state() === "connected" && window.proof.remote()?.readyState === "live", { timeout: 15000 })));
  const before = await Promise.all(pages.map(sample));
  let after;
  const deadline = Date.now() + 10000;
  do {
    await new Promise(resolve => setTimeout(resolve, 250));
    after = await Promise.all(pages.map(sample));
  } while (!after.every((s, i) => s.received > before[i].received + 10 && s.sent > before[i].sent + 10 && s.energy > before[i].energy && s.duration > before[i].duration) && Date.now() < deadline);
  for (let i = 0; i < after.length; i++) {
    const s = after[i];
    assert.equal(s.state, "connected");
    assert.equal(s.remote, "live");
    assert.ok(s.received > before[i].received + 10 && s.sent > before[i].sent + 10, "Bidirectional RTP did not advance");
    assert.ok(s.energy > before[i].energy && s.duration > before[i].duration, "Decoded non-silent audio not observed");
    assert.equal(s.localCandidate, "host");
    assert.equal(s.remoteCandidate, "host");
    console.log("CP_CHATROOM_01G_AUDIO_PASS", i + 1, JSON.stringify(s));
  }
  for (const p of pages) {
    const result = await p.evaluate(async () => {
      const {adapter, track, audio, oscillator} = window.proof;
      adapter.setMuted(true);
      const muted = !track.enabled;
      adapter.setMuted(false);
      const unmuted = track.enabled;
      adapter.close();
      oscillator.stop();
      await audio.close();
      let closed = false; try {await adapter.stats();} catch {closed = true;}
      return {muted, unmuted, track: track.readyState, peer: closed ? "closed" : "open", audio: audio.state};
    });
    assert.deepEqual(result, {muted:true, unmuted:true, track:"ended", peer:"closed", audio:"closed"});
  }

  // Native zero-candidate reproduction: relay-only ICE without a relay server.
  // This is confined to the disposable test page, never the production config.
  const noCandidates = await a.evaluate(async () => {
    const {VoicePeer} = await import("/webrtc-peer.ts");
    const Native = window.RTCPeerConnection;
    const audio = new AudioContext();
    const stream = audio.createMediaStreamDestination().stream;
    let adapter;
    let gathered = false, message = "";
    try {
      window.RTCPeerConnection = class extends Native {
        constructor(config) {
          super({...config, iceServers:[], iceTransportPolicy:"relay"});
          this.addEventListener("icegatheringstatechange", () => {
            if(this.iceGatheringState==="complete") gathered=true;
          });
        }
      };
      adapter = new VoicePeer({iceServers:[],capture:async()=>stream,onRemote:()=>{},onState:()=>{}});
      await adapter.open();
      try {await adapter.offer();} catch(error) {message=error.message;}
    } finally {
      adapter?.close();
      stream.getTracks().forEach(track=>track.stop());
      window.RTCPeerConnection=Native;
      await audio.close();
    }
    return {gathered,message,track:stream.getAudioTracks()[0].readyState};
  });
  assert.deepEqual(noCandidates,{gathered:true,message:"No WebRTC network candidates were gathered by this browser. Try another supported browser or network.",track:"ended"});
  console.log("CP_CHATROOM_01G_NO_CANDIDATES_PASS");

  // Exercise the real adapter with native SDP while the completion indicator
  // remains delayed. No production browser settings or ICE servers are changed.
  const delayedGathering = await a.evaluate(async () => {
    const {VoicePeer} = await import("/webrtc-peer.ts");
    const Native = window.RTCPeerConnection;
    const audio = new AudioContext();
    const streams = [audio.createMediaStreamDestination().stream, audio.createMediaStreamDestination().stream];
    const peers = [];
    const states = ["new", "new"];
    const tracks = [null, null];
    try {
      window.RTCPeerConnection = class extends Native {
        get iceGatheringState() { return "gathering"; }
      };
      for (let i = 0; i < streams.length; i++) {
        const adapter = new VoicePeer({iceServers:[], capture:async()=>streams[i],
          onRemote:stream=>{tracks[i]=stream.getAudioTracks()[0];},
          onState:state=>{states[i]=state;}});
        peers.push(adapter);
        await adapter.open();
      }
      const start = performance.now();
      const offer = await peers[0].offer();
      const offerMs = performance.now() - start;
      const answer = await peers[1].answer(offer);
      const answerMs = performance.now() - start - offerMs;
      await peers[0].acceptAnswer(answer);
      const deadline = performance.now() + 8000;
      while (!states.every(s=>s==="connected") && performance.now()<deadline) {
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      return {offerMs,answerMs,offerCandidates:offer.sdp.includes("a=candidate:"),
        answerCandidates:answer.sdp.includes("a=candidate:"),states,
        remoteTracks:tracks.map(track=>track?.readyState)};
    } finally {
      peers.forEach(peer=>peer.close());
      streams.forEach(stream=>stream.getTracks().forEach(track=>track.stop()));
      window.RTCPeerConnection=Native;
      await audio.close();
    }
  });
  assert.ok(delayedGathering.offerMs>=9900 && delayedGathering.answerMs>=9900);
  assert.ok(delayedGathering.offerCandidates && delayedGathering.answerCandidates);
  assert.deepEqual(delayedGathering.states,["connected","connected"]);
  assert.deepEqual(delayedGathering.remoteTracks,["live","live"]);
  console.log("CP_CHATROOM_01G_DELAYED_GATHERING_PASS",JSON.stringify(delayedGathering));

  // A delayed completion with no candidates must still fail, even after grace.
  const timeout = await a.evaluate(async () => {
    const {VoicePeer} = await import("/webrtc-peer.ts");
    const Native = window.RTCPeerConnection;
    const audio = new AudioContext();
    const stream = audio.createMediaStreamDestination().stream;
    let adapter;
    let message = "", elapsed = 0;
    try {
      window.RTCPeerConnection = class extends Native {
        constructor(config) { super({...config,iceServers:[],iceTransportPolicy:"relay"}); }
        get iceGatheringState() { return "gathering"; }
      };
      adapter = new VoicePeer({capture:async()=>stream,onRemote:()=>{},onState:()=>{}});
      await adapter.open();
      const start = performance.now();
      try {await adapter.offer();} catch(error) {message=error.message;}
      elapsed = performance.now()-start;
    } finally {
      adapter?.close();
      stream.getTracks().forEach(track=>track.stop());
      window.RTCPeerConnection=Native;
      await audio.close();
    }
    return {message,elapsed,track:stream.getAudioTracks()[0].readyState};
  });
  assert.equal(timeout.message,"Network candidate gathering timed out. Try another supported browser or network.");
  assert.ok(timeout.elapsed>=14900);
  assert.equal(timeout.track,"ended");
  console.log("CP_CHATROOM_01G_GATHERING_TIMEOUT_PASS",JSON.stringify(timeout));
  const cancellation = await a.evaluate(async () => {
    const {VoicePeer} = await import("/webrtc-peer.ts");
    const audio = new AudioContext();
    const stream = audio.createMediaStreamDestination().stream;
    let resolveCapture;
    const adapter = new VoicePeer({capture: () => new Promise(resolve => {resolveCapture = resolve;}), onRemote:()=>{}, onState:()=>{}});
    const opening = adapter.open();
    adapter.close();
    resolveCapture(stream);
    let rejected = false;
    try {await opening;} catch {rejected = true;}
    await audio.close();
    const denied = new VoicePeer({capture: async()=>{throw new DOMException("Permission denied","NotAllowedError");}, onRemote:()=>{},onState:()=>{}});
    let permissionDenied = false;
    try {await denied.open();} catch (error) {permissionDenied = error.name === "NotAllowedError";}
    return {rejected, track:stream.getAudioTracks()[0].readyState, permissionDenied};
  });
  assert.deepEqual(cancellation, {rejected:true,track:"ended",permissionDenied:true});
  console.log("CP_CHATROOM_01G_PEER_LIFECYCLE_PASS", JSON.stringify(cancellation));
  console.log("CP_CHATROOM_01G_CLEANUP_PASS", pages.length);
  console.log("CP_CHATROOM_01G_M1_PASS direct-host synthetic-audio independent-browser-processes");
} finally {
  await Promise.allSettled(browsers.map(b => b.close()));
  await new Promise(resolve => server.close(resolve));
}
