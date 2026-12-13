from hashlib import sha256
from pathlib import Path
import json,subprocess

stage=Path('docs/里程碑/M17_多Agent编排/验收/证据/并行测试')
a=stage/'M17-IES23-20261209T180722Z-a070-dual-method/A070'
b=stage/'M17-UIE26-20261209T192045Z-method-binding/A073/真实会话'
older=Path('/private/tmp/willyou-a071-diagnostic.MFn52wP1/build-source')
newer=Path('/private/tmp/willyou-a027-git-source.7wgseCP4/source')
output=stage/'M17-UIES27-20261209T194516Z-method-projection/B060'
output.mkdir(parents=True,exist_ok=True)

def digest(b): return sha256(b).hexdigest()
def staged(p): return subprocess.check_output(['git','show',':'+str(p)])
inputs={}
def read(p):
    data=staged(p)
    assert data==p.read_bytes()
    inputs[str(p)]=digest(data)
    return json.loads(data)

work=read(a/'原生/正式业务/business.json')
ui=read(a/'原Work实包/evidence/actual-2/original-method-receipts-in-real-ui.json')
roles=read(a/'实包/evidence/audit-after-reopen.json')
current=read(b/'independent-live-methods.json')
closed=read(b/'closed-work-audit.json')
sourcePaths=['src/main/core/bots/official-methods.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/native-document-work.ts','src/main/core/bots/host-tools.ts','src/main/core/agent/managed-context.ts','resources/bot-methods/manifest.json','src/renderer/features/bots/work-group.tsx']
manifest=json.loads((newer/'resources/bot-methods/manifest.json').read_text())
method_names={'code-review','principle-prove-it-works','diagnosing-bugs'}
methods={m['key']:m for m in manifest['methods'] if m['key'] in method_names}
assert set(methods)==method_names
for method in methods.values():
    for name,expected in method['files'].items():
        rel='resources/bot-methods/'+method['key']+'/'+name
        assert digest((newer/rel).read_bytes())==expected
        sourcePaths.append(rel)
source={}
for rel in sourcePaths:
    raw=(newer/rel).read_bytes()
    assert raw==(older/rel).read_bytes()==staged(Path(rel)),rel
    source[rel]=digest(raw)
assert roles['realSelected']==['code-review','principle-prove-it-works']
assert roles['realUnselected']=='diagnosing-bugs'
assert roles['sameDBPhysicalIdentity'] and roles['stableBusinessRows']
assert bool(work['oneTaskForBothMethods']) and bool(work['sameAuthorNativeHostTurn'])
assert len(work['exactFourNativeHostReads'])==4
old={row['ref'] for row in ui['fourExposedAndOpened'] if row['fullRead']}
assert old==set(work['exactFourNativeHostReads'])==set(current['sameExactFourFiles'])
assert current['genuineDelivery']=='delivered' and closed['actualDelivered'] and closed['hostExit']==0
assert ui['unselectedOutsideOriginalEvaluator']==roles['realUnselected'] and not ui['unselectedMethodExistsInTaskPlanOrScopedReceipts']
for name in old:
    _,_,pkg,file=name.split(':')
    assert file in ('SKILL.md','CHECKS.md')
    found=[m for m in methods.values() if m['packageDigest']==pkg]
    assert len(found)==1 and found[0]['key'] in roles['realSelected']
    assert found[0]['files'][file]==current['sameExactFourFiles'][name]
assert current['original']['sessionId']==current['restored']['sessionId']
assert current['original']['projection']['binding_id']==current['restored']['projection']['binding_id']
assert current['original']['projection']['capability_session_id']!=current['restored']['projection']['capability_session_id']
assert current['observedCurrent']['oldReceiptRejected'] and current['observedCurrent']['visibleWithoutReadDenied']
assert current['original']['generation']<current['restored']['projection']['generation']
state={'case':'M18-B060','officialWholeCase':'partial','branch':'feature/0.1.8','authoritativeEvidence':inputs,
       'sourceMatchesOldFrozenNewFrozenAndStaged':source,'coveredOriginalSteps':{
         '1':'真实团队成员选择主辅两套包并同库冷开；已选包四份必要原件与当前冻结清单实物一致。第三包可在成员设定中选，未入该次实际票契约。',
         '2':'实际 Claude 同一评价任务完整读四份原件，真实界面可逐项查原内容回执。独立的当前正式 Work 确认同 nativeId 换代、新私有能力会话、旧回执拒绝，并在重新完整阅读后校验交付。',
         '3':'真实任务与界面仅展示已选两包，真实第三个可用方法在票级授权及读取收据均不存在。'},
       'notEstablished':['实际临时 Git worktree 的原 projectId 规则与方法清单','未获准脚本的实际执行拒绝','缺失新投影的真实供应商负例','其余合同所要求的实际执行器系统边界'],
       'actualCurrentAsar':'57e8f6fb734a4cd03e28fc6e477df6426600c99d833118d1d42e232ef0578ef1','independentCurrentMethods':current['sameExactFourFiles']}
(output/'既有证据复核.json').write_text(json.dumps(state,ensure_ascii=False,indent=2)+'\n')
print({'case':state['case'],'frozenFiles':len(source),'authoritativeArtifacts':len(inputs),'nativeAndUIReadRefs':len(old)})
