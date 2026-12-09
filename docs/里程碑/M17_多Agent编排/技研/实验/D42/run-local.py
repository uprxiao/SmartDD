#!/usr/bin/env python3
"""D42 focused local verification, no production workspace/credentials or external model.
Use a code-only verified archive under /private/tmp/willyou-d42.*,
prepared with scripts/prepare-test-resources.mjs. Each invocation owns its evidence.
"""
from pathlib import Path
import argparse
import datetime
import hashlib
import json
import os
import platform
import signal
import subprocess
import time

AGENT = 'src/main/core/agent/'
CAP = 'src/main/core/capabilities/'
PROBE = 'docs/里程碑/M17_多Agent编排/技研/实验/'
A2_FILTER = '发送前协议拒绝|上一实例的运行收口|known unsent input|legacy notifications|A34 an already accepted|keeps a stopped task|updates the chosen goal model|does not resume an old goal|updates subsequent turns of an active goal|applies a persisted pre-fix|D41: real history|portable context recovery'
def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()
def dump(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def options(out, arg):
    report = out/'vitest.json'
    return ['scripts/run-tests.mjs', *arg, '--maxWorkers=1',
            '--reporter=verbose', '--reporter=json', '--outputFile.json='+str(report)]

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',required=True,type=Path)
    parser.add_argument('--out',required=True,type=Path)
    parser.add_argument('--group',required=True,choices=['preflight','A1','A2','A3','B1','B2','C1','C1D','C1R','C2','C3','C4','C0','C5','C5D','C5R'])
    parser.add_argument('--node',required=True,type=Path)
    parser.add_argument('--python',required=True,type=Path)
    parser.add_argument('--codex',required=True,type=Path)
    parser.add_argument('--claude',required=True,type=Path)
    parser.add_argument('--agy',required=True,type=Path)
    args=parser.parse_args()
    source=args.source.resolve(strict=True)
    root=source.parent
    out=args.out.resolve()
    if (source.name!='source' or root.parent != Path('/private/tmp') or
            not root.name.startswith('willyou-d42.') or not out.is_relative_to(root) or
            out==root or out.is_relative_to(source) or out.exists() or (source/'.git').exists()):
        raise ValueError('expected a fresh private D42 output outside the archived source')
    if not (root/'coordinator'/'baseline.json').is_file():
        raise ValueError('missing verified archive identity')
    out.mkdir(parents=True)
    for d in ('home','tmp','cache','config','data','runtime'):
        (out/d).mkdir()
    bins = [args.node, args.python, args.codex, args.claude, args.agy]
    if any(not x.is_absolute() or not x.is_file() for x in bins):
        raise ValueError('explicit local CLI paths required')
    path = ':'.join(dict.fromkeys([str(x.parent) for x in bins]+['/usr/bin','/bin','/usr/sbin','/sbin']))
    proxy='http://127.0.0.1:1'
    env={'PATH':path,'HOME':str(out/'home'),'TMPDIR':str(out/'tmp')+'/',
         'XDG_CONFIG_HOME':str(out/'config'),'XDG_CACHE_HOME':str(out/'cache'),
         'XDG_DATA_HOME':str(out/'data'),'WILLYOU_TEST_CACHE_DIR':str(out/'cache'),
         'LANG':'en_US.UTF-8','CI':'1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null',
         'HTTP_PROXY':proxy,'HTTPS_PROXY':proxy,'ALL_PROXY':proxy,'NO_PROXY':'127.0.0.1,localhost',
         'http_proxy':proxy,'https_proxy':proxy,'all_proxy':proxy,'no_proxy':'127.0.0.1,localhost',
         'DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1'}
    group=args.group
    node=str(args.node)
    if group=='preflight':
        cmd=[node,*options(out,[AGENT+'directory-queue.test.ts','-t','physical aliases/overlap'])]; limit=60
    elif group=='A1':
        env.update(M14_REVIEW_WALL_CLOCK='1', M14_REVIEW_WALL_CLOCK_RESULT=str(out/'fifo-observations.json'))
        cmd=[node,*options(out,[AGENT+x for x in ('delegation-service.test.ts','directory-queue.test.ts','git-workspaces.test.ts')])]; limit=360
    elif group=='A2':
        cmd=[node,*options(out,[AGENT+'agent-task-service.test.ts',AGENT+'agent-run-service.test.ts','-t',A2_FILTER])]; limit=150
    elif group=='A3':
        cmd=[node,*options(out,['src/renderer/features/agent-tasks/agent-timeline.test.ts'])]; limit=90
    elif group=='B1':
        cmd=[node,*options(out,[AGENT+x for x in ('drivers/codex-app-server.test.ts','switching.test.ts','capabilities-permissions.test.ts')]+[CAP+x for x in ('capability-registry.test.ts','skill-projection.test.ts')])]; limit=180
    elif group=='B2':
        env['M17_PROBE_PRIVATE_ROOT']=str(out)
        cmd=[node,*options(out,['--config',PROBE+'vitest.probes.config.mjs',PROBE+'e05-skill-scope.probe.test.ts'])]; limit=100
    elif group=='C1':
        env['SMARTDD_F35_AGY_BIN']=str(args.agy)
        cmd=[node,*options(out,[AGENT+'drivers/antigravity-acp.test.ts','-t','real Agy reads a projected Skill|real agy negotiates ACP'])]; limit=150
    elif group in ('C1D','C1R'):
        env['SMARTDD_F35_AGY_BIN']=str(args.agy)
        name='antigravity-acp-d42-observe.test.ts' if group=='C1D' else 'antigravity-acp.test.ts'
        cmd=[node,*options(out,[AGENT+'drivers/'+name,'-t','real agy negotiates ACP'])]; limit=150
    elif group=='C5':
        env['SMARTDD_F35_AGY_BIN']=str(args.agy)
        cmd=[node,*options(out,[AGENT+'drivers/antigravity-acp-d42-reproject.test.ts','-t','D42 real Agy restores frozen Skill'])]; limit=100
    elif group=='C5D':
        env['SMARTDD_F35_AGY_BIN']=str(args.agy)
        cmd=[node,*options(out,[AGENT+'drivers/antigravity-acp-d42-reproject-observe.test.ts','-t','D42 C5 diagnostic'])]; limit=100
    elif group=='C5R':
        env['SMARTDD_F35_AGY_BIN']=str(args.agy)
        cmd=[node,*options(out,[AGENT+'drivers/antigravity-acp-d42-reproject-fixed-fixture.test.ts','-t','D42 C5R same native session'])]; limit=100
    elif group=='C2':
        env.update(WY_MODEL_HUB_EFFORT_LOOPBACK='1', WY_MODEL_HUB_EFFORT_OUT=str(out/'claude-effort-observations.json'))
        cmd=[node,*options(out,[AGENT+'model-hub-claude-effort.integration.test.ts'])]; limit=300
    elif group=='C3':
        cmd=[str(args.python),PROBE+'e05-native-catalog.py','--codex',str(args.codex),'--private-root',str(out/'runtime'),'--result',str(out/'catalog-observations.json')]; limit=100
    elif group=='C4':
        cmd=[str(args.python),PROBE+'e05-codex-native-readonly.py','--root',str(out/'runtime'),'--out',str(out/'runtime'/'evidence'),'--codex',str(args.codex),'--node',node]; limit=55
    else:
        cmd=[str(args.python),str(Path(__file__).with_name('probe-agy-initialize.py')),'--agy',str(args.agy),'--root',str(out/'runtime'),'--result',str(out/'initialize-observations.json')]; limit=60
    for part in cmd:
        if part.startswith(('src/','scripts/',PROBE)) and not (source/part).is_file():
            raise ValueError('missing archived input: '+part)
    start=now()
    command={'group':group,'source':str(source),'archiveBaseline':json.loads((root/'coordinator'/'baseline.json').read_text()),
             'command':cmd,'env':env,'started':start,'timeoutSeconds':limit,'platform':platform.platform(),
             'boundary':'no daily data or credentials; synthetic localhost only for C1/C2/C5 and their diagnostic/retry groups; no generation for C0/C3/C4'}
    dump(out/'command.json',command)
    t=time.monotonic()
    timeout=False
    with (out/'output.txt').open('wb') as log:
        proc=subprocess.Popen(cmd,cwd=source,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
        try:
            proc.wait(timeout=limit)
        except subprocess.TimeoutExpired:
            timeout=True
            os.killpg(proc.pid,signal.SIGTERM)
            try: proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid,signal.SIGKILL);proc.wait()
    result={'group':group,'exit':proc.returncode,'timeout':timeout,'elapsedSeconds':round(time.monotonic()-t,2),'ended':now(),
            'runnerPid':proc.pid,'runnerWaited':proc.poll() is not None,'stdoutSha256':sha(out/'output.txt')}
    report=out/'vitest.json'
    if report.is_file():
        v=json.loads(report.read_text())
        result['vitest']={key:v.get(key) for key in ('success','numTotalTestSuites','numPassedTestSuites','numFailedTestSuites','numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')}
        result['failures']=[{'title':t.get('fullName',''),'message':t.get('failureMessages',[])} for s in v.get('testResults',[]) for t in s.get('assertionResults',[]) if t.get('status')=='failed']
    dump(out/'result.json',result)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    return 0 if proc.returncode==0 and not timeout else 1
if __name__=='__main__':
    raise SystemExit(main())
