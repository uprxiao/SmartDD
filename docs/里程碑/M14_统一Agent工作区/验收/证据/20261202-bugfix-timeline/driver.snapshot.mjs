import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { openElectron, pause } from '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix/scripts/lib/electron-harness.mjs';

const repo = '/Users/liubu/hx/4.uprxiao/SmartDD-bugfix';
const base = '/private/tmp/willyou-bugfix-20261202-4tAvrD';
const root = realpathSync(mkdtempSync(join(base, 'app-run-')));
const home = join(root, 'home'), data = join(root, 'data'), cwd = join(root, 'project');
for (const dir of [home,data,cwd,join(home,'.codex'),join(home,'.claude'),join(home,'.config')]) mkdirSync(dir,{recursive:true,mode:0o700});
const executable = realpathSync(join(repo, 'release/mac-arm64/WillYou.app/Contents/MacOS/WillYou'));
const report = { root, executable, asar: createHash('sha256').update(readFileSync(join(executable,'../../Resources/app.asar'))).digest('hex'), layer: 'macOS arm64 packaged App; actual CLI/SDK and normal UI; local deterministic Responses/Messages test server, no external account', started:new Date().toISOString(), checks:[], requests:[], actions:[], cases:[], screenshots:[] };
console.log('EVIDENCE',root,report.asar);
for (const name of Object.keys(process.env)) if (/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK)/i.test(name)) delete process.env[name];
const env = { HOME:home, SMARTDD_CLI_HOME:home, CODEX_HOME:join(home,'.codex'), CLAUDE_CONFIG_DIR:join(home,'.claude'), TMPDIR:root, XDG_CONFIG_HOME:join(home,'.config'), XDG_DATA_HOME:join(home,'.local/share'), XDG_CACHE_HOME:join(home,'.cache'), npm_config_cache:join(root,'npm-cache'), npm_config_offline:'true', GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:'/dev/null', GIT_TERMINAL_PROMPT:'0', ENABLE_TOOL_SEARCH:'false', NO_PROXY:'127.0.0.1,localhost', HTTP_PROXY:'http://127.0.0.1:1', HTTPS_PROXY:'http://127.0.0.1:1', ALL_PROXY:'http://127.0.0.1:1', PATH: ['/Users/liubu/.local/bin','/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin',process.env.PATH].filter(Boolean).join(':') };
const models={stream:'bugfix-stream-local',parent:'bugfix-parent-local',child:'bugfix-child-local',claudeStream:'bugfix-claude-live-local'};
const streamPrompt='WY_BUGFIX_STREAM_20261202';
const claudePrompt='WY_BUGFIX_CLAUDE_STREAM_20261202';
const claudePrefix='## Claude 实时首段\n\nCLAUDE-FIRST-20261202';
const claudeSuffix='\n\nCLAUDE-LAST-20261202';
const parentPrompt='WY_BUGFIX_PARENT_INITIAL_20261202';
const followPrompt='WY_BUGFIX_PARENT_UNRELATED_20261202';
const parentTexts=['已委派第一项，等待结果。','第一项结果已触发第二项委派。','原轮两个子任务汇报结束。','无关续聊已经完成。'];
const titles=['第一项 · 本地回归子任务','第二项 · 结果通知触发'];
const childAnswers=['LOCAL_CHILD_ONE_COMPLETED','LOCAL_CHILD_TWO_COMPLETED'];
const heading='一、流式回复的开头';
const prefix='# '+heading+'\n\nSTART-20261202 段落开头必须完整。\n\n'+'中文正文必须持续保存。'.repeat(180)+'\n\nLIVE-PREFIX-END-20261202';
const diagramSource='flowchart TD\n  A[收到审批申请] --> B{校验通过?}\n  B -->|是| C[审批完成]\n  B -->|否| D[返回修改]\n';
const openPart='\n\n## 二、审批流程\n\n```mermaid\n'+diagramSource;
const closedPart='```\n\nAFTER-CHART-LIVE-20261202';
const endPart='\n\n正常尾句 END-20261202。\n\n## 错误图表保留源码\n\n```mermaid\nnot a valid diagram\n```\n\n```js\nconst normalCode = 42;\n```';
const body=prefix+openPart+closedPart+endPart;
const deferred=()=>{let release;const promise=new Promise(r=>{release=r});return{promise,release};};
const streamGates=[deferred(),deferred(),deferred()], childGates=[deferred(),deferred()], claudeGate=deferred();
const errors={};let app,childProfile,parentStage=0,childCount=0,latestCall;
const accepted=[];
const events=res=>{res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});return(type,value)=>{if(!res.destroyed)res.write('event: '+type+'\ndata: '+JSON.stringify({type,...value})+'\n\n');};};
function nativeClaude(res,model,answer,call){
  const emit=events(res);
  emit('message_start',{message:{id:'m'+randomUUID(),type:'message',role:'assistant',model,content:[],stop_reason:null,usage:{input_tokens:1,output_tokens:0}}});
  emit('content_block_start',{index:0,content_block:call?{type:'tool_use',id:call.id,name:call.tool.name,input:{}}:{type:'text',text:''}});
  emit('content_block_delta',{index:0,delta:call?{type:'input_json_delta',partial_json:JSON.stringify(call.args)}:{type:'text_delta',text:answer}});
  emit('content_block_stop',{index:0});
  emit('message_delta',{delta:{stop_reason:call?'tool_use':'end_turn'},usage:{output_tokens:1}});
  emit('message_stop',{});
  res.end();
}
async function nativeClaudeStream(res){
  const emit=events(res);
  emit('message_start',{message:{id:'m'+randomUUID(),type:'message',role:'assistant',model:models.claudeStream,content:[],stop_reason:null,usage:{input_tokens:1,output_tokens:0}}});
  emit('content_block_start',{index:0,content_block:{type:'text',text:''}});
  emit('content_block_delta',{index:0,delta:{type:'text_delta',text:claudePrefix}});
  await claudeGate.promise;
  if(res.destroyed)return;
  emit('content_block_delta',{index:0,delta:{type:'text_delta',text:claudeSuffix}});
  emit('content_block_stop',{index:0});
  emit('message_delta',{delta:{stop_reason:'end_turn'},usage:{output_tokens:2}});
  emit('message_stop',{});
  res.end();
}
async function nativeCodex(res,parts,gates=[]){
  const emit=events(res),id='r'+randomUUID(),itemId='m'+randomUUID();
  emit('response.created',{response:{id,status:'in_progress',output:[]}});
  emit('response.output_item.added',{output_index:0,item:{id:itemId,type:'message',role:'assistant',status:'in_progress',content:[]}});
  for(let i=0;i<parts.length;i++){
    emit('response.output_text.delta',{item_id:itemId,output_index:0,content_index:0,delta:parts[i]});
    if(gates[i])await gates[i].promise;
    if(res.destroyed)return;
  }
  const item={id:itemId,type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:parts.join(''),annotations:[]}]};
  emit('response.output_item.done',{output_index:0,item});
  emit('response.completed',{response:{id,status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}});
  res.end();
}
function tool(body,name,args){
  const found=(body.tools??[]).filter(tool=>tool.name?.endsWith('__'+name));
  assert.equal(found.length,1,'native tool exactly once: '+name);
  latestCall={tool:found[0],id:'toolu_'+randomUUID(),args};
  return latestCall;
}
function receipt(body){
  const rows=(body.messages??[]).flatMap(m=>Array.isArray(m.content)?m.content:[]).filter(b=>b?.type==='tool_result'&&b.tool_use_id===latestCall.id);
  assert.equal(rows.length,1,'precise receipt: '+latestCall.tool.name);
  assert.notEqual(rows[0].is_error,true,'native tool rejected: '+JSON.stringify(rows[0]).slice(0,400));
  const text=typeof rows[0].content==='string'?rows[0].content:rows[0].content.filter(b=>b.type==='text').map(b=>b.text).join('\n');
  return JSON.parse(text);
}
function parentResponse(payload,row,res){
  const serialized=JSON.stringify(payload.messages??[]);
  const step=parentStage++;
  row.parentStage=step;
  if(step===0){assert(serialized.includes(parentPrompt));nativeClaude(res,models.parent,null,tool(payload,'wy_targets',{}));return;}
  if(step===1||step===4){
    const result=receipt(payload);const target=result.targets?.find(item=>item.profileId===childProfile.id);
    assert(target?.available && /^[0-9a-f]{64}$/.test(target.revision),'real target and revision');
    const i=step===1?0:1;
    nativeClaude(res,models.parent,null,tool(payload,'wy_delegate',{title:titles[i],instructions:'Return only this fixed local regression string: '+childAnswers[i],access:'write',workspaceMode:'shared',model:models.child,requestKey:'bugfix-child-'+i,profileId:target.profileId,profileRevision:target.revision}));return;
  }
  if(step===2||step===5){
    const result=receipt(payload);assert.equal(result.state,'queued');assert(result.childTaskId&&result.delegationId);
    accepted.push({childTaskId:result.childTaskId,delegationId:result.delegationId});
    nativeClaude(res,models.parent,parentTexts[step===2?0:1]);return;
  }
  if(step===3){
    assert(serialized.includes('宿主子任务结果通知')&&serialized.includes(accepted[0].childTaskId),'second delegation caused by first native notification');
    nativeClaude(res,models.parent,null,tool(payload,'wy_targets',{}));return;
  }
  if(step===6){
    assert(serialized.includes('宿主子任务结果通知')&&serialized.includes(accepted[1].childTaskId),'second child exact notification');
    nativeClaude(res,models.parent,parentTexts[2]);return;
  }
  assert.equal(step,7,'unexpected parent request sequence');assert(serialized.includes(followPrompt),'later user turn captured via composer');
  nativeClaude(res,models.parent,parentTexts[3]);
}
const server=createServer(async(req,res)=>{
  let row;
  try{
    if(req.method==='GET'&&req.url?.includes('/models')){res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({data:Object.values(models).map(id=>({id}))}));return;}
    const kind=req.url?.includes('messages')?'claude':req.url?.includes('responses')?'codex':null;
    if(req.method!=='POST'||!kind){res.writeHead(404);res.end();return;}
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const payload=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    row={kind,model:payload.model,at:new Date().toISOString()};report.requests.push(row);
    if(payload.model===models.stream&&kind==='codex'){
      assert(JSON.stringify(payload.input).includes(streamPrompt),'real user input');
      assert.equal(report.requests.filter(r=>r.model===models.stream).length,1,'one model request for fixed response');
      await nativeCodex(res,[prefix,openPart,closedPart,endPart],streamGates);return;
    }
    if(payload.model===models.child&&kind==='codex'){
      const i=childCount++;assert(i<2);row.childIndex=i;
      assert(JSON.stringify(payload.input).includes(childAnswers[i]),'child native accepted the exact owned instructions');
      await childGates[i].promise;
      if(!res.destroyed)await nativeCodex(res,[childAnswers[i]]);
      return;
    }
    if(payload.model===models.claudeStream&&kind==='claude'){assert(JSON.stringify(payload.messages).includes(claudePrompt));await nativeClaudeStream(res);return;}
    assert.equal(kind,'claude');assert.equal(payload.model,models.parent);
    parentResponse(payload,row,res);
  }catch(e){
    errors[row?.model??'fixture']=String(e.stack??e);console.error('SERVER-ERROR',errors[row?.model??'fixture']);if(!res.headersSent)res.writeHead(500);res.end();
  }
});
const q=(fn,...args)=>app.evaluate('('+fn.toString()+')(...'+JSON.stringify(args)+')');
async function wait(fn,label,ms=25000,model){
  const deadline=Date.now()+ms;let last;
  while(Date.now()<deadline){if(errors.fixture||model&&errors[model])throw Error(errors.fixture??errors[model]);last=await fn();if(last)return last;await pause(100);}
  throw Error('Timeout: '+label+'; last='+JSON.stringify(last)?.slice(0,160));
}
const check=(label,actual,expected)=>{const passed=JSON.stringify(actual)===JSON.stringify(expected);report.checks.push({label,passed,actual,expected});assert.deepEqual(actual,expected,label);console.log('PASS',label);};
const yes=(label,actual)=>check(label,!!actual,true);
async function identity(){
  const v=await app.mainEvaluate(`(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');return{pid:process.pid,exe:process.execPath,home:process.env.HOME,cliHome:process.env.SMARTDD_CLI_HOME,data:E.app.getPath('userData'),packaged:E.app.isPackaged}})()`,{label:'bugfix-app-identity'});
  assert.equal(v.pid,app.processId);assert.equal(realpathSync(v.exe),executable);assert.equal(v.home,home);assert.equal(v.cliHome,home);assert.equal(v.data,data);assert.equal(v.packaged,true);
  return v;
}
async function layout(){
  const id=await identity();
  report.window=await app.mainEvaluate(`(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==${id.pid}||E.app.getPath('userData')!==${JSON.stringify(data)})throw Error('identity');const wins=E.BaseWindow.getAllWindows().filter(w=>!w.isDestroyed()&&w.isVisible());if(wins.length!==1)throw Error('window identity');const win=wins[0],displays=E.screen.getAllDisplays(),secondary=displays.find(d=>d.id!==E.screen.getPrimaryDisplay().id),box=(secondary??E.screen.getPrimaryDisplay()).workArea,w=Math.min(1440,box.width),h=Math.min(900,box.height);win.setBounds({x:box.x+Math.max(0,Math.floor((box.width-w)/2)),y:box.y+Math.max(0,Math.floor((box.height-h)/2)),width:w,height:h});return{bounds:win.getBounds(),displays:displays.map(({id,workArea})=>({id,workArea})),displayId:E.screen.getDisplayMatching(win.getBounds()).id}})()`,{label:'bugfix-isolated-window'});
  // Only our own WebContents; the native system window is not focused or activated.
  await app.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
}
const find=(selector,text)=>q((s,t)=>[...document.querySelectorAll(s)].some(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&(t===null||e.textContent.trim()===t)),selector,text??null);
async function click(selector,text){
  await identity();
  await wait(()=>find(selector,text),selector+' '+(text??''),12000);
  const point=await q((s,t)=>{const e=[...document.querySelectorAll(s)].find(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&(t===null||e.textContent.trim()===t));if(!e||e.disabled)return null;e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null},selector,text??null);
  assert(point,'visible, uncovered control: '+selector+' '+(text??''));
  for(const type of ['mouseMoved','mousePressed','mouseReleased'])await app.cdp('Input.dispatchMouseEvent',{type,...point,...(type==='mouseMoved'?{}:{button:'left',clickCount:1})});
  report.actions.push({selector,text,point});
}
const taskRow=id=>'[data-testid="sidebar-agent-task"][data-task-id="'+id+'"]';
async function select(task){
  if(await q(()=>!!document.querySelector('.app.settings-mode')))await click('[data-testid="nav-home"]');
  if(!await find(taskRow(task.taskId))){
    const projectRow='[data-testid="sidebar-project"][data-project-id="'+task.projectId+'"] [data-testid="sidebar-project-toggle"]';
    await wait(()=>find(projectRow),'fixture project row',20000);
    const expanded=await q(s=>document.querySelector(s)?.getAttribute('aria-expanded')==='true',projectRow);
    if(!expanded)await click(projectRow);
  }
  await click(taskRow(task.taskId));
  await wait(()=>q(title=>document.querySelector('.agent-task-head h1')?.textContent===title,task.title),'active task '+task.title);
}
async function send(task,text){
  await select(task);await click('.agent-task-view textarea');
  await app.cdp('Input.insertText',{text});
  await wait(()=>q(text=>document.querySelector('.agent-task-view textarea')?.value===text,text),'actual composer text',5000);
  await click('.agent-task-view button[type="submit"]');
  await wait(()=>q(text=>[...document.querySelectorAll('.agent-user')].some(e=>e.textContent.includes(text)),text),'actual sent user bubble',15000);
}
async function theme(name,cls){
  await click('[data-testid="nav-settings"]');
  await click('.settings-nav button.nav-row','外观');
  await click('[aria-label="主题"]');
  await click('[role="option"]',name);
  await wait(()=>q(c=>document.documentElement.classList.contains(c),cls),'theme '+cls);
  await wait(async()=>!(await find('[role="listbox"]')),'closed theme menu');
}
async function shot(name){
  const target=join(root,name+'.png');await app.screenshot(target);report.screenshots.push(target);
}
const snapshot=task=>app.invoke('agentTasks.snapshot',task.taskId);
const relations=task=>app.invoke('agentTasks.relations',task.taskId);
async function textOf(task,item){
  if(!item.payload?.truncated)return item.payload?.text;
  let offset=0,buff='';
  for(let n=0;n<50;n++){
    const r=await app.invoke('agentTasks.itemBody',task.taskId,item.itemId,offset,item.revision);
    buff+=r.chunk;
    if(r.done)return JSON.parse(buff).text;
    assert(r.next>offset);offset=r.next;
  }
}
async function getAssistant(task,match){
  const s=await snapshot(task);
  for(const item of s.items.filter(i=>i.type==='assistant_message')){
    try{if(match(await textOf(task,item),item,s))return {s,item};}catch(e){if(!String(e).includes('已更新'))throw e;}
  }
  return null;
}
const hasText=(text)=>q(t=>[...document.querySelectorAll('.agent-assistant')].some(e=>e.textContent.includes(t)),text);
const chartLoaded=()=>q(()=>{const im=document.querySelector('.agent-mermaid img');return !!im&&im.complete&&im.naturalWidth>0&&im.naturalHeight>0;});
async function scrollElement(selector){
  await q(s=>{const e=document.querySelector(s);if(!e)throw Error('missing '+s);e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});return true},selector);
}
async function svgInfo(){
  const value=await q(async()=>{const im=document.querySelector('.agent-mermaid img');if(!im)return null;const r=im.getBoundingClientRect(),root=im.closest('.agent-mermaid-slot').getBoundingClientRect();const canvas=document.createElement('canvas');canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;const ctx=canvas.getContext('2d');ctx.drawImage(im,0,0);const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;let pixels=0;const colors=new Set();for(let i=0;i<rgba.length;i+=4){if(rgba[i+3]>0){pixels++;if(colors.size<4096)colors.add(rgba[i]+','+rgba[i+1]+','+rgba[i+2]);}}const digest=await crypto.subtle.digest('SHA-256',rgba);return{width:im.naturalWidth,height:im.naturalHeight,displayWidth:r.width,slotWidth:root.width,pixels,colors:colors.size,src:im.src,sha:Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')}});
  yes('图表尺寸非零且适应可用宽度',value.width>0&&value.height>0&&value.displayWidth<=value.slotWidth+.5);
  yes('图表不是空白图片',value.pixels>100&&value.colors>10);
  yes('图表使用 Blob SVG、非聊天页注入的 SVG/HTML',value.src.startsWith('blob:'));
  return {width:value.width,height:value.height,displayWidth:value.displayWidth,slotWidth:value.slotWidth,sha:value.sha,pixels:value.pixels,colors:value.colors};
}
async function expandHistorical(){
  if(await find('.agent-assistant .agent-older'))await click('.agent-assistant .agent-older');
  await wait(()=>hasText('END-20261202'),'history exact tail');
}
async function streamingCase(task,other){
  await theme('浅色','ylight');
  await send(task,streamPrompt);
  const observed=await wait(()=>getAssistant(task,(text,item)=>text===prefix&&item.terminal===null&&item.payload.streamPartial),'cumulative prefix before final',35000,models.stream);
  const itemId=observed.item.itemId;
  check('B02 streaming snapshot owns exact prefix and still pending',observed.item.terminal,null);
  await wait(()=>hasText('LIVE-PREFIX-END-20261202'),'long prefix auto-restored',22000,models.stream);
  yes('B02 leading heading and last line both rendered',await hasText(heading));
  await scrollElement('.agent-assistant h1');await shot('01-stream-prefix-light');
  await select(other);await select(task);
  await wait(()=>hasText('LIVE-PREFIX-END-20261202'),'long prefix survives task switch',22000,models.stream);
  yes('B02 switching tasks preserves leading text',await hasText(heading));
  check('B02 same persisted streaming item after switch',(await getAssistant(task,(text)=>text===prefix)).item.itemId,itemId);
  streamGates[0].release();
  await wait(()=>getAssistant(task,(text,item)=>text===prefix+openPart&&!item.terminal),'open Mermaid streaming body',20000,models.stream);
  await wait(()=>hasText('flowchart TD'),'open Markdown code visible',20000,models.stream);
  check('B03 unclosed live Mermaid remains code, not a graph',await q(()=>document.querySelectorAll('.agent-mermaid').length),0);
  streamGates[1].release();
  await wait(()=>getAssistant(task,(text,item)=>text===prefix+openPart+closedPart&&!item.terminal),'closed Mermaid while streaming',20000,models.stream);
  await wait(()=>find('.agent-mermaid'),'closed Mermaid slot in live text',20000);
  await scrollElement('.agent-mermaid');
  await wait(chartLoaded,'live isolated Mermaid image rendered',25000,models.stream);
  yes('B03 complete fence renders before final',await chartLoaded());
  const light=await svgInfo();report.light=light;await shot('02-mermaid-light-live');
  // Further suffix will cause a Markdown rerender; keep the existing completed graph.
  streamGates[2].release();
  const done=await wait(()=>getAssistant(task,(text,item,s)=>text===body&&item.terminal==='completed'&&s.status==='completed'&&!s.run?.busy),'complete canonical assistant text',35000,models.stream);
  check('B02 final replaces same partial row',done.item.itemId,itemId);
  const count=done.s.items.filter(i=>i.type==='assistant_message').length;
  check('B02 one and only one assistant item after full completion',count,1);
  await wait(()=>hasText('END-20261202'),'full tail DOM after final',25000);
  yes('B02 final start remains present',await hasText(heading));
  await wait(()=>q(()=>document.querySelectorAll('.agent-mermaid-slot').length===2),'invalid Mermaid slot');
  await q(()=>{document.querySelectorAll('.agent-mermaid-slot')[1].scrollIntoView({block:'center',behavior:'instant'});return true;});
  await wait(()=>find('.agent-mermaid-error'),'invalid Mermaid fallback',25000);
  yes('B03 invalid chart retains exact source',await q(()=>[...document.querySelectorAll('.agent-mermaid pre code')].some(e=>e.textContent.includes('not a valid diagram'))));
  yes('B03 ordinary fenced JS remains ordinary code',await hasText('const normalCode = 42;'));
  await scrollElement('.agent-mermaid-error');await shot('03-mermaid-invalid-source');
  await scrollElement('.agent-mermaid');
  await wait(chartLoaded,'historical graph ready',22000);
  await click('.agent-mermaid button','显示图表源码');
  yes('B03 source toggle shows original source',await q(src=>document.querySelector('.agent-mermaid pre code')?.textContent===src,diagramSource));
  await click('.agent-mermaid button','隐藏图表源码');
  await wait(()=>q(()=>{const card=document.querySelector('.agent-mermaid');return !card?.querySelector('pre')&&!!card?.querySelector('img')}),'selected valid chart hides source');
  check('B03 hiding valid source keeps graph and malformed source remains visible',await q(()=>{const cards=document.querySelectorAll('.agent-mermaid');return cards.length===2&&!cards[0].querySelector('pre')&&!!cards[0].querySelector('img')&&!!cards[1].querySelector('pre')}),true);
  await theme('深色','ydark');
  await select(task);await expandHistorical();await wait(()=>find('.agent-mermaid'),'historical dark slot');await scrollElement('.agent-mermaid');
  await wait(chartLoaded,'historical dark rendered image',25000);
  const dark=await svgInfo();report.dark=dark;
  yes('B03 dark theme regenerates a distinct SVG',dark.sha!==light.sha);
  await shot('04-mermaid-dark-history');
}
async function claudeStreamCase(task,other){
  await send(task,claudePrompt);
  const live=await wait(()=>getAssistant(task,(text,item)=>text===claudePrefix&&!item.terminal&&item.payload.streamPartial),'Claude SDK raw first text block checkpoint',60000,models.claudeStream);
  await wait(()=>hasText('CLAUDE-FIRST-20261202'),'Claude initial text is visible',20000,models.claudeStream);
  await select(other);await select(task);
  await wait(()=>hasText('CLAUDE-FIRST-20261202'),'Claude partial after navigation',20000,models.claudeStream);
  yes('B02 Claude partial prefix preserved on switch',await hasText('Claude 实时首段'));
  await shot('07-claude-prefix-dark');
  claudeGate.release();
  const end=await wait(()=>getAssistant(task,(text,item,s)=>text===claudePrefix+claudeSuffix&&item.terminal==='completed'&&s.status==='completed'&&!s.run?.busy),'Claude SDK authoritative snapshot',45000,models.claudeStream);
  check('B02 Claude real SDK final replaces stream block identity',end.item.itemId,live.item.itemId);
  check('B02 Claude real SDK no duplicate assistant body',end.s.items.filter(i=>i.type==='assistant_message').length,1);
  await wait(()=>hasText('CLAUDE-LAST-20261202'),'Claude final complete tail');
  yes('B02 Claude final still has prefix',await hasText('CLAUDE-FIRST-20261202'));
  await shot('08-claude-final-dark');
}
function replies(task,text){return getAssistant(task,(t,i)=>t===text&&i.terminal==='completed');}
async function ancestryDom(){
  return q(()=>[...document.querySelectorAll('.agent-child-summary')].map(card=>({turnId:card.closest('.agent-turn')?.dataset.turnId,caption:card.querySelector('summary')?.textContent,titles:[...card.querySelectorAll('.agent-child-title')].map(e=>e.firstChild?.textContent)})));
}
async function delegationCase(task){
  await select(task);
  if(await q(()=>document.querySelector('[data-testid="agent-delegation-toggle"]')?.getAttribute('aria-pressed')!=='true'))await click('[data-testid="agent-delegation-toggle"]');
  await wait(()=>q(()=>document.querySelector('[data-testid="agent-delegation-toggle"]')?.getAttribute('aria-pressed')==='true'),'delegation enabled');
  await send(task,parentPrompt);
  const first=await wait(()=>replies(task,parentTexts[0]),'first parent receipt (native Claude SDK)',60000,models.parent);
  const original=first.s.items.find(i=>i.type==='user_message'&&i.payload.text===parentPrompt)?.turnId;
  assert(original,'original human turn id');report.originalTurnId=original;
  await wait(()=>accepted.length===1,'one accepted real delegation and receipt',30000,models.parent);
  childGates[0].release();
  await wait(()=>replies(task,parentTexts[1]),'result notification starts the second native delegation',60000,models.parent);
  await wait(()=>accepted.length===2,'second accepted real delegation and receipt',30000,models.parent);
  childGates[1].release();
  await wait(async()=>{const completed=await replies(task,parentTexts[2]);if(!completed||completed.s.run?.busy)return false;const r=await relations(task);return r.childrenTotal===2&&r.children.every(c=>c.state==='delivered')?r:null;},'both actual children delivered and parent final',70000,models.parent);
  const initial=await relations(task);
  check('B01 all two child origins equal original human turn',initial.children.map(c=>c.originTurnId),[original,original]);
  yes('B01 second child has a separate original notification-creation item',initial.children[0].creationItemId!==initial.children[1].creationItemId);
  await wait(async()=>{const r=await ancestryDom();return r.length===1&&r[0].titles.length===2},'inline summary with two children');
  const idsBefore=await ancestryDom();
  check('B01 single inline card attached to original turn before continuation',idsBefore[0].turnId,original);
  await scrollElement('.agent-child-summary');await shot('05-host-children-original');
  await send(task,followPrompt);
  await wait(()=>replies(task,parentTexts[3]),'unrelated continuation completed',50000,models.parent);
  await wait(async()=>{const r=await ancestryDom();return r.length===1&&r[0].titles.length===2},'old card after second human round');
  check('B01 unchanged card identity, names, and counts after new round',await ancestryDom(),idsBefore);
  yes('B01 old card stays above unrelated continuation',await q(prompt=>{const card=document.querySelector('.agent-child-summary'),next=[...document.querySelectorAll('.agent-user')].find(e=>e.textContent.includes(prompt));return !!card&&!!next&&!!(card.compareDocumentPosition(next)&Node.DOCUMENT_POSITION_FOLLOWING)&&card.closest('.agent-turn')!==next.closest('.agent-turn')},followPrompt));
  await click('.agent-lineage-toggle');
  await wait(()=>q(()=>document.querySelectorAll('.agent-lineage [data-child-id]').length===2),'right panel overall relation');
  await scrollElement('.agent-child-summary');await shot('06-host-children-after-continuation');
  check('B01 overall relation panel still includes both children',await q(()=>document.querySelectorAll('.agent-lineage [data-child-id]').length),2);
  await click('.agent-lineage header button');
  await select(task);check('B01 parent child origin persists on task reopen',(await ancestryDom())[0].turnId,original);
  report.actualDelegation={accepted,children:initial.children.map(c=>({id:c.childTaskId,title:c.title,state:c.state,originTurnId:c.originTurnId,creationItemId:c.creationItemId})),parentNativeRequests:parentStage};
}
async function runCase(name,fn){try{await fn();report.cases.push({name,passed:true});console.log('CASE PASSED',name);}
catch(error){report.cases.push({name,passed:false,error:String(error.stack??error)});console.error('CASE FAILED',name,error.stack??error);try{await shot('failed-'+name);report.cases.at(-1).visible=await q(()=>document.body.innerText.slice(0,7000));}catch{}}
finally{writeFileSync(join(root,'partial-result.json'),JSON.stringify(report,null,2)+'\n');}}
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3425,'127.0.0.1',resolve);});
  app=await openElectron({userData:data,env,executable,cwd:repo,inspectMain:true});
  report.identity=await identity();await layout();
  await app.invoke('agents.refreshTools');
  for(const kind of ['codex','claude']){
    const custom=await app.invoke('agents.customToolPath',kind,'/Users/liubu/.local/bin/'+kind);
    assert(custom.tool?.installed,'verified installed CLI '+kind);
  }
  const tools=await app.invoke('agents.tools');
  const codex=tools.find(t=>t.kind==='codex'&&t.installed),claude=tools.find(t=>t.kind==='claude'&&t.installed);
  assert(codex&&claude);report.nativeTools=[codex,claude].map(t=>({kind:t.kind,version:t.version,path:t.customPath}));
  const provider=await app.invoke('agents.saveProvider',{name:'Local bugfix acceptance (no real account)',preset:'magpie',endpoints:{responses:'http://127.0.0.1:3425/v1',anthropic:'http://127.0.0.1:3425/'},models:Object.values(models).map(id=>({id,name:id}))});
  const streamProfile=await app.invoke('agents.save',{name:'本地 Codex 执行器',toolId:codex.id,source:'provider',providerId:provider.id,models:[models.stream,models.child],defaultModel:models.stream,isDefault:true});
  const parentProfile=await app.invoke('agents.save',{name:'本地主任务 Claude',toolId:claude.id,source:'provider',providerId:provider.id,models:[models.parent,models.claudeStream],defaultModel:models.parent});
  childProfile=streamProfile; // A single (provider,tool) pair has one profile with multiple models.
  const project=await app.invoke('projects.create',{name:'Bugfix 独立验收项目',aliases:[],description:'本地合成夹具',rulesPath:null},[{label:'项目目录',path:cwd}]);
  const create=async(title,profile,model)=>({...await app.invoke('agentTasks.create',{projectId:project.id,dirId:project.dirs[0].id,cwd,title,profileId:profile.id,model,tier:'ask'}),title,projectId:project.id});
  const streamTask=await create('流式正文与 Mermaid 回归',streamProfile,models.stream);
  const otherTask=await create('仅供切换的空任务',streamProfile,models.stream);
  const parentTask=await create('主任务与两次真实宿主委派',parentProfile,models.parent);
  const claudeTask=await create('Claude 原生流式回归',parentProfile,models.claudeStream);
  report.fixtures={streamTask,otherTask,parentTask,claudeTask};
  // Fixture setup is complete. The actions under test below only use real UI inputs.
  await app.cdp('Page.reload');
  await app.waitFor('!!document.querySelector("[data-testid=nav-settings]")',20000,{navigation:true});
  await runCase('B02-B03',()=>streamingCase(streamTask,otherTask));
  streamGates.forEach(g=>g.release());
  await runCase('B01',()=>delegationCase(parentTask));
  childGates.forEach(g=>g.release());
  await runCase('B02-Claude',()=>claudeStreamCase(claudeTask,otherTask));
}catch(error){report.setupError=String(error.stack??error);console.error(report.setupError);}
finally{
  [...streamGates,...childGates,claudeGate].forEach(g=>g.release());
  if(app){
    report.rendererErrors=app.rendererErrors;
    try{
      const id=await identity();
      try{await app.mainEvaluate(`(()=>{const E=process.getBuiltinModule('module').createRequire(process.execPath)('electron');if(process.pid!==${id.pid}||E.app.getPath('userData')!==${JSON.stringify(data)})throw Error('identity');setTimeout(()=>E.app.quit(),75);return true})()`,{label:'bugfix-app-quit'});}
      catch(error){report.quitRequestError=String(error);}
      report.exit=await app.waitForExit(20000);
    }catch(error){report.exitError=String(error);report.cleanupExit=await app.crash().catch(e=>String(e));}
    writeFileSync(join(root,'app.log'),app.logs());
  }
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  report.serverErrors=errors;report.ended=new Date().toISOString();
  report.passed=!report.setupError&&report.cases.length===3&&report.cases.every(c=>c.passed)&&!Object.keys(errors).length&&!report.rendererErrors?.length&&report.exit?.code===0&&!report.exit?.signal;
  writeFileSync(join(root,'result.json'),JSON.stringify(report,null,2)+'\n');console.log('COMPLETE',report.passed,join(root,'result.json'));
  if(!report.passed)process.exitCode=1;
}
