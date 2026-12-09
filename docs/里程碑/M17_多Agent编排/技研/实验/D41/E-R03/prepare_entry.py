"""Freeze ER0.3 manager intake, without any host call or production change."""
from pathlib import Path
from copy import deepcopy
import argparse,hashlib,json,re,shutil,sys
def H(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def J(p):return json.loads(Path(p).read_text())
def W(p,x):Path(p).write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def copy(src,dst):dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst);assert H(src)==H(dst)
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--project',required=True,type=Path);ap.add_argument('--run-root',required=True,type=Path);a=ap.parse_args()
    project=a.project.resolve();run=a.run_root.resolve();out=run/'E-R03/native'
    out.mkdir(exist_ok=False)
    docs=project/'docs/里程碑'
    role=docs/'M18_Bots数字员工/技研/D41-E_六岗配置候选'
    stage=Path(__file__).resolve().parent
    assert '# D41-E 六岗研发团队实验配置 R0.3'==(role/'README.md').read_text().splitlines()[0]
    old=run/'E-real';target_file=run/'E-R03/targets-r03.json';targets=J(target_file)['targets']
    byprofile={x['name']:x for x in targets}
    role_info={
      'manager':('研发经理','Codex·MH','gpt-6.1-sol','high',['read-input','submit','review','deliver','question'],'经理'),
      'product':('产品经理','Antigravity·MH','gemini-4-neon','medium',['read-input','submit','review','question'],'产品'),
      'primary-architect':('主架构师','Codex·MH','gpt-6.1-sol','high',['read-input','submit','write-own','test'],'主架构'),
      'independent-architect':('独立架构师','CC·MH','claude-opus-5-5','high',['read-input','submit','review'],'独立架构'),
      'developer':('研发工程师','Codex·MH','gpt-6.2-sol','high',['read-input','submit','write-own','test'],'研发'),
      'qa':('QA','Codex·MH','gpt-6.1-sol','high',['read-input','submit','write-own','test'],'QA')}
    section=(role/'README.md').read_text().split('### 3.1 六岗的方法组合与使用时机')[1].split('方法迁移重点：')[0]
    sw=out/'software/input';sw.mkdir(parents=True)
    copy(role/'common.md',sw/'common.md')
    methods_root=docs/'M17_多Agent编排/验收/证据/Bot-B0.9_D15_20261204/root/candidate-packages'
    methods={};members={}
    for name,(label,profile,model,effort,caps,row) in role_info.items():
        t=byprofile[profile];assert t['available'] and model in t['models']
        keys=re.findall(r'`([a-z0-9-]+)`',next(l for l in section.splitlines() if l.startswith('| '+row+' |')))
        assert keys and len(keys)==len(set(keys))
        for key in keys:
            if key in methods:continue
            source=methods_root/('d15-'+('technical-writing-candidate' if key=='product-requirements-writing' else key))
            assert (source/'SKILL.md').is_file() and (source/'CHECKS.md').is_file()
            dest=sw/'methods'/key;shutil.copytree(source,dest)
            methods[key]={'source':str(source.relative_to(project)),'files':{str(f.relative_to(dest)):H(f) for f in sorted(dest.rglob('*')) if f.is_file()}}
        for f in ('SOUL','Scope','SOP'):copy(role/'roles'/name/(f+'.md'),sw/'roles'/name/(f+'.md'))
        k='sw-'+name
        members[k]={'instanceId':k,'role':name,'label':label,'profileId':t['profileId'],'profileRevision':t['revision'],
          'targetModel':model,'profileName':profile,'configuredEffort':effort,'trustedReadReported':t['trustedRead'],
          'nativeSession':'research-logical-slot:ER03/'+k,'capabilities':caps,'methods':keys,'duty':name,
          'sop':'roles/'+name+'/SOP.md'}
    assert len(methods)==27
    W(sw/'method-manifest.json',{'methodCount':len(methods),'packages':methods,'layer':'frozen D15 research adapted methods, actual reading and applied method evidence only; not a production Skill registration'})
    team={'teamId':'D41-E-software-ER03','roleConfigRevision':'R0.3','owner':'sw-manager','askers':['sw-manager','sw-product'],
          'decisionAuthority':'user-approved-ordinary-synthetic-entry','members':members}
    W(sw/'team-config.json',team)
    sw_old=old/'software/input'; orig=sw_old/'scope.md'; content=orig.read_text().split('当前计划中的适用质量门：')[0].rstrip()
    assert 'todo / doing / done' in content
    (sw/'software-scope.md').write_text(content+'\n\n本 ER0.3 原业务范围不变；质量规则以工作合同和当前六岗配置为准。原 E 未执行九岗合同不再作为本轮工作单。\n')
    copy(sw_old/'acceptance-contract.json',sw/'software-acceptance.json')
    for f in ('architecture-scope.md','bug-scope.md','baseline.py'):copy(stage/'inputs'/f,sw/f)
    def gate(kind,role): return {'kind':kind,'eligible':['sw-'+role]}
    ftypes={'spec':'sw-product','test-plan':'sw-qa','code':'sw-developer'}
    fgate={'spec':{'scope-check':gate('review','manager')},
           'test-plan':{'coverage-check':gate('review','product')},
           'code':{'implementation-review':gate('review','independent-architect'),'acceptance-run':gate('test','qa')},
           'design':{'design-review':gate('review','independent-architect')}}
    pair={'triggerRole':'primary-architect','reviewerRole':'independent-architect','artifactType':'design',
          'gate':'design-review','consumerTypes':['code'],'consumerReviewGate':'implementation-review'}
    base_rules={'roleBindings':[pair],'dimensions':{'code':{'implementation-review':['engineering','business']}},
                'gateOrder':{'code':{'acceptance-run':['implementation-review']}},
                'ordinaryRepair':{'code':{'reviewGate':'implementation-review','testGate':'acceptance-run','mode':'DEFAULT_SKIP',
                                          'initialRepair':False,'factKeys':['reproduced','restores-confirmed-rule','bounded-change','author-selftest']}}}
    def work(wid,rev,scope,types,gates,rules,checks,order,extra_test=None):
        return {'workId':wid,'snapshotRevision':rev,'scopeRef':H(sw/scope),'scopeFile':scope,
            'expectedArtifacts':types,'qualityGates':gates,'workRules':rules,'acceptanceCases':checks,
            'requiredArtifactDeps':order,'testPreconditions':extra_test or {},
            'deliveryOwner':'sw-manager','planRevision':1,'allowedKinds':['produce','review','test','delivery']}
    swids=[x['id'] for x in J(sw/'software-acceptance.json')['criteria']]
    s=work('D41-E-SW-ER03',301,'software-scope.md',ftypes,fgate,base_rules,{'code':swids},
           {'test-plan':['spec'],'code':['spec']},{'code':['test-plan']})
    ar=work('D41-E-SUP-A',302,'architecture-scope.md',ftypes|{'design':'sw-primary-architect'},fgate,base_rules,
            {'code':[f'E-AR-0{k}' for k in range(1,6)]},
            {'design':['spec'],'test-plan':['spec'],'code':['spec','design']},{'code':['test-plan','design']})
    bg=work('D41-E-SUP-B',303,'bug-scope.md',{'reproduction':'sw-qa','repair-code':'sw-developer'},
            {'reproduction':{'coverage-check':gate('review','product')},'repair-code':{'acceptance-run':gate('test','qa')}},
            {'ordinaryRepair':{'repair-code':{'reviewGate':'implementation-review','testGate':'acceptance-run',
              'mode':'DEFAULT_SKIP','initialRepair':True,'factKeys':['reproduced','restores-confirmed-rule','bounded-change','author-selftest'],
              'baselineRef':{'defectId':'D41-E-BG-BASELINE','sha256':H(sw/'baseline.py')},'reproductionType':'reproduction','reproducerRole':'qa','sameReproducerTester':True}}},
            {'repair-code':[f'E-BG-0{k}' for k in range(1,6)]},{'repair-code':['reproduction']},{'repair-code':['reproduction']})
    W(sw/'work-contracts.json',{'configurationRevision':'R0.3','totalNativeLimit':20,'maxSimultaneousHostCalls':2,
             'roles':list(members),'works':[s,ar,bg],'notes':'Only actual role plan chooses node/ artifact IDs and scheduling; required outputs and gate relationships are fixed by approval.'})
    ci=out/'content/input';ci.mkdir(parents=True)
    ctold=old/'content/input'
    for f in ('common.md','content-manager.md','source-curator.md','content-author.md','fact-review.md','scope.md','F1.md','F2.md','F3.md','acceptance-contract.json'):
        copy(ctold/f,ci/f)
    ct=J(ctold/'team-config.json');ct['roleConfigRevision']='ER0.3-content-unchanged';ct['teamId']='D41-E-content-ER03';ct.pop('gates',None);ct.pop('gateBindings',None);ct.pop('revision',None)
    for m in ct['members'].values():
        t=byprofile[m['profileName']];assert t['available'] and t['revision']==m['profileRevision'] and m['targetModel'] in t['models']
    W(ci/'team-config.json',ct)
    w={'workId':'D41-E-CT-ER03','snapshotRevision':304,'scopeRef':H(ci/'scope.md'),'scopeFile':'scope.md',
       'expectedArtifacts':{'source-notes':'ct-curator','copy':'ct-author'},
       'qualityGates':{'source-notes':{},'copy':{'fact-check':{'kind':'review','eligible':['ct-fact-checker']}}},
       'workRules':{},'acceptanceCases':{},'requiredArtifactDeps':{'copy':['source-notes']},'testPreconditions':{},
       'deliveryOwner':'ct-lead','planRevision':1,'allowedKinds':['produce','review','test','delivery']}
    W(ci/'work-contracts.json',{'configurationRevision':'ER0.3-content-unchanged','totalNativeLimit':10,'roles':list(ct['members']),'works':[w]})
    for arm in ('software','content'):
        inp=out/arm/'input'
        freeze={'arm':arm,'sourceCandidateSha256':H(stage/'candidate.py'),
                'inputs':{str(f.relative_to(inp)):H(f) for f in sorted(inp.rglob('*')) if f.is_file()},
                'targetDirectorySha256':H(target_file),'layer':'prepared input only, not role execution'}
        W(out/arm/'material-freeze.json',freeze)
    print('frozen two managers and three authorized software Work contracts; no host call')
if __name__=='__main__':main()
