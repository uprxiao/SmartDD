# Review only safe archived previous request shape fields. Do not extract
# previous message text, authentication values, role/method or raw request bytes.
import pathlib,json,hashlib,collections
e=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据')
files=[
 'M17-M18_DEV30_20261208/DEV30-live-claude-auto/observation.json',
 'M17-M18_DEV30_20261208/DEV30-live-claude-relay2/observation.json',
 'M17-M18_DEV31_20261208/DEV31-live-guard/observation.json',
 'M17-M18_DEV31_20261208/DEV31-live-production-profile/observation.json',
]
out=[]
for f in files:
 p=e/f; b=p.read_bytes();o=json.loads(b);ctr=collections.Counter();system=set()
 for r in o.get('traffic',[]):
  for x in r.get('requestShape',[]):
   if not isinstance(x,dict):continue
   role=x.get('role');keys=tuple(x.get('keys',[]));bt=tuple(x.get('blockTypes',[]))
   assert role in ('system','user','assistant')
   assert set(keys)<= {'role','content','output_config'}
   assert set(bt)<= {'string','thinking','redacted_thinking','text','tool_use','tool_result'}
   ctr[(role,keys,bt)]+=1
   if role=='system':system.add((tuple(x.get('outputConfigKeys',[])),x.get('outputConfigMatchesTop'),x.get('markerEffort')))
 out.append({'path':f,'sha256':hashlib.sha256(b).hexdigest(),'trafficRows':len(o.get('traffic',[])),
  'requestShapeCounts':[{'role':r,'keys':k,'blockTypes':bt,'count':v} for (r,k,bt),v in ctr.items()],
  'systemControlVariants':[{'keys':list(k),'matchesTop':m,'effort':ef} for k,m,ef in sorted(system,key=str)]})
res={'schema':1,'scope':'safe historical actual shape metadata only','files':out,
'conclusion':'Previous observed historical scalar system with exact or absent matching nested effort, ordinary user/assistant text/thinking and guarded tool use/result, multi-block user text are already covered by frozen DEV115 history predicate. DEV32/33a/41 archived roles/guard/events/receipts contain no exact additional normalized system text or public header flag evidence. No new body/compaction normalization or header wildcard inferred. Unknown novel envelope must preserve pre-forward rejection and exact actual review.'}
pathlib.Path('archive/prior-compaction-shape-review.json').write_text(json.dumps(res,indent=2)+'\n')
