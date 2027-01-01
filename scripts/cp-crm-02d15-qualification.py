#!/usr/bin/env python3
"""48 fresh-context paired candidate qualification. Not genuine signed deployment certification."""
import collections,json,math,sys,statistics as st
from pathlib import Path
root=Path(sys.argv[1]);out={"scope":"48 paired full-app timing trials; synthetic only","gates":[],"conditions":{}}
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
arms=("baseline","combined")
expected_logs=[f"artifacts/functional/138-{w}-{a}-narrow.log" for w in (1440,390) for a in arms]+[f"artifacts/functional/{a}-{l}.log" for a in arms for l in ("invalid-first","original-rail-max","autosave")]+[f"artifacts/functional/rail-{n}-{w}-{p}-{a}.log" for n in (31,138) for w in (1440,390) for p in (1,2) for a in arms]
expected_timing=[f"artifacts/timing/{n}-{w}-{p}-{a}.log" for n in (138,31) for w in (1440,390) for p in range(1,7) for a in arms]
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
  for a in ("combined",):
   x,y=snaps["baseline"].get(stage),snaps[a].get(stage)
   d=firstdiff(x["canonical"],y["canonical"]) if x and y else "missing snapshot"
   gate(f"{w} {a} {stage} exact canonical DOM/ARIA/filter/status/badges",d is None,d)
   gate(f"{w} {a} {stage} geometry",bool(x and y and geometry(x["layout"],y["layout"])))
   gate(f"{w} {a} {stage} actual positive badge/required header",bool(x and y and positive(x) and positive(y)))
 out["retention"][str(w)]={}
 for a in ("combined",):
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

same_rpc(root/"functional"/"baseline-invalid-first.log",root/"functional"/"combined-invalid-first.log","malformed-first exact RPC")
for n in (138,31):
 for w in (1440,390):
  for p in (1,2):
   same_rpc(root/"functional"/f"rail-{n}-{w}-{p}-baseline.log",root/"functional"/f"rail-{n}-{w}-{p}-combined.log",f"{n} {w} rail {p} exact RPC")
  data={a:[] for a in arms}
  for p in range(1,7):
   for a in arms:
    path=root/"timing"/f"{n}-{w}-{p}-{a}.log"
    m=last(path,"ACTUAL_BOARD_NOOP_SCREEN ");c=last(path,"CAUSAL_RESULT_TIMELINE ");e=last(path,"BOARD_TEAM_LAYOUT_MOUNT_PASS ");clear=last(path,"NATIVE_CLEAR_PAINT ")
    valid=bool(m and c and e and clear and m["revision"]=="96770ac4e085be629144c8465fe48bf8b6333f8b" and m["mode"]==("candidate" if a=="combined" else "baseline") and m["run"]==f"{p}-{a}" and m["total"]==n and m["width"]==w and len(m["samples"])==17 and m["totalLogical"]==n and c["causal"]["trustedKey"] and c["causal"]["trustedInput"] and c["causal"]["expected"]==c["causal"]["commitIds"]==c["causal"]["paintIds"] and c["causal"]["overheadMs"]<=2 and c["keyToTwoFrames"]>=c["keyToCommit"]>=120 and m["resultLatency"]==c["oldResultLatency"] and clear["query"]=="" and clear["paintAt"]>=clear["click"]["receive"]>=clear["click"]["stamp"] and [g["offset"] for g in m["verticalGeometry"]]==([110,90,50,0] if n==138 else [20,15,5,0]))
    gate(f"{n} {w} {p} {a} exact trusted result and native metrics",valid)
    if not valid:continue
    host=[]
    try:
     for moment in ("before","after"):
      line=next(x for x in Path(str(path)+".host-"+moment).read_text().splitlines() if x.startswith("cpu "))
      host.append([int(j) for j in line.split()[1:9]])
     delta=[y-x for x,y in zip(*host)]; steal=100*delta[7]/sum(delta)
    except Exception:steal=None
    gate(f"{n} {w} {p} {a} host evidence",steal is not None)
    d={**m,"navigationMs":e["navigationMs"],"keyToCommit":c["keyToCommit"],"keyToTwoFrames":c["keyToTwoFrames"],"clearTruePaintMs":clear["paintAt"]-clear["click"]["stamp"],"hostStealPercent":steal,"causal":c,"rpcCounts":e["rpcCounts"],"coreArgs":e["coreArgs"]}
    data[a].append(d)
    if a=="combined":gate(f"{n} {w} pair{p} candidate burst p95 <100ms",d["eventToTwoFramesP95"]<100,d["eventToTwoFramesP95"])
   same_rpc(root/"timing"/f"{n}-{w}-{p}-baseline.log",root/"timing"/f"{n}-{w}-{p}-combined.log",f"{n} {w} pair{p} exact loaded RPC parity")
  out["conditions"][f"{n}-{w}"]=data
  complete=all(len(data[a])==6 for a in arms)
  gate(f"{n} {w} all 12 timing trials present",complete)
  if not complete:continue
  for b,c in zip(data["baseline"],data["combined"]):
   gate(f"{n} {w} {c['run']} exact native restore/scroll geometry/IDs",len(b["verticalGeometry"])==len(c["verticalGeometry"])==4 and all(x["id"]==y["id"] and x["offset"]==y["offset"] and abs(x["scrollY"]-y["scrollY"])<=1 for x,y in zip(b["verticalGeometry"],c["verticalGeometry"])) and b["causal"]["causal"]["expected"]==c["causal"]["causal"]["expected"])
  def median_gate(metric,getter):
   values={a:[getter(d) for d in data[a]] for a in arms}
   med={a:st.median(values[a]) for a in arms}
   gate(f"{n} {w} {metric} median no slowdown",med["combined"]<=med["baseline"],{"medians":med,"paired":values})
  for metric in ("entryMs","clearLatency","clearTruePaintMs","navigationMs","keyToCommit","keyToTwoFrames"):
   median_gate(metric,lambda d,m=metric:d[m])
  median_gate("verticalScrollScalar",lambda d:st.median(d["verticalScroll"]))
  for i in range(4):median_gate(f"verticalDestination{i}",lambda d,i=i:d["verticalScroll"][i])
  # The approved true key-to-paint gate above replaces only legacy ACK-to-predicate.
  out["conditions"][f"{n}-{w}-legacy-diagnostic"]={a:[d["resultLatency"] for d in data[a]] for a in arms}
  samples={a:sorted(x["inputToPaint"] for d in data[a] for x in d["samples"]) for a in arms}
  p95={a:v[math.ceil(.95*len(v))-1] for a,v in samples.items()}
  gate(f"{n} {w} aggregate candidate trusted p95 <100ms",all(len(v)==102 for v in samples.values()) and p95["combined"]<100 and p95["combined"]<=p95["baseline"],p95)
  median_gate("entry-p95-input",lambda d:d["eventToTwoFramesP95"])
failed=[g for g in out["gates"] if not g["passed"]]
out["passedGates"]=len(out["gates"])-len(failed);out["failedGates"]=len(failed)
(root/"qualification-summary.json").write_text(json.dumps(out,indent=2)+"\n")
print(json.dumps({"passed":out["passedGates"],"failed":len(failed),"failedGates":failed,"gates":out["gates"]},indent=2))
sys.exit(1 if failed else 0)
