#!/usr/bin/env python3
import argparse, pathlib, os, subprocess, json, time, hashlib, signal
p=argparse.ArgumentParser();p.add_argument('--group',choices=['A','B'],required=True);a=p.parse_args()
root=pathlib.Path(__file__).resolve().parent
source=root/'DEV08-repair-source';out=root/'DEV08-repair-results'/a.group
assert root.parent==pathlib.Path('/private/tmp') and root.name.startswith('willyou-bot-development.') and not out.exists() and (root/'DEV08-repair-source-manifest.json').exists()
out.mkdir();[(out/d).mkdir() for d in ('home','tmp','cache','data','config')]
env={'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(out/'home'),'TMPDIR':str(out/'tmp')+'/',
 'WILLYOU_TEST_CACHE_DIR':str(out/'cache'),'XDG_CONFIG_HOME':str(out/'config'),'XDG_DATA_HOME':str(out/'data'),'XDG_CACHE_HOME':str(out/'cache'),
 'LANG':'en_US.UTF-8','CI':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1',
 'NO_PROXY':'localhost,127.0.0.1','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null'}
A=['src/main/core/bots/draft-service.test.ts','src/main/core/bots/official-methods.test.ts','src/renderer/features/bots/bots-workspace.test.tsx','src/renderer/lib/layout/sidebar-projects.test.tsx','src/renderer/features/agent-tasks/workspace-panels.test.tsx','src/renderer/features/agent-tasks/agent-task-view.test.tsx','src/main/core/bots/memory-service.test.ts','src/main/core/bots/team-service.test.ts','src/main/core/bots/configuration-service.test.ts','src/main/core/bots/work-launch.test.ts','src/main/core/bots/plan-service.test.ts','src/main/core/agent/agent-task-service.test.ts','src/main/core/agent/project-resources.test.ts','src/renderer/core/agent-tasks-store.test.ts']
B=['src/main/core/agent/agent-run-service.test.ts','src/main/core/agent/capabilities-permissions.test.ts','src/main/core/agent/delegation-service.test.ts','src/main/core/agent/timeline.test.ts','src/main/core/agent/drivers/antigravity-acp.test.ts','src/main/core/agent/drivers/claude-sdk.test.ts','src/main/core/agent/drivers/codex-app-server.test.ts','src/main/core/capabilities/capability-registry.test.ts','src/main/core/capabilities/skill-projection.test.ts','src/renderer/features/skills/workspace.test.tsx','src/main/db/migrations.test.ts','src/main/db/agent-workspace-migration.test.ts','src/main/db/mail-sender-identity-migration.test.ts','src/main/db/registered-host-migration.test.ts','src/main/db/managed-client.test.ts','src/main/core/schedules/workbench-store.test.ts','src/main/core/projects/project-service.test.ts','src/main/core/applications/__tests__/tool-service.test.ts','src/main/core/applications/__tests__/agent-business-tools.test.ts','src/main/core/agent/managed-context.test.ts','src/main/core/applications/__tests__/mail-send-data.test.ts','src/main/core/agent/wiring.test.ts']
files=A if a.group=='A' else B
assert all((source/f).is_file() for f in files)
cmd=['node','scripts/run-tests.mjs',*files,'--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile.json='+str(out/'vitest.json')]
(out/'command.json').write_text(json.dumps({'group':a.group,'cwd':str(source),'argv':cmd,'env':env,'scope':'isolated synthetic tests; no external network; dedicated HOME/cache/tmp'},indent=2)+'\n')
start=time.monotonic();timeout=False
with (out/'output.txt').open('wb') as log:
 proc=subprocess.Popen(cmd,cwd=source,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
 try:proc.wait(timeout=600)
 except subprocess.TimeoutExpired:
  timeout=True;os.killpg(proc.pid,signal.SIGTERM)
  try:proc.wait(timeout=5)
  except subprocess.TimeoutExpired:os.killpg(proc.pid,signal.SIGKILL);proc.wait()
result={'group':a.group,'exit':proc.returncode,'waited':True,'timeout':timeout,'elapsedSeconds':round(time.monotonic()-start,2),'stdoutSha256':hashlib.sha256((out/'output.txt').read_bytes()).hexdigest()}
if(out/'vitest.json').exists():
 v=json.loads((out/'vitest.json').read_text());result['testFiles']=len(v.get('testResults',[]));result['counts']={k:v.get(k) for k in ('numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')};result['failures']=[{'title':x.get('fullName'),'messages':x.get('failureMessages')} for s in v.get('testResults',[]) for x in s.get('assertionResults',[]) if x.get('status')=='failed']
(out/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(json.dumps(result,ensure_ascii=False,indent=2))
raise SystemExit(0 if proc.returncode==0 and not timeout else 1)
