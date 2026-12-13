from hashlib import sha256
import json
from pathlib import Path

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-role-focus-evidence.qpz66_w8')
repo = Path('/Users/hx/hx/hxWork/SmartDD')
baseline = Path('/private/tmp/willyou-two-engine-history.l149l72j/result.json')
digest = lambda f: sha256(f.read_bytes()).hexdigest()
assert digest(baseline) == '2a8bdd4b8a15a3ec72105587bb477361b5f7b01d04a9da1363f3dedc263137c2'
previous = json.loads(baseline.read_text())
groups = {
 'b011':'official-independent-member-operations.json', 'e148':'/ROLES/attempt-002/result.json',
 'a010Overlap':'old-closed-observer-check.json', 'ui147':'/DEFAULT/attempt-004/result.json',
}
inputs={}
for key, suffix in groups.items():
 candidates=[(repo/k,v) for k,v in previous['archivesHashed'].items() if k.endswith(suffix)]
 assert len(candidates)==1
 file, expected=candidates[0]
 assert digest(file)==expected
 inputs[key]={'path':str(file),'sha256':expected}
 result=json.loads(file.read_text())
 if key=='b011':
  assert result['sameDisplayNameAndConfigurationVerified']
  assert len(result['settled'])==2
  targets=[(e['actualModelSelection']['model'],e['actualModelSelection']['effort']) for e in result['settled']]
  assert targets==[('gpt-6.2-sol','high')]*2
 if key=='e148':
  operation=result['actualNativeAttempt']
  assert operation['driver']=='codex-app-server'
  assert (operation['modelQualification']['model'],operation['modelQualification']['effort'])==('gpt-6.2-sol','high')
 if key=='ui147':
  assert result['verifiedDeliveryCount']==1
 if key=='a010Overlap':
  assert result['observed']['closedIntervalIntersection']['durationMs']==38967
  assert set(result['observed']['drivers'].values())=={'claude-sdk'}
arch=Path(inputs['a010Overlap']['path'])
all_evidence=arch.parents[3]
ie120=next(all_evidence.glob('M17-IE120-*/WORK-OVERLAP/attempt-003/result.json'))
known_manifest=json.loads(ie120.with_name('manifest.json').read_text())
assert digest(ie120)==known_manifest['result.json']
role_sets=json.loads(ie120.read_text())['observations'][0]['data']['lanes']
assert all(m['revision']['config']['model']['model']=='claude-opus-5-5'
    and m['revision']['config']['model']['effort']=='high' for lane in role_sets.values() for m in lane['team']['members'])
inputs['a010Configurations']={'path':str(ie120),'sha256':digest(ie120)}
(root/'historical-inputs.json').write_text(json.dumps(inputs,ensure_ascii=False,indent=2)+'\n')
