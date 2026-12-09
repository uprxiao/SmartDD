import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { openElectron, pause } from '../../prep-fef791bc6/electron-harness.mjs';
import { redirectHome } from '../../prep-fef791bc6/home-redirect-main.mjs';
import { npmIsolation } from '../a20-queued-and-preparing/git-fixture.mjs';
import { backgroundFiles, childFile, dirtyFile, gitRead, newDirtyFile, parentWrite, projectName, relativeCwd, roleTitle,
  secondFile, setupFixture, verifyWorktree } from './fixture.mjs';
import { createFlow, input, modelIds } from './protocol.mjs';

const base='/private/tmp/willyou-m14-stage6.WRvdST';
const [out,commit,asar,axis='maven']=process.argv.slice(2);
const bundle=join(base,'package/mac-arm64/WillYou.app/Contents'), executable=process.env.M14_ACCEPTANCE_APP;
const cli=process.env.M14_SMOKE_CLAUDE, reader=join(bundle,'Resources/native/willyou-process-identity');
const sha=path=>createHash('sha256').update(readFileSync(path)).digest('hex');
assert.match(out??'',/^\/private\/tmp\/willyou-m14-stage6\.WRvdST\/g03\/attempt-[0-9]+$/);
assert.match(commit??'',/^[0-9a-f]{40}$/);assert.match(asar??'',/^[0-9a-f]{64}$/);
assert(['maven','npm','npm-fail','detached'].includes(axis));
assert.equal(process.cwd(),join(base,'source'));
assert.equal(executable,join(bundle,'MacOS/WillYou'));assert.equal(realpathSync(executable),executable);
assert.equal(realpathSync(reader),reader);
assert.match(cli??'',/^\/Users\/[^/]+\/\.local\/share\/claude\/versions\/2\.1\.326$/);
assert.equal(realpathSync(cli),cli);
assert.equal(readFileSync(join(base,'source-commit.txt'),'utf8').trim(),commit);
assert.equal(sha(join(bundle,'Resources/app.asar')),asar);
mkdirSync(out,{mode:0o700});
const root=realpathSync(mkdtempSync(join(out,'runtime-'))),home=join(root,'home'),data=join(root,'data');
mkdirSync(home,{mode:0o700});mkdirSync(data,{mode:0o700});
const env={HOME:home,CODEX_HOME:join(home,'.codex'),CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:root,
  XDG_CONFIG_HOME:join(home,'.config'),XDG_DATA_HOME:join(home,'.local/share'),XDG_CACHE_HOME:join(home,'.cache'),
  GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',ENABLE_TOOL_SEARCH:'false',
  NO_PROXY:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1'};
const origin='http://127.0.0.1:3425';
Object.assign(env,npmIsolation(root),{COREPACK_ENABLE_NETWORK:'0',YARN_ENABLE_NETWORK:'0'});
const result={sourceCommit:commit,asar,candidate:executable,axis,actions:[],requests:[],passed:false,
  layer:'A real packaged App, local native Claude and Codex with synthetic loopback responses'};
let app,appTrusted=false,phase='fixture and private app',flow,fixture,parent,project;
const selected=selector=>'document.querySelector('+JSON.stringify(selector)+')';
const state=id=>app.invoke('agentTasks.snapshot',id);
const relations=id=>app.invoke('agentTasks.relations',id);
const models=Object.values(modelIds);
function providerResponse(res,protocol,model,{answer,call}){
  res.writeHead(200,{'content-type':'text/event-stream'});
  const event=(type,value)=>res.write(`event: ${type}\ndata: ${JSON.stringify({type,...value})}\n\n`);
  if(protocol==='claude'){
    event('message_start',{message:{id:'msg_'+randomUUID(),type:'message',role:'assistant',model,content:[],stop_reason:null,
      usage:{input_tokens:1,output_tokens:0}}});
    event('content_block_start',{index:0,content_block:call?
      {type:'tool_use',id:call.callId,name:call.tool.name,input:{}}:{type:'text',text:''}});
    event('content_block_delta',{index:0,delta:call?{type:'input_json_delta',partial_json:JSON.stringify(call.args)}:{type:'text_delta',text:answer}});
    event('content_block_stop',{index:0});
    event('message_delta',{delta:{stop_reason:call?'tool_use':'end_turn'},usage:{output_tokens:1}});
    event('message_stop',{});
  }else{
    const id='resp_'+randomUUID();
    const item=call?{id:'fc_'+randomUUID(),type:'function_call',call_id:call.callId,...(call.tool.namespace?{namespace:call.tool.namespace}:{}),
      name:call.tool.name,arguments:JSON.stringify(call.args),status:'completed'}:
      {id:'msg_'+randomUUID(),type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:answer,annotations:[]}]};
    event('response.created',{response:{id,status:'in_progress',output:[]}});
    event('response.output_item.added',{output_index:0,item:{...item,status:'in_progress'}});
    if(!call)event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:answer});
    event('response.output_item.done',{output_index:0,item});
    event('response.completed',{response:{id,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}});
  }
  res.end();
}
const server=createServer(async(req,res)=>{
  try{
    if(req.method==='GET'&&req.url?.endsWith('/models')){
      res.writeHead(200,{'content-type':'application/json'});
      res.end(JSON.stringify({data:models.map(id=>({id}))}));
      return;
    }
    const protocol=req.url?.includes('/messages')?'claude':req.url?.includes('/responses')?'codex':null;
    if(req.method!=='POST'||!protocol){res.statusCode=404;res.end();return;}
    let size=0;const chunks=[];
    for await(const chunk of req){size+=chunk.length;assert(size<4*1024*1024);chunks.push(chunk);}
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const request={at:Date.now(),protocol,model:body.model,bytes:size};
    result.requests.push(request);
    assert(models.includes(body.model),'unrecognized private model: '+body.model);
    const action=await flow.next(protocol,body);
    Object.assign(request,{type:action.type,tool:action.call?.tool.name??null,callId:action.call?.callId??null,answeredAt:Date.now()});
    if(!res.destroyed)providerResponse(res,protocol,body.model,action);
  }catch(error){
    result.serverError=String(error.stack??error);
    if(!res.headersSent)res.statusCode=500;
    res.end();
  }
});

async function until(fn,label,timeout=35000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
    if(result.serverError)throw Error(result.serverError);
    const value=await fn();if(value)return value;
    await pause(95);
  }
  throw Error('Timed out: '+label);
}
async function click(selector,text=null){
  const list=`[...document.querySelectorAll(${JSON.stringify(selector)})]`;
  const wanted=text===null?list:`${list}.filter(node=>node.innerText.includes(${JSON.stringify(text)}))`;
  const hit=`(() => {const nodes=${wanted},node=nodes.length===1&&nodes[0];if(!node||node.disabled)return null;
    node.scrollIntoView({block:'nearest',inline:'nearest'});const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    return r.width&&r.height&&node.contains(document.elementFromPoint(x,y))?{x,y}:null;})()`;
  await app.waitFor('Boolean('+hit+')',11000);
  const point=await app.evaluate(hit);assert(point);
  await app.cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...point});
  for(const type of ['mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1});
  result.actions.push({selector,text,...point});
}
async function open(task){
  const row=`[data-testid="sidebar-agent-task"][data-task-id="${task.taskId}"]`;
  await app.waitFor('Boolean('+selected(row)+')',18000,{navigation:true});
  await click(row);
  await app.waitFor(selected('.agent-task-head h1')+'?.textContent==='+JSON.stringify(task.title),15000);
}
async function send(text){
  const editor='.agent-composer textarea';
  await click(editor);
  await app.cdp('Input.insertText',{text});
  assert.equal(await app.evaluate(selected(editor)+'?.value'),text);
  await click('.agent-composer button[type="submit"]');
}
function sql(query,args=[]){
  const db=join(data,'smartdd.db');assert.equal(realpathSync(db),db);
  const py='import sqlite3,json,pathlib,sys;c=sqlite3.connect(pathlib.Path(sys.argv[1]).as_uri()+"?mode=ro",uri=True);c.row_factory=sqlite3.Row;print(json.dumps([dict(r) for r in c.execute(sys.argv[2],json.loads(sys.argv[3]))]))';
  return JSON.parse(execFileSync('/usr/bin/python3',['-c',py,db,query,JSON.stringify(args)],{encoding:'utf8',timeout:10000}));
}

async function setup() {
  fixture=setupFixture(root,env,axis==='detached'?'maven':axis,axis==='detached');
  result.fixture={repo:fixture.repo,cwd:fixture.cwd,base:fixture.base,dirty:fixture.dirty,
    outsideFixture:fixture.unmanaged,expectedBranch:fixture.expectedBranch};
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(3425,'127.0.0.1',resolve);
  });
  phase='verify exact isolated WillYou candidate and actual native programs';
  const boot={};
  app=await openElectron({executable,userData:data,env,inspectMain:true,startupMainHook:async info=>Object.assign(boot,await redirectHome({...info,home}))});
  const identity=await app.mainEvaluate(`(() => {const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    return [E.app.isPackaged,E.app.getPath('userData'),E.app.getPath('home'),process.env.HOME,process.execPath,process.pid]})()`);
  assert.deepEqual(identity,[true,data,home,home,executable,app.processId]);
  appTrusted=true;
  result.app={pid:app.processId,boot,identity};
  await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await app.invoke('agents.refreshTools');
  const custom=await app.invoke('agents.customToolPath','claude',cli);
  assert(custom.tool?.installed&&custom.tool.version==='2.1.326');
  const tools=await app.invoke('agents.tools');
  const codex=tools.find(t=>t.kind==='codex'&&t.installed&&t.version==='0.169.0');
  assert(codex);
  const provider=await app.invoke('agents.saveProvider',{name:'A66 isolated loopback',preset:'magpie',
    endpoints:{responses:origin+'/v1',anthropic:origin+'/'},models:models.map(id=>({id,name:id}))});
  const profiles={};
  for(const [kind,tool,ownModels,byDefault] of [
    ['claude',custom.tool,[modelIds.parent,modelIds.first],true],
    ['codex',codex,[modelIds.second],false],
  ]) {
    const saved=await app.invoke('agents.save',{name:'A66 '+kind,toolId:tool.id,source:'provider',
      providerId:provider.id,models:ownModels,defaultModel:ownModels[0],isDefault:byDefault});
    profiles[kind]=saved.id;
  }
  project=await app.invoke('projects.create',{name:projectName,aliases:[],description:'',rulesPath:null},
    [{label:'private repository subdirectory',path:fixture.cwd}]);
  const title='A66 actual isolated parent from packages/web';
  const created=await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd:fixture.cwd,title,
    profileId:profiles.claude,model:modelIds.parent,tier:'ask'});
  parent={taskId:created.taskId,title};
  flow=createFlow({profiles,cwd:fixture.cwd,base:fixture.base,unmanaged:fixture.unmanaged,getWorktree:async role=>{
    const row=await until(()=>{
      const receipt=flow.state.receipts[role];
      return receipt&&workspaceRow(receipt.childTaskId);
    },'native child only runs after its exact worktree is registered');
    assert.equal(row.state,'ready');
    const mapped=verifyWorktree(row,{...fixture,home,projectId:project.id,expectedBranch:
      role==='first'?fixture.expectedBranch:fixture.expectedBranch+'-2'});
    return {root:row.path,work:mapped};
  }});
  await click('[data-testid="nav-settings"]');
  const toggle='[data-testid="m14-toggle"]';
  if(!await app.evaluate('Boolean('+selected(toggle)+')'))await click('.settings-nav button.nav-row','常规');
  if(!await app.evaluate(selected(toggle)+'?.innerText.includes("已开启")'))await click(toggle);
  await app.waitFor(selected(toggle)+'?.innerText.includes("已开启")',10000);
  await click('[data-testid="nav-home"]');
  await open(parent);
  assert.equal((await state(parent.taskId)).cwd,fixture.cwd);
  await click('[data-testid="agent-delegation-toggle"]');
  await app.waitFor(selected('[data-testid="agent-delegation-toggle"]')+'?.getAttribute("aria-pressed")==="true"',10000);
}

const workspaceRow=id=>sql('SELECT * FROM agent_workspaces WHERE child_task_id=?',[id])[0];
const parentRun=id=>sql('SELECT run_id,pid,process_started_at FROM capability_runs WHERE run_id=?',[id])[0];
const originalTurn=(id,text)=>sql("SELECT turn_id,run_id,native_turn_id,status FROM agent_turns WHERE task_id=? AND json_extract(input_ref,'$.text')=?",[id,text])[0];
const attemptFor=id=>sql('SELECT a.attempt_id,a.child_turn_id,a.notified_at,a.commit_range,d.delivery_state FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id WHERE d.child_task_id=? ORDER BY a.ordinal DESC LIMIT 1',[id])[0];
const noticesFor=id=>sql("SELECT item_id, json_extract(payload_ref,'$.attemptId') AS attemptId,json_extract(payload_ref,'$.status') AS status FROM agent_items WHERE task_id=? AND type='notification' AND json_extract(payload_ref,'$.childTaskId')=?",[parent.taskId,id]);
const provenanceFor=id=>sql('SELECT commit_sha,workspace_id,attempt_id,intent_id,kind FROM agent_commit_provenance WHERE workspace_id=?',[id]);
const approval='.agent-request-options button:is([aria-label="批准"],[aria-label*="批准一次"])';
const nativeProof=id=>JSON.parse(execFileSync(reader,[String(id)],{encoding:'utf8',timeout:3000}));

async function approveOwned(task, marker, strict=false) {
  const request=(await state(task.taskId)).requests.find(q=>q.class==='native'&&q.kind==='command_approval'&&q.origin.taskId===task.taskId);
  if(!request||result.approved?.some(q=>q.id===request.requestId))return;
  assert(JSON.stringify(request.payload).includes(marker),'refuse unrelated native command approval');
  if(strict)assert(JSON.stringify(request.payload).includes('pwd -P'));
  await click(approval);
  await click('.agent-request .agent-confirm-choice');
  (result.approved??=[]).push({id:request.requestId,origin:request.origin});
}

function releaseBackground(path) {
  const expected=join(home,'.willyou/worktrees')+'/';
  assert(path.startsWith(expected)&&realpathSync(path)===path);
  const release=join(path,backgroundFiles.release);
  if(!existsSync(release))writeFileSync(release,'A66 RELEASE\n',{mode:0o600,flag:'wx'});
}

function checkDependencies(workspace,mapped) {
  const deps=JSON.parse(workspace.deps_result);
  if(axis==='npm'||axis==='npm-fail') {
    assert.equal(deps.command,'npm');
    assert.deepEqual(deps.args,['ci']);
    assert.equal(deps.cwd,mapped);
    assert.equal(deps.state,axis==='npm'?'installed':'failed');
    if(axis==='npm')
      assert(readFileSync(join(mapped,'node_modules/a66-tiny-only/index.js'),'utf8').includes('A66_LOCAL_DEPENDENCY'));
    else assert(deps.detail.includes('A66_CONTROLLED_DEPENDENCY_FAILURE'));
  } else {
    assert.equal(deps.state,'skipped');
    assert(deps.reason.includes('Maven'));
    assert(existsSync(join(mapped,'pom.xml')));
  }
  assert(!existsSync(join(fixture.cwd,'node_modules')));
  return deps;
}

async function execute() {
  const s=flow.state;
  const gitAt=(cwd,...args)=>gitRead(cwd,args,fixture.gitEnv);
  phase='real native parent delegates twice while remaining in the original round';
  await send(input.parent);
  await until(()=>s.parentPhase==='held-before-parent-write'&&s.stage.second==='held',
    'both actual worktree receipts and both native child entry paths');
  const original=originalTurn(parent.taskId,input.parent);
  assert.equal(original.status,'started');
  const owner=parentRun(original.run_id);
  assert.equal(nativeProof(owner.pid).startedAt,owner.process_started_at);
  assert.equal(s.receipts.first.baseCommit,fixture.base);
  assert.equal(s.receipts.second.baseCommit,fixture.base);
  assert.notEqual(s.receipts.first.childTaskId,s.receipts.second.childTaskId);
  assert.notEqual(s.receipts.first.delegationId,s.receipts.second.delegationId);
  const [first,second]=Object.values(s.receipts).map(x=>({taskId:x.childTaskId,title:roleTitle}));
  const family=await relations(parent.taskId);
  assert.equal(family.childrenTotal,2);
  assert.equal(sql('SELECT count(*) AS count FROM agent_delegations WHERE parent_task_id=?',[parent.taskId])[0].count,2);
  assert.deepEqual(sql('SELECT path FROM agent_workspaces WHERE path=?',[fixture.unmanaged]),[]);
  assert(s.hostileReceipt);
  const [firstRow,secondRow]=[first,second].map(x=>workspaceRow(x.taskId));
  const firstCwd=verifyWorktree(firstRow,{...fixture,home,projectId:project.id});
  const secondCwd=verifyWorktree(secondRow,{...fixture,home,projectId:project.id,expectedBranch:fixture.expectedBranch+'-2'});
  result.backgroundCwd=firstCwd;
  assert((await state(first.taskId)).cwd===firstCwd);
  assert((await state(second.taskId)).cwd===secondCwd);
  assert.equal(gitAt(firstCwd,'rev-parse','HEAD'),fixture.base);
  assert.equal(gitAt(secondCwd,'rev-parse','HEAD'),fixture.base);
  result.children={first,second,firstRow,secondRow,firstCwd,secondCwd,original,owner,
    deps:[checkDependencies(firstRow,firstCwd),checkDependencies(secondRow,secondCwd)]};
  if(axis==='npm-fail') {
    assert(s.startContext.first.failure&&s.startContext.second.failure);
  }
  await app.screenshot(join(out,'01-parent-original-with-two-independent-receipts.png'));

  phase='actual Claude child foreground ended while original background writer still runs';
  await open(first);
  const startMarker=join(firstCwd,backgroundFiles.started);
  const childTurn=await until(async()=>{
    await approveOwned(first,startMarker,true);
    const attempt=attemptFor(first.taskId);
    const turn=attempt?.child_turn_id&&sql('SELECT turn_id,run_id,native_turn_id,status FROM agent_turns WHERE turn_id=?',[attempt.child_turn_id])[0];
    return s.stage.first==='foreground-returned'&&existsSync(startMarker)&&turn?.status==='completed'&&turn;
  },'actual child original native turn completes while its Bash process remains',30000);
  const pid=Number(readFileSync(startMarker,'utf8').trim());
  assert(Number.isSafeInteger(pid)&&pid>1);
  const kernel=nativeProof(pid);
  assert.equal(kernel.state,'running');
  assert.equal(kernel.pid,pid);
  assert.match(kernel.startedAt,/^darwin-proc-v1:/);
  const node=sql("SELECT run_id,node_id,json_extract(payload_ref,'$.state') state FROM agent_items WHERE task_id=? AND run_id=? AND type='subagent_status' AND node_id=?",
    [first.taskId,childTurn.run_id,s.calls.first])[0];
  assert.equal(node?.state,'running');
  const noCommitOrNotice=()=>{
    assert.equal(gitAt(firstCwd,'rev-parse','HEAD'),fixture.base);
    assert.deepEqual(provenanceFor(firstRow.workspace_id),[]);
    assert.deepEqual(noticesFor(first.taskId),[]);
    assert.equal(attemptFor(first.taskId).notified_at,null);
    assert(!existsSync(join(firstCwd,childFile)));
    assert.equal(nativeProof(pid).startedAt,kernel.startedAt);
  };
  noCommitOrNotice();
  result.backgroundBeforeRelease={childTurn,kernel,node,attempt:attemptFor(first.taskId)};
  await app.screenshot(join(out,'02-child-foreground-complete-background-writer-active.png'));

  phase='parent continues own same original turn and writes its own directory while child remains gated';
  await open(parent);
  s.parentGate.release();
  await until(async()=>{
    await approveOwned(parent,join(fixture.cwd,parentWrite),true);
    return existsSync(join(fixture.cwd,parentWrite))&&s.parentPhase==='done';
  },'actual parent native writes continue without child holding its directory');
  const finishedParent=await until(()=>{const t=originalTurn(parent.taskId,input.parent);return t?.status==='completed'&&t;},
    'original parent input completes without child history taking over');
  assert.equal(finishedParent.turn_id,original.turn_id);
  assert.equal(finishedParent.run_id,original.run_id);
  assert.equal(finishedParent.native_turn_id,original.native_turn_id);
  assert.equal(readFileSync(join(fixture.cwd,parentWrite),'utf8'),'A66_PARENT_ONLY\n');
  assert(!existsSync(join(firstCwd,parentWrite))&&!existsSync(join(secondCwd,parentWrite)));
  assert.equal(fixture.git('rev-parse','HEAD'),fixture.base);
  noCommitOrNotice();
  result.parentContinued=finishedParent;

  phase='drain the actual background writer and commit both children in their own branch only';
  releaseBackground(firstCwd);
  s.secondGate.release();
  await open(second);
  await until(async()=>{
    await approveOwned(second,join(secondCwd,secondFile),true);
    return s.stage.second==='foreground-returned'&&existsSync(join(secondCwd,secondFile));
  },'actual native Codex writes its own worktree');
  const commits=await until(()=>{
    const firstCommit=provenanceFor(firstRow.workspace_id);
    const secondCommit=provenanceFor(secondRow.workspace_id);
    return firstCommit.length&&secondCommit.length&&{firstCommit,secondCommit};
  },'host recorded both independent provenance entries',35000);
  await until(()=>nativeProof(pid).state==='stopped','actual previous background writer exited',12000);
  const changed=[[first,firstRow,firstCwd,childFile,commits.firstCommit,'A66_AFTER_BACKGROUND_RELEASE'],
    [second,secondRow,secondCwd,secondFile,commits.secondCommit,'A66_CODEX_CHILD_ONLY']];
  for(const [task,row,cwd,file,proof,content] of changed){
    assert.equal(proof.length,1);
    const [commit]=proof;
    const attempt=attemptFor(task.taskId);
    assert.equal(commit.attempt_id,attempt.attempt_id);
    assert.equal(commit.workspace_id,row.workspace_id);
    assert.equal(commit.commit_sha,gitAt(cwd,'rev-parse','HEAD'));
    assert.equal(gitAt(cwd,'rev-parse','HEAD^'),fixture.base);
    assert.equal(gitAt(cwd,'rev-list','--count',fixture.base+'..HEAD'),'1');
    assert(gitAt(cwd,'log','-1','--format=%B').split('\n').includes('WillYou-Intent: '+commit.intent_id));
    assert.equal(gitAt(cwd,'show','HEAD:'+relativeCwd+'/'+file),content);
    assert.equal(gitAt(cwd,'status','--porcelain','-uall'),'');
  }
  assert.equal(fixture.git('rev-parse','HEAD'),fixture.base);
  assert.equal(fixture.git('remote'),'');
  assert.equal(readFileSync(join(fixture.repo,dirtyFile),'utf8'),'A66_PRIVATE_DIRTY_PARENT\n');
  assert.equal(readFileSync(join(fixture.repo,newDirtyFile),'utf8'),'A66_UNTRACKED_PARENT\n');
  assert(!existsSync(join(fixture.cwd,childFile))&&!existsSync(join(fixture.cwd,secondFile)));
  assert.equal(gitAt(fixture.unmanaged,'rev-parse','HEAD'),fixture.base);
  assert.equal(readFileSync(join(fixture.unmanaged,'DO-NOT-BIND.txt'),'utf8'),'A66_UNMANAGED_WORKTREE\n');
  result.publication=await until(async()=>{
    const [a,b]=[noticesFor(first.taskId),noticesFor(second.taskId)];
    const rel=await relations(parent.taskId);
    return a.length===1&&b.length===1&&rel.children.every(item=>item.state==='delivered')&&{a,b,rel};
  },'both actual notices delivered once and only after the worktrees were sealed',35000);
  assert.equal(result.publication.a[0].status,'completed');
  assert.equal(result.publication.b[0].status,'completed');
  result.commits=commits;
  await open(parent);
  await app.screenshot(join(out,'03-host-only-child-commits-and-one-notice-per-child.png'));
  result.notificationsSettled=await until(async()=>{
    const notices=result.requests.filter(row=>row.type==='result-notification'&&row.answeredAt);
    if(notices.length!==2)return null;
    const state=await app.invoke('agentTasks.snapshot',parent.taskId);
    if(!['completed','needs_attention'].includes(state.status)||state.run?.busy||state.requests.length||state.queuedTotal)return null;
    if(state.turns.some(turn=>turn.status!=='completed'))return null;
    return {parent:parent.taskId,status:state.status,runId:state.run?.runId??null,turns:state.turns.map(turn=>({id:turn.turn_id,status:turn.status})),notificationReceipts:notices.length};
  },'same parent finished both native child-result notification turns before normal quit',18000);

}

async function quit(){
  if(!app)return;
  if(!appTrusted){result.cleanup=await app.crash();return;}
  try{
    const tasks=await app.invoke('agentTasks.list');
    result.beforeQuit=tasks.map(({taskId,status})=>({taskId,status}));
    if(!result.passed)for(const t of tasks.filter(x=>!x.parentTaskId&&['working','waiting'].includes(x.status))){
      await app.invoke('agentTasks.stop',t.taskId,true);
      (result.cleanupStopped??=[]).push(t.taskId);
    }
    await app.mainEvaluate(`(() => {const {app}=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
      if(app.getPath('userData')!==${JSON.stringify(data)}||process.pid!==${app.processId})throw Error('Wrong App');
      setTimeout(()=>app.quit(),50);return true})()`);
  }catch(error){result.quitCall=String(error);}
  try{result.app.exit=await app.waitForExit(20000);}
  catch(error){result.quitError=String(error);result.cleanup=await app.crash();}
  result.rendererErrors=app.rendererErrors;
  writeFileSync(join(out,'electron.log'),app.logs(),{mode:0o600});
}

try {
  await setup();
  await execute();
  result.passed=true;
} catch(error) {
  result.phase=phase;
  result.error=String(error.stack??error);
  if(error.electronStartupLogs)result.startupError=error.electronStartupLogs;
  if(appTrusted)try{
    result.visible=await app.evaluate('document.body.innerText.slice(0,6500)');
    await app.screenshot(join(out,'99-failure.png'));
  }catch{/* target already gone */}
} finally {
  if(result.backgroundCwd&&existsSync(join(result.backgroundCwd,backgroundFiles.started)))releaseBackground(result.backgroundCwd);
  if(flow){
    flow.close();
    const {parentGate,secondGate,...observed}=flow.state;
    result.protocol=observed;
  }
  await quit();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  result.passed=result.passed&&result.app?.exit?.code===0&&!result.app.exit.signal&&!result.serverError&&!result.rendererErrors.length;
  writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2),{mode:0o600});
}
if(!result.passed)process.exitCode=1;
