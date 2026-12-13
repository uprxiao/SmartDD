import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { botCanonicalDigest } from './content-store';
import { SoftwareEvidenceAuthority } from './software-evidence-authority';
import { SoftwareVerificationBlocked } from './software-test-runner';
import { runApprovedSoftwareVerification } from './software-verification-runtime';

vi.mock('./software-verification-runtime', async importOriginal => ({
  ...await importOriginal<typeof import('./software-verification-runtime')>(),
  runApprovedSoftwareVerification: vi.fn(),
}));

const failure = 'private synthetic error detail must never be persisted';
const hash = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const commit = 'a'.repeat(40), tree = 'b'.repeat(40), environmentDigest = 'c'.repeat(64);
const check = {kind:'author-self-test',key:'self'};
type Stage = 'before-run-check'|'root-ready'|'runner'|'report-validation'|'after-run-check'
  |'content-prepare'|'final-check'|'content-register'|'receipt-write';
type Control = 'pass'|'fail'|'incomplete'|'blocked';

function fixture(problem: Stage | Control, dependency?:'missing'|'present') {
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
  const row = {id:randomUUID(),work_id:randomUUID(),work_run_id:randomUUID(),member_id:randomUUID(),
    agent_task_id:source.taskId,agent_run_id:source.runId,agent_turn_id:source.turnId,contract_digest:'d'.repeat(64)};
  const target = {artifactId:randomUUID(),versionId:randomUUID(),ordinal:1,digest:'e'.repeat(64)};
  const workspaceId = randomUUID();
  db.prepare("INSERT INTO agent_workspaces VALUES(?,?,?,'ready')").run(workspaceId,source.taskId,root);
  const artifact = {nodeKey:'author',outputKey:'impl',attemptId:row.id,authorId:row.member_id,source,inputs:[],ref:target,
    template:{kind:'implementation',version:1},gitProof:{workspaceId,commitSha:commit}};
  const input = {attemptId:row.id,clientRequestId:'original-software-check',target,check};
  const recipe = {node:'/private/synthetic/node',executableDigest:'1'.repeat(64),libraries:[],entry:'verify.mjs',
    requiredFiles:[],cases:[{id:'AC1',stdin:'',args:[],expectedExitCode:0,expectedStdout:'ok\n',expectedStderr:''}]};
  const facts=lstatSync(root,{bigint:true});
  const approval = {id:randomUUID(),digest:'2'.repeat(64),environment:{digest:environmentDigest},
    repository:{path:root,device:String(facts.dev),inode:String(facts.ino)},
    approval:{target:{node:{itemId:'author'},outputKey:'impl'},check,recipe,
      projectId:randomUUID(),teamId:randomUUID()}};
  const missing=[{path:'service.txt',producer:{node:{itemId:'future'},outputKey:'out'}}];
  const validation=[check,{key:'later',defer:{authoredOutputKey:'impl',missing}},
    {key:'another',defer:{authoredOutputKey:'different',missing}}];
  const verifyMissing=vi.fn(()=>{if(dependency!=='missing')throw Error('File exists');});
  let checks=0;
  const current = () => {
    checks++;
    if((problem==='before-run-check'&&checks===1)||(problem==='after-run-check'&&checks===3)||
       (problem==='final-check'&&checks===4))throw Error(failure);
    return {actor,row,current:{node:{contract:{task:{validation}}}}};
  };
  const runner=vi.mocked(runApprovedSoftwareVerification);
  runner.mockReset().mockImplementation(async()=>{
    if(problem==='runner')throw Error(failure);
    if(problem==='blocked')throw new SoftwareVerificationBlocked('isolation-not-proven');
    const ok=problem!=='fail',stdout=ok?'ok\n':'wrong\n';
    const cases=problem==='incomplete'?[]:[{id:'AC1',exitCode:ok?0:1,stdout:Buffer.from(stdout).toString('base64'),
      stderr:'',status:ok?'pass' as const:'fail' as const,stdoutDigest:hash(stdout),stderrDigest:hash('')}];
    return {snapshot:{commit,tree:problem==='report-validation'?'0'.repeat(40):tree,contentsDigest:hash('source'),
        repositoryIdentityDigest:hash('repo'),workspaceIdentityDigest:hash('checkout')},
      recipeDigest:botCanonicalDigest(recipe),runtimeDigest:hash('runtime'),runtimeVersion:'v24.24.0',environmentDigest,
      command:'node-permission-macos-seatbelt' as const,startedAt:1,endedAt:2,complete:problem!=='incomplete',cases,
      isolation:{snapshotWritable:false as const,originalReadable:false as const,scratchRoundTrip:true as const,tcpLoopbackDenied:true as const}};
  });
  const proofId=randomUUID();
  const content={
    prepare:vi.fn((_owner:unknown,items:{bytes:Buffer}[])=>{
      if(problem==='content-prepare')throw Error(failure);
      return {operationId:proofId,objects:[{ref:{id:randomUUID(),digest:hash(items[0].bytes),bytes:items[0].bytes.length}}]};
    }),
    register:vi.fn(()=>{if(problem==='content-register')throw Error(failure);}),
    read:()=>content.prepare.mock.calls[0][1][0].bytes,
    abort:vi.fn(),
  };
  const authority = new SoftwareEvidenceAuthority({
    verifyMissing:dependency?verifyMissing:undefined,
    root:verificationRoot,attempts:{activate:()=>({actor,row}),verifyActor:current,inputs:()=>[]},
    artifacts:{db:sqlite,exact:()=>artifact,assertInputsCurrent:vi.fn(),owner:()=>({id:row.work_id}),content},
    approvals:{forAttempt:()=>[approval]},git:{historicalSource:()=>({after:{commit,tree}})},
  } as never);
  const perform=()=>authority.verify(source,input,new AbortController().signal);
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
  return {db,perform,rows,closed,runner,content,proofId,resolve,verifyMissing,missing,row,artifact,dispose:()=>{db.close();rmSync(root,{recursive:true,force:true});}};
}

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

const stages: Stage[]=['before-run-check','root-ready','runner','report-validation','after-run-check',
  'content-prepare','final-check','content-register','receipt-write'];
it.each(stages)('retains only a bounded %s stage on an original unknown without a report',async stage=>{
  const f=fixture(stage);
  try {
    const first=await f.perform();
    expect(first).toMatchObject({status:'unknown',settled:true,duplicate:false});
    const end=f.closed();
    expect(JSON.stringify(f.rows())).not.toContain(failure);
    const calls=['before-run-check','root-ready'].includes(stage)?0:1;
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
