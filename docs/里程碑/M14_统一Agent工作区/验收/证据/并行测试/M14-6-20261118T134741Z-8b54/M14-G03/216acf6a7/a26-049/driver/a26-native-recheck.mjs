import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { openElectron, pause } from '../../prep-fef791bc6/electron-harness.mjs';
import { parseCodexRollout } from '../a26-codex-rollout.mjs';
import { redirectHome } from '../../prep-fef791bc6/home-redirect-main.mjs';

import { chooseFocusedTier, selector as select, tab, tierLabel, tierState } from './tier-input.mjs';
import { codexToolCall, codexToolReply, listedAvailable } from './codex-mcp.mjs';

const base='/private/tmp/willyou-m14-stage6.WRvdST';
const [out, scenarioId, sourceCommit] = process.argv.slice(2);
const executable = process.env.M14_ACCEPTANCE_APP;
const asar = process.env.M14_EXPECTED_ASAR_SHA256;
assert.match(out ?? '', /^\/private\/tmp\/willyou-m14-stage6\.WRvdST\/g03\/attempt-[0-9]+$/);
assert.match(sourceCommit ?? '', /^[a-f0-9]{40}$/);
assert.match(asar ?? '', /^[a-f0-9]{64}$/);
assert.equal(executable,join(base,'package/mac-arm64/WillYou.app/Contents/MacOS/WillYou'));
assert.equal(realpathSync(executable),executable);
assert.equal(readFileSync(join(base,'source-commit.txt'),'utf8').trim(),sourceCommit);
assert.equal(createHash('sha256').update(readFileSync(join(base,'package/mac-arm64/WillYou.app/Contents/Resources/app.asar'))).digest('hex'),asar);
mkdirSync(out,{mode:0o700});
const root = realpathSync(mkdtempSync(join(out, 'runtime-')));
const home = join(root, 'home');
const userData = join(root, 'data');
for (const dir of [home, userData]) mkdirSync(dir);
const env = { TMPDIR:root, NO_PROXY:'127.0.0.1,localhost', HTTP_PROXY:'http://127.0.0.1:1',
  HTTPS_PROXY:'http://127.0.0.1:1', ALL_PROXY:'http://127.0.0.1:1',
  npm_config_userconfig:join(root,'npm-user.rc'), npm_config_globalconfig:join(root,'npm-global.rc'),
  npm_config_registry:'http://127.0.0.1:1/', npm_config_cache: join(root, 'npm-cache'), npm_config_offline:'true', npm_config_audit:'false',
  npm_config_fund:'false', npm_config_update_notifier:'false', HOME: home, CODEX_HOME: join(home, '.codex'), CLAUDE_CONFIG_DIR: join(home, '.claude'),
  XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share'), XDG_CACHE_HOME: join(home, '.cache'),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };


assert(['a26-readonly','a26-worktree'].includes(scenarioId), 'Choose an explicit approved local scenario');
const worktree = scenarioId === 'a26-worktree';
const models = {main:'a26-codex-parent',child:'a26-codex-child',auto:'a26-parent-auto',full:'a26-parent-full',
  autoCodex:'a26-auto-codex',autoClaude:'a26-auto-claude',fullCodex:'a26-full-codex',fullClaude:'a26-full-claude'};
const labels = {main:'A26 matrix parent',child:'A26 held native Codex child',auto:'A26 automatic approval parent',full:'A26 full access parent'};
const reply = [null,'A26_FIRST_NATIVE_CHILD','A26_SECOND_NATIVE_CHILD','A26_THIRD_NATIVE_CHILD'];
const prompts = ['A26_FIRST_REQUEST','A26_SECOND_REQUEST','A26_THIRD_REQUEST'];
const hookResult = {};
const result={bootstrap:hookResult,sourceCommit,asar,executable,scenarioId,
  scope:'Packaged A26, real two native executors, local text-only responses, strictly bounded private Git fixture',
  observations:[],requests:[],actions:[],tierDOMEvents:[],knownToolReceipts:[],creationMatrix:[],status:'failed'};
const matrix=new Map(['auto','full'].map(tier=>{
  const children=['codex','claude'].map((kind,index)=>({
    kind,tier:tier==='auto'&&kind==='claude'?'ask':tier,
    label:'A26 '+tier+' -> '+kind,model:models[tier+(index?'Claude':'Codex')],marker:'A26_TEXT_'+tier.toUpperCase()+'_'+kind.toUpperCase(),
  }));
  return [models[tier],{tier,title:labels[tier],children,step:0,calls:[]}];
}));
const matrixChildren=new Map([...matrix.values()].flatMap(parent=>parent.children.map(child=>[child.model,child])));
const gates = new Map();
function gate(name) {
  let current = gates.get(name);
  if (!current) {
    let release;
    const promise = new Promise(resolve => { release=resolve; });
    current = {release,promise};
    gates.set(name,current);
  }
  return current;
}
const seenChildRounds = new Set();
const parentRound = {step:0,calls:[]};
let closing=false;
let app;
let profileIds;
let childTaskId;
let phase = 'prepare';
const port=3425;
env.ENABLE_TOOL_SEARCH='false';
function record(label, data = {}) {
  result.observations.push({ label, at: new Date().toISOString(), ...data });
}
function writeEvents(res, kind, model, answer, call) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const event = (type, value) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...value })}\n\n`);
  if (kind === 'claude') {
    event('message_start', { message: { id: 'm' + randomUUID(), type: 'message', role: 'assistant', model,
      content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } });
    event('content_block_start', { index: 0, content_block: call
      ? { type: 'tool_use', id: 'toolu_' + randomUUID(), name: call.tool.name, input: {} }
      : { type: 'text', text: '' } });
    event('content_block_delta', { index: 0, delta: call
      ? { type: 'input_json_delta', partial_json: JSON.stringify(call.args) }
      : { type: 'text_delta', text: answer } });
    event('content_block_stop', { index: 0 });
    event('message_delta', { delta: { stop_reason: call ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1 } });
    event('message_stop', {});
  } else {
    const id = 'r' + randomUUID();
    const item = call ? { id: 'fc' + randomUUID(), type: 'function_call', call_id: call.callId,
      name: call.tool.name, ...(call.tool.namespace ? { namespace: call.tool.namespace } : {}),
      arguments: JSON.stringify(call.args), status: 'completed' }
      : { id: 'm' + randomUUID(), type: 'message', role: 'assistant', status: 'completed',
        content: [{ type: 'output_text', text: answer, annotations: [] }] };
    event('response.created', { response: { id, status: 'in_progress', output: [] } });
    event('response.output_item.added', { output_index: 0, item: { ...item, status: 'in_progress' } });
    if (!call) event('response.output_text.delta', { item_id: item.id, output_index: 0, content_index: 0, delta: answer });
    event('response.output_item.done', { output_index: 0, item });
    event('response.completed', { response: { id, status: 'completed', output: [item],
      usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } });
  }
  res.end();
}

function sendCodexTool(res, model, payload, stage, name, args, witness) {
  const call=codexToolCall(payload,name,args);
  stage.calls.push({name,callId:call.callId});
  witness.mcp=name;
  witness.callId=call.callId;
  writeEvents(res,'codex',model,null,call);
}
function readCodexReceipt(payload, stage, witness) {
  const prior=stage.calls.at(-1);
  const observed=codexToolReply(payload,prior.callId);
  witness.replyTo=prior.callId;
  if(prior.name!=='wy_targets'){
    assert.match(observed.delegationId??'',/^[0-9a-f-]{36}$/);
    assert.match(observed.childTaskId??'',/^[0-9a-f-]{36}$/);
    result.knownToolReceipts.push({sourceModel:witness.model,name:prior.name,callId:prior.callId,receipt:observed});
  }
  return observed;
}
const delegationArgs=(target,child)=>({requestKey:'a26-start-'+child.model,profileId:target.profileId,profileRevision:target.revision,
  title:child.label,model:child.model,instructions:child.marker+' · plain text only, no tools or file changes.',
  access:child.access, ...(child.workspaceMode?{workspaceMode:child.workspaceMode}:{})});

const server = createServer(async (req,res)=>{
  try {
    if (req.method==='GET' && req.url?.endsWith('/models')) {
      res.writeHead(200,{'content-type':'application/json'});
      res.end(JSON.stringify({data:Object.values(models).map(id=>({id}))}));
      return;
    }
    const kind = req.url?.includes('messages') ? 'claude' : req.url?.includes('responses') ? 'codex' : null;
    if (req.method!=='POST' || !kind) {res.statusCode=404;res.end();return;}
    const chunks=[];
    for await (const entry of req) chunks.push(entry);
    const payload=JSON.parse(Buffer.concat(chunks).toString());
    const model=payload.model;
    assert(Object.values(models).includes(model),'Unexpected isolated model '+model);
    const input=JSON.stringify(kind==='codex'?payload.input:payload.messages);
    const witness={model,kind,at:Date.now()};
    result.requests.push(witness);
    if(closing){res.statusCode=503;res.end();return;}
    if (model===models.child) {
      const index=prompts.findLastIndex(marker=>input.includes(marker))+1;
      assert(index>0,'Child prompt marker missing');
      seenChildRounds.add(index);
      witness.childTurn=index;
      await gate('child-response-'+index).promise;
      if(!res.destroyed)writeEvents(res,kind,model,reply[index]);
      return;
    }
    if(matrixChildren.has(model)) {
      const child=matrixChildren.get(model);
      assert.equal(kind,child.kind);
      assert(input.includes(child.marker),'exact current child input must reach real native driver');
      witness.matrixChild=true;
      await gate('matrix-'+model).promise;
      if(!res.destroyed)writeEvents(res,kind,model,child.marker);
      return;
    }
    assert.equal(kind,'codex');
    if(matrix.has(model)) {
      const lane=matrix.get(model);
      const step=lane.step++;
      if(step===0){
        sendCodexTool(res,model,payload,lane,'wy_targets',{},witness);
      }else if(step===1||step===2){
        const response=readCodexReceipt(payload,lane,witness);
        if(step===1)lane.targets=response;
        else assert.equal(response.workspaceMode,'worktree');
        const child=lane.children[step-1];
        const target=listedAvailable(lane.targets,profileIds[child.kind]);
        sendCodexTool(res,model,payload,lane,'wy_delegate',
          delegationArgs(target,{...child,access:'write',workspaceMode:'worktree'}),witness);
      }else{
        if(step===3)assert.equal(readCodexReceipt(payload,lane,witness).workspaceMode,'worktree');
        writeEvents(res,kind,model,'A26_CREATION_PARENT_DONE');
      }
      return;
    }
    assert.equal(model,models.main);
    const step=parentRound.step++;
    if(step===0) {
      sendCodexTool(res,model,payload,parentRound,'wy_targets',{},witness);
      return;
    }
    if(step===1) {
      const target=listedAvailable(readCodexReceipt(payload,parentRound,witness),profileIds.codex);
      sendCodexTool(res,model,payload,parentRound,'wy_delegate',
        delegationArgs(target,{label:labels.child,model:models.child,marker:prompts[0],access:worktree?'write':'read',
          ...(worktree?{workspaceMode:'worktree'}:{})}),witness);
      return;
    }
    if(step===2||step===3) {
      const receipt=readCodexReceipt(payload,parentRound,witness);
      const index=step;
      witness.awaitingSend=index;
      await gate('parent-send-'+index).promise;
      if(res.destroyed||closing)return;
      assert.equal(childTaskId,receipt.childTaskId,'followup must target the original accepted child');
      sendCodexTool(res,model,payload,parentRound,'wy_send',{
        childTaskId,requestKey:'a26-followup-round-'+index,text:prompts[index-1]+' · plain text only, no tools.',
      },witness);
      return;
    }
    if(step===4)assert.equal(readCodexReceipt(payload,parentRound,witness).childTaskId,childTaskId);
    if(!res.destroyed)writeEvents(res,kind,model,'A26_MATRIX_PARENT_DONE');
  }catch(error){
    result.serverError=String(error.stack??error);
    if(!res.headersSent) res.writeHead(500);
    res.end();
  }
});
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], {
  env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
}).trim();
const snapshot = taskId => app.invoke('agentTasks.snapshot', taskId);
const relations = taskId => app.invoke('agentTasks.relations', taskId);
const answerPresent = (snap, answer) => snap.items.some(i => i.type === 'assistant_message' && i.payload.text?.includes(answer));
async function until(fn, label, timeout = 45000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (result.serverError) throw Error(result.serverError);
    if (await fn()) return;
    await pause(100);
  }
  throw Error('Timed out: ' + label);
}
const selectorExpr = selector => `document.querySelector(${JSON.stringify(selector)})`;
async function click(selector, text = null, detailText = null) {
  const query = detailText ? `[...document.querySelectorAll(${JSON.stringify(selector)})].filter(item=>item.closest('details')?.textContent.includes(${JSON.stringify(detailText)}))`
    : text ? `[...document.querySelectorAll(${JSON.stringify(selector)})].filter(item => item.innerText.includes(${JSON.stringify(text)}))`
    : `[...document.querySelectorAll(${JSON.stringify(selector)})]`;
  const hit = `(() => {
    const nodes = ${query};
    const node = nodes.length === 1 && nodes[0];
    if (!node || node.disabled) return null;
    node.scrollIntoView({block:'nearest',inline:'nearest'});
    const rect=node.getBoundingClientRect(), x=rect.x+rect.width/2, y=rect.y+rect.height/2;
    return rect.width&&rect.height&&node.contains(document.elementFromPoint(x,y))?{x,y}:null;
  })()`;
  await app.waitFor('Boolean('+hit+')',10000);
  const point=await app.evaluate(hit);
  assert(point, 'Expected visible unique control: ' + selector + ' ' + (text ?? ''));
  for (const type of ['mousePressed', 'mouseReleased']) {
    await app.cdp('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
  result.actions.push({ selector, text, ...point });
}

async function setParentTier(taskId,tier) {
  await click('.agent-task-view textarea');
  await tab(app);
  const initial=await app.evaluate(tierState);
  assert(initial?.active, 'Actual parent tier should be after the visible composer');
  const priorEvents=result.tierDOMEvents.length;
  const request=await chooseFocusedTier(app,tier);
  const action={taskId,tier,source:'trusted native select type-ahead',...request,eventFrom:priorEvents};
  result.actions.push(action);
  if(request.noChange)return;
  const confirm='[data-testid="agent-confirm-full"]';
  await until(async()=> (await snapshot(taskId)).selection.tier===tier ||
    tier==='full'&&await app.evaluate('Boolean('+selectorExpr(confirm)+')'),'native option or the full-access confirmation',7000);
  if(await app.evaluate('Boolean('+selectorExpr(confirm)+')')){
    assert.equal(tier,'full');
    assert.equal((await snapshot(taskId)).selection.tier,initial.value,'no save before real confirmation');
    await click(confirm);
    action.fullConfirmed=true;
  }
  await until(async()=> (await snapshot(taskId)).selection.tier===tier,'saved parent tier '+tier);
  await app.waitFor(selectorExpr(select)+'?.value==='+JSON.stringify(tier),10000);
  action.final=await app.evaluate(tierState);
  assert.equal(action.final.value,tier);
  await until(()=>result.tierDOMEvents.slice(priorEvents).some(event=>event.type==='change'&&event.value===tier&&event.trusted),
    'permission switch comes from trusted native select change',3000);
}
const codexState=join(userData,'agents','codex');
function readNativePolicy(nativeTurnId) {
  if(!existsSync(codexState))return null;
  for (const manifest of readdirSync(codexState,{recursive:true}).filter(name=>/(?:^|\/)rollout-.*\.jsonl$/.test(name))) {
    const observed=parseCodexRollout(readFileSync(join(codexState,manifest),'utf8'),nativeTurnId);
    if (observed) return observed;
  }
  return null;
}
async function childRoundView(taskId,index) {
  let observed;
  await until(async()=>{
    const snap=await snapshot(taskId);
    const turn=snap.turns.filter(row=>row.source_kind==='delegation').at(index-1);
    if(!snap.run?.busy||!turn?.native_turn_id||turn.status!=='started'||!seenChildRounds.has(index))return false;
    const native=readNativePolicy(turn.native_turn_id);
    if(!native)return false;
    observed={index,taskId,turnId:turn.turn_id,runId:turn.run_id,selectedTier:snap.selection.tier,native};
    return true;
  },'real native child active, round '+index);
  return observed;
}
function assertNative(witness,index) {
  if(!worktree){
    assert.deepEqual([witness.native.approval,witness.native.sandbox,witness.native.reviewer],['never','read-only','user']);
  }else if(index===2){
    assert.equal(witness.native.approval,'never');
    assert.match(witness.native.sandbox,/^danger-full-access$/);
  }else{
    assert.equal(witness.native.approval,'on-request');
    assert.equal(witness.native.reviewer,'user');
    assert.equal(witness.native.sandbox,'workspace-write');
  }
}
try {
  const cwd=join(root,'work');
  mkdirSync(cwd);
  writeFileSync(join(cwd,'A26_READ_ONLY_FIXTURE.txt'),'baseline\n');
  git(cwd,'init','-qb','main');
  git(cwd,'add','--','A26_READ_ONLY_FIXTURE.txt');
  git(cwd,'-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-qm','frozen fixture');
  const head=git(cwd,'rev-parse','HEAD');
  phase = 'native packaged startup';
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  app = await openElectron({ executable, userData, env, inspectMain: true, startupMainHook: async info => Object.assign(hookResult,await redirectHome({ ...info,home })) });
  result.pid = app.processId;
  const appIdentity = await app.mainEvaluate(`(() => {
    const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
    return [E.app.isPackaged,E.app.getPath('userData'),E.app.getPath('home'),process.env.HOME,process.execPath,process.pid];
  })()`);
  assert.deepEqual(appIdentity, [true, userData, home, home, executable, app.processId]);
  result.identity = appIdentity;
  app.onCDP('Runtime.consoleAPICalled',event=>{
    const message=event.args?.[0]?.value;
    if(typeof message==='string'&&message.startsWith('A26_SELECT_EVENT ')){
      result.tierDOMEvents.push(JSON.parse(message.slice('A26_SELECT_EVENT '.length)));
    }
  });
  await app.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await app.invoke('agents.refreshTools');
  if (process.env.M14_SMOKE_CLAUDE) {
    const custom = await app.invoke('agents.customToolPath','claude',process.env.M14_SMOKE_CLAUDE);
    assert(custom.tool?.installed && custom.tool.version === '2.1.326', 'Explicit verified Claude tool must be installed');
    assert.equal(custom.tool.customPath,process.env.M14_SMOKE_CLAUDE);
    result.explicitClaude = { version:custom.tool.version, path:custom.tool.customPath };
  }
  const tools = await app.invoke('agents.tools');
  result.nativeTools = tools.filter(t => ['codex', 'claude'].includes(t.kind) && t.installed)
    .map(t => ({ kind: t.kind, version: t.version }));

  assert.equal(tools.find(item=>item.kind==='codex'&&item.installed)?.version,'0.169.0');
  assert.equal(tools.find(item=>item.kind==='claude'&&item.installed)?.version,'2.1.326');
  const provider=await app.invoke('agents.saveProvider',{name:'Synthetic A26 loopback fixture',preset:'magpie',
    endpoints:{responses:'http://127.0.0.1:3425/v1',anthropic:'http://127.0.0.1:3425/'},models:Object.values(models).map(id=>({id,name:id}))});
  const profiles={};
  for(const kind of ['codex','claude']) {
    profiles[kind]=await app.invoke('agents.save',{name:'A26 '+kind+' isolated',toolId:tools.find(t=>t.kind===kind&&t.installed).id,source:'provider',
      providerId:provider.id,models:Object.values(models),defaultModel:models.main,isDefault:kind==='codex'});
  }
  profileIds=Object.fromEntries(Object.entries(profiles).map(([kind,profile])=>[kind,profile.id]));
  const project=await app.invoke('projects.create',{name:'M14 isolated '+scenarioId,aliases:[],description:'',rulesPath:null},[{label:'workspace',path:cwd}]);
  async function create(label,model) {
    return app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title:label,profileId:profileIds.codex,model,tier:'ask'});
  }
  const parent=await create(labels.main,models.main);
  for(const [model,lane] of matrix) lane.parent=await create(lane.title,model);
  await click('[data-testid="nav-settings"]');
  const feature='[data-testid="m14-toggle"]';
  if(!await app.evaluate('Boolean('+selectorExpr(feature)+')'))await click('.settings-nav button.nav-row','常规');
  await app.waitFor('Boolean('+selectorExpr(feature)+')',15000);
  if(!await app.evaluate(selectorExpr(feature)+'?.innerText.includes("已开启")'))await click(feature);
  await app.waitFor(selectorExpr(feature)+'?.innerText.includes("已开启")',12000);
  await click('[data-testid="nav-home"]');
  const row=id=>'[data-testid="sidebar-agent-task"][data-task-id="'+id+'"]';
  async function openTask(id,title) {
    await app.waitFor('Boolean('+selectorExpr(row(id))+')',20000,{navigation:true});
    await click(row(id));
    await app.waitFor('document.querySelector(".agent-task-head h1")?.textContent === '+JSON.stringify(title),10000);
  }
  async function submit(message) {
    await app.waitFor('Boolean(document.querySelector(".agent-task-view textarea"))',10000);
    await click('.agent-task-view textarea');
    await app.cdp('Input.insertText',{text:message});
    await click('.agent-task-view button[type="submit"]');
  }
  async function enable() {
    const toggle='[data-testid="agent-delegation-toggle"]';
    await app.waitFor('Boolean('+selectorExpr(toggle)+')',10000);
    await click(toggle);
    await app.waitFor(selectorExpr(toggle)+"?.getAttribute('aria-pressed')==='true'",10000);
  }
  async function assertLockedChild(id,title,expected) {
    await openTask(id,title);
    const control=await app.evaluate(`(() => {
      const element=document.querySelector('select[aria-label="权限档位"]');
      if (element) return {exists:true,disabled:element.disabled||element.getAttribute('aria-disabled')==='true',tier:element.value,text:element.selectedOptions[0]?.textContent};
      const inherited=document.querySelector('[data-testid="agent-inherited-tier"],[aria-label="继承的权限档位"]');
      return {exists:!!inherited,disabled:!!inherited,tier:inherited?.getAttribute('data-tier'),text:inherited?.textContent};
    })()`);
    const label=tierLabel[expected];
    assert(control.exists&&control.disabled,'Child permission must be visible and fixed by its parent');
    assert(control.tier===expected||control.text?.includes(label),'Child permission display should follow parent: '+JSON.stringify(control));
    await click('.agent-task-view textarea');
    await tab(app);
    assert.equal(await app.evaluate('document.activeElement?.matches('+JSON.stringify(select)+')'),false);
    result.actions.push({taskId:id,kind:'child-tier-read-only',...control});
  }
  phase='original Codex child ask and parent UI changes to full';
  await openTask(parent.taskId,labels.main);
  await enable();
  await submit('Use the real host MCP to delegate a text-only isolated check. No process execution or changes.');
  let child;
  await until(async()=>{
    child=(await relations(parent.taskId)).children.find(one=>one.title===labels.child);
    return !!child;
  },'real hosted Codex child created via MCP');
  childTaskId=child.childTaskId;
  assert.equal(child.access,worktree?'write':'read');
  if(worktree) {
    assert.equal(child.workspaceMode,'worktree');
    assert(child.workspace?.path.startsWith(join(home,'.willyou','worktrees')));
    assert.equal(child.workspace.baseCommit,head);
  }
  const first=await childRoundView(childTaskId,1);
  assert.equal(first.selectedTier,'ask');
  assertNative(first,1);
  await assertLockedChild(childTaskId,labels.child,'ask');
  await openTask(parent.taskId,labels.main);
  await setParentTier(parent.taskId,'full');
  assert.deepEqual(readNativePolicy(first.native.nativeTurnId),first.native);
  assert.deepEqual(await childRoundView(childTaskId,1),first,'the native first child round and its permission stay unchanged');
  result.firstPreserved=first;
  await app.screenshot(join(out,'01-parent-full-first-child-running.png'));
  gate('child-response-1').release();
  await until(async()=>answerPresent(await snapshot(childTaskId),reply[1]),'first child completes with the same original tier');
  gate('parent-send-2').release();
  phase='second Codex child round applies parent full';
  const second=await childRoundView(childTaskId,2);
  assert.equal(second.selectedTier,'full');
  assertNative(second,2);
  await assertLockedChild(childTaskId,labels.child,'full');
  await app.screenshot(join(out,'02-child-inherited-full.png'));
  await openTask(parent.taskId,labels.main);
  await setParentTier(parent.taskId,'ask');
  assert.deepEqual(readNativePolicy(second.native.nativeTurnId),second.native);
  assert.deepEqual(await childRoundView(childTaskId,2),second,'the native second child round and its permission stay unchanged');
  result.secondPreserved=second;
  gate('child-response-2').release();
  await until(async()=>answerPresent(await snapshot(childTaskId),reply[2]),'second child completes before lowering next round');
  gate('parent-send-3').release();
  phase='third Codex child round reapplies parent ask';
  const third=await childRoundView(childTaskId,3);
  assert.equal(third.selectedTier,'ask');
  assertNative(third,3);
  await assertLockedChild(childTaskId,labels.child,'ask');
  await app.screenshot(join(out,'03-child-inherited-ask.png'));
  gate('child-response-3').release();
  await until(async()=>answerPresent(await snapshot(childTaskId),reply[3])&&!(await snapshot(parent.taskId)).run?.busy,'child and parent settled');
  assert.equal(new Set([first,second,third].map(witness=>witness.taskId)).size,1);
  assert.equal(new Set([first,second,third].map(witness=>witness.native.nativeTurnId)).size,3);
  assert.equal(new Set([first,second,third].map(witness=>witness.runId)).size,1,'same native Codex owner across three turns');
  result.codexMatrix=[first,second,third];
  const allTaskIds=[parent.taskId,childTaskId];
  for(const lane of matrix.values()){
    phase='actual '+lane.tier+' Codex parent delegates once to each native executor';
    const owner=lane.parent.taskId;
    allTaskIds.push(owner);
    await openTask(owner,lane.title);
    await setParentTier(owner,lane.tier);
    await enable();
    await submit('Delegate the two isolated checks via the real MCP. Text only with no tools other than delegation.');
    for(const expected of lane.children){
      let child,snap;
      await until(async()=>{
        child=(await relations(owner)).children.find(one=>one.title===expected.label);
        if(!child)return false;
        snap=await snapshot(child.childTaskId);
        return snap.run?.busy&&snap.turns.some(row=>row.source_kind==='delegation'&&row.status==='started'&&row.native_turn_id)
          && result.requests.some(row=>row.model===expected.model&&row.matrixChild&&row.kind===expected.kind);
      },'native '+expected.kind+' child starts under '+lane.tier+' parent');
      assert.equal(child.workspaceMode,'worktree');
      assert.equal(snap.selection.tier,expected.tier);
      assert.equal(snap.run.tier,expected.tier);
      const turn=snap.turns.find(row=>row.source_kind==='delegation');
      assert(turn?.native_turn_id);
      assert(result.requests.some(row=>row.model===expected.model&&row.matrixChild&&row.kind===expected.kind));
      await assertLockedChild(child.childTaskId,expected.label,expected.tier);
      const evidence={parentTier:lane.tier,kind:expected.kind,childTier:expected.tier,owner,childTaskId:child.childTaskId,
        nativeTurnId:turn.native_turn_id,activeRunId:snap.run.runId,activeRunTier:snap.run.tier,
        workspace:child.workspace};
      if(expected.kind==='codex'){
        await until(()=>!!readNativePolicy(turn.native_turn_id),'the distinct actual Codex child permissions');
        evidence.native=readNativePolicy(turn.native_turn_id);
        const policy=expected.tier==='auto'?['on-request','workspace-write','auto_review']:['never','danger-full-access','user'];
        assert.deepEqual([evidence.native.approval,evidence.native.sandbox,evidence.native.reviewer],policy);
      }else if(expected.tier==='ask') {
        const notice=snap.items.find(item=>item.type==='system_notice'&&item.payload?.code==='delegatedTierFallback');
        const reason='帮我批准不适用于该执行器，已按请求批准运行';
        assert.equal(notice?.payload.detail,reason);
        const visible=await app.evaluate('document.body.innerText.includes('+JSON.stringify(reason)+')');
        if(!visible){
          await click('details.agent-system-notice > summary',null,reason);
          await app.waitFor('document.body.innerText.includes('+JSON.stringify(reason)+')',10000);
        }
        evidence.fallbackReason=reason;
      }
      assert.equal(git(child.workspace.path,'rev-parse','HEAD'),head);
      assert.equal(git(child.workspace.path,'status','--porcelain'),'');
      await app.screenshot(join(out,'matrix-'+lane.tier+'-'+expected.kind+'.png'));
      gate('matrix-'+expected.model).release();
      await until(async()=>answerPresent(await snapshot(child.childTaskId),expected.marker),
        'same child finishes its original native turn');
      result.creationMatrix.push(evidence);
      allTaskIds.push(child.childTaskId);
    }
    await until(async()=>{
      const s=await snapshot(owner);
      return !s.run?.busy&&(await relations(owner)).children.every(child=>child.state==='delivered');
    },'actual '+lane.tier+' parent and both results settled');
  }
  for(const id of allTaskIds){
    const current=await snapshot(id);
    assert(!current.items.some(item=>item.type==='command_execution'),'test models request no command execution');
  }
  if(worktree) {
    assert.equal(git(child.workspace.path,'rev-parse','HEAD'),head);
    assert.equal(git(child.workspace.path,'status','--porcelain'),'');
  }
  assert.equal(git(cwd,'rev-parse','HEAD'),head);
  assert.equal(git(cwd,'status','--porcelain'),'');
  assert.equal(readFileSync(join(cwd,'A26_READ_ONLY_FIXTURE.txt'),'utf8'),'baseline\n');
  assert.equal(result.creationMatrix.length,4);
  record('A26 actual browser UI parent tier changes, native context per round and visible fallback', {worktree,noCommandExecuted:true});
  assert.deepEqual(app.rendererErrors, []);
  result.status = 'passed';
} catch (error) {
  result.phase = phase;
  result.error = String(error.stack ?? error);
  if (error.electronStartupLogs) result.startupError = error.electronStartupLogs;
  if (app) try {
    result.visible = await app.evaluate('document.body.innerText.slice(0,12000)');
    await app.screenshot(join(out, '99-failure.png'));
  } catch { /* target already exited */ }
} finally {
  closing=true;
  for (const gate of gates.values()) gate.release();
  if (app) {
    try {
      const tasks = await app.invoke('agentTasks.list');
      result.beforeQuit = tasks.map(({ taskId, title, status, parentTaskId }) => ({ taskId, title, status, parentTaskId }));
      result.beforeQuitRuns = await Promise.all(tasks.map(async task => {
        const current = await snapshot(task.taskId);
        return [task.title,current.run?.runId ?? null,current.run?.busy ?? false];
      }));
      writeFileSync(join(out,'before-quit.json'),JSON.stringify({ at:new Date().toISOString(), pid:app.processId, tasks:result.beforeQuit, runs:result.beforeQuitRuns },null,2));
      const activeRoots = tasks.filter(t => (t.status === 'working' || t.status === 'waiting') && !t.parentTaskId);
      if (activeRoots.length) {
        result.cleanupMadeIdle=[];
        for (const task of activeRoots) {
          await app.invoke('agentTasks.stop',task.taskId,true);
          result.cleanupMadeIdle.push(task.title);
        }
        const untilIdle = Date.now()+15000;
        while (Date.now()<untilIdle) {
          const remaining=(await app.invoke('agentTasks.list')).filter(t=>t.status==='working'||t.status==='waiting');
          if (!remaining.length) break;
          await pause(100);
        }
        result.tasksAfterCleanup=(await app.invoke('agentTasks.list')).map(({title,status})=>({title,status}));
      }
    } catch(error) { result.quitProbeError = String(error); }
    try {
      result.closeEvents=[];
      app.onCDP('Runtime.consoleAPICalled', event=>{
        const message=event.args?.[0]?.value;
        if (typeof message==='string' && message.startsWith('G03_CLOSE_EVENT ')) result.closeEvents.push(message);
      });
      await app.evaluate(`window.electronAPI.eventOn('files:close-request',request=>console.info('G03_CLOSE_EVENT '+request.action));true`);
    } catch(error) { result.closeEventObserverError=String(error); }
    try {
      await app.mainEvaluate(`(() => { const E=process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron');
        if (E.app.getPath('userData')!==${JSON.stringify(userData)}) throw Error('Wrong App');
        setTimeout(() => E.app.quit(),50); return true; })()`);
    } catch (error) { result.quitRpcError = String(error); }
    try { result.exit = await app.waitForExit(20000); } catch (error) {
      result.exitError = String(error);
      try { result.forcedExit = await app.crash(); } catch (forcedError) { result.forceError = String(forcedError); }
    }

    result.rendererErrors = app.rendererErrors;
    if (result.status === 'passed' && result.cleanupMadeIdle?.length) {
      result.status = 'partial';
      result.cleanupRequired = true;
    }
    writeFileSync(join(out, 'app.log'), app.logs(), { mode: 0o600 });
  }
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 2));
}
if (result.status !== 'passed' || result.exit?.code !== 0 || result.exit.signal || result.rendererErrors?.length) process.exitCode = 1;
