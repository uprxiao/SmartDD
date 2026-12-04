#!/usr/bin/env python3
"""Static proposed pairing/contract checks + synthetic negative tests. Not M17 host/runtime or real model."""
import copy, hashlib, json, sys
from pathlib import Path

def req(v, msg):
 if not v: raise ValueError(msg)
def validate(x, inv):
 packages={f"{p['source']}:{p['name']}":p for p in inv['packages']}
 req(set(x['sourceContract'])==set(packages),'source coverage')
 for id,c in x['sourceContract'].items():
  req(c['anchors'] and c['keep'], f'missing source anchors {id}')
  if packages[id]['group']=='reference':
   req(c['kind']=='reference-only',f'reference disposition {id}')
  req(all(d['disposition'] for d in c['dependencies']),f'unresolved dependencies {id}')
 steps={s['id']:s for s in x['steps']}
 req(len(steps)==len(x['steps']),'duplicate step')
 external=set(x['externalInputKinds'])
 outputs={}
 for id,s in steps.items():
  for a,v in s['produces'].items():
   req(a not in outputs,f'duplicate producer {a}'); req(len(v)==len(set(v)) and v,f'artifact fields {a}')
   outputs[a]=id
  for binding in s['primary']+s['support']:
   req(binding in packages,f'unknown binding {binding}')
   req(packages[binding]['group']!='reference',f'executable reference-only {binding}')
   if packages[binding]['nativeExplicitOnly']:
    req(s['invocation'].startswith('declared-version-bound-explicit') or s['invocation']=='host-structural',f'implicit restricted Skill {binding}')
 for id,s in steps.items():
  req(set(s['dependsOn']).issubset(steps),f'missing predecessor {id}')
  def ancestors(node,active):
   req(node not in active,f'cycle {node}'); deps=steps[node]['dependsOn']
   return set(deps).union(*(ancestors(i,active|{node}) for i in deps))
  available=ancestors(id,set())
  for a in s['consumes']:
   req(a in external or (a in outputs and outputs[a] in available),f'unbound input {id}:{a}')
 # Contract-specific invariants, not just count or headings.
 req(steps['plan-confirm']['authority']=='host-only','plan approval not host')
 req('ApprovedPlanReceipt' in steps['ticket-worker']['consumes'],'unapproved worker plan')
 req('TicketPlan' in steps['integration']['consumes'],'no plan-integrate binding')
 req('IntegrationBaseline' in steps['verification']['consumes'] and 'IntegrationBaseline' in steps['quality-review']['consumes'],'current integration binding')
 req({'actualIntegrationCommit','specRef','runnerReceipt','outcome','rawEvidenceRefs'} <= set(steps['verification']['produces']['TestEvidence']),'test evidence insufficient')
 req({'axis','actualMember','nativeSession','modelIdentityProof','effortProof','specRef','actualIntegrationCommit','rawEvidenceRefs'} <= set(steps['quality-review']['produces']['ReviewEvidence']),'review evidence insufficient')
 req('matt:code-review' not in steps['ticket-worker']['primary']+steps['ticket-worker']['support'],'worker self review')
 req(steps['quality-gate']['authority']=='host-only' and not steps['quality-gate']['primary'] and not steps['quality-gate']['support'],'Agent quality gate')
 req(set(steps['quality-gate']['dependsOn'])=={'verification','quality-review'},'gate missing test/review')
 req(set(steps['quality-gate']['consumes'])=={'Spec','IntegrationBaseline','TestEvidence','ReviewEvidence'},'gate missing inputs')
 req('quality-gate' in steps['delivery']['dependsOn'],'delivery skip gate')
 return {'steps':len(steps),'sourceContractRows':len(packages),'uniqueArtifactKinds':len(outputs),'allInputsHaveAncestorOrExplicitExternal':True,'referenceOnlyNotInvokable':True,'explicitOnlyBindingsExplicit':True,'noWorkerSelfReview':True,'hostGateConsumesCurrentTestAndReview':True}

def main():
 c=Path(sys.argv[1]); i=Path(sys.argv[2]); out=Path(sys.argv[3]); x=json.loads(c.read_text()); inv=json.loads(i.read_text())
 result={'scope':'Static contract and synthetic mutations only; not runtime or production acceptance','base':validate(x,inv),'mutations':[]}
 cases=[
  ('reference-router-bound','ticket-worker',lambda s:s['support'].append('pstack:arena'),'executable reference-only'),
  ('implicit-explicit-only','spec',lambda s:s.update(invocation='implicit'),'implicit restricted Skill'),
  ('missing-user-plan-confirmation','ticket-worker',lambda s:s['consumes'].remove('ApprovedPlanReceipt'),'unapproved worker plan'),
  ('same-worker-review','ticket-worker',lambda s:s['support'].append('matt:code-review'),'worker self review'),
  ('review-stale-no-current-version-binding','quality-review',lambda s:s['produces']['ReviewEvidence'].remove('actualIntegrationCommit'),'review evidence insufficient'),
  ('test-self-report-no-host-receipt','verification',lambda s:s['produces']['TestEvidence'].remove('runnerReceipt'),'test evidence insufficient'),
  ('agent-sets-gate','quality-gate',lambda s:s.update(authority='explicit-profile-bound-role'),'Agent quality gate'),
  ('gate-without-independent-review','quality-gate',lambda s:s['consumes'].remove('ReviewEvidence'),'gate missing inputs'),
  ('delivery-skip-gate','delivery',lambda s:s.update(dependsOn=['integration']),'unbound input'),
  ('cycle','research',lambda s:s['dependsOn'].append('spec'),'cycle'),
  ('missing-required-upstream-artifact','quality-gate',lambda s:s['consumes'].append('Nonexistent'),'unbound input')
 ]
 for name,id,mutate,wanted in cases:
  y=copy.deepcopy(x);mutate(next(s for s in y['steps'] if s['id']==id))
  try:validate(y,inv)
  except ValueError as e:
   req(wanted in str(e),f'unexpected failure for {name}: {e}')
   result['mutations'].append({'case':name,'rejected':True,'actualError':str(e)})
  else:raise ValueError(f'mutation accepted: {name}')
 result['passCount']=1+len(cases)
 result['contractsSHA256']=hashlib.sha256(c.read_bytes()).hexdigest()
 result['inventorySHA256']=hashlib.sha256(i.read_bytes()).hexdigest()
 out.write_text(json.dumps(result,sort_keys=True,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
