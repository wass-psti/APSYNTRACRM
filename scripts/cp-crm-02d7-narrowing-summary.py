#!/usr/bin/env python3
"""Targeted synthetic 138-row qualification; not A/A or release certification."""
import collections,json,math,sys
from pathlib import Path
root=Path(sys.argv[1]);out={"scope":"four single targeted timing trials; not release acceptance","gates":[],"conditions":{}}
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
expected_logs=[f"artifacts/functional/138-{w}-{a}-{l}.log" for w in [1440,390] for a in ["baseline","candidate"] for l in ["narrow","rail"]]+[f"artifacts/functional/{a}-invalid-first.log" for a in ["baseline","candidate"]]
expected_timing=[f"artifacts/timing/138-{w}-{a}.log" for w in [1440,390] for a in ["baseline","candidate"]]
for label,paths in [("functional",expected_logs),("timing",expected_timing)]:
 try: states=[x.split("\t") for x in (root/label/"status.tsv").read_text().splitlines()]
 except OSError:states=[]
 gate(label+" all planned lanes and markers",len(states)==len(paths) and {x[0] for x in states}==set(paths) and all(len(x)==2 and x[1]=="0" for x in states),states)
for w in (1440,390):
 a=root/"functional"/f"138-{w}-baseline-narrow.log";b=root/"functional"/f"138-{w}-candidate-narrow.log"
 before={x["stage"]:x for x in lines(a,"NARROW_CANONICAL ")};after={x["stage"]:x for x in lines(b,"NARROW_CANONICAL ")}
 for stage in ("mid","end"):
  x,y=before.get(stage),after.get(stage)
  d=firstdiff(x["canonical"],y["canonical"]) if x and y else "missing canonical snapshot"
  gate(f"{w} {stage} exact DOM/ARIA/filter/header/footer/cells",d is None,d)
  gate(f"{w} {stage} rail/name/row geometry",bool(x and y and geometry(x["layout"],y["layout"])),{"baseline":x["layout"] if x else None,"candidate":y["layout"] if y else None})
  gate(f"{w} {stage} actual positive badge/required header",bool(x and y and positive(x) and positive(y)))
 for p in (a,b):
  gate(f"{w} {p.stem} actual required markers",len(lines(p,"NARROW_STAGE "))==2 and last(p,"NARROW_EDITOR_PASS ") is not None and last(p,"NARROW_FALLBACK_PASS ") is not None and last(p,"NARROW_ROUTE_PASS ") is not None)
 same_rpc(a,b,f"{w} narrow exact RPC args/counts")
 same_rpc(root/"functional"/f"138-{w}-baseline-rail.log",root/"functional"/f"138-{w}-candidate-rail.log",f"{w} rail exact RPC args/counts")
 a=root/"timing"/f"138-{w}-baseline.log";b=root/"timing"/f"138-{w}-candidate.log"
 same_rpc(a,b,f"{w} timed exact RPC args/counts")
 keys=("entryMs","resultLatency","clearLatency","eventToTwoFramesP95","queueP95")
 pair={}
 for arm,p in [("baseline",a),("candidate",b)]:
  m=last(p,"ACTUAL_BOARD_NOOP_SCREEN ");n=last(p,"BOARD_TEAM_LAYOUT_MOUNT_PASS ");c=last(p,"CAUSAL_RESULT_TIMELINE ");t=last(p,"NARROW_TIMED_COMMITS ")
  stage=[(x.get("count"),x.get("virtual")) for x in t.get("commits",[])] if t else None
  gate(f"{w} {arm} timing actual candidate commits",stage==([(41,True),(1,False)] if arm=="candidate" else []) and t.get("window",{}).get("models")==[] and t.get("window",{}).get("mounted")==[] if t else False,stage)
  v={k:m.get(k) for k in keys} if m else {}
  if m:v["verticalScroll"]=m.get("verticalScroll");v["samples"]=m.get("samples")
  if n:v["navigationMs"]=n.get("navigationMs")
  if c:v.update({k:c.get(k) for k in ("keyToCommit","keyToTwoFrames")});v["causal"]=c.get("causal")
  pair[arm]=v
 out["conditions"][str(w)]=pair
 x,y=pair["baseline"],pair["candidate"]
 gate(f"{w} required candidate <100ms p95",isinstance(y.get("eventToTwoFramesP95"),(int,float)) and y["eventToTwoFramesP95"]<100,y.get("eventToTwoFramesP95"))
 for k in ("entryMs","resultLatency","clearLatency","navigationMs","keyToCommit","keyToTwoFrames"):
  gate(f"{w} {k} no slowdown",isinstance(x.get(k),(float,int)) and isinstance(y.get(k),(float,int)) and y[k]<=x[k],{"baseline":x.get(k),"candidate":y.get(k)})
 xs,ys=x.get("verticalScroll"),y.get("verticalScroll")
 gate(f"{w} every vertical scroll destination no slowdown",isinstance(xs,list) and isinstance(ys,list) and len(xs)==len(ys)==4 and all(b<=a for a,b in zip(xs,ys)),{"baseline":xs,"candidate":ys})
same_rpc(root/"functional"/"baseline-invalid-first.log",root/"functional"/"candidate-invalid-first.log","explicit malformed-first exact RPC args/counts")
out["passed"]=all(g["passed"] for g in out["gates"])
(root/"narrowing-screen-summary.json").write_text(json.dumps(out,indent=2)+"\n")
print(json.dumps({"passed":out["passed"],"gates":len(out["gates"]),"failed":[g for g in out["gates"] if not g["passed"]],"metrics":{w:{a:{k:v for k,v in m.items() if k not in ("samples","causal")} for a,m in p.items()} for w,p in out["conditions"].items()}},indent=2))
sys.exit(0 if out["passed"] else 1)
