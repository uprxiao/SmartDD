
/** Successor-only benign business checks. No external repo, provider, account or GUI. */
import {vi} from 'vitest';
vi.mock('electron',()=>({BrowserWindow:{},dialog:{},shell:{},app:{}}));
function dev22ArtifactHistory(withFileTypes=false){
  const f=executionFixture({gitFlow:true}),first=f.reserve('one'),child=f.childFor(first.id,f.author),tree=join(f.root,'dev22-candidate');
  const git=(cwd:string,...args:string[])=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',env:{...process.env,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''}}).trim();
  git(f.dir,'init','--initial-branch=main');git(f.dir,'config','user.name','Local fixture');git(f.dir,'config','user.email','local-fixture@example.invalid');
  writeFileSync(join(f.dir,'local.txt'),'original normal text\n');
  if(withFileTypes){writeFileSync(join(f.dir,'.gitattributes'),'declared.log -diff\n');writeFileSync(join(f.dir,'declared.log'),'normal bytes declared binary\n');}
  git(f.dir,'add','-A');git(f.dir,'commit','-m','original local base');const base=git(f.dir,'rev-parse','HEAD');
  git(f.dir,'worktree','add','-b','dev22-candidate',tree);const workspaceId=randomUUID();
  f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(tree,child.taskId);
  f.db.prepare("INSERT INTO agent_workspaces(workspace_id,task_id,child_task_id,kind,repo_root,path,branch,base_commit,state,created_at,updated_at) VALUES(?,?,?,'git_worktree',?,?,?,?, 'ready',?,?)")
      .run(workspaceId,f.actor.taskId,child.taskId,f.dir,tree,'dev22-candidate',base,'2026-12-08','2026-12-08');
  const authority=new M14GitArtifactAuthority(f.store),submission=new BotArtifactService(f.attempts,f.repo,authority);
  const publish=(attemptId:string,who:typeof child,number:number)=>{
    const text='sealed exact version '+number+' normal text\n';writeFileSync(join(tree,'local.txt'),text);
    if(withFileTypes)writeFileSync(join(tree,'declared.log'),'sealed version '+number+' declared binary\n');
    git(tree,'add','-A');git(tree,'commit','-m','sealed version '+number);const sha=git(tree,'rev-parse','HEAD');
    const artifact=submission.submit(f.source(who),{attemptId,clientRequestId:'dev22-v'+number,outputKey:'out',sections:f.sections('implementation'),gitCandidate:{workspaceId,commitSha:sha}});
    expect(artifact.ref.ordinal).toBe(number);expect(artifact.gitProof).toMatchObject({baseCommit:base,commitSha:sha});return {artifact,text,sha};
  };
  const v1=publish(first.id,child,1);
  const diffs=new TurnDiffs({store:f.store,storage:join(f.root,'unused-exact-diff-storage'),changed:()=>{throw Error('new turn row is not a historical read');},execute:job=>runDiffJob(job)});
  const service=new BotArtifactDiffService(f.plans,f.repo,authority,diffs),scope={projectId:'project',teamId:f.team.id,workId:f.work.id,workRunId:f.runId},input=(artifact:typeof v1.artifact)=>({scope,ref:artifact.ref});
  return {f,tree,base,authority,diffs,service,scope,input,v1,first,child,publish,git};
}

it('DEV22-A-extra: sealed after-commit file types remain exact despite later normal repo attributes/config, original Git untouched and isolated scratch removed',async()=>{
  const {readdirSync,lstatSync}=await import('node:fs');const t=dev22ArtifactHistory(true);
  const scratch=()=>readdirSync(tmpdir()).filter(name=>name.startsWith('willyou-exact-diff-')).sort();
  const originalSnapshot=()=>{
    const items:{name:string;sha:string}[]=[];
    const walk=(root:string,relative:string)=>{for(const name of readdirSync(root).sort()){const path=join(root,name),rel=relative+'/'+name,st=lstatSync(path);
      if(st.isDirectory())walk(path,rel);else if(st.isFile())items.push({name:rel,sha:botCanonicalDigest(readFileSync(path).toString('base64'))});
    }};walk(t.f.dir,'.main');walk(t.tree,'.worktree');return botCanonicalDigest(items);
  };
  try{
    const input=t.input(t.v1.artifact),textRequest={...input,path:'local.txt'},binaryRequest={...input,path:'declared.log'};const tempBefore=scratch();
    const first=await t.service.files({...input,offset:0}),firstText=await t.service.patch(textRequest),firstBinary=await t.service.patch(binaryRequest);
    expect(first.files).toEqual([{path:'declared.log',added:null,removed:null,binary:true},{path:'local.txt',added:1,removed:1,binary:false}]);
    expect(firstText).toMatchObject({path:'local.txt',binary:false,beforeText:'original normal text\n',afterText:t.v1.text});
    expect(firstBinary).toMatchObject({path:'declared.log',binary:true,added:null,removed:null,patch:null});expect(scratch()).toEqual(tempBefore);
    // Ordinary local presentation preferences for subsequent ongoing work.
    // Actual sealed commit and its declared type are unchanged.
    writeFileSync(join(t.f.dir,'.git','info','attributes'),'local.txt -diff\ndeclared.log diff\n');
    t.git(t.f.dir,'config','--local','diff.noprefix','true');t.git(t.f.dir,'config','--local','diff.context','1');t.git(t.f.dir,'config','--local','diff.algorithm','histogram');
    const before=originalSnapshot(),head=t.git(t.tree,'rev-parse','HEAD');
    const second=await t.service.files({...input,offset:0}),secondText=await t.service.patch(textRequest),secondBinary=await t.service.patch(binaryRequest);
    await expect(t.service.patch({...input,path:'no-such-change.txt'})).rejects.toThrow('文件不在本轮差异');
    const after=originalSnapshot();
    console.log('DEV22A config and scratch '+JSON.stringify({base:t.base,sealed:t.v1.sha,head,files:first.files,firstText,firstBinary,second,secondText,secondBinary,beforeGitSnapshot:before,afterGitSnapshot:after,tempBefore,scratchAfter:scratch()}));
    expect(second).toEqual(first);expect(secondText).toEqual(firstText);expect(secondBinary).toEqual(firstBinary);expect(after).toBe(before);expect(scratch()).toEqual(tempBefore);
    expect(head).toBe(t.v1.sha);expect(t.git(t.f.dir,'rev-parse','HEAD')).toBe(t.base);
  }finally{await t.diffs.close();}
},60000);

it('DEV22-A-extra: actual sealed Markdown repository-to-controller-to-native FileService V1/V2 original bytes, readonly, revoke then new exact grant',async()=>{
  const t=dev22ArtifactHistory(),{FileService}=await import('../files/file-service'),{FileRootsService}=await import('../files/roots'),{FileRecoveryStore}=await import('../files/recovery-store'),{NativeFileBroker}=await import('../files/native-broker');
  const {createFileController}=await import('../files/controller'),{registerRPCRouter}=await import('@shared/ipc/rpc'),{EventEmitter}=await import('node:events');
  const broker=new NativeFileBroker(process.env.SMARTDD_FILES_NATIVE_PATH!),owner='201:301:401',resolver={sources:()=>[{kind:'project-directory' as const,id:'dir',projectId:'project',path:realpathSync(t.f.dir),label:'Private ordinary project'}]};
  const data=join(t.f.root,'private-file-recovery');mkdirSync(data);const files=new FileService(new FileRootsService(resolver,broker),broker,new FileRecoveryStore(broker,data,resolver));
  const handlers=new Map<string,(event:any,...args:any[])=>any>();
  registerRPCRouter({files:createFileController(files,()=>true,undefined,undefined,undefined,undefined,request=>t.f.repo.previewSource(request))},{handle:(name:string,fn:(e:any,...args:any[])=>any)=>handlers.set(name,fn)} as any);
  const sender=Object.assign(new EventEmitter(),{id:201,mainFrame:{processId:301,routingId:401},isDestroyed:()=>false}),event={sender,senderFrame:sender.mainFrame},open=handlers.get('files.openBotArtifactDocument')!;
  try{
    t.f.record(t.first.id,t.child,[{kind:'author-self-test',key:'check',target:t.v1.artifact.ref,status:'pass',changeFact:null,detail:'controlled author check'},{kind:'change-fact',key:'update',target:t.v1.artifact.ref,status:'pass',changeFact:'update',detail:'actual local git commit'}]);
    t.f.finish(t.first.id,t.child);const review=t.f.reserve('review'),reviewer=t.f.childFor(review.id,t.f.reviewer),report=t.f.publish(review.id,reviewer,'report','review');
    t.f.validation(review.id,reviewer,report.ref);t.f.reviewOutcome(review.id,reviewer,t.v1.artifact.ref,report.ref,'FAIL');t.f.finish(review.id,reviewer);expect(t.f.quality.refreshNode(t.f.runId,'one').status).toBe('FAIL');
    const lead={taskId:t.f.actor.taskId,runId:t.f.actor.runId,turnId:t.f.actor.turnId},second=t.f.attempts.reserveReattempt(lead,t.f.input('one','local exact V2 original preview'),t.first.id,'business-rework'),again=t.f.childFor(second.id,t.f.author,t.child),v2=t.publish(second.id,again,2);
    const old=t.input(t.v1.artifact),cur=t.input(v2.artifact);expect(t.f.repo.exact(t.f.runId,t.v1.artifact.ref).current).toBe(false);
    const oldPhysical=t.f.repo.previewSource(old),curPhysical=t.f.repo.previewSource(cur),p1=join(oldPhysical.root,oldPhysical.relativePath),p2=join(curPhysical.root,curPhysical.relativePath),b1=readFileSync(p1),b2=readFileSync(p2);
    expect(b1).not.toEqual(b2);const rootFile=join(t.f.dir,'v0001.md'),normalBytes=Buffer.from('# ordinary same-name file\n');writeFileSync(rootFile,normalBytes);
    const root=(await files.openScope(owner,{kind:'project',projectId:'project'})).roots[0],normal=await files.open(owner,{lease:root.lease,generation:root.generation,relativePath:'v0001.md'});
    expect(Buffer.from((await files.read(owner,normal.ref)).base64,'base64')).toEqual(normalBytes);
    const d1=await open(event,old),d2=await open(event,cur);
    expect(d1).toMatchObject({name:'v0001.md',sourceReadOnly:true,writable:false,revision:{hash:t.v1.artifact.ref.digest},attachment:{textKind:'markdown'}});
    expect(d2).toMatchObject({name:'v0002.md',sourceReadOnly:true,writable:false,revision:{hash:v2.artifact.ref.digest},attachment:{textKind:'markdown'}});
    expect(Buffer.from((await files.read(owner,d1.ref)).base64,'base64')).toEqual(b1);expect(Buffer.from((await files.read(owner,d2.ref)).base64,'base64')).toEqual(b2);
    expect(b1.toString('utf8')).toBe(t.v1.artifact.markdown);expect(b2.toString('utf8')).toBe(v2.artifact.markdown);
    await expect(open(event,{scope:{...old.scope,projectId:'other'},ref:old.ref})).rejects.toThrow('不属于此 Work');
    await expect(files.save(owner,{ref:d1.ref,opId:randomUUID(),bufferVersion:1,baseHash:d1.revision.hash,base64:normalBytes.toString('base64')})).rejects.toMatchObject({code:'PERMISSION'});
    await expect(files.list(owner,{lease:d1.ref.lease,generation:d1.ref.generation,relativePath:''})).rejects.toMatchObject({code:'UNTRUSTED'});
    const moved=join(oldPhysical.root,'private-original-file-awaiting-restore');renameSync(p1,moved);
    try{await expect(files.read(owner,d1.ref)).rejects.toThrow();await expect(open(event,old)).rejects.toThrow();}finally{renameSync(moved,p1);}
    await expect(files.read(owner,d1.ref)).rejects.toThrow();const restored=await open(event,old);expect(restored.ref.id).not.toBe(d1.ref.id);expect(Buffer.from((await files.read(owner,restored.ref)).base64,'base64')).toEqual(b1);
    t.f.db.prepare('UPDATE projects SET archived_at=1 WHERE id=?').run('project');
    try{await expect(files.read(owner,d2.ref)).rejects.toThrow();await expect(open(event,cur)).rejects.toThrow();}finally{t.f.db.prepare('UPDATE projects SET archived_at=NULL WHERE id=?').run('project');}
    await expect(files.read(owner,d2.ref)).rejects.toThrow();const fresh=await open(event,cur);expect(fresh.ref.id).not.toBe(d2.ref.id);expect(Buffer.from((await files.read(owner,fresh.ref)).base64,'base64')).toEqual(b2);
    expect(readFileSync(p1)).toEqual(b1);expect(readFileSync(p2)).toEqual(b2);expect(readFileSync(rootFile)).toEqual(normalBytes);
    console.log('DEV22A fused sealed Markdown '+JSON.stringify({v1:{ref:t.v1.artifact.ref,bytes:b1.length},v2:{ref:v2.artifact.ref,bytes:b2.length},v1Lease:d1.ref.lease,v2Lease:d2.ref.lease,newV1Lease:restored.ref.lease,newV2Lease:fresh.ref.lease,normalSameName:'unaltered',selectedController:true,actualNative:true}));
  }finally{files.closeOwner(owner);await files.watcher.dispose();broker.dispose();await t.diffs.close();}
},60000);
