# Additional fixed admission checks. This is just fixture data.
from copy import deepcopy
from candidate import digest,ContractError
from E.test_two_configs import make
from E.scope_binding import bind_plan
teams,scopes=make(); c,_,p=teams['lab']; f=scopes['lab']
def denied(code,call):
    try:call()
    except ContractError as e:return str(e)==code
    return False
bad=deepcopy(c);bad['members']['D19']['targetModel']='changed-fixture-model'
badp=deepcopy(p);badp['items'][0]['contract']['sourceRef']='unrelated-fixture-source'
observed={
  'rejectConfigDrift':denied('FROZEN_CONFIG_MISMATCH',lambda:bind_plan(bad,p,f)),
  'rejectContractSourceDrift':denied('FROZEN_TASK_SOURCE_MISMATCH',lambda:bind_plan(c,badp,f))
}
import json
print(json.dumps(observed))
if not all(observed.values()):raise SystemExit(1)
