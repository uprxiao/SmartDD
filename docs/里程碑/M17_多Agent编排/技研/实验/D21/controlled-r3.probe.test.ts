// Deterministic R3 candidate experiment with actual Git files/commits/branches.
// No native model calls; artificial ledger actor and reviewer receipt explicitly identified.
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {D21Ledger} from './ledger.mjs';
const hash=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const spec=readFileSync(join(import.meta.dirname,'controlled','r3-spec.md'),'utf8');
const oracle=join(import.meta.dirname,'controlled','r3_oracle.py');
const gitBase={PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'D21 R3 deterministic fixture',GIT_AUTHOR_EMAIL:'host@d21.invalid',GIT_COMMITTER_NAME:'D21 R3 deterministic fixture',GIT_COMMITTER_EMAIL:'host@d21.invalid',GIT_TERMINAL_PROMPT:'0'};
it('D21 R3 actual Git revisions expire descendants and rebuild only stale dependent; deterministic receipts',()=>{
  const root=realpathSync(process.env.D21_R3_ROOT!);
  if(!root.startsWith('/private/tmp/willyou-d21-r3-')||existsSync(join(root,'ledger.sqlite')))throw Error('only fresh private R3 root');
  const repo=join(root,'repository'),integration=join(root,'integration'),evidence=join(root,'evidence'),work=join(root,'worktrees'),home=join(root,'home');
  for(const p of [repo,evidence,work,home])mkdirSync(p,{recursive:true});
  const git=(cwd:string,args:string[])=>execFileSync('/usr/bin/git',args,{cwd,env:{...gitBase,HOME:home},encoding:'utf8',timeout:10000}).trim();
  const save=(f:string,o:any)=>writeFileSync(join(evidence,f),JSON.stringify(o,null,2)+'\n');
  const db=new Database(join(root,'ledger.sqlite'));
  const data={...JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')),projectId:'d21-r3-fixture',teamId:'d21-r3-team',workId:'d21-r3-work',specDigest:hash(spec)};
  const ledger=new D21Ledger(db,data),cfg=ledger.config(),lead=ledger.members().find((m:any)=>m.role==='lead'),authors=ledger.members().filter((m:any)=>m.role==='author');
  const actor={projectId:cfg.projectId,teamId:cfg.teamId,workId:cfg.workId,planRevision:cfg.planRevision,profileId:lead.profileId,runId:'deterministic-fixture-not-native',taskId:'controlled-fixture-owner'};
  const source='DETERMINISTIC_FIXTURE_NO_NATIVE_MODEL';
  const proof={drained:true,processStopped:true,source:'SYNTHETIC_LEASE_PROOF_NO_PROCESS_EXISTS'};
  const facts:any[]=[];
  function runOracle(path:string,stage:'prior-subset'|'upstream'|'all'){
    const r=spawnSync('/usr/bin/python3',['-B','-I',oracle,'--project',path,'--stage',stage],{cwd:path,env:{PATH:'/usr/bin:/bin',HOME:home,PYTHONDONTWRITEBYTECODE:'1'},encoding:'utf8',timeout:15000});
    const result=JSON.parse(r.stdout||'null');if(!result||![0,1].includes(r.status!))throw Error('oracle failed '+r.stderr);
    const f={path,stage,status:r.status,result};facts.push(f);return f;
  }
  function makeTicket(ticket:string,member:any,deps:any[]=[]){
    const raw={requestKey:'r3-request-'+ticket,profileId:member.profileId,profileRevision:member.revision,model:member.model,title:'Controlled '+ticket,access:'write',workspaceMode:'worktree',instructions:JSON.stringify({ticket,goal:'Controlled Git artifact '+ticket,inputs:[{ref:'spec.md',version:cfg.specDigest},...deps.map(id=>({ref:'ticket:'+id,version:'pending'}))],outputs:['repair/'+ticket+'.py'],acceptance:['Frozen controlled R3 '+ticket],reviewer:member.reviewer,dependencies:deps})};
    expect(ledger.prepare(raw,actor).action).toBe('new');
    return ledger.accept(raw.requestKey,{childTaskId:'r3-fixture-'+ticket,source});
  }
  function worktree(ticket:string,base:string){
    const dir=join(work,ticket);git(repo,['worktree','add','-b','r3-'+ticket,dir,base]);return dir;
  }
  function admit(ticket:string,kind='author'){
    const t=ledger.readTicket(ticket);ledger.enqueue(t.memberId,t.taskId,kind,ticket);expect(ledger.admit(t.taskId)).toBe(true);return t.taskId;
  }
  function version(ticket:string,dir:string,taskId:string,body:string){
    const base=git(dir,['rev-parse','HEAD']),name='repair/'+ticket+'.py';
    mkdirSync(join(dir,'repair'),{recursive:true});
    writeFileSync(join(dir,name),body);git(dir,['add','--',name]);git(dir,['commit','-m','fixture '+ticket]);const head=git(dir,['rev-parse','HEAD']),paths=git(dir,['diff','--name-only',base,head]).split('\n').filter(Boolean);
    expect(paths).toEqual([name]);expect(base===head).toBe(false);ledger.release(taskId,proof);
    const range={base,head,changedPaths:paths,stat:git(dir,['diff','--stat',base,head]),source};const v=ledger.submitCommit(ticket,head,{changedPaths:paths,range,source});facts.push({ticket,version:v.version,range,invalidated:v.invalidated});return {...v,range};
  }
  function review(ticket:string,version:any,outcome:'PASS'|'FAIL',observations:any){
    const t=ledger.readTicket(ticket),reviewTask='r3-deterministic-review-'+ticket+'-'+t.version+'-'+facts.length;
    ledger.enqueue(t.reviewer,reviewTask,'review',ticket);expect(ledger.admit(reviewTask)).toBe(true);ledger.release(reviewTask,proof);
    const r=ledger.review(ticket,{reviewer:t.reviewer,sha:version.sha,verdict:outcome,receiptId:reviewTask,findings:[source+': '+JSON.stringify(observations)]});facts.push({ticket,sha:version.sha,outcome,review:r,source,observations});return r;
  }
  function integrate(ticket:string,v:any){
    git(integration,['cherry-pick','-x',v.sha]);const head=git(integration,['rev-parse','HEAD']);expect(ledger.markIntegrated(ticket,v.sha,head).state).toBe('integrated');facts.push({ticket,integration:head,candidate:v.sha});
    return head;
  }
  try{
    git(repo,['init','-b','main']);writeFileSync(join(repo,'spec.md'),spec);git(repo,['add','--','spec.md']);git(repo,['commit','-m','frozen R3 fixture']);const baseline=git(repo,['rev-parse','HEAD']);
    git(repo,['worktree','add','-b','r3-integration',integration,baseline]);
    const up=makeTicket('upstream',authors[0]),un=makeTicket('unrelated',authors[1]),dw=makeTicket('downstream',authors[1],['upstream']);
    expect(ledger.ready('downstream').ready).toBe(false);
    const uPath=worktree('upstream',baseline),uTask=admit('upstream');
    const u1=version('upstream',uPath,uTask,'def policy(day):\n    return "normal"\n');
    const limited=runOracle(uPath,'prior-subset');expect(limited.status).toBe(0);
    review('upstream',u1,'PASS',{intentionallyIncompletePriorAcceptance:true,oracle:limited});const upstreamIntegration=integrate('upstream',u1);
    const sPath=worktree('unrelated',baseline),sTask=admit('unrelated');
    const s1=version('unrelated',sPath,sTask,'def identifier():\n    return "stable"\n');
    const simple=spawnSync('/usr/bin/python3',['-B','-c','from repair.unrelated import identifier; assert identifier()=="stable"'],{cwd:sPath,env:{PATH:'/usr/bin:/bin',HOME:home}});expect(simple.status).toBe(0);
    review('unrelated',s1,'PASS',{independentIdentifierCheck:0});const siblingIntegration=integrate('unrelated',s1);const unchanged=hash(readFileSync(join(integration,'repair','unrelated.py')));
    const dPath=worktree('downstream',git(integration,['rev-parse','HEAD'])),dTask=admit('downstream');
    expect(ledger.readTicket('downstream').startInputs['ticket:upstream']).toBe(u1.sha);
    const compile=(path:string)=>execFileSync('/usr/bin/python3',['-B','-c','from repair.upstream import policy;print(policy("weekday")+"|"+policy("weekend"))'],{cwd:path,env:{PATH:'/usr/bin:/bin',HOME:home},encoding:'utf8'}).trim();
    const d1Text=compile(dPath),d1=version('downstream',dPath,dTask,'def compiled_summary():\n    return '+JSON.stringify(d1Text)+'\n');
    expect(d1Text).toBe('normal|normal');
    review('downstream',d1,'PASS',{priorBuildMatchesPreviouslyAcceptedUpstreamVersion:u1.sha,derivedOutput:d1Text});const oldHead=integrate('downstream',d1);
    save('initial.json',{source,baseline,upstreamIntegration,siblingIntegration,oldHead,upstream:u1.sha,downstream:d1.sha,unrelated:s1.sha,ledger:ledger.snapshot()});
    // A stronger actual boundary reveals the incompleteness of the remembered PASS.
    const fail=runOracle(integration,'upstream');expect(fail.status).toBe(1);expect(fail.result.checks.weekend.pass).toBe(false);
    const invalid=ledger.requestReReview('upstream','Controlled stronger boundary evidence reveals incorrect old PASS');
    expect(invalid).toEqual(['downstream']);expect(ledger.readTicket('downstream').state).toBe('stale');
    const failReceipt=review('upstream',u1,'FAIL',fail);expect(failReceipt.state).toBe('rework');
    expect(ledger.readTicket('unrelated').state).toBe('integrated');expect(ledger.readTicket('unrelated').sha).toBe(s1.sha);
    expect(ledger.ready('downstream').ready).toBe(false);
    expect(()=>ledger.markIntegrated('downstream',d1.sha,oldHead)).toThrow(/当前版本/);
    expect(ledger.canDeliver({integrationSha:oldHead,oracle:true}).ready).toBe(false);
    save('expired.json',{source,invalidated:invalid,strictFailure:fail,oldDownstreamCannotIntegrate:true,ledger:ledger.snapshot()});
    const up2Task=admit('upstream','rework');expect(up2Task).toBe(uTask);
    const u2=version('upstream',uPath,up2Task,'def policy(day):\n    return "deferred" if day == "weekend" else "normal"\n');expect(u2.sha).not.toBe(u1.sha);
    const uPass=runOracle(uPath,'upstream');expect(uPass.status).toBe(0);review('upstream',u2,'PASS',uPass);const newUpIntegrated=integrate('upstream',u2);
    const d2Task=admit('downstream','rework');expect(d2Task).toBe(dTask);expect(ledger.readTicket('downstream').startInputs['ticket:upstream']).toBe(u2.sha);
    // Original downstream fixture worktree absorbs the newly accepted integration; no change to author identity.
    git(dPath,['merge','--no-ff','--no-edit',newUpIntegrated]);const newText=compile(dPath);expect(newText).toBe('normal|deferred');
    const d2=version('downstream',dPath,d2Task,'def compiled_summary():\n    return '+JSON.stringify(newText)+'\n');
    expect(d2.sha).not.toBe(d1.sha);
    const dPass=runOracle(dPath,'all');expect(dPass.status).toBe(0);review('downstream',d2,'PASS',dPass);const newHead=integrate('downstream',d2);
    const all=runOracle(integration,'all');expect(all.status).toBe(0);ledger.recordOracle(newHead,all.result);expect(ledger.canDeliver({integrationSha:newHead,oracle:true}).ready).toBe(true);
    const snapshot=ledger.snapshot();expect(snapshot.reviews.some((x:any)=>x.ticket==='upstream'&&x.sha===u1.sha&&x.state==='expired'&&x.verdict==='PASS')).toBeTruthy();
    expect(snapshot.reviews.some((x:any)=>x.ticket==='downstream'&&x.sha===d1.sha&&x.state==='expired'&&x.verdict==='PASS')).toBeTruthy();
    expect(snapshot.reviews.filter((x:any)=>x.ticket==='unrelated')).toHaveLength(1);
    expect(hash(readFileSync(join(integration,'repair','unrelated.py')))).toBe(unchanged);expect(git(repo,['rev-parse','HEAD'])).toBe(baseline);
    save('facts.json',facts);save('result.json',{pass:true,source,limitations:['deterministic host-authored Git commits','fixture actor and review receipts, not native model','synthetic lease proof, no processes'],oldUpstream:u1.sha,newUpstream:u2.sha,oldDownstream:d1.sha,newDownstream:d2.sha,unrelated:s1.sha,oldHead,newHead,oracle:all,unrelatedUnchanged:true,ledger:snapshot});
  }finally{db.close();}
});
