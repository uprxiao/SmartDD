#!/usr/bin/env python3
"""Offline re-evaluation of preserved actual D15 model receipts and private store.
No model reissue. Raw artifacts unchanged. Does not read daily data.
"""
import sys,json,sqlite3,hashlib,shutil,os,re,statistics
from pathlib import Path
sys.dont_write_bytecode=True
import memory_store as M
B=Path('/tmp/d15-memory').resolve();E=B/'evidence';S=B/'runtime'/'store';assert S.is_dir() and str(S).startswith('/private/tmp/d15-memory/runtime/')
read=lambda p:json.loads(p.read_text()); write=M.jdump
checks=[]
def check(id,ok,detail=None):checks.append({'id':id,'passed':bool(ok),'detail':detail});assert bool(ok),id
main=read(E/'summary.json');pro=read(E/'supplement-pro'/'summary.json');dist=read(E/'experience'/'summary.json');cases=[]
byid={}
for a,d in [(main,E),(pro,E/'supplement-pro'),(dist,E/'experience')]:
    for r in a['cases']:
        label=r['id'];src=d/label; actual=read(src/'result.json'); trace=read(src/'native-receipts.json'); p=(src/'prompt.txt').read_text(); p=p[:-1] if d.name!='experience' and p.endswith('\n') else p
        init=[z for z in trace if z.get('type')=='system' and z.get('subtype')=='init']; terms=[z for z in trace if z.get('type')=='result']; calls={};returns={};modelReceipts=[]
        for z in trace:
            m=z.get('message',{}); m=m if isinstance(m,dict) else {}
            if z.get('type')=='assistant' and m.get('model'):modelReceipts.append(m['model'])
            for c in m.get('content',[]) if isinstance(m.get('content'),list) else []:
                if c.get('type')=='tool_use':calls[c.get('id')]=c
                elif c.get('type')=='tool_result':returns[c.get('tool_use_id')]=c
        assert len(init)==len(terms)==len(calls)==len(returns)==1,(label,len(init),len(terms),len(calls),len(returns))
        sid=init[0].get('session_id'); term=terms[0]; assert sid==term.get('session_id')==r['nativeSessionId'] and term.get('subtype')=='success' and not term.get('is_error')
        model=r.get('requestedModel','deepseek-flash'); assert init[0].get('model')==model and modelReceipts and all(x==model for x in modelReceipts)
        i,c=next(iter(calls.items())); assert i in returns and c.get('name')=='Skill' and not returns[i].get('is_error'); fullname=c.get('input',{}).get('skill'); assert fullname and fullname in init[0].get('skills',[])
        skillPath=d/'frozen-method-SKILL.md' if d.name!='experience' else src/'skill.md'; skill=skillPath.read_bytes(); marker=re.search(rb'D13-[a-f0-9]+',skill).group().decode(); assert marker not in p and M.H(p.encode())==r.get('promptSHA256',r.get('promptSha'))
        j=(term.get('result') or '').strip(); j=re.sub(r'^```(?:json)?\s*','',j)[:-3].strip() if j.startswith('```') and j.endswith('```') else j; o=json.loads(j); assert o.get('skill_markers')==[marker]
        if d.name!='experience':
            ex=read(src/'expected.json'); assert set(o)==set(ex) and all(o[x]==ex[x] for x in ('teamRule','heading','eligibleIds','skill_markers')) and sorted(o['usedRefs'])==sorted(ex['usedRefs']) and len(o['usedRefs'])==len(ex['usedRefs']); ctx=read(src/'context.json'); assert ctx['payloadBytes']==len(M.canon(ctx['included'])) and ctx['payloadBytes']<=ctx['bytesBudget']; group=r['process']['groupAfter']; u=r['usage']; assert r['strictNativePass'] and r['exactSkillSHA256']==M.H(skill)
        else:
            assert r['strictPass'] and r['method']['adapterSHA256']==M.H(skill);group=r['processGroupAfter'];u=r['usage']; fx=read(d/'fixture.json');
            if label=='01-distill-history':
                norm=lambda x:sorted([(v['memoryKey'],v['body'],sorted(v['sourceRefs'])) for v in x],key=lambda a:a[0]); assert norm(o['candidates'])==norm(fx['expectedCandidates']) and sorted(o['discardedRefs'])==sorted(fx['expectedDiscardedRefs']);
            elif label=='02-new-member-no-memory':assert o['fieldOrder'] is None and o['missingEvidenceLabel'] is None and o['dateFormat'] is None and o['usedRefs']==[]
            else:assert o['fieldOrder']==['source-revision','decision','evidence'] and o['missingEvidenceLabel']=='待查证' and o['dateFormat']=='YYYY-MM-DD' and len(o['usedRefs'])==3 and sorted(o['usedRefs'])==sorted(x['ref'] for x in read(d/'selected-context.json')['included'])
        assert group.get('state')=='stopped' and r['attempts']==1
        case={'group':d.name,'id':label,'nativeSessionId':sid,'model':model,'exactNativeSkill':fullname,'strictRecomputed':True,'processGroup':'stopped','inputUncachedReported':u.get('input_tokens'),'inputCacheReadReported':u.get('cache_read_input_tokens'),'inputCacheCreateReported':u.get('cache_creation_input_tokens'),'inputPlusCacheReported':sum(v for k in ('input_tokens','cache_read_input_tokens','cache_creation_input_tokens') if isinstance(v:=u.get(k),int)),'outputReported':u.get('output_tokens'),'nativeCostEstimateUSD':r.get('nativeCostEstimateUSD'),'elapsedSec':r['elapsedSec']};cases.append(case);byid[label]=r
check('all-fourteen-independent-model-cases-recomputed',len(cases)==14 and len({x['nativeSessionId'] for x in cases})==14)
# Explicit no-memory comparison and no hidden context leak from archived prompts.
a=byid['02-no-memory-control'];b=byid['03-current-own-and-team-memory']; x=(E/'02-no-memory-control'/'prompt.txt').read_text(); assert not any(v in x for v in ['QUILL-29-Z','雾岸交接·冷杉-43','AZURITE-84-Y','PLUM-73-V']);check('same-task-control-no-hidden-memory-fields',a['querySHA256']==b['querySHA256'] and a['actualResult']['teamRule'] is None and b['actualResult']['eligibleIds']==['D3','D1'] and a['memoryCount']==0 and b['memoryCount']==2)
# Long-memory snapshot was saved before retirement, so examine frozen audited receipts.
a=byid['09-long-bounded-current'];b=byid['10-long-full-authorized-control'];ctx0=read(E/'09-long-bounded-current'/'context.json');ctx1=read(E/'10-long-full-authorized-control'/'context.json'); sameAnswer=a['actualResult']==b['actualResult'];check('same-model-same-query-different-context-length',sameAnswer and a['querySHA256']==b['querySHA256'] and a['requestedModel']==b['requestedModel'] and a['memoryCount']==2 and b['memoryCount']==70 and ctx0['excluded']['topic']==72 and ctx1['excluded']['dedup']==4)
long={'qualityIdentical':sameAnswer,'memoryRecords':[b['memoryCount'],a['memoryCount']],'memoryEncodedUtf8Bytes':[b['memoryPayloadBytes'],a['memoryPayloadBytes']],'reportedUncachedInputTokens':[b['inputTokensReported'],a['inputTokensReported']],'reportedInputPlusCacheTokens':[b['inputPlusCacheTokensReported'],a['inputPlusCacheTokensReported']],'reportedInputPlusCacheReductionPct':round((1-a['inputPlusCacheTokensReported']/b['inputPlusCacheTokensReported'])*100,2),'outputReported':[b['outputTokensReported'],a['outputTokensReported']],'elapsedSec':[b['elapsedSec'],a['elapsedSec']],'nativeCostEstimateUSD':[b['nativeCostEstimateUSD'],a['nativeCostEstimateUSD']]}
# Real private store inspection, content hash verification for every committed version, not product DB.
c=M.db(S); versions=[dict(r) for r in c.execute('SELECT * FROM version ORDER BY scope,owner,mkey,rev')]; proposals=[dict(r) for r in c.execute('SELECT * FROM proposal ORDER BY id')]; integrity=c.execute('PRAGMA integrity_check').fetchone()[0]; fk=[tuple(x) for x in c.execute('PRAGMA foreign_key_check')]; c.close()
objects={x.name:M.H(x.read_bytes()) for x in (S/'objects').iterdir() if x.is_file() and not x.is_symlink()};bad=[v for v in versions if objects.get(v['digest'])!=v['digest']];check('all-version-object-digests-and-db-integrity',len(versions)==80 and not bad and integrity=='ok' and not fk,{'versionCount':len(versions),'uniqueObjectCount':len(objects),'foreignKeyCheck':fk,'integrity':integrity})
origStage=[{'id':f.name,'digest':M.H(f.read_bytes()),'bytes':f.stat().st_size,'proposalState':next(q['state'] for q in proposals if q['id']==f.name)} for f in (S/'stage').iterdir() if f.is_file() and not f.is_symlink()]
# Candidate maintenance gap found: same-content commits reused object but kept stage bytes.
# Demonstrate tightly scoped safe cleanup only on a copy (preserve original evidence).
MC=B/'runtime'/'maintenance-copy';assert not MC.exists();shutil.copytree(S,MC);deleted=[];preserved=[]
for x in sorted(origStage,key=lambda y:y['id']):
    q=next(v for v in proposals if v['id']==x['id']); fp=MC/'stage'/x['id']; obj=MC/'objects'/q['digest'];
    if q['state']=='committed' and q['approved']==1 and fp.is_file() and not fp.is_symlink() and obj.is_file() and not obj.is_symlink() and M.H(fp.read_bytes())==M.H(obj.read_bytes())==q['digest'] and any(v['proposal']==q['id'] and v['digest']==q['digest'] for v in versions):
        fp.unlink();deleted.append(x['id'])
    else:preserved.append(x['id'])
check('committed-dedup-stage-cleanup-copy-only-retains-pending',set(deleted)=={f'noise-prop-{i:02d}' for i in range(68,72)} and preserved==['not-approved-note'] and (S/'stage'/'noise-prop-68').exists() and (MC/'stage'/'not-approved-note').exists() and M.snapshot(MC)['integrity']=='ok' and M.snapshot(MC)['versionCount']==80,{'duplicateStageResidues':deleted,'protectedPending':preserved,'originalEvidencePreserved':True})
write(E/'store-audit.json',{'scope':'synthetic private host store only; not production data','versionRecords':versions,'proposalRecords':proposals,'uniqueObjects':sorted(objects.items()),'stageResiduesBefore':origStage,'candidateMaintenanceCopyOnly':{'deletedCommittedStageFiles':deleted,'preservedPending':preserved,'productionChange':False},'integrity':integrity,'fkCheck':fk})
# Count genuine assertions from runs; the primary harness has one non-evaluated expression explicitly removed.
validHost=[x for x in main['hostChecks'] if x['id']!='bounded-priority-and-byte-budget']; assert len(validHost)==22 and all(x['passed'] for x in validHost); assert all(x['passed'] for x in pro['hostChecks']) and len(pro['hostChecks'])==6; assert all(x['passed'] for x in dist['checks']) and len(dist['checks'])==3
roll={'scope':'Offline independent result verification; not new model calls or formal I/E/S','caseCount':len(cases),'allStrict':all(x['strictRecomputed'] for x in cases),'allDistinct':len({x['nativeSessionId'] for x in cases})==len(cases),'allOwnedProcessGroupsStopped':all(x['processGroup']=='stopped' for x in cases),'models':{m:sum(x['model']==m for x in cases) for m in {x['model'] for x in cases}},'sumUsageReported':{'inputUncached':sum(x['inputUncachedReported'] for x in cases if isinstance(x['inputUncachedReported'],int)),'inputPlusCache':sum(x['inputPlusCacheReported'] for x in cases),'output':sum(x['outputReported'] for x in cases if isinstance(x['outputReported'],int)),'nativeTotalCostEstimateUSD':round(sum(x['nativeCostEstimateUSD'] for x in cases if isinstance(x['nativeCostEstimateUSD'],(float,int))),6),'nativeElapsedSecSum':round(sum(x['elapsedSec'] for x in cases),3)},'longMemory':long,'primaryValidCandidateChecks':len(validHost),'proChecks':len(pro['hostChecks']),'distillationChecks':len(dist['checks']),'duplicateOrOverlappingOfflineChecksNotAddedToUniqueTotals':True,'primaryRawCoverageCorrection':'raw summary 23; bounded-priority-and-byte-budget contains redundant tautological branch, excluded. long-memory-exact-selection real; supplementary and offline check re-evaluated exact digest/bytes/refs. Raw receipts unchanged.','distillation':dist['effect'],'auditChecks':checks,'cases':cases,'formalProductPassed':0};write(E/'verified-aggregate.json',roll);print(json.dumps({k:roll[k] for k in ('caseCount','allStrict','models','sumUsageReported','longMemory','primaryValidCandidateChecks','distillationChecks')},ensure_ascii=False,indent=2))
