#!/usr/bin/env python3
"""Prepared E07 real-model candidate harness; DEFAULT is strictly offline fixture.
Real calls require explicit --live --authorization-id --max-user-turns (2 single,
4 multi, 6 both). No autonomous retry. Only isolated synthetic Git project.
Actual native Codex worker + Claude reviewer; this is not M17 product implementation.
"""
import argparse, ast, concurrent.futures, hashlib, importlib.util, json, os, shutil, sqlite3, subprocess, sys, tempfile, time
from pathlib import Path
sys.dont_write_bytecode=True
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def jsha(x):return hashlib.sha256(json.dumps(x,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
def loadmod(p):
    s=importlib.util.spec_from_file_location('m17_native_live',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
a=argparse.ArgumentParser();a.add_argument('--plan',choices=['single','multi','both','rework'],default='both')
a.add_argument('--live',action='store_true');a.add_argument('--authorization-id');a.add_argument('--max-user-turns',type=int,default=0)
for n in ('root','out','input','base-probe','node','codex','claude','helper'):a.add_argument('--'+n,type=Path,required=True)
a=a.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root
assert not out.exists(), 'fresh unique output scope required; never re-use an issued/unknown invocation'
for l in (a.input/'SHA256.txt').read_text().splitlines():h,n=l.split();assert sha(a.input/n)==h
plans=['single','multi'] if a.plan=='both' else [a.plan]
required=sum(2 if p=='single' else 3 if p=='rework' else 4 for p in plans)
if a.live:
    assert a.authorization_id and a.max_user_turns>=required and a.max_user_turns<=6, 'explicit current authorization and sufficient bounded turns required'
    assert os.environ.get('RJMODEL_API_KEY') and os.environ.get('DEEPSEEK_API_KEY'),'isolated configured test credentials required'
    # One authorization ID can claim one research invocation in this private root.
    claim=root/('authorization-'+hashlib.sha256(a.authorization_id.encode()).hexdigest()+'.claim')
    with claim.open('x') as f:
        json.dump(dict(output=str(out),plans=plans,maxUserTurns=a.max_user_turns),f);f.flush();os.fsync(f.fileno())
else:
    assert a.max_user_turns==0,'offline fixture does not consume model turns'
out.mkdir(parents=True,exist_ok=False)
mod=loadmod(a.base_probe.resolve());helper=a.helper.resolve();assert helper.is_relative_to(root)
rt=Path(tempfile.mkdtemp(prefix='m17-live-e07-',dir=root));hostenv=dict(PATH='/usr/bin:/bin:/usr/sbin:/sbin',HOME=str(rt/'home'),TMPDIR=str(rt/'tmp'),GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL='/dev/null',GIT_TERMINAL_PROMPT='0',GIT_AUTHOR_NAME='M17 fixture',GIT_AUTHOR_EMAIL='fixture@invalid',GIT_COMMITTER_NAME='M17 fixture',GIT_COMMITTER_EMAIL='fixture@invalid')
(rt/'home').mkdir();(rt/'tmp').mkdir()
modelops=out/'model-operations.sqlite'
with sqlite3.connect(modelops) as db:
    db.execute('create table operations (op_key text primary key, prompt_sha text not null, state text not null, issued_at real not null, receipt_json text)')
def reserve(key,prompt):
    # Durable one-time claim written before native user turn. A crash or unknown
    # result does not make the same user prompt eligible for resubmission.
    with sqlite3.connect(modelops,timeout=10,isolation_level=None) as db:
        db.execute('begin immediate')
        assert db.execute('select count(*) from operations').fetchone()[0]<a.max_user_turns,'bounded user-turn budget exhausted'
        assert not db.execute('select 1 from operations where op_key=?',(key,)).fetchone(),'operation already issued/unknown'
        db.execute("insert into operations values(?,?,'issued-unknown',?,null)",(key,hashlib.sha256(prompt.encode()).hexdigest(),time.time()));db.execute('commit')
def settle(key,receipt):
    receipt['settledAt']=time.time()
    with sqlite3.connect(modelops) as db:
        state='terminal-confirmed' if receipt.get('terminal') else 'issued-unknown'
        db.execute('update operations set state=?,receipt_json=? where op_key=?',(state,json.dumps(receipt,ensure_ascii=False),key))
def git(cwd,*args,check=True):
    r=subprocess.run(['git',*args],cwd=cwd,env=hostenv,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,timeout=20)
    if check and r.returncode:raise RuntimeError((args,r.returncode,r.stderr))
    return r
def gitout(cwd,*args):return git(cwd,*args).stdout.strip()
def put(p,text):p.write_text(text,encoding='utf8')
def snapshot(repo):
    return {'head':gitout(repo,'rev-parse','HEAD'),'status':gitout(repo,'status','--porcelain=v1','--untracked-files=all'),
            'dirty':sha(repo/'dirty.txt'),'untracked':sha(repo/'untracked.txt'),'index':sha(repo/'.git/index')}
def native_worker(label,wd,allowed,prompt):
    d=out/label;d.mkdir(); key=os.environ['RJMODEL_API_KEY'];h=rt/(label+'-state');env=mod.child_environment(h,a.node.resolve());env['OPENAI_API_KEY']=key
    provider='m17_research';model='gpt-6.1-sol'
    definition='{name="M17 research",base_url="https://rjmodel.rjupc.com/v1",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}'
    cmd=[str(a.codex.resolve()),'app-server','-c','model_provider="'+provider+'"','-c','model_providers.'+provider+'='+definition,'-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','model_reasoning_effort="low"']
    dump(d/'command.json',dict(argv=cmd,envNames=sorted(env),allowedFile=allowed,worktree=str(wd),model=model,providerEndpoint='configured test route',promptSHA=hashlib.sha256(prompt.encode()).hexdigest()))
    err=rt/(label+'.stderr.tmp');receipt=dict(terminal=False,model=model,operation=label,promptIssued=False)
    with err.open('wb') as f:
        proc=subprocess.Popen(cmd,cwd=wd,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=f,start_new_session=True)
        p=mod.ACP(proc,key,helper,err)
        try:
            i=p.call('initialize',dict(clientInfo=dict(name='m17-e07-research',version='1'),capabilities=dict(experimentalApi=True)))
            assert 'result' in i;p.send(dict(jsonrpc='2.0',method='initialized',params={}))
            t=p.call('thread/start',dict(cwd=str(wd),model=model,approvalPolicy='never',sandbox='workspace-write',approvalsReviewer='user'))
            tr=t.get('result',{});tid=tr.get('thread',{}).get('id')
            receipt['threadId']=tid;receipt['threadPolicy']=dict(sandbox=tr.get('sandbox'),approvalPolicy=tr.get('approvalPolicy'),model=tr.get('model'),modelProvider=tr.get('modelProvider'))
            assert tid and tr.get('model')==model and tr.get('modelProvider')==provider and tr.get('approvalPolicy')=='never' and tr.get('sandbox',{}).get('type')=='workspaceWrite'
            reserve(label,prompt);receipt['promptIssued']=True;receipt['issuedAt']=time.time()
            s=p.call('turn/start',dict(threadId=tid,cwd=str(wd),input=[dict(type='text',text=prompt,text_elements=[])],clientUserMessageId=label,
                approvalPolicy='never',approvalsReviewer='user',sandboxPolicy=dict(type='workspaceWrite',writableRoots=[str(wd)],networkAccess=False,excludeTmpdirEnvVar=True,excludeSlashTmp=True),model=model,effort='low'),timeout=25)
            turn=s.get('result',{}).get('turn',{}).get('id');receipt['turnId']=turn
            if turn:
                end=p.wait_for(lambda v:v.get('method')=='turn/completed' and v.get('params',{}).get('turn',{}).get('id')==turn,90)
                receipt['nativeEndAt']=time.time();receipt['status']=end.get('params',{}).get('turn',{}).get('status');receipt['terminal']=receipt['status'] in ('completed','failed','interrupted');receipt['error']=end.get('transportError') or end.get('params',{}).get('turn',{}).get('error')
            else:receipt['error']=s.get('error') or s.get('transportError')
            receipt['requestedEffort']='low';receipt['effectiveProviderEffort']='not-attested';receipt['usage']=[x['message']['params'] for x in p.rows if x['direction']=='in' and x['message'].get('method')=='thread/tokenUsage/updated']
        except Exception as e:receipt['error']=mod.clean_text(repr(e),key)
        finally:
            receipt['process']=p.close();dump(d/'rpc-redacted.json',p.rows)
    (d/'stderr.txt').write_text(mod.clean_text(err.read_text(errors='replace'),key))
    if receipt['promptIssued']:settle(label,receipt)
    dump(d/'receipt.json',receipt);return receipt
def worker(label,wd,allowed,prompt,offline_text):
    base=gitout(wd,'rev-parse','HEAD')
    if a.live:receipt=native_worker(label,wd,allowed,prompt)
    else:
        put(wd/allowed,offline_text);receipt=dict(terminal=True,status='completed',fixture=True,operation=label,promptIssued=False,model=None)
    diff=git(wd,'status','--porcelain=v1','-z','--untracked-files=all').stdout
    # Preserve two-column porcelain status (not strip()), require one unstaged modification only.
    rows=[x for x in diff.split('\0') if x]
    changed=[x[3:] for x in rows]
    ok=receipt.get('status')=='completed' and rows==[' M '+allowed] and gitout(wd,'rev-parse','HEAD')==base
    if not ok:return dict(ok=False,base=base,changed=changed,receipt=receipt)
    source=(wd/allowed).read_text()
    # Only the tiny intended pure computation fixture may be evaluated by the host.
    # Do not run arbitrary generated scripts/imports. The host tests are frozen.
    tree=ast.parse(source)
    allowed_nodes=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Return,ast.If,ast.IfExp,ast.Compare,ast.BinOp,ast.Name,ast.Load,ast.Store,ast.Constant,ast.Lt,ast.LtE,ast.Gt,ast.GtE,ast.Eq,ast.NotEq,ast.FloorDiv,ast.Div,ast.Mult,ast.Add,ast.Sub,ast.Mod,ast.UnaryOp,ast.USub,ast.JoinedStr,ast.FormattedValue,ast.Call,ast.ImportFrom,ast.alias,ast.Assign,ast.Expr)
    safe=all(isinstance(n,allowed_nodes) and (not isinstance(n,ast.Call) or (isinstance(n.func,ast.Name) and n.func.id in {"str","int","discount","label"})) and (not isinstance(n,ast.ImportFrom) or (n.level==0 and n.module in {"pricing","formatting"} and all(x.name in {"discount","label"} and x.asname is None for x in n.names))) and (not isinstance(n,ast.FunctionDef) or (not n.decorator_list and not n.args.defaults and not n.args.kw_defaults and n.name in {"discount","label","summary"})) for n in ast.walk(tree))
    d=out/label;d.mkdir(exist_ok=True);put(d/("candidate-"+allowed),source)
    dump(d/'source-scope.json',dict(astScopeSafe=safe,sourceSHA=sha(d/("candidate-"+allowed)),base=base))
    if not safe:return dict(ok=False,base=base,changed=changed,receipt=receipt,reason='candidate outside pure fixture AST scope; not executed')
    git(wd,'add','--',allowed);git(wd,'commit','-m','M17 fixture '+label)
    return dict(ok=True,base=base,commit=gitout(wd,'rev-parse','HEAD'),changed=changed,receipt=receipt)
def validate(repo,version,expected_cases):
    assert gitout(repo,'rev-parse','HEAD')==version
    test=repo/'test_feature.py';sourcefiles={p.name:sha(p) for p in repo.glob('*.py')}
    r=subprocess.run(['/usr/bin/python3','-B','-m','unittest','-v','test_feature.py'],cwd=repo,env={**hostenv,'PYTHONDONTWRITEBYTECODE':'1'},capture_output=True,text=True,timeout=12)
    log=r.stdout+r.stderr;cases=all(c in log for c in expected_cases)
    return dict(exit=r.returncode,allRequiredNamedCases=cases,rawOutput=log,outputSHA=hashlib.sha256(log.encode()).hexdigest(),commit=version,sourceHashes=sourcefiles,passed=r.returncode==0 and cases)
def review(label,repo,version,requirements,evidence,worker_receipts,expected='pass'):
    if expected=='pass' and not evidence['passed']:return dict(passed=False,reason='host actual tests not passed; reviewer not issued')
    src={p.name:p.read_text() for p in repo.glob('*.py')}
    prompt='Review only this synthetic frozen software requirement and code/test evidence. Do not use tools or modify anything. Commit '+version+'\nRequirements: '+requirements+'\nExact files: '+json.dumps(src,ensure_ascii=False)+'\nHost test output: '+evidence['rawOutput']+'\nReturn a JSON object with commit exact, verdict either pass or fail, reason short; no extra text.'
    if not a.live:return dict(passed=expected=='pass',matchedExpected=True,fixture=True,commit=version,verdict=dict(commit=version,verdict=expected),reason='deterministic fixture review (not real independent model)',promptSHA=hashlib.sha256(prompt.encode()).hexdigest())
    d=out/label;d.mkdir();key=os.environ['DEEPSEEK_API_KEY'];env=mod.child_environment(rt/(label+'-state'),a.node.resolve())
    env.update(ANTHROPIC_BASE_URL='https://api.deepseek.com/anthropic',ANTHROPIC_AUTH_TOKEN=key,ANTHROPIC_API_KEY='',ANTHROPIC_MODEL='deepseek-flash',ANTHROPIC_DEFAULT_HAIKU_MODEL='deepseek-flash',ANTHROPIC_DEFAULT_SONNET_MODEL='deepseek-flash',ANTHROPIC_DEFAULT_OPUS_MODEL='deepseek-flash')
    argv=[str(a.claude.resolve()),'--print','--output-format','stream-json','--verbose','--model','deepseek-flash','--restricted','--strict-mcp-config','--setting-sources','','--no-session-persistence','--tools','','--max-turns','1','--max-budget-usd','0.05','--',prompt]
    dump(d/'command.json',dict(argv=argv,envNames=sorted(env),commit=version,promptSHA=hashlib.sha256(prompt.encode()).hexdigest()))
    reserve(label,prompt);issued=time.time();r=subprocess.Popen(argv,cwd=repo,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True);birth=mod.identity(helper,[str(r.pid)])
    timeout=False
    try:o,e=r.communicate(timeout=90)
    except subprocess.TimeoutExpired:timeout=True;mod.stop(r);o,e=r.communicate(timeout=5)
    group=mod.drain_owned(r,birth,helper);raw=mod.clean_text(o.decode('utf8','replace'),key);(d/'stdout.jsonl.txt').write_text(raw);(d/'stderr.txt').write_text(mod.clean_text(e.decode('utf8','replace'),key))
    rows=[]
    for l in raw.splitlines():
        try:rows.append(json.loads(l))
        except ValueError:pass
    init=next((x for x in rows if x.get('type')=='system' and x.get('subtype')=='init'),{})
    fin=next((x for x in reversed(rows) if x.get('type')=='result'),{})
    text=fin.get('result','').strip() if isinstance(fin.get('result'),str) else ''
    if text.startswith('```json') and text.endswith('```'):text=text[7:-3].strip()
    try:verdict=json.loads(text)
    except Exception:verdict={}
    terminal=bool(fin) and not timeout;session=init.get('session_id')
    distinct=bool(session) and session==fin.get('session_id') and session not in [x['receipt'].get('threadId') for x in worker_receipts]
    independent=terminal and r.returncode==0 and distinct and init.get('tools')==[] and verdict.get('commit')==version
    receipt=dict(terminal=terminal,issuedAt=issued,nativeEndAt=time.time(),status=fin.get('subtype'),sessionId=session,model=init.get('model'),usage=fin.get('usage'),nativeEstimate=fin.get('total_cost_usd'),commit=version,verdict=verdict,
        passed=independent and verdict.get('verdict')=='pass' and evidence['passed'],matchedExpected=independent and verdict.get('verdict')==expected,expectedVerdict=expected,independentSessionReceipt=independent,
        process=dict(pid=r.pid,birth=birth,groupAfter=group,exit=r.returncode),actualPhysicalModelIdentity='not-attested')
    settle(label,receipt);dump(d/'receipt.json',receipt);return receipt
def setup(plan):
    p=rt/plan;p.mkdir();repo=p/'user';repo.mkdir();git(repo,'init','-b','main')
    put(repo/'dirty.txt','base\n')
    if plan in ('single','rework'):
        put(repo/'pricing.py','def discount(cents):\n    return 0 if cents <= 1000 else cents//10\n' if plan=='rework' else 'def discount(cents):\n    return 0\n')
        put(repo/'test_feature.py','import unittest\nfrom pricing import discount\nclass T(unittest.TestCase):\n def test_low(self): self.assertEqual(discount(999),0)\n def test_threshold(self): self.assertEqual(discount(1000),100)\n def test_floor(self): self.assertEqual(discount(1009),100)\n')
    else:
        put(repo/'pricing.py','def discount(cents):\n    return 0\n')
        put(repo/'formatting.py','def label(cents):\n    return "TODO"\n')
        put(repo/'summary.py','from pricing import discount\nfrom formatting import label\ndef summary(cents):\n    return "TODO"\n')
        put(repo/'test_feature.py','import unittest\nfrom pricing import discount\nfrom formatting import label\nfrom summary import summary\nclass T(unittest.TestCase):\n def test_low(self): self.assertEqual(discount(999),0)\n def test_threshold(self): self.assertEqual(discount(1000),100)\n def test_label(self): self.assertEqual(label(1234),"1234 cents")\n def test_summary(self): self.assertEqual(summary(1000),"900 cents")\n')
    git(repo,'add','--all');git(repo,'commit','-m','frozen fixture')
    base=gitout(repo,'rev-parse','HEAD');put(repo/'dirty.txt','staged edit\n');git(repo,'add','dirty.txt');put(repo/'dirty.txt','unstaged edit\n');put(repo/'untracked.txt','private fixture\n')
    user=snapshot(repo);integrate=p/'integrate';git(repo,'worktree','add','-b','m17-integration',str(integrate),base)
    return p,repo,base,user,integrate
def make_wt(repo,p,name,version):
    w=p/name;git(repo,'worktree','add','--detach',str(w),version);return w
def feature_rework():
    p,repo,base,user,integ=setup('rework')
    spec='Implement discount(cents): return 0 below 1000 cents, else integer floor cents // 10, including exactly 1000. Modify only pricing.py.'
    cases=['test_low','test_threshold','test_floor']
    before=validate(integ,base,cases)
    assert not before['passed'], 'initial intentional threshold defect must really fail'
    frozen=sha(integ/'test_feature.py')
    rejected=review('rework-old-review',integ,base,spec,before,[],expected='fail')
    if not rejected.get('matchedExpected'):
        return dict(plan='rework',base=base,initialTests=before,oldReview=rejected,researchGate=False,formalAcceptance=False,reason='actual reviewer did not produce bound independent negative verdict; no pretend approval')
    w=make_wt(repo,p,'repair',base)
    prompt='Repair a known synthetic fixture defect. Only pricing.py may change. Requirement: '+spec+' Host test evidence: '+before['rawOutput']+' Prior independent reviewer verdict: '+json.dumps(rejected.get('verdict'))+'. Do not modify tests, commit, push or use network. Host handles integration.'
    repaired=worker('rework-fix',w,'pricing.py',prompt,'def discount(cents):\n    return 0 if cents < 1000 else cents//10\n')
    if repaired['ok']:git(integ,'merge','--no-ff',repaired['commit'],'-m','integrate repaired version')
    final=gitout(integ,'rev-parse','HEAD');after=validate(integ,final,cases)
    protected=snapshot(repo)==user; unchanged=sha(integ/'test_feature.py')==frozen
    stale=bool(rejected.get('commit')==base and final!=base)
    hostok=repaired['ok'] and after['passed'] and protected and unchanged and stale
    finalreview=review('rework-new-review',integ,final,spec,after,[repaired]) if hostok else {'passed':False,'reason':'host candidate checks blocked new evaluation'}
    separate=bool(not a.live or finalreview.get('sessionId') and finalreview.get('sessionId')!=rejected.get('sessionId'))
    return dict(plan='rework',base=base,integration=final,initialTests=before,oldReview=rejected,workers=[repaired],hostEvidence=after,testsUnchanged=unchanged,originalUserTreeUnchanged=protected,oldEvidenceStale=stale,review=finalreview,independentNewReview=separate,researchGate=bool(hostok and finalreview.get('passed') and separate),strictPhysicalIdentityGate=False,formalAcceptance=False)
def feature(plan):
    if plan=='rework':return feature_rework()
    p,repo,base,user,integ=setup(plan)
    if plan=='single':
        spec='Implement discount(cents): return 0 below 1000 cents, else integer floor cents // 10. Modify pricing.py only.'
        jobs=[('A','pricing.py',spec,'def discount(cents):\n    return 0 if cents < 1000 else cents//10\n')]
        cases=['test_low','test_threshold','test_floor']
    else:
        spec='A: discount returns 0 below 1000 else cents // 10. B: label returns decimal integer plus " cents". C: summary uses A and B and returns label(cents-discount(cents)).'
        jobs=[('A','pricing.py','Implement discount below threshold 0, else floor cents // 10.','def discount(cents):\n    return 0 if cents < 1000 else cents//10\n'),
              ('B','formatting.py','Implement label(cents) as decimal integer plus " cents".','def label(cents):\n    return f"{cents} cents"\n')]
        cases=['test_low','test_threshold','test_label','test_summary']
    pre=validate(integ,base,cases)
    assert not pre['passed'],'initial fixture must have real failing tests'
    frozen_tests=sha(integ/'test_feature.py');results=[]
    def job(x,w):
        name,allowed,task,fixture=x
        prompt='In this isolated synthetic worktree, implement only this file: '+allowed+'. Requirement: '+task+'\nDo not edit tests, other files, Git metadata, or any outside path. Do not commit, push, or use network. Host handles verification and commits.'
        return worker(plan+'-'+name,w,allowed,prompt,fixture)
    work=[make_wt(repo,p,x[0],base) for x in jobs]
    with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
        results=list(pool.map(lambda z:job(*z),zip(jobs,work)))
    if all(x['ok'] for x in results):
        for x in results:git(integ,'merge','--no-ff',x['commit'],'-m','integrate '+plan)
        if plan=='multi':
            depende=gitout(integ,'rev-parse','HEAD');cw=make_wt(repo,p,'C',depende)
            c=('C','summary.py','Implement summary(cents) using the already-integrated pricing.discount and formatting.label for final cents.','from pricing import discount\nfrom formatting import label\ndef summary(cents):\n    return label(cents-discount(cents))\n')
            results.append(job(c,cw))
            if results[-1]['ok']:git(integ,'merge','--no-ff',results[-1]['commit'],'-m','integrate dependent C')
    final=gitout(integ,'rev-parse','HEAD');required_unchanged=sha(integ/'test_feature.py')==frozen_tests
    ev=validate(integ,final,cases);protected=snapshot(repo)==user
    host_ok=all(x['ok'] for x in results) and len(results)==(1 if plan=='single' else 3) and required_unchanged and ev['passed'] and protected
    rev=review(plan+'-review',integ,final,spec,ev,results) if host_ok else {'passed':False,'reason':'candidate host checks blocked review'}
    # Research-only: real independent session evidence is separate from formal strict identity.
    intervals=[dict(issued=x['receipt'].get('issuedAt'),ended=x['receipt'].get('nativeEndAt'),settled=x['receipt'].get('settledAt')) for x in results]
    independent_overlap=bool(plan=='multi' and len(intervals)>=2 and all(x.get('issued') is not None and x.get('ended') is not None for x in intervals[:2]) and max(x['issued'] for x in intervals[:2])<min(x['ended'] for x in intervals[:2]))
    dependency_ancestry=bool(plan=='multi' and len(results)==3 and all(x.get('commit') for x in results[:2]) and all(git(integ,'merge-base','--is-ancestor',x['commit'],results[2]['base'],check=False).returncode==0 for x in results[:2]))
    return dict(plan=plan,base=base,initialTests=pre,intervals=intervals,actualIndependentTurnOverlap=independent_overlap,dependentWorkerHasBothExactParentCommits=dependency_ancestry,workers=results,integration=final,hostEvidence=ev,originalUserTreeUnchanged=protected,testsUnchanged=required_unchanged,
        review=rev,researchGate=host_ok and rev.get('passed') is True,strictPhysicalIdentityGate=False,formalAcceptance=False)
results=[];err=None
try:
    for p in plans:results.append(feature(p))
except Exception as e:err=repr(e)
finally:
    with sqlite3.connect(modelops) as db:ops=[dict(zip(('key','promptSHA','state','issuedAt','receipt'),r)) for r in db.execute('select * from operations order by op_key')]
    dump(out/'model-operations.json',ops)
    if not a.live:modelops.unlink() # fixture-only empty bookkeeping. Live issued/unknown DB is retained.
    # All workers/reviewers closed by their own process handles; no directory reused.
    shutil.rmtree(rt)
    shutil.copyfile(Path(__file__),out/Path(__file__).name);shutil.copyfile(a.base_probe,out/'e05-live-skill-confirmation.py')
    dump(out/'result.json',dict(mode='actual native model candidate' if a.live else 'offline preparation fixture, NO model calls',plans=plans,requiredUserTurns=required,authorizedMaxUserTurns=a.max_user_turns,
        results=results,issuedOperations=len(ops),error=err,runtimeRemoved=not rt.exists(),formalAcceptancePassed=0,limits=['Not production WorkflowRun integration. Fixture mode is not model evidence. Real mode requires user-confirmed budget; strict physical model identity remains unproved. Unknown operation never automatically resubmitted.']))
    dump(out/'manifest.json',dict(files=[dict(path=str(x.relative_to(out)),bytes=x.stat().st_size,sha256=sha(x)) for x in sorted(out.rglob('*')) if x.is_file() and x.name!='manifest.json']))
raise SystemExit(0 if not err and len(results)==len(plans) and all(x['researchGate'] for x in results) else 1)
