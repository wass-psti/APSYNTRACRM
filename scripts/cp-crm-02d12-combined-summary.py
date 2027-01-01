#!/usr/bin/env python3
"""Targeted synthetic 138-row qualification; not A/A or release certification."""
import collections,json,math,sys
from pathlib import Path
root=Path(sys.argv[1]);out={"scope":"six single targeted 138-row timing trials; not release acceptance","gates":[],"conditions":{}}
def gate(name,ok,detail=None):
 out["gates"].append({"name":name,"passed":bool(ok),"detail":detail})
def lines(path,prefix):
 try:return [json.loads(x[len(prefix):]) for x in path.read_text().splitlines() if x.startswith(prefix)]
 except (OSError,ValueError):return []
def last(path,prefix):
 xs=lines(path,prefix);return xs[-1] if xs else None
def rpc_multiset(path):
 r=last(path,"ALL_RPC_TIMELINE ")
 if r is None:return None
 return collections.Counter(json.dumps({"rpc":x["rpc"],"args":x.get("args"),"receipt":x.get("receipt")},sort_keys=True) for x in r if x.get("loaded"))
def same_rpc(a,b,label):
 x,y=rpc_multiset(a),rpc_multiset(b)
 gate(label,x is not None and y is not None and x==y,{"baseline":sum(x.values()) if x is not None else None,"candidate":sum(y.values()) if y is not None else None,"baselineOnly":list((x-y).items()) if x is not None and y is not None else None,"candidateOnly":list((y-x).items()) if x is not None and y is not None else None})
def firstdiff(a,b,path="$"):
 if type(a)!=type(b):return path+f" types {type(a).__name__}/{type(b).__name__}"
 if isinstance(a,dict):
  if set(a)!=set(b):return path+" keys"
  for k in a:
   d=firstdiff(a[k],b[k],path+"."+str(k))
   if d:return d
 elif isinstance(a,list):
  if len(a)!=len(b):return path+f" length {len(a)}/{len(b)}"
  for i,(x,y) in enumerate(zip(a,b)):
   d=firstdiff(x,y,path+f"[{i}]")
   if d:return d
 elif a!=b:return path+f" baseline={str(a)[:160]} candidate={str(b)[:160]}"
 return None
def geometry(a,b):
 if type(a)!=type(b):return False
 if isinstance(a,dict):return a.keys()==b.keys() and all(geometry(a[k],b[k]) for k in a)
 if isinstance(a,list):return len(a)==len(b) and all(geometry(x,y) for x,y in zip(a,b))
 if isinstance(a,(float,int)) and not isinstance(a,bool):return abs(a-b)<=1
 return a==b
def positive(s):
 try:
  table=s["canonical"]["tables"][0];r=next(r for r in table["rows"] if r["id"].endswith("000000000113"))
  controls=[c for cell in r["cells"] for c in cell["controls"]]
  update=any(c["attrs"].get("data-board-update-count")==r["id"] and c["text"]=="7" and not c["hidden"] for c in controls)
  sub=any(c["attrs"].get("data-r135-count")==r["id"] and c["text"]=="2" and not c["hidden"] and c["attrs"].get("aria-label")=="2 subitems" for c in controls)
  required=any(c["attrs"].get("aria-label")=="Required column" and not c["hidden"] for th in table["header"] for c in th["controls"])
  return update and sub and required
 except (KeyError,IndexError,StopIteration,TypeError):return False
arms=("baseline","heading","combined")
expected_logs=[f"artifacts/functional/138-{w}-{a}-{l}.log" for w in (1440,390) for a in arms for l in ("narrow","rail")]+[f"artifacts/functional/{a}-invalid-first.log" for a in arms]
expected_timing=[f"artifacts/timing/138-{w}-{a}.log" for w in (1440,390) for a in arms]
def lane_status(label,paths):
 try:states=[x.split("\t") for x in (root/label/"status.tsv").read_text().splitlines()]
 except OSError:states=[]
 gate(label+" all planned lanes and markers",len(states)==len(paths) and {x[0] for x in states}==set(paths) and all(len(x)==2 and x[1]=="0" for x in states),states)
lane_status("functional",expected_logs);lane_status("timing",expected_timing)
out["retention"]={};out["trace"]=[]
for w in (1440,390):
 base=root/"functional"/f"138-{w}-baseline-narrow.log"
 snaps={a:{x["stage"]:x for x in lines(root/"functional"/f"138-{w}-{a}-narrow.log","NARROW_CANONICAL ")} for a in arms}
 for stage in ("mid","end"):
  for a in ("heading","combined"):
   x,y=snaps["baseline"].get(stage),snaps[a].get(stage)
   d=firstdiff(x["canonical"],y["canonical"]) if x and y else "missing snapshot"
   gate(f"{w} {a} {stage} exact canonical DOM/ARIA/filter/status/badges",d is None,d)
   gate(f"{w} {a} {stage} geometry",bool(x and y and geometry(x["layout"],y["layout"])))
   gate(f"{w} {a} {stage} actual positive badge/required header",bool(x and y and positive(x) and positive(y)))
 out["retention"][str(w)]={}
 for a in ("heading","combined"):
  p=root/"functional"/f"138-{w}-{a}-narrow.log"
  retained=lines(p,"HEADING_REUSE_STAGE ");exact=last(p,"HEADING_REUSE_EXACT_PASS ");held=last(p,"HEADING_REUSE_EXACT_HELD ")
  out["retention"][str(w)][a]={"stages":retained,"exactPass":exact,"held":held}
  gate(f"{w} {a} actual canonical heading retention both stages, no attr/root/control movement",bool(exact is not None and len(retained)==2 and all(all(s["reuse"][k] for k in ("heading","menu","count","label","controls")) and s["reuse"]["collapsed"]=="false" and len(s["reuse"]["commits"])==1 and all(not m["moved"] and m["type"]=="characterData" and m["target"] in ("count","label") for m in s["reuse"]["changes"]) for s in retained)),{"stages":[{"stage":s["stage"],"reuse":s["reuse"]} for s in retained],"held":held})
  if a=="combined":
   rows=lines(p,"ROW_REUSE_STAGE ");rowexact=last(p,"ROW_REUSE_EXACT_PASS ");rowheld=last(p,"ROW_REUSE_EXACT_HELD ")
   out["retention"][str(w)][a]["rowStages"]=rows;out["retention"][str(w)][a]["rowExactPass"]=rowexact
   gate(f"{w} actual canonical row retention both stages, no movement/unrelated mutation",bool(rowexact is not None and len(rows)==2 and all(x["reuse"]["retained"] and x["reuse"]["body"] and len(x["reuse"]["commits"])==1 and all(not m["moved"] and m["type"]=="attributes" and m["attribute"]=="aria-rowindex" and m["targetIsRow"] for m in x["reuse"]["changes"]) for x in rows)),{"counts":[[x["stage"],len(x["reuse"]["retained"])] for x in rows],"held":rowheld,"rejects":[x["reuse"]["rejects"] for x in rows]})
 for a in arms:
  p=root/"functional"/f"138-{w}-{a}-narrow.log"
  gate(f"{w} {a} actual native editor/route/selection/Clear markers",len(lines(p,"NARROW_STAGE "))==2 and last(p,"NARROW_EDITOR_PASS ") is not None and last(p,"NARROW_FALLBACK_PASS ") is not None and last(p,"NARROW_ROUTE_PASS ") is not None)
  gate(f"{w} {a} real native group menu keyboard selection and pending open fallback and viewer reentry",all(last(p,m) is not None for m in ("HEADING_MENU_PASS ","HEADING_OPEN_DEFER_OBSERVED ","HEADING_OPEN_FALLBACK_PASS ","HEADING_VIEWER_SCOPE_PASS ")))
  if a!="baseline":
   initial=last(p,"HEADING_INITIAL ");initialBase=last(base,"HEADING_INITIAL ")
   gate(f"{w} {a} exact initial count/select menu label",bool(initial and initialBase and all(initial[k]==initialBase[k] for k in ("initialCount","initialLabel"))))
   same_rpc(base,p,f"{w} {a} narrow exact RPC")
   same_rpc(root/"functional"/f"138-{w}-baseline-rail.log",root/"functional"/f"138-{w}-{a}-rail.log",f"{w} {a} native rail exact RPC")
 pair={}
 for a in arms:
  p=root/"timing"/f"138-{w}-{a}.log"
  if a!="baseline":same_rpc(root/"timing"/f"138-{w}-baseline.log",p,f"{w} {a} timed exact RPC")
  m=last(p,"ACTUAL_BOARD_NOOP_SCREEN ");n=last(p,"BOARD_TEAM_LAYOUT_MOUNT_PASS ");c=last(p,"CAUSAL_RESULT_TIMELINE ");t=last(p,"NARROW_TIMED_COMMITS ")
  stage=[(x.get("count"),x.get("virtual")) for x in t.get("commits",[])] if t else None
  gate(f"{w} {a} actual timed changed group markers",bool(t and stage==([(41,True),(1,False)] if a!="baseline" else []) and t.get("window",{}).get("models")==[] and t.get("window",{}).get("mounted")==[]),stage)
  headingreuse=t.get("headingReuse",[]) if t else []
  gate(f"{w} {a} timed retained heading markers",len(headingreuse)==2 and all(x.get("connected") and x.get("collapsed")=="false" for x in headingreuse) if a in ("heading","combined") else not headingreuse,{"commits":headingreuse,"rejects":t.get("headingRejects",[]) if t else []})
  rowreuse=t.get("rowReuse",[]) if t else []
  gate(f"{w} {a} timed retained row markers",len(rowreuse)==2 and all(x.get("retained") for x in rowreuse) if a=="combined" else not rowreuse,{"counts":[len(x.get("retained",[])) for x in rowreuse]})

  v={k:m.get(k) for k in ("entryMs","resultLatency","clearLatency","eventToTwoFramesP95","queueP95","verticalScroll","samples")} if m else {}
  if n:v["navigationMs"]=n.get("navigationMs")
  if c:v.update({k:c.get(k) for k in ("keyToCommit","keyToTwoFrames")});v["causal"]=c.get("causal")
  v["headingReuse"]=headingreuse;pair[a]=v
 out["conditions"][str(w)]=pair
 y=pair["combined"]
 gate(f"{w} combined candidate <100ms trusted p95",isinstance(y.get("eventToTwoFramesP95"),(int,float)) and y["eventToTwoFramesP95"]<100,y.get("eventToTwoFramesP95"))
 for ref in ("baseline","heading"):
  x=pair[ref]
  for k in ("entryMs","resultLatency","clearLatency","navigationMs","keyToCommit","keyToTwoFrames"):
   gate(f"{w} combined vs {ref} {k} no slowdown",isinstance(x.get(k),(int,float)) and isinstance(y.get(k),(int,float)) and y[k]<=x[k],{"reference":x.get(k),"row":y.get(k)})
  xs,ys=x.get("verticalScroll"),y.get("verticalScroll")
  gate(f"{w} combined vs {ref} every vertical destination no slowdown",isinstance(xs,list) and isinstance(ys,list) and len(xs)==len(ys)==4 and all(b<=a for a,b in zip(xs,ys)),{"reference":xs,"row":ys})
for a in ("heading","combined"):same_rpc(root/"functional"/"baseline-invalid-first.log",root/"functional"/f"{a}-invalid-first.log",f"{a} malformed-first exact RPC")
# Optional actual phone-size trace. Never infer style counts from DOM counts or untraced timing.
def trace_stats(a):
 p=root/"trace"/f"138-390-{a}.log";tf=p.with_suffix(".trace.json");raw=json.loads(tf.read_text());events=raw.get("traceEvents",raw) if isinstance(raw,dict) else raw
 timeline=json.loads(Path(str(tf)+".timeline.json").read_text());marks={e["name"]:e for e in events if e.get("name","").startswith("aps-02d4-") and e.get("ph")=="I"}
 anchor=marks[next(e for e in timeline["events"] if e["kind"]=="burst-start")["mark"]];origin=anchor["ts"]-anchor["args"]["data"]["startTime"]*1000
 keys=[e for e in timeline["events"] if e["kind"]=="key"];assert len(keys)==17 and "".join(e["key"] for e in keys)=="Synthetic item 13"
 k=keys[-1];low=origin+k["eventStamp"]*1000;high=marks[k["mark"]]["ts"]
 actual=last(p,"NARROW_TIMED_COMMITS ");causal=last(p,"CAUSAL_RESULT_TIMELINE ");assert actual and causal and [(c["count"],c["virtual"]) for c in actual["commits"]]==[(41,True),(1,False)]
 assert len(actual["headingReuse"])==2 and all(r["connected"] and r["collapsed"]=="false" for r in actual["headingReuse"])
 if a=="combined":assert len(actual["rowReuse"])==2 and all(r["retained"] for r in actual["rowReuse"])
 details=[]
 for e in events:
  if e.get("name") not in ("UpdateLayoutTree","Layout") or e.get("ph")!="X" or e.get("pid")!=anchor["pid"] or e.get("tid")!=anchor["tid"]:continue
  start,end=e["ts"],e["ts"]+e.get("dur",0)
  if start>=high or end<=low:continue
  details.append({"name":e["name"],"durationMs":e["dur"]/1000,"queueOverlapMs":(min(high,end)-max(low,start))/1000,"args":e.get("args")})
 mid=next(x for x in timeline["events"] if x["kind"]=="schedule" and x["query"]=="Synthetic item 1")
 fire=marks[next(x for x in timeline["events"] if x["kind"]=="fire" and x["id"]==mid["id"])["mark"]]["ts"]
 rel=[e for e in events if e.get("pid")==anchor["pid"] and e.get("tid")==anchor["tid"] and fire<=e["ts"]<=high and 'invalidationtracking' in e.get("cat","").lower()]
 counts=collections.Counter(e.get("name") for e in rel)
 selector='#app .aps-board-shell .group-heading[data-group-collapsed="true"] + *'
 triggers=[e.get("args") for e in rel if any(s.get("selector")==selector for s in e.get("args",{}).get("data",{}).get("selectors",[]))]
 resolved=[e for e in rel if e.get("name")=="StyleResolver::ResolveStyle"]
 style_count=sum(x["args"].get("elementCount",0) for x in details if x["name"]=="UpdateLayoutTree")
 return {"arm":a,"finalKeyQueueMs":(high-low)/1000,"styleLayoutEvents":details,"traceOnly":True,"trueKeyToCommit":causal["keyToCommit"],"trueKeyToTwoFrames":causal["keyToTwoFrames"],"headingCommits":actual["headingReuse"],"rowRetained":[len(r["retained"]) for r in actual["rowReuse"]],"trackingEvents":dict(counts),"collapseSelectorInvalidations":len(triggers),"selectorArgs":triggers,"resolveEvents":len(resolved),"styleElementsDuringKeyQueue":style_count,"warning":"Trace-only observation, not release benchmark; no exclusive cause inferred."}

if out["retention"].get("390",{}).get("heading",{}).get("exactPass") is not None and out["retention"].get("390",{}).get("combined",{}).get("exactPass") is not None and out["retention"].get("390",{}).get("combined",{}).get("rowExactPass") is not None:
 lane_status("trace",["artifacts/trace/138-390-heading.log","artifacts/trace/138-390-combined.log"])
 for a in ("heading","combined"):
  try:out["trace"].append(trace_stats(a));gate(f"390 {a} actual trace style observation",True)
  except Exception as e:gate(f"390 {a} actual trace style observation",False,repr(e))
 if len(out["trace"])==2:
  old,new=out["trace"]
  gate("phone exact collapse-selector subtree invalidation absent in both retained-heading arms",old["collapseSelectorInvalidations"]==0 and new["collapseSelectorInvalidations"]==0 and bool(old["trackingEvents"]) and bool(new["trackingEvents"]),{"group":old["collapseSelectorInvalidations"],"heading":new["collapseSelectorInvalidations"]})
  gate("phone style-resolve elements reduced in corresponding prior callback/key queue",new["resolveEvents"]<old["resolveEvents"] and old["resolveEvents"]>0,{"group":old["resolveEvents"],"heading":new["resolveEvents"],"groupKeyQueueElements":old["styleElementsDuringKeyQueue"],"headingKeyQueueElements":new["styleElementsDuringKeyQueue"]})
  same_rpc(root/"trace/138-390-heading.log",root/"trace/138-390-combined.log","trace arms exact loaded RPC")
else:
 out["trace"]={"skipped":"No verified phone-sized live heading retention; no style result inferred."}
out["passed"]=all(g["passed"] for g in out["gates"])
(root/"combined-screen-summary.json").write_text(json.dumps(out,indent=2)+"\n")
print(json.dumps({"passed":out["passed"],"gates":len(out["gates"]),"failed":[g for g in out["gates"] if not g["passed"]],"retention":{w:{a:{"headingRetained":[[s["stage"],s["reuse"]["heading"]] for s in r["stages"]],"rowRetained":[[s["stage"],len(s["reuse"]["retained"])] for s in r.get("rowStages",[])],"held":r["held"]} for a,r in rs.items()} for w,rs in out["retention"].items()},"metrics":{w:{a:{k:v for k,v in m.items() if k not in ("samples","causal","headingReuse")} for a,m in p.items()} for w,p in out["conditions"].items()},"trace":out["trace"]},indent=2))
sys.exit(0 if out["passed"] else 1)
