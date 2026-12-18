import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { botCanonicalDigest } from './content-store';
import { SoftwareEvidenceAuthority } from './software-evidence-authority';
import { SoftwareVerificationBlocked } from './software-test-runner';
import { readSoftwareTestGitTree } from './software-test-git-tree';
import { runApprovedSoftwareVerification } from './software-verification-runtime';

vi.mock('./software-verification-runtime', async importOriginal => ({
  ...await importOriginal<typeof import('./software-verification-runtime')>(),
  runApprovedSoftwareVerification: vi.fn(),
}));
vi.mock('./software-test-git-tree',()=>({readSoftwareTestGitTree:vi.fn()}));

const failure = 'private synthetic error detail must never be persisted';
const hash = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const commit = 'a'.repeat(40), tree = 'b'.repeat(40), environmentDigest = 'c'.repeat(64);
const check = {kind:'author-self-test',key:'self'};
type Stage = 'before-run-check'|'preflight-candidate'|'preflight-mismatch'|'ready-actor'|'ready-candidate'|'ready-mismatch'|'preflight-owner'|'root-ready'|'runner'|'report-validation'|'after-run-check'
  |'content-prepare'|'final-check'|'content-register'|'receipt-write';
type Control = 'pass'|'fail'|'incomplete'|'blocked';
type Reproduction = 'valid'|'wrong-base'|'wrong-role'|'wrong-output'|'wrong-run'|'unregistered'|'replaced-defect'|'unverified-source';
type Restoration = 'pass'|'fail'|'detector-changed'|'runner-unavailable';

function fixture(problem: Stage | Control, dependency?:'missing'|'present', ordinaryBugSelfTest=false,baseline:boolean|'design'=false,linked?:Reproduction,restore?:Restoration) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'software-receipt-'));
  const verificationRoot = join(root,'verify');
  if(problem==='root-ready')writeFileSync(verificationRoot, failure);
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE bot_work_events(seq INTEGER PRIMARY KEY,id TEXT NOT NULL,work_id TEXT NOT NULL,
      work_run_id TEXT NOT NULL,kind TEXT NOT NULL,authority TEXT NOT NULL,causation_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,persisted_at INTEGER NOT NULL);
    CREATE TABLE agent_workspaces(workspace_id TEXT,child_task_id TEXT,repo_root TEXT,state TEXT);
  `);
  if(problem==='receipt-write')db.exec(`
    CREATE TRIGGER reject_report_receipt BEFORE INSERT ON bot_work_events
    WHEN NEW.kind='software-verification-finished' AND json_extract(NEW.payload_json,'$.report.id') IS NOT NULL
    BEGIN SELECT RAISE(ABORT,'private synthetic error detail must never be persisted'); END;
  `);
  let inTransaction = false;
  const sqlite = {prepare:db.prepare.bind(db),get inTransaction(){return inTransaction;},
    transaction: (action:()=>unknown)=>({immediate:()=>{
      db.exec('BEGIN IMMEDIATE');inTransaction=true;
      try {const value=action();db.exec('COMMIT');return value;}
      catch(error){db.exec('ROLLBACK');throw error;}
      finally{inTransaction=false;}
    }})};
  const source = {taskId:randomUUID(),runId:randomUUID(),turnId:randomUUID()};
  const actor = {...source,bindingId:randomUUID(),nativeBindingId:randomUUID(),generation:1};
  const row = {node_key:'author',id:randomUUID(),work_id:randomUUID(),work_run_id:randomUUID(),member_id:randomUUID(),
    plan_revision_id:randomUUID(),agent_task_id:source.taskId,agent_run_id:source.runId,agent_turn_id:source.turnId,contract_digest:'d'.repeat(64)};
  const qa={taskId:randomUUID(),runId:randomUUID(),turnId:randomUUID(),bindingId:randomUUID(),nativeBindingId:randomUUID(),generation:1};
  const qaSource={taskId:qa.taskId,runId:qa.runId,turnId:qa.turnId};
  const qaRow={...row,id:randomUUID(),member_id:linked==='wrong-role'?row.member_id:randomUUID(),
    work_run_id:linked==='wrong-run'?randomUUID():row.work_run_id,agent_task_id:qa.taskId,agent_run_id:qa.runId,agent_turn_id:qa.turnId,
    node_key:'reproduce',contract_digest:'c'.repeat(64)};
  const defectRef={artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:'2'.repeat(64)};
  const defect={nodeKey:'reproduce',outputKey:'defect',attemptId:qaRow.id,authorId:qaRow.member_id,source:qaSource,
    workId:row.work_id,workRunId:row.work_run_id,template:{kind:'defect',version:1},ref:defectRef};
  const target = {artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:'e'.repeat(64)};
  const workspaceId = randomUUID();
  db.prepare("INSERT INTO agent_workspaces VALUES(?,?,?,'ready')").run(workspaceId,source.taskId,root);
  const artifact = {nodeKey:'author',outputKey:'impl',attemptId:row.id,authorId:row.member_id,source,ref:target,
    inputs:linked?[{kind:'artifact',source:{node:{itemId:'reproduce'},outputKey:'defect'},artifact:defectRef,template:defect.template}]:[],
    template:{kind:'implementation',version:1},gitProof:{workspaceId,commitSha:commit}};
  const planTarget={node:{itemId:'author'},outputKey:'impl'};
  const baselineCheck={kind:baseline==='design'?'design-experiment':'ordinary-bug-baseline',key:'reproduce'};
  const input = {attemptId:row.id,clientRequestId:'original-software-check',
    ...(baseline?{baselineTarget:planTarget,check:baselineCheck}:{target,check})};
  const recipe = {node:'/private/synthetic/node',executableDigest:'1'.repeat(64),libraries:[],entry:'verify.mjs',
    requiredFiles:[],cases:[{id:'AC1',stdin:'',args:[],expectedExitCode:0,expectedStdout:'ok\n',expectedStderr:''}]};
  const facts=lstatSync(root,{bigint:true});
  const approval = {id:randomUUID(),digest:'2'.repeat(64),environment:{digest:environmentDigest},
    repository:{path:root,device:String(facts.dev),inode:String(facts.ino)},
    approval:{target:planTarget,check:baseline?baselineCheck:check,recipe,
      ...(ordinaryBugSelfTest?{ordinaryBugSelfTest:true}:{}),
      projectId:randomUUID(),teamId:randomUUID()}};
  const baselineTarget=linked==='wrong-output'?{...planTarget,outputKey:'other'}:planTarget;
  const original={commit:'4'.repeat(40),tree:'5'.repeat(40)};
  const baselineApproval={...approval,id:randomUUID(),digest:'7'.repeat(64),approval:{...approval.approval,
    target:baselineTarget,check:baselineCheck,ordinaryBugSelfTest:undefined}};
  const fixedRecipe={...recipe,cases:[{...recipe.cases[0],expectedStdout:'restored\n'}]};
  let fixedApproval={...baselineApproval,id:randomUUID(),digest:'8'.repeat(64),approval:{...baselineApproval.approval,recipe:fixedRecipe}};
  const gitTrees=vi.mocked(readSoftwareTestGitTree);
  gitTrees.mockReset().mockImplementation(async ref=>({commit:ref.commit,tree:ref.tree,
    contentsDigest:hash('tree'),repositoryIdentityDigest:hash('repo'),workspaceIdentityDigest:hash('worktree'),
    files:[{path:'verify.mjs',blob:'9'.repeat(40),bytes:Buffer.from(restore==='detector-changed'&&ref.commit===commit?'different detector':'same detector'),executable:false}]}));
  let qaProof:ReturnType<SoftwareEvidenceAuthority['resolve']>|undefined,qaOperation:string|undefined,qaRegistered=false;
  const evidenceId=randomUUID();
  const registered=()=>qaRegistered&&qaProof?{id:evidenceId,workRunId:qaRow.work_run_id,attemptId:qaRow.id,source:qaSource,
    operationRef:qaOperation,proof:qaProof}:undefined;
  const missing=[{path:'service.txt',producer:{node:{itemId:'future'},outputKey:'out'}}];
  const validation=[check,{key:'later',defer:{authoredOutputKey:'impl',missing}},
    {key:'another',defer:{authoredOutputKey:'different',missing}}];
  const verifyMissing=vi.fn(()=>{if(dependency!=='missing')throw Error('File exists');});
  let checks=0;
  const current = (request:typeof source) => {
    checks++;
    if(problem==='ready-actor'&&checks===2)throw Error(failure);
    if((problem==='before-run-check'&&checks===1)||(problem==='after-run-check'&&checks===3)||
       (problem==='final-check'&&checks===4))throw Error(failure);
    return {...(request.taskId===qa.taskId?{actor:qa,row:qaRow}:{actor,row}),current:{node:{contract:{task:{validation}}}}};
  };
  const runner=vi.mocked(runApprovedSoftwareVerification);
  runner.mockReset().mockImplementation(async(_root,ref,observedRecipe)=>{
    if(problem==='runner')throw Error(failure);
    if(problem==='blocked')throw new SoftwareVerificationBlocked('isolation-not-proven');
    const repairRun=botCanonicalDigest(observedRecipe)===botCanonicalDigest(fixedRecipe);
    if(repairRun&&restore==='runner-unavailable')throw new SoftwareVerificationBlocked('runtime-dependency-missing');
    const ok=problem!=='fail'&&!(repairRun&&restore==='fail');
    const stdout=ok?(repairRun?'restored\n':'ok\n'):'wrong\n';
    const cases=problem==='incomplete'?[]:[{id:'AC1',exitCode:ok?0:1,stdout:Buffer.from(stdout).toString('base64'),
      stderr:'',status:ok?'pass' as const:'fail' as const,stdoutDigest:hash(stdout),stderrDigest:hash('')}];
    return {snapshot:{commit:ref.commit,tree:problem==='report-validation'?'0'.repeat(40):ref.tree,contentsDigest:hash('source'),
        repositoryIdentityDigest:hash('repo'),workspaceIdentityDigest:hash('checkout')},
      recipeDigest:botCanonicalDigest(observedRecipe),runtimeDigest:hash('runtime'),runtimeVersion:'v24.24.0',environmentDigest,
      command:'node-permission-macos-seatbelt' as const,startedAt:1,endedAt:2,complete:problem!=='incomplete',cases,
      isolation:{snapshotWritable:false as const,originalReadable:false as const,scratchRoundTrip:true as const,tcpLoopbackDenied:true as const}};
  });
  const proofId=randomUUID();
  const objects=new Map<string,Buffer>();
  const content={
    prepare:vi.fn((_owner:unknown,items:{kind:string;bytes:Buffer}[])=>{
      if(problem==='content-prepare')throw Error(failure);
      if(new Set(items.map(item=>item.kind)).size!==items.length)throw Error('Bot 内容集合无效');
      return {operationId:proofId,objects:items.map(({bytes})=>{
        const ref={id:randomUUID(),digest:hash(bytes),bytes:bytes.length};
        objects.set(ref.id,bytes);
        return {ref};
      })};
    }),
    register:vi.fn(()=>{if(problem==='content-register')throw Error(failure);}),
    read:(_owner:unknown,_kind:string,ref:{id:string})=>objects.get(ref.id)!,
    abort:vi.fn(),
  };
  let sourceTree=tree;
  let baselineTree=original.tree;
  const design={...artifact,template:{kind:'design',version:1},workId:row.work_id,workRunId:row.work_run_id,
    current:true,createdAt:Number.MAX_SAFE_INTEGER};
  const reviewAccess=vi.fn(()=>undefined);
  let experiment:ReturnType<SoftwareEvidenceAuthority['resolve']>|undefined;
  const authority = new SoftwareEvidenceAuthority({
    verifyMissing:dependency?verifyMissing:undefined,
    baselineSource:()=>linked?{...original,tree:baselineTree}:{commit,tree:sourceTree},
    root:verificationRoot,attempts:{activate:(request:typeof source)=>request.taskId===qa.taskId?{actor:qa,row:qaRow}:{actor,row},
      verifyActor:current,inputs:()=>[],row:(id:string)=>id===qaRow.id?qaRow:row,terminalVerified:()=>true},
    artifacts:{db:sqlite,exact:(_runId:string,ref:{artifactId:string})=>{
      if(baseline==='design'&&ref.artifactId===target.artifactId)return design;
      if(ref.artifactId!==defectRef.artifactId)return artifact;
      if(linked==='replaced-defect')throw Error('旧产物');
      return defect;
    },assertInputsCurrent:vi.fn(),owner:()=>{
      if(problem==='preflight-owner')throw Error(failure);
      return {id:row.work_id};
    },content},
    evidence:{forAttempt:()=>experiment?[{attemptId:row.id,workRunId:row.work_run_id,source,createdAt:1,
      operationRef:experiment.originalOperationId,proof:experiment}]:registered()?[registered()]:[],get:()=>registered()},
    quality:{assertSoftwareReportAccess:reviewAccess},
    approvals:{forAttempt:(attempt:{id:string})=>attempt.id===qaRow.id?[baselineApproval]:[approval],repairForBaseline:()=>restore?fixedApproval:undefined},
    git:{historicalSource:()=>{
      if((problem==='preflight-candidate'&&checks===1)||(problem==='ready-candidate'&&checks===2))throw Error(failure);
      const changed=(problem==='preflight-mismatch'&&checks===1)||(problem==='ready-mismatch'&&checks===2);
      return {before:linked==='wrong-base'?{...original,tree:'6'.repeat(40)}:original,after:{commit,tree:changed?'e'.repeat(40):sourceTree}};
    }},
  } as never);
  const perform=(raw:unknown=input)=>authority.verify(source,raw,new AbortController().signal);
  const rows=()=>db.prepare('SELECT id,kind,causation_id,payload_json FROM bot_work_events ORDER BY seq').all();
  const closed=()=>{
    const [started,finished,...extra]=rows();
    expect(extra).toEqual([]);
    expect(started.kind).toBe('software-verification-started');
    expect(finished.kind).toBe('software-verification-finished');
    expect(finished.causation_id).toBe(started.id);
    return JSON.parse(String(finished.payload_json));
  };
  const resolve=(ref:string)=>authority.resolve({...actor,workRunId:row.work_run_id,memberId:row.member_id} as never,row as never,ref);
  const reproduce=async(register=true)=>{
    const receipt=await authority.verify(qa,{attemptId:qaRow.id,clientRequestId:'original-qa-reproduction',baselineTarget,check:baselineCheck},new AbortController().signal);
    qaOperation=receipt.operationRef;
    qaProof=authority.resolve({...qa,workRunId:qaRow.work_run_id,memberId:qaRow.member_id} as never,qaRow as never,qaOperation);
    if(linked==='unverified-source')qaProof={...qaProof,originalDigest:'0'.repeat(64)};
    qaRegistered=register;
    return receipt;
  };
  return {db,perform,rows,closed,runner,content,proofId,resolve,verifyMissing,missing,row,artifact,input,gitTrees,
    design,reviewAccess,registerExperiment:(ref:string)=>{experiment=resolve(ref);},
    reviewerReport:(operationRef?:string)=>authority.readReport(qa,{attemptId:qaRow.id,target,operationRef}),
    reviewerBaseline:(operationRef:string)=>authority.readReport(qa,{attemptId:qaRow.id,baselineTarget:planTarget,operationRef}),
    reproduce,dropRegistration:()=>{qaRegistered=false;},changeBaselineTree:()=>{baselineTree='e'.repeat(40);},
    changeRepairApproval:()=>{fixedApproval={...fixedApproval,digest:'0'.repeat(64)};},
    readReport:(operationRef:string)=>authority.readReport(source,{attemptId:row.id,baselineTarget:planTarget,operationRef}),
    readRestoration:(operationRef:string)=>authority.readReport(source,{attemptId:row.id,target,operationRef,reportKind:'restoration'}),
    changeRetainedTree:()=>{sourceTree='f'.repeat(40);},
    dispose:()=>{db.close();rmSync(root,{recursive:true,force:true});}};
}

it.each(['valid','wrong-base','wrong-role','wrong-output','wrong-run','unregistered','replaced-defect','unverified-source'] as const)(
  'R28 binds the original independent reproduction to the exact authored candidate (%s)',async scenario=>{
    const f=fixture('pass',undefined,true,false,scenario);
    try{
      const original=await f.reproduce(scenario!=='unregistered');
      expect(original.status).toBe('pass');
      const current=await f.perform(),proof=f.resolve(current.operationRef);
      expect(current.status).toBe('pass');
      const fact=proof.observations.find(observation=>observation.changeFact==='ordinary-bug-reproduction');
      if(scenario==='valid'){
        expect(fact).toMatchObject({target:f.artifact.ref,status:'pass'});
        expect(fact?.detail).toContain(original.operationRef);
        f.changeBaselineTree();
        expect(()=>f.resolve(current.operationRef)).toThrow('复现');
        f.dropRegistration();
        expect(()=>f.resolve(current.operationRef)).toThrow('复现');
      }else expect(fact).toBeUndefined();
      expect(await f.perform()).toMatchObject({status:'pass',duplicate:true});
      expect(f.runner).toHaveBeenCalledTimes(2);
    }finally{f.dispose();}
  });

it('R28 does not add reproduction to an already issued candidate receipt',async()=>{
  const f=fixture('pass',undefined,true,false,'valid');
  try{
    const candidate=await f.perform(),proof=f.resolve(candidate.operationRef);
    await f.reproduce();
    expect(f.resolve(candidate.operationRef)).toEqual(proof);
    expect(proof.observations.some(o=>o.changeFact==='ordinary-bug-reproduction')).toBe(false);
    expect((await f.perform()).duplicate).toBe(true);
    expect(f.runner).toHaveBeenCalledTimes(2);
  }finally{f.dispose();}
});

it.each(['pass','fail','detector-changed','runner-unavailable'] as const)('R28 checks the repaired candidate with the same sealed independent detector (%s)',async scenario=>{
  const f=fixture('pass',undefined,true,false,'valid',scenario);
  try{
    await f.reproduce();
    const receipt=await f.perform(),proof=f.resolve(receipt.operationRef);
    expect(receipt.status).toBe('pass');
    const repair=JSON.parse(String(f.rows().at(-1)?.payload_json)).repair;
    const fact=proof.observations.find(o=>o.changeFact==='ordinary-bug-restoration');
    if(scenario==='pass'||scenario==='fail'){
      expect(repair).toMatchObject({status:scenario,report:{id:expect.any(String)}});
      expect(fact).toMatchObject({status:scenario,target:f.artifact.ref});
      expect(fact?.detail).toContain(repair.report.id);
      const page=f.readRestoration(receipt.operationRef);
      if(!('base64' in page)||!page.base64)throw Error('Missing exact restoration report');
      const report=JSON.parse(Buffer.from(page.base64,'base64').toString());
      expect(report.snapshot).toMatchObject({commit,tree});
      expect(report.cases[0].status).toBe(scenario);
      f.changeRepairApproval();
      expect(()=>f.resolve(receipt.operationRef)).toThrow('配方');
    }else{
      expect(repair).toEqual({status:'blocked',report:null,reason:scenario==='detector-changed'?'detector-changed':'runtime-dependency-missing'});
      expect(fact).toBeUndefined();
      expect(()=>f.readRestoration(receipt.operationRef)).toThrow('原件');
    }
    expect(f.gitTrees).toHaveBeenCalledTimes(2);
    expect(await f.perform()).toMatchObject({status:'pass',duplicate:true});
    expect(f.runner).toHaveBeenCalledTimes(scenario==='detector-changed'?2:3);
  }finally{f.dispose();}
});

for(const kind of ['ordinary-bug-baseline','design-experiment'] as const){
  it.each(['pass','fail','incomplete','blocked'] as const)(kind==='design-experiment'?'A098 records an independent design experiment on the frozen tree (%s)':'R28 records independent original Git reproduction without a candidate (%s)',async control=>{
    const f=fixture(control,undefined,false,kind==='design-experiment'?'design':true);
    try{
      await expect(f.perform({...f.input,baselineTarget:{node:{itemId:'other'},outputKey:'impl'}})).rejects.toThrow('唯一获准');
      const other=kind==='design-experiment'?'ordinary-bug-baseline':'design-experiment';
      await expect(f.perform({...f.input,check:{kind:other,key:'reproduce'}})).rejects.toThrow('唯一获准');
      expect(f.rows()).toHaveLength(0);
      const receipt=await f.perform(),proof=f.resolve(receipt.operationRef);
      const expected=control==='incomplete'?'unknown':control;
      expect(receipt).toMatchObject({status:expected,settled:true,duplicate:false});
      expect(proof.observations).toEqual([expect.objectContaining({kind,key:'reproduce',
        target:null,status:expected,changeFact:null})]);
      expect(await f.perform()).toMatchObject({duplicate:true,operationRef:receipt.operationRef});
      expect(f.runner).toHaveBeenCalledTimes(1);
      if(control==='pass'||control==='fail'){
        const page=f.readReport(receipt.operationRef);
        expect(page).toMatchObject({operationRef:receipt.operationRef,nextOffset:null});
        if(!('base64' in page)||!page.base64)throw Error('missing original report bytes');
        expect(JSON.parse(Buffer.from(page.base64,'base64').toString()).snapshot).toMatchObject({commit,tree});
      }
      f.changeRetainedTree();
      expect(()=>f.resolve(receipt.operationRef)).toThrow('基线');
    }finally{f.dispose();}
  });
}

it.each([
  ['pass',true,'pass'],['fail',true,'fail'],['incomplete',true,null],['blocked',true,null],['pass',false,null],
] as const)('R28 issues an ordinary Bug author fact only from a complete, approved current result (%s, %s)',async (problem,approved,expected)=>{
  const f=fixture(problem,undefined,approved);
  try{
    const receipt=await f.perform(),proof=f.resolve(receipt.operationRef);
    expect(proof.observations[0]).toMatchObject({kind:'author-self-test',target:f.artifact.ref,status:receipt.status});
    const classification=proof.observations.filter(observation=>observation.kind==='change-fact');
    if(expected){
      expect(classification).toEqual([expect.objectContaining({kind:'change-fact',target:f.artifact.ref,status:expected,
        changeFact:'ordinary-bug-author-self-test'})]);
      f.changeRetainedTree();
      expect(()=>f.resolve(receipt.operationRef)).toThrow('Git');
    }else expect(classification).toEqual([]);
    expect((await f.perform()).duplicate).toBe(true);
    expect(f.runner).toHaveBeenCalledTimes(1);
  }finally{f.dispose();}
});

it.each([['pass','missing'],['pass','present'],['fail','missing'],['incomplete','missing'],['blocked','missing']] as const)(
  'A043 retains a distinct future-dependency observation only after verified absence and local success (%s, %s)',async(problem,dependency)=>{
    const f=fixture(problem,dependency);
    try {
      const receipt=await f.perform(),proof=f.resolve(receipt.operationRef);
      expect(proof.observations[0]).toMatchObject({kind:'author-self-test',key:'self',status:receipt.status});
      if(problem==='pass'&&dependency==='missing'){
        expect(proof.observations.slice(1)).toEqual([expect.objectContaining({kind:'validation-deferred',key:'later',
          status:'blocked',target:f.artifact.ref,deferredMissing:f.missing})]);
      }else expect(proof.observations).toHaveLength(1);
      expect((await f.perform()).duplicate).toBe(true);
      expect(f.resolve(receipt.operationRef)).toEqual(proof);
      expect(f.verifyMissing).toHaveBeenCalledTimes(problem==='pass'?1:0);
      if(problem==='pass')expect(f.verifyMissing).toHaveBeenCalledWith(f.row,f.artifact,['service.txt']);
      expect(f.runner).toHaveBeenCalledTimes(1);
    } finally {f.dispose();}
  });

const preflight: Stage[]=['before-run-check','preflight-candidate','preflight-mismatch','root-ready',
  'ready-actor','ready-candidate','ready-mismatch','preflight-owner'];
const stages: Stage[]=[...preflight,'runner','report-validation','after-run-check',
  'content-prepare','final-check','content-register','receipt-write'];
it.each(stages)('retains only a bounded %s stage on an original unknown without a report',async stage=>{
  const f=fixture(stage);
  try {
    const first=await f.perform();
    expect(first).toMatchObject({status:'unknown',settled:true,duplicate:false});
    const end=f.closed();
    expect(JSON.stringify(f.rows())).not.toContain(failure);
    const calls=preflight.includes(stage)?0:1;
    expect(f.runner).toHaveBeenCalledTimes(calls);
    if(['final-check','content-register','receipt-write'].includes(stage)){
      expect(f.content.abort).toHaveBeenCalledExactlyOnceWith(f.proofId);
      expect(f.content.register).toHaveBeenCalledTimes(stage==='final-check'?0:1);
    }else{
      expect(f.content.abort).not.toHaveBeenCalled();
      expect(f.content.register).not.toHaveBeenCalled();
    }
    expect(await f.perform()).toMatchObject({operationRef:first.operationRef,status:'unknown',settled:true,duplicate:true});
    expect(f.closed()).toEqual(end);
    expect(f.runner).toHaveBeenCalledTimes(calls);
    expect(end).toEqual({intentDigest:expect.stringMatching(/^[a-f0-9]{64}$/),status:'unknown',report:null,failureStage:stage});
  } finally {f.dispose();}
});

it.each([
  ['pass','pass',true],['fail','fail',true],['incomplete','unknown',true],['blocked','blocked',false],
] as const)('keeps the existing %s outcome without a failure stage',async (scenario,status,wroteReport)=>{
  const f=fixture(scenario);
  try {
    const first=await f.perform(),e=f.closed();
    expect(first).toMatchObject({status,settled:true});
    expect(e.status).toBe(status);
    expect(e).not.toHaveProperty('failureStage');
    if(wroteReport)expect(e.report).toEqual({id:expect.any(String),digest:expect.stringMatching(/^[a-f0-9]{64}$/),bytes:expect.any(Number)});
    else expect(e).toMatchObject({report:null,blockedReason:'isolation-not-proven'});
    expect(f.content.register).toHaveBeenCalledTimes(wroteReport?1:0);
    expect(f.content.abort).not.toHaveBeenCalled();
    expect(f.runner).toHaveBeenCalledTimes(1);
  } finally {f.dispose();}
});

it('reads a legacy unknown from the original key without starting another verifier',async()=>{
  const f=fixture('runner');
  try {
    const first=await f.perform();
    f.db.prepare("UPDATE bot_work_events SET payload_json=json_remove(payload_json,'$.failureStage') WHERE kind='software-verification-finished'").run();
    expect(await f.perform()).toMatchObject({operationRef:first.operationRef,status:'unknown',settled:true,duplicate:true});
    expect(f.closed()).not.toHaveProperty('failureStage');
    expect(f.runner).toHaveBeenCalledTimes(1);
  } finally {f.dispose();}
});


it('A098 binds read-only experiment pages to the reviewed design and its original registered evidence',async()=>{
  const f=fixture('pass',undefined,false,'design');
  try{
    const {operationRef}=await f.perform();
    expect(()=>f.reviewerBaseline(operationRef)).toThrow();
    expect(()=>f.reviewerReport(operationRef)).toThrow();
    f.registerExperiment(operationRef);
    expect(f.reviewerReport(operationRef)).toEqual(f.readReport(operationRef));
    expect(f.reviewerReport()).toMatchObject({reports:[{operationRef,status:'pass'}]});
    f.reviewAccess.mockImplementationOnce(()=>{throw Error('not the designated reviewer');});
    expect(()=>f.reviewerReport(operationRef)).toThrow('not the designated reviewer');
    expect(()=>f.reviewerReport('software-check:'+randomUUID())).toThrow('原实验收据');
    f.design.source={...f.design.source,turnId:randomUUID()};
    expect(()=>f.reviewerReport(operationRef)).toThrow('原实验收据');
    f.design.source=f.artifact.source;
    f.design.createdAt=0;
    expect(()=>f.reviewerReport(operationRef)).toThrow();
    f.design.createdAt=Number.MAX_SAFE_INTEGER;
    f.changeRetainedTree();
    expect(()=>f.reviewerReport(operationRef)).toThrow('基线');
    expect(f.reviewerReport()).toEqual({reports:[]});
    expect(f.runner).toHaveBeenCalledTimes(1);
  }finally{f.dispose();}
});
