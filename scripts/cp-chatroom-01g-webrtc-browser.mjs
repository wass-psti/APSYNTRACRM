import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright";

// Disposable media proof only. No CRM account, microphone recording or backend writes.
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const csp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert.ok(csp, "Production CSP missing");
const server = createServer((request, response) => {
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
    const peer = new RTCPeerConnection({iceServers: []});
    const track = destination.stream.getAudioTracks()[0];
    peer.addTrack(track, destination.stream);
    let remoteTrack = null;
    peer.ontrack = event => {
      remoteTrack = event.track;
      document.querySelector("audio").srcObject = event.streams[0];
    };
    window.proof = {peer, track, audio, oscillator, remote: () => remoteTrack};
  }, frequency);
  return page;
}

async function description(page, type) {
  return page.evaluate(async type => {
    const {peer} = window.proof;
    await peer.setLocalDescription(type === "offer" ? await peer.createOffer() : await peer.createAnswer());
    // Gather once for this controlled proof; application signaling is a later milestone.
    if (peer.iceGatheringState !== "complete") {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          peer.removeEventListener("icegatheringstatechange", changed);
          reject(Error("ICE gathering timeout"));
        }, 10000);
        function changed() {
          if (peer.iceGatheringState !== "complete") return;
          clearTimeout(timer);
          peer.removeEventListener("icegatheringstatechange", changed);
          resolve();
        }
        peer.addEventListener("icegatheringstatechange", changed);
        changed();
      });
    }
    return peer.localDescription.toJSON();
  }, type);
}

async function sample(page) {
  return page.evaluate(async () => {
    const {peer, remote} = window.proof;
    const stats = await peer.getStats();
    const inbound = [...stats.values()].find(s => s.type === "inbound-rtp" && s.kind === "audio");
    const outbound = [...stats.values()].find(s => s.type === "outbound-rtp" && s.kind === "audio");
    const transport = [...stats.values()].find(s => s.type === "transport" && s.selectedCandidatePairId);
    const pair = transport && stats.get(transport.selectedCandidatePairId);
    return {
      state: peer.connectionState,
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
  const offer = await description(a, "offer");
  await b.evaluate(value => window.proof.peer.setRemoteDescription(value), offer);
  const answer = await description(b, "answer");
  await a.evaluate(value => window.proof.peer.setRemoteDescription(value), answer);
  await Promise.all(pages.map(p => p.waitForFunction(() => window.proof.peer.connectionState === "connected" && window.proof.remote()?.readyState === "live", { timeout: 15000 })));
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
      const {peer, track, audio, oscillator} = window.proof;
      track.enabled = false;
      const muted = !track.enabled;
      track.enabled = true;
      const unmuted = track.enabled;
      track.stop();
      oscillator.stop();
      peer.close();
      await audio.close();
      return {muted, unmuted, track: track.readyState, peer: peer.connectionState, audio: audio.state};
    });
    assert.deepEqual(result, {muted:true, unmuted:true, track:"ended", peer:"closed", audio:"closed"});
  }
  console.log("CP_CHATROOM_01G_CLEANUP_PASS", pages.length);
  console.log("CP_CHATROOM_01G_M1_PASS direct-host synthetic-audio independent-browser-processes");
} finally {
  await Promise.allSettled(browsers.map(b => b.close()));
  await new Promise(resolve => server.close(resolve));
}
