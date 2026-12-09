"""No new model call. Original strict checker required entry == 'transition' although prompt did not specify literal field form. Evaluate exact function signature equivalence separately; do not change strict result."""
from pathlib import Path
import json,re,ast
r=Path('/tmp/d13-conditional');e=r/'evidence';j=json.loads((e/'workflow-result.json').read_text());f=json.loads((r/'fixtures/workflow.json').read_text())
h=j.get('structuredOutput',{}).get('how',{})
entry=h.get('entry','')
decl=re.search(r'^def (transition\([^\n]*\)):',f['source_text'],re.M).group(1)
try:
 modeldecl=entry.split(': ',1)[1] if entry.startswith(f['source']+': ') else entry
 srcfn=ast.parse(f['source_text']).body[0]
 model_fn=ast.parse('def '+modeldecl+': pass').body[0]
 entry_matches_signature=srcfn.name==model_fn.name and ast.dump(srcfn.args,include_attributes=False)==ast.dump(model_fn.args,include_attributes=False)
except Exception:entry_matches_signature=entry=='transition'
match=entry_matches_signature and set(['start','submit','approve','reject','provider_unavailable','resume_with_config'])<=set(h.get('path_event_names',[]))
checks=j.get('objectiveChecks',{}).copy();checks['how_source_entry_and_paths']=match
out={'actualNewPrompts':0,'originalStrictStatus':j['status'],'originalStrictChecks':j['objectiveChecks'],'originalEntryValue':entry,'sourceSignature':decl,'sourceFile':f['source'],'semanticSourceEntryEquivalent':match,'reconciledSemanticChecks':checks,'allSemanticChecksPassed':all(checks.values()),'actualConsumptionUnchanged':j['actualConsumption'],'actualMarkerCheckUnchanged':j['markerCheck'],'boundary':'Offline normalizing fully-qualified actual entry to the exact same source function; original prompt lacked literal format constraint. Original strict failure retained; no new native operation.'}
(e/'workflow-offline-semantic.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(out['allSemanticChecksPassed'])
