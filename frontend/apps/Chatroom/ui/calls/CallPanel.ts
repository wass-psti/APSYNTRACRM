import { createElement as h, useEffect, useRef, useState } from "react";
import { isActiveCall } from "./call-service.ts";
import type { CallController, CallView } from "./call-controller.ts";

export function CallPanel({view, controller, userId, name, recording}: {
  view: CallView;
  controller: CallController | null;
  userId: string;
  name: string;
  recording: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playBlocked,setPlayBlocked] = useState(false);
  const [now,setNow] = useState(Date.now());
  const call = view.call;
  const connected = call?.status === "connected";
  const ringing = call?.status === "ringing";
  const incoming = ringing && call?.calleeId === userId;
  const owns = call && controller && (call.callerId === userId ? call.callerEndpoint === controller.endpointId : call.calleeEndpoint === controller.endpointId);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.srcObject = view.remote;
    setPlayBlocked(false);
    if (view.remote) void audio.play().catch(() => setPlayBlocked(true));
    return () => {audio.srcObject = null;};
  },[view.remote]);
  useEffect(() => {
    if (!connected) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()),1000);
    return () => clearInterval(timer);
  },[connected]);
  useEffect(() => {
    if (!ringing || (!incoming && !owns) || typeof AudioContext === "undefined") return;
    // Browser autoplay policies may suppress an unsolicited ringtone. Visual ringing remains authoritative.
    let context: AudioContext;
    try {context = new AudioContext();} catch {return;}
    let stopped = false;
    function ring() {
      if (stopped || context.state !== "running") return;
      const tone = context.createOscillator(), gain = context.createGain();
      tone.frequency.value = incoming ? 660 : 440;
      gain.gain.value = 0.035;
      tone.connect(gain).connect(context.destination);
      tone.start();
      tone.stop(context.currentTime + 0.25);
    }
    void context.resume().then(ring).catch(()=>{});
    const timer = setInterval(ring,1800);
    return () => {stopped=true;clearInterval(timer);void context.close().catch(()=>{});};
  },[ringing,incoming,owns]);
  if (!view.available) return null;
  const active = call && isActiveCall(call);
  if (!active && !view.error && !call && !view.busy) return null;
  const seconds = connected && call?.connectedAt ? Math.max(0,Math.floor((now-Date.parse(call.connectedAt))/1000)) : call?.durationSeconds ?? 0;
  const duration = [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,"0")).join(":");
  const action = (label: string, fn:()=>void, disabled=false) => h("button",{type:"button",className:"chatroom-secondary-button",onClick:fn,disabled},label);
  return h("section",{className:"chatroom-call-panel","aria-label":"Voice call controls"},
    h("strong",null,call ? name : "Voice call"),
    h("p",{role:"status"},call ? (incoming ? "Incoming voice call" : ringing ? (owns ? "Calling…" : "Ringing on another device") : active && !owns ? "Call on another device" : connected ? "Connected · "+duration : call.status==="accepted" ? "Connecting audio…" : "Call "+call.status) : view.busy ? "Starting call…" : "Call failed"),
    view.error ? h("p",{role:"alert",className:"chatroom-inline-error"},view.error) : null,
    recording && incoming ? h("p",null,"Finish recording your voice message before accepting.") : null,
    h("div",{className:"chatroom-call-actions"},
      incoming ? action("Accept call",()=>void controller?.accept(),view.busy||recording) : null,
      incoming ? action("Decline call",()=>void controller?.finish("decline"),view.busy) : null,
      active && owns && ringing ? action("Cancel call",()=>void controller?.finish("cancel"),view.busy) : null,
      active && owns && !ringing ? action("End call",()=>void controller?.finish("end"),view.busy) : null,
      connected && owns ? action(view.muted ? "Unmute microphone" : "Mute microphone",()=>controller?.toggleMute(),view.busy) : null,
      playBlocked && view.remote ? action("Play call audio",()=>{void audioRef.current?.play().then(()=>setPlayBlocked(false)).catch(()=>setPlayBlocked(true));}) : null,
    ),
    h("audio",{ref:audioRef,autoPlay:true,playsInline:true,"aria-label":"Remote call audio"}),
  );
}
