from pathlib import Path
import json,subprocess,hashlib,os,sys,shutil,tempfile
D=Path(__file__).resolve().parent;S=D/'source';node=shutil.which('node');assert node
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();results=[]
cases=[
('quit-exact',['src/main/quit-flow.test.ts']),
('builtin-exact',['src/main/core/applications/__tests__/builtin-packages.test.ts','-t','retains verified package files but defers the fresh default set until the damaged package is repaired']),
('extension-exact',['src/main/core/applications/__tests__/registered-extension-call.test.ts','-t','keeps extalpha business-object ownership inside the host-issued real project scope']),
('M9-representatives',['src/main/core/files/office/cell-edit.test.ts','src/main/core/files/office/pptx-appearance.test.ts']),
('quit-fixture-corrected',['src/main/quit-flow.test.ts'])]
for n,tests in cases:
 q=D/n;q.mkdir()
 for name in ['home','cache','config','data','cli-home']: (q/name).mkdir()
 tmp=Path(tempfile.mkdtemp(prefix='wybr-a-',dir='/private/tmp'))
 if n=='quit-fixture-corrected':
  p=S/'src/main/quit-flow.test.ts';original=p.read_bytes();(D/'evidence/original-quit-flow.test.ts').write_bytes(original);text=original.decode();
  text=text.replace("    dialog: { showMessageBoxSync: () => confirm ? 0 : 1 },","    dialog: { showMessageBoxSync: () => confirm ? 0 : 1, showErrorBox: () => operations.push('error') },\n    botDrafts: { close: () => operations.push('bot drafts') },\n    botHostRuntime: { close: async () => { operations.push('bot host'); } },\n    botGroupConversations: { close: () => operations.push('bot group') },")
  text=text.replace("['pause schedules', 'shutdown', 'notifications', 'stop schedules', 'agent', 'shell', 'file watcher']","['pause schedules', 'bot drafts', 'shutdown', 'notifications', 'stop schedules', 'agent', 'bot host', 'bot group', 'shell', 'file watcher']")
  assert text!=original.decode();p.write_text(text);(D/'evidence/corrected-quit-flow.test.ts').write_bytes(p.read_bytes());(D/'evidence/quit-fixture-diagnosis.json').write_text(json.dumps({'reason':'old test fixture missing three newly introduced Bot teardown dependencies and error handler; actual production callback remains byte-identical, original cancellation and teardown checks retained with exact new call order','beforeSHA256':hashlib.sha256(original).hexdigest(),'afterSHA256':sha(p)},indent=2)+'\n')
 env={'HOME':str(q/'home'),'TMPDIR':str(tmp)+'/', 'PATH':'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin','WILLYOU_TEST_CACHE_DIR':str(q/'cache'),'XDG_CONFIG_HOME':str(q/'config'),'XDG_DATA_HOME':str(q/'data'),'XDG_CACHE_HOME':str(q/'cache'),'SMARTDD_CLI_HOME':str(q/'cli-home'),'ZDOTDIR':str(q/'cli-home'),'CODEX_HOME':str(q/'cli-home/.codex'),'CLAUDE_CONFIG_DIR':str(q/'cli-home/.claude'),'CI':'1','DISABLE_AUTOUPDATER':'1','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1','HTTP_PROXY':'http://127.0.0.1:1','HTTPS_PROXY':'http://127.0.0.1:1','ALL_PROXY':'http://127.0.0.1:1','NO_PROXY':'127.0.0.1,localhost'}
 cmd=[node,'scripts/run-tests.mjs',*tests,'--maxWorkers=1','--reporter=verbose','--reporter=json',f'--outputFile={q}/vitest.json']
 (q/'command.json').write_text(json.dumps({'cwd':str(S),'cmd':cmd,'environment':env},indent=2)+'\n')
 try:
  with (q/'output.txt').open('w') as f: p=subprocess.run(cmd,cwd=S,env=env,stdout=f,stderr=subprocess.STDOUT,timeout=180)
  result={'name':n,'exit':p.returncode}
 except subprocess.TimeoutExpired:
  result={'name':n,'exit':'timeout-180s outer'}
 (q/'exit').write_text(str(result['exit'])+'\n');result['outputSHA256']=sha(q/'output.txt')
 if (q/'vitest.json').is_file():
  j=json.loads((q/'vitest.json').read_text());result['counts']={k:j.get(k) for k in ['numTotalTests','numPassedTests','numFailedTests','numPendingTests']};result['vitestSHA256']=sha(q/'vitest.json')
 results.append(result);(D/'evidence/replay-results.json').write_text(json.dumps(results,indent=2)+'\n');print(result,flush=True)
 # Keep private owned temp evidence, no destructive cleanup of others.
