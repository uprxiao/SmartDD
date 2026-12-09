import pathlib,hashlib,json,re
D=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV80-A056-run.SCwuhQ');R=D.parent;src=D/'source';manifest=R/'DEV80-source-manifest.json'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(manifest)=='33a446c410aacfe3800ff3ba585445426a57784366cb8f3a729f72ea5b87cf1a';m=json.loads(manifest.read_text());paths=m['overlay']+m['approvedAssets'];assert len(paths)==363 and all(sha(src/v['path'])==v['sha256']==sha(R/'DEV80-source'/v['path']) for v in paths)
A=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV82_20261209/actual-I-S/fixture.test.ts');assert sha(A)=='c468c2b1309e5a90804972a10abcb12b81c5fc5ffa9ccad8b2c1d7152a1af19e'
s=A.read_text().split('async function launchGitWork(')[0].replace('A047','A056').replace('a047','a056');old=re.search(r'/private/tmp/willyou-bot-development\.g3HVpS/DEV80-A056-run\.[A-Za-z0-9]+',s);assert old;s=s.replace(old.group(),str(D))
s=s.replace('// A066: real local Host/SQLite/Work/budget contracts on two fresh private roots.', '// A056: actual fixed local tool descendant, ordinary worktrees, original stop and drain with independent Work.')
s=s.replace("import {OwnedInertCarrier} from './a056-owned-carrier.mjs';","import {OwnedStopCarrier} from './a056-owned-carrier.mjs';\nimport {AgentManualTerminals} from '../agent/manual-terminal';\nimport {PtyManager} from '../../pty-manager';")
s=s.replace("readonly carrier=new OwnedInertCarrier({exactFreshRoot:rootBase,privateHome:join(rootBase,'home'),reader:processReader});","readonly carrier=new OwnedStopCarrier({exactFreshRoot:rootBase,privateHome:join(rootBase,'home'),reader:processReader});\n private terminalEmitted=true;")
s=s.replace("const facts=await this.carrier.open(options.cwd);this.pid=facts.identity.pid;", "const withTool=options.cwd.endsWith('/main_willyou_a056-fixed-owned-tool-active');const facts=await this.carrier.open(options.cwd,withTool);this.pid=facts.identity.pid;\n  this.carrier.onActualExit(actual=>{this.exited=true;this.events.emit({type:'exit',code:actual.exit.code,signal:actual.exit.signal});});")
s=s.replace("async startTurn(t:TurnInput){this.turns.push(t);", "async startTurn(t:TurnInput){this.terminalEmitted=false;this.turns.push(t);")
s=s.replace("const id=this.nativeTurn();this.events.emit({type:'item.completed'", "if(this.terminalEmitted)throw Error('original controlled turn already terminal');this.terminalEmitted=true;const id=this.nativeTurn();this.events.emit({type:'item.completed'")
s=s.replace("async interrupt(){this.interrupts++;}","async interrupt(){this.interrupts++;const ack=await this.carrier.requestInterrupt();if(!this.terminalEmitted){this.terminalEmitted=true;this.events.emit({type:'turn.completed',nativeTurnId:this.nativeTurn(),status:'canceled',error:'Controlled exact own carrier acknowledged normal interrupt; physical closure observed separately'});}return void ack;}")
oldclose="this.closure=(async()=>{if(!this.pid)return;const actual=await this.carrier.closeNormal();this.exited=true;this.events.emit({type:'exit',code:actual.exit.code,signal:actual.exit.signal});})();return this.closure;"
assert oldclose in s;s=s.replace(oldclose,"this.closure=(async()=>{if(!this.pid)return;await this.carrier.requestClose();})();return this.closure;")
line=next(l for l in s.splitlines() if 'const root=tmp(),projectDir=' in l);assert ',state=join(root,' in line;s=s.replace(line,line.replace(',state=join(root,',",manualDir=join(root,'manual-ordinary'),state=join(root,"))
s=s.replace('for(const path of [projectDir,otherDir,state])','for(const path of [projectDir,otherDir,manualDir,state])')
if 'mkdirSync(manualDir' not in s and '[projectDir,otherDir,manualDir,state]' not in s:
 pat=r'(mkdirSync\(otherDir,\{mode:0o700\}\);)';s,n=re.subn(pat,r'\1mkdirSync(manualDir,{mode:0o700});',s);assert n==1
s,n=re.subn(r"(\('other','[^']+',1,2\)); INSERT INTO ai_profiles",r"\1,('manual','Independent ordinary PTY',1,2); INSERT INTO ai_profiles",s);assert n==1
s=s.replace("insertDir.run('other-dir','other',otherDir,1,2);}","insertDir.run('other-dir','other',otherDir,1,2);insertDir.run('manual-dir','manual',manualDir,1,2);}");assert "insertDir.run('manual-dir'" in s
s=s.replace("root,projectDir,otherDir,state,db,store", "root,projectDir,otherDir,manualDir,state,db,store")
start=s.index(' let removeEffects=0;');end=s.index(' const delegations=new DelegationService',start)
s=s[:start]+''' const gitOperations:any[]=[];
 const git=new GitWorkspaces({store,home:root,command:async(cwd,command,args,timeout,options)=>{
  if(command!=='git'||!safeOwn(root,cwd)||args.some(v=>['clone','fetch','push','pull','--force','-f','gc','repack','prune','remove','reset','checkout','merge','cherry-pick','rebase'].includes(v)))throw Error('A056 only fresh private ordinary local Git, no destructive or remote operation');
  const started=process.hrtime.bigint().toString();const result=await runWorkspaceCommand(cwd,command,args,timeout,options);if(args[0]==='worktree'&&args[1]==='add')gitOperations.push({cwd,taskId:options?.taskId??null,argv:args,started,settled:process.hrtime.bigint().toString(),code:result.code});return result;
 }});
'''+s[end:]
s=s.replace('drained:async runId=>!businessBusy.has(runId)','drained:async runId=>!businessBusy.has(runId)&&await runs.drainNativeGroup(runId)')
assert s.count('confirmRemovalTarget:')==1
s=re.sub(r'confirmRemovalTarget:.*?,methods,','gitOperations,methods,',s,count=1);assert 'removeEffectCount' not in s and 'fixtureRemovalTarget' not in s
s=s.replace(' cleanups.push(async()=>{\n  businessBusy.clear();',' cleanups.push(async()=>{\n  businessBusy.clear();\n  for(const instance of instances)if(instance.carrier.hasRunningTool())await instance.carrier.releaseOwnedToolForCleanup();')
assert 'rmSync(' not in s
s=s.replace("if(!safeOwn(root,cwd))throw Error('A056 git only this fresh private root');","if(!safeOwn(root,cwd)||args.some(v=>['clone','fetch','push','pull','--force','-f','gc','repack','prune','remove','reset','checkout','merge','cherry-pick','rebase'].includes(v)))throw Error('A056 only fixed benign local Git in this fresh private root');")
(D/'fixture.test.ts').write_text(s)
identity=R/'DEV76-release/mac-arm64/WillYou.app/Contents/Resources/native/willyou-process-identity';(D/'source-input.json').write_text(json.dumps({'sourceManifest':str(manifest),'sourceManifestSHA256':sha(manifest),'all363SourcePathsExact':True,'identityHelperSHA256':sha(identity),'publicArchivedPriorA047FixtureSHA256':sha(A),'noPriorA047OrA053PhysicalRootReadOrCopied':True,'actualAppLaunches':0,'realSupplierCalls':0,'ownLocalGitAndFixedChildToolsOnly':True},indent=2)+'\n')
