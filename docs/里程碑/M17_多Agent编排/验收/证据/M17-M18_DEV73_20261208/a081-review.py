from pathlib import Path
import hashlib,json,re,difflib
R=Path('/private/tmp/willyou-bot-development.g3HVpS')
D=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据')
T=Path(__file__).parent.parent
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
h=lambda s:hashlib.sha256(s.encode()).hexdigest()
fileSets=[
 'src/main/core/files/file-service.ts','src/main/core/files/roots.ts','src/main/core/files/sources.ts',
 'src/main/core/files/native-broker.ts','src/main/core/files/write-confinement.ts','src/main/core/files/controller.ts',
 'src/main/core/files/recovery-store.ts','src/main/core/files/workspace-persistence.ts','src/main/core/files/search-service.ts',
 'src/main/core/bots/document-links.ts','src/main/core/bots/artifact-repository.ts','src/main/core/bots/artifact-diff-service.ts',
 'src/main/core/bots/m14-git-artifact-authority.ts','src/main/core/bots/work-service.ts','src/main/core/agent/turn-diff-worker.ts',
 'src/main/core/agent/project-resources.ts','src/renderer/features/agent-tasks/workspace-panels.tsx',
 'src/renderer/features/agent-tasks/workspace-panels-store.ts','src/renderer/features/agent-tasks/message-attachment-preview.tsx',
 'src/renderer/features/files/workspace-panel.tsx','src/renderer/features/files/workspace-tree.tsx','src/renderer/features/files/file-buffer.ts',
 'src/renderer/features/files/workspace-store.ts','src/renderer/features/files/workspace.css','src/renderer/features/files/workspace-baseline.css',
 'src/renderer/features/files/search-panel.tsx','src/renderer/lib/layout/workspace.tsx','src/renderer/core/navigation.ts',
 'src/renderer/features/bots/document-markdown.tsx',
]
compare=['DEV17-source','DEV20-source','DEV22-source','DEV67b-source']
direct={}
for f in fileSets:
 paths=[R/s/f for s in compare]
 current=paths[-1]; old=paths[-2]; cp=T/'source'/f
 direct[f]={**{s:sha(p) if p.exists() else None for s,p in zip(compare,paths)},'privateCopyExact':sha(cp)==sha(current),'DEV22EqualsDEV67b':sha(old)==sha(current) if old.exists() else False}
def extract_method(text,start,next_pattern):
 lines=text.splitlines(keepends=True)
 match=[i for i,l in enumerate(lines) if re.search(start,l)]
 assert len(match)==1,(start,match)
 i=match[0]
 for j in range(i+1,len(lines)):
  if re.search(next_pattern,lines[j]):
   return ''.join(lines[i:j]),i+1,j
 raise AssertionError(start)
methods={}
for p,name,start,end in [
 ('src/renderer/features/bots/work-group.tsx','ArtifactDetail',r'^function ArtifactDetail\(',r'^function '),
 ('src/renderer/features/bots/work-group.tsx','ArtifactsPane',r'^function ArtifactsPane\(',r'^function '),
 ('src/main/core/bots/plan-service.ts','hostRun',r'^  hostRun\(',r'^  hostNode\('),
]:
 old=(R/'DEV22-source'/p).read_text();cur=(R/'DEV67b-source'/p).read_text()
 o,a,b=extract_method(old,start,end);n,c,d=extract_method(cur,start,end)
 methods[p+'::'+name]={'DEV22':{'lines':[a,b],'sha256':h(o)},'DEV67b':{'lines':[c,d],'sha256':h(n)},'exact':o==n}
def window(p,start,lines):
 a=(R/'DEV22-source'/p).read_text().splitlines(keepends=True);b=(R/'DEV67b-source'/p).read_text().splitlines(keepends=True)
 def sel(t):
  idx=[i for i,l in enumerate(t) if start in l];assert len(idx)==1,(p,start,idx)
  i=idx[0];return ''.join(t[i:i+lines]),[i+1,i+lines]
 o,ol=sel(a);n,nl=sel(b)
 return {'DEV22':{'lines':ol,'sha256':h(o)},'DEV67b':{'lines':nl,'sha256':h(n)},'exact':o==n}
for f,start,n in [
 ('src/main/index.ts','const fileSources = new FileSourceResolver',5),
 ('src/main/index.ts','const botArtifactDiff=new BotArtifactDiffService',1),
 ('src/main/rpc.ts','files: createFileController(d.files',6),
]:
 methods[f+'::'+start]=window(f,start,n)
changed={}
for f in ['src/main/core/agent/git-workspaces.ts','src/renderer/features/agent-tasks/agent-task-view.tsx','src/renderer/features/bots/work-group.tsx','src/main/core/bots/plan-service.ts','src/main/core/bots/attempt-service.ts','src/main/core/bots/group-service.ts']:
 a=R/'DEV22-source'/f;b=R/'DEV67b-source'/f
 changed[f]={'DEV22':sha(a),'DEV67b':sha(b),'privateCopyExact':sha(T/'source'/f)==sha(b)}
evs=[
 'M17-M18_DEV17_20261208/DEV17-E-B032/coverage-final.json',
 'M17-M18_DEV17_20261208/DEV17-E-B032/B032-B033-run-1/result.json',
 'M17-M18_DEV17_20261208/DEV17-E-B032/B032-targeted-run/result.json',
 'M17-M18_DEV17_20261208/DEV17-E-B033-A079/coverage-final.json',
 'M17-M18_DEV17_20261208/DEV17-E-B033-A079/B033-A079-run-1/result.json',
 'M17-M18_DEV20_20261208/DEV20-E-B034-A081-B/coverage-final.json',
 'M17-M18_DEV20_20261208/DEV20-E-B034-A081-B/B034-DEV20-real-replay-1/result.json',
 'M17-M18_DEV20_20261208/DEV20-E-B034-A081-B/native-operator-observation.json',
 'M17-M18_DEV20_20261208/DEV20-E-B034-A081-B/post-data-check.json',
 'M17-M18_DEV22_20261208/DEV21-E-B034-A081-B/coverage-final.json',
 'M17-M18_DEV22_20261208/DEV21-E-B034-A081-B/B034-DEV22-real-1/result.json',
 'M17-M18_DEV22_20261208/DEV21-E-B034-A081-B/B034-DEV22-real-1/native-operator-observation.json',
 'M17-M18_DEV22_20261208/DEV21-E-B034-A081-B/B034-DEV22-exit-replay-1/result.json',
 'M17-M18_DEV22_20261208/DEV21-E-B034-A081-B/post-normal-exit-check.json',
 'M17-M18_DEV22_20261208/DEV22-A-exact/evidence/formal-dev22-a-report.json',
]
raw={str(f):{'sha256':sha(D/f)} for f in evs}
for rel in evs:
 if not rel.endswith('/result.json'):continue
 d=json.loads((D/rel).read_bytes())
 steps=d.get('steps',[])
 raw[rel]['steps']=[{'id':s.get('id'),'state':s.get('state')} for s in steps if s.get('id','').startswith(('B032','B033','B034'))]
current=json.loads((R/'DEV67a-build/packaged-hashes.json').read_text())
local_files=['output/physical-native-receipt.json','output/vitest.json','output/vitest.out','output/post-physical-verification.json','source/src/main/core/files/a081-physical-native-permission.test.ts']
con={
 'case':'M17-A081','sourceContract':'docs/里程碑/M17_多Agent编排/验收/测试用例.md:160, A2.0',
 'reference':'M18 B032 original ordinary M14 vs group, B033 exact source, B034 history/permission',
 'currentPackage':current,'currentSourceManifestSHA256':sha(R/'DEV67b-source-manifest.json'),
 'fullFileHashes':direct,'selectedExactMethodHashes':methods,'changedSourceFiles':changed,'archivedEvidence':raw,
 'newPrivateEvidence':{f:sha(T/f) for f in local_files},
 'boundaries':[
 'No requirement to run a managed native model or prove full managed per-role ACL: A072 separately requires those actual execution boundaries.',
 'DEV67b agent-task-view has a managed post-transfer original conversation read-only flag; A081 P-W ordinary task/group route is the ordinary M14 B032 comparator, not granting a transferred historical task new write rights.',
 'DEV67b git-workspaces changes guard managed commit/recovery. A081 only opens already physically sealed Git base/head and real existing cwd/registered worktree: current artifact authority, artifact diff and source resolver unchanged. Do not infer authority to produce a new candidate from the old fixture.',
 'Archived old App runs retained actual reds and corrected substeps, and the historical-native menu selection/quit actual observation. No old physical database or App reopened.',
 'New physical supplement is only a local non-root ordinary-file POSIX permission denial/restoration and production FileService/actual native helper/actual SQLite scope; no full managed model or other OS ACL claim.',
 'Test runtime actual exit0, all real native request close receipts active0, lsof on exact owned physical fixture empty, immutable SQLite check okay; independent ps was denied by local tools and not bypassed.',
 ]
}
(T/'output/a081-contract-source-evidence-review.json').write_text(json.dumps(con,indent=2,ensure_ascii=False)+'\n')
print('Direct full file same DEV22→DEV67b',sum(v['DEV22EqualsDEV67b'] for v in direct.values()),'/',len(direct))
print('Changed in direct list',[(k,v['DEV22-source'],v['DEV67b-source']) for k,v in direct.items() if not v['DEV22EqualsDEV67b']])
print('Exact method/wiring changed',[(k,x) for k,x in methods.items() if not x['exact']])
print('Archive raw paths',len(raw),'current test whitelist',len(local_files))
print('SHA',sha(T/'output/a081-contract-source-evidence-review.json'))
