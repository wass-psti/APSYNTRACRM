"""Actual narrowed-group phase/queue attribution, isolated native controls. No release gate waiver."""
import collections,json,pathlib,statistics,sys
root=pathlib.Path(sys.argv[1]);report={"scope":"two traced candidate bursts and two isolated native-only pairs per width; not A/A/release qualification","priorReleaseHold":{"mobileP95Ms":116.4,"requiredP95Ms":100,"postAckResultLatencyNoSlowdown":"failed both widths at 02D.7; remains mandatory, no waiver","fullAcceptance":"held"},"gates":[],"traces":[],"native":{}}
def gate(n,p,d=None):report["gates"].append({"name":n,"passed":bool(p),"detail":d})
def logs(p,prefix):
 try:return [json.loads(x[len(prefix):]) for x in p.read_text().splitlines() if x.startswith(prefix)]
 except (OSError,ValueError):return []
def last(p,k):
 x=logs(p,k);return x[-1] if x else None
def rpc(p):
 a=last(p,"ALL_RPC_TIMELINE ")
 return collections.Counter(json.dumps({k:x.get(k) for k in ["rpc","args","receipt"]},sort_keys=True) for x in a if x.get("loaded")) if a is not None else None
def spans(events,b,e,names=None):
 return [(max(b,x["ts"]),min(e,x["ts"]+x.get("dur",0))) for x in events if (names is None or x["name"] in names) and min(e,x["ts"]+x.get("dur",0))>max(b,x["ts"])]
def duration(intervals):
 u=[]
 for a,b in sorted(intervals):
  if u and a<=u[-1][1]:u[-1]=(u[-1][0],max(b,u[-1][1]))
  else:u.append((a,b))
 return sum(b-a for a,b in u)/1000
categories=("RunTask","FunctionCall","UpdateLayoutTree","Layout","Paint","ParseHTML","TimerFire","FireAnimationFrame","EventDispatch","ResizeObserver","IntersectionObserver","UpdateLayerTree")
phase_names=("native-group-render","old-native-parse","next-native-parse","canonical-validation","subitem-paint","status-paint","filter-render","filter-parse","canonical-cache","sole-window-retire","table-attrs","heading-commit","body-commit","summary-commit","filter-commit")
def host_stats(log):
 try:
  prev=(pathlib.Path(str(log)+".host-before")).read_text().splitlines()
  after=(pathlib.Path(str(log)+".host-after")).read_text().splitlines()
  a=list(map(int,next(x for x in prev if x.startswith("cpu ")).split()[1:]))
  b=list(map(int,next(x for x in after if x.startswith("cpu ")).split()[1:]))
  d=[y-x for x,y in zip(a,b)];total=sum(d[:8])
  return {"stealPct":100*d[7]/total,"busyPct":100*(sum(d[:3])+sum(d[5:8]))/total,"iowaitPct":100*d[4]/total,"pressureBefore":prev[-2],"pressureAfter":after[-2]}
 except Exception as e:return {"unavailable":str(e)}
def parse_trace(width):
 log=root/"phase"/f"138-{width}-candidate.log";tf=log.with_suffix(".trace.json")
 timeline=json.loads(pathlib.Path(str(tf)+".timeline.json").read_text());raw=json.loads(tf.read_text());trace=raw.get("traceEvents",raw) if isinstance(raw,dict) else raw
 ev=timeline["events"];marks={x["name"]:x for x in trace if x["name"].startswith("aps-02d4-") and x.get("ph")=="I"}
 def of(kind):return [x for x in ev if x["kind"]==kind]
 begin=of("burst-start")[0];anchor=marks[begin["mark"]];origin=anchor["ts"]-anchor["args"]["data"]["startTime"]*1000
 assert all(x["mark"] in marks for x in ev)
 def ts(x):return marks[x["mark"]]["ts"]
 main=[x for x in trace if x.get("pid")==anchor["pid"] and x.get("tid")==anchor["tid"] and x.get("ph")=="X" and x.get("dur",0)>0]
 keys,inputs,sched,fired,cancelled,ended=(of(k) for k in ("key","input","schedule","fire","cancel","callback-end"))
 assert len(keys)==len(inputs)==17 and "".join(x["key"] for x in keys)=="Synthetic item 13"
 assert len(sched)==17 and [x["query"] for x in sched]==[x["query"] for x in inputs]
 assert {x["id"] for x in sched}=={x["id"] for x in fired}|{x["id"] for x in cancelled}
 assert {x["id"] for x in fired}=={x["id"] for x in ended} and not {x["id"] for x in fired}&{x["id"] for x in cancelled}
 commits=of("narrow-commit-success")
 assert [(x["query"],x["count"],x["virtual"]) for x in commits]==[("Synthetic item 1",41,True),("Synthetic item 13",1,False)],commits
 causal=last(log,"CAUSAL_RESULT_TIMELINE ");timing=last(log,"ACTUAL_BOARD_NOOP_SCREEN ");timed=last(log,"NARROW_TIMED_COMMITS ");accept=last(log,"BOARD_TEAM_LAYOUT_MOUNT_PASS ")
 assert causal and timing and timed and accept and timed["window"]["models"]==[] and timed["window"]["mounted"]==[]
 assert abs(keys[-1]["eventStamp"]-causal["causal"]["keyStamp"])<=1
 expected=[f"12345678-0000-4000-8000-{100+i:012d}" for i in range(138) if "Synthetic item 13" in f"Synthetic item {i}"]
 assert causal["causal"]["commitIds"]==expected and causal["causal"]["paintIds"]==expected
 initial=timeline["initial"];assert initial and not initial["grouped"] and not initial["filtered"] and [len(x[1]) for x in initial["groups"]]==[130,8]
 details=[]
 for commit in commits:
  cid=commit["id"];callback_begin=next(x for x in fired if x["id"]==cid);callback_end=next(x for x in ended if x["id"]==cid)
  phases={}
  for name in phase_names:
   a=[x for x in of(name+"-start") if x.get("callback")==cid];b=[x for x in of(name+"-end") if x.get("callback")==cid]
   assert len(a)==len(b)==1,(name,cid,a,b)
   t1,t2=ts(a[0]),ts(b[0]);assert t2>=t1
   phases[name]={"ms":(t2-t1)/1000,"categories":{n:duration(spans(main,t1,t2,{n})) for n in categories if duration(spans(main,t1,t2,{n}))>0}}
  prep_start=next(x for x in of("narrow-prepare-start") if x.get("callback")==cid);prep_end=next(x for x in of("narrow-prepare-end") if x.get("callback")==cid)
  commit_start=next(x for x in of("narrow-commit-start") if x.get("callback")==cid);commit_end=next(x for x in of("narrow-commit-end") if x.get("callback")==cid)
  details.append({"callbackId":cid,"query":commit["query"],"groupId":commit["groupId"],"count":commit["count"],"virtual":commit["virtual"],"callbackStartUs":ts(callback_begin),"callbackEndUs":ts(callback_end),"callbackMs":(ts(callback_end)-ts(callback_begin))/1000,"prepareMs":(ts(prep_end)-ts(prep_start))/1000,"commitMs":(ts(commit_end)-ts(commit_start))/1000,"phases":phases})
 # Separate direct overlap, same RunTask overlap, and nearby work with no proven ownership.
 lastkey=keys[-1];b=origin+lastkey["eventStamp"]*1000;e=ts(lastkey);prior=details[0]
 assert e>=b-1000
 whole_begin=prior["callbackStartUs"];whole_end=prior["callbackEndUs"]
 linked=[x for x in main if x["name"]=="RunTask" and x["ts"]<=whole_begin<x["ts"]+x["dur"]]
 direct=duration([(max(b,whole_begin),min(e,whole_end))]) if min(e,whole_end)>max(b,whole_begin) else 0
 top=[]
 for fn in main:
  if fn["name"]!="FunctionCall" or fn["ts"]>=e or fn["ts"]+fn["dur"]<=b:continue
  d=fn.get("args",{}).get("data",{})
  top.append({"function":d.get("functionName"),"url":str(d.get("url","")).split("?")[0],"line":d.get("lineNumber"),"queueOverlapMs":(min(e,fn["ts"]+fn["dur"])-max(b,fn["ts"]))/1000,"startRelativeToFinalKeyMs":(fn["ts"]-b)/1000})
 taskrows=[]
 for t in main:
  if t["name"]!="RunTask" or t["ts"]>=e or t["ts"]+t["dur"]<=min(b,whole_begin):continue
  t1,t2=t["ts"],t["ts"]+t["dur"]
  taskrows.append({"startRelativeToFinalKeyMs":(t1-b)/1000,"durationMs":t["dur"]/1000,"containsPriorCallback":t1<=whole_begin<t2,"overlapsKeyQueueMs":max(0,min(e,t2)-max(b,t1))/1000,
    "categories":{n:duration(spans(main,t1,t2,{n})) for n in categories if n!="RunTask" and duration(spans(main,t1,t2,{n}))>0}})
 c=causal["causal"];out={"width":width,"recorderMs":timeline.get("recorderMs"),"traceEventCount":len(ev),"initialGroups":[len(x[1]) for x in initial["groups"]],"callbacks":details,"noops":len(of("equal-shape-check")),"schedules":len(sched),"fired":len(fired),"cancelled":len(cancelled),"finalKeyQueueMs":max(0,(e-b)/1000),"directPriorCallbackOverlapMs":direct,"sameTaskPriorCallbackOverlapMs":duration(spans(linked,b,e)),"queueCategories":{n:duration(spans(main,b,e,{n})) for n in categories},"topQueueFunctions":sorted(top,key=lambda x:x["queueOverlapMs"],reverse=True)[:15],"adjacentTasks":sorted(taskrows,key=lambda x:x["startRelativeToFinalKeyMs"]),"keyToCommit":causal["keyToCommit"],"keyToTwoFrames":causal["keyToTwoFrames"],"postAckResultLatency":causal["oldResultLatency"],"traceP95":timing["eventToTwoFramesP95"],"keySamples":timing["samples"],"finalKeyQueueBrowserMs":c["keyReceivedAt"]-c["keyStamp"],"commitAfterDebounceMs":c["commitAt"]-c["debounceFired"],"paintAfterCommitMs":c["secondFrame"]-c["commitAt"],"host":host_stats(log),"warning":"Trace instrumentation adds overhead; adjacent task timing is not proof of exclusive causal ownership."}
 return out
for w in (390,1440):
 try:
  t=parse_trace(w);report["traces"].append(t);gate(f"{w} exact candidate trace/phase/IDs/causal markers",True);gate(f"{w} lightweight marker recorder <=10ms/burst (trace overhead itself separate)",isinstance(t["recorderMs"],(int,float)) and t["recorderMs"]<=10,t["recorderMs"])
 except Exception as ex:gate(f"{w} exact candidate trace/phase/IDs/causal markers",False,repr(ex))
# Isolated fresh native-only controls, not release-level repeatability.
for w in (1440,390):
 ps=[]
 for pair in (1,2):
  arms={}
  for a in ("baseline","candidate"):
   p=root/"native"/f"138-{w}-pair{pair}-{a}.log";m=last(p,"NATIVE_ONLY_CONTROL ");n=last(p,"BOARD_TEAM_LAYOUT_MOUNT_PASS ")
   arms[a]={"control":m,"navigationMs":n.get("navigationMs") if n else None,"host":host_stats(p)}
  a,b=arms["baseline"],arms["candidate"];ar,br=a["control"],b["control"]
  gate(f"{w} pair{pair} native-only exact fallback/restored IDs",bool(ar and br and ar["nativeFallback"] and br["nativeFallback"] and ar["exactRestoredIds"]==br["exactRestoredIds"]))
  x=rpc(root/"native"/f"138-{w}-pair{pair}-baseline.log");y=rpc(root/"native"/f"138-{w}-pair{pair}-candidate.log")
  gate(f"{w} pair{pair} native-only exact RPC",x is not None and y is not None and x==y,{"baseline":sum(x.values()) if x is not None else None,"candidate":sum(y.values()) if y is not None else None,"baselineOnly":list((x-y).items()) if x is not None and y is not None else None,"candidateOnly":list((y-x).items()) if x is not None and y is not None else None})
  deltas={}
  if ar and br:
   for k in ("entryMs","clearLatency"):deltas[k]=br[k]-ar[k]
   deltas["navigationMs"]=b["navigationMs"]-a["navigationMs"] if a["navigationMs"] is not None and b["navigationMs"] is not None else None
   deltas["verticalScroll"]=[v-u for u,v in zip(ar["verticalScroll"],br["verticalScroll"])]
  gate(f"{w} pair{pair} native-only no slowdown",bool(deltas and deltas["navigationMs"] is not None and all(deltas[k]<=0 for k in ("entryMs","clearLatency","navigationMs")) and len(deltas["verticalScroll"])==4 and all(x<=0 for x in deltas["verticalScroll"])),deltas)
  ps.append({"pair":pair,"arms":arms,"candidateMinusBaselineMs":deltas})
 report["native"][str(w)]=ps
for lane,expected in [("native",[f"artifacts/native/138-{w}-pair{p}-{a}.log" for w in (1440,390) for p in (1,2) for a in ("baseline","candidate")]),("phase",[f"artifacts/phase/138-{w}-candidate.log" for w in (390,1440)])]:
 try:r=[x.split("\t") for x in (root/lane/"status.tsv").read_text().splitlines()]
 except OSError:r=[]
 gate(lane+" exact planned lane statuses/markers",len(r)==len(expected) and {x[0] for x in r}==set(expected) and all(len(x)==2 and x[1]=="0" for x in r),r)
report["passed"]=all(g["passed"] for g in report["gates"])
(root/"phase-attribution.json").write_text(json.dumps(report,indent=2)+"\n")
print(json.dumps({"passed":report["passed"],"gates":report["gates"],"traces":[{k:v for k,v in t.items() if k not in ("adjacentTasks","keySamples")} for t in report["traces"]],"native":report["native"]},indent=2))
sys.exit(0 if report["passed"] else 1)
