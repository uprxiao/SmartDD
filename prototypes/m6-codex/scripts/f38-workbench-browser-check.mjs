import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';

const root=process.argv[2]??await mkdtemp(resolve(tmpdir(),'willyou-f38-browser.'));
const origin=process.argv[3]??'http://127.0.0.1:5187';
assert.equal(new URL(origin).hostname,'127.0.0.1','only the local synthetic preview is supported');
const evidence=resolve(root,'evidence');
const profile=resolve(root,'browser-fixture-'+process.pid);
await mkdir(evidence,{recursive:true});await mkdir(profile,{recursive:true});
const child=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--window-size=1440,900','about:blank'],{stdio:['ignore','ignore','ignore']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(label,fn,timeout=10000){
  const end=Date.now()+timeout; let last;
  while(Date.now()<end){try{const r=await fn();if(r)return r;last=r}catch(e){last=e.message}await sleep(80)}
  throw Error('Timed out: '+label+' ('+last+')');
}
const steps=[],errors=[],screens=[],scenarioFixtureSelections=[];
let ws,id=0;const pending=new Map();
const req=(method,params={})=>new Promise((resolve,reject)=>{
  const seq=++id;
  const timer=setTimeout(()=>{pending.delete(seq);reject(Error('CDP timeout '+method))},15000);
  pending.set(seq,{resolve,reject,timer});
  ws.send(JSON.stringify({id:seq,method,params}));
});
const js=async expression=>{
  const out=await req('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(out.exceptionDetails)throw Error(out.exceptionDetails.text+': '+out.exceptionDetails.exception?.description);
  return out.result.value;
};
const q=s=>JSON.stringify(s);
const find=(text,scope='body',selector='button')=>`
(()=>{const items=[...document.querySelectorAll(${q(scope)}+' '+${q(selector)})];return items.find(el=>el.textContent.trim().replace(/\\s+/g,' ')===${q(text)}&&el.getClientRects().length)||null})()`;
const contains=text=>js(`document.body.innerText.includes(${q(text)})`);
const waitText=text=>until('visible '+text,()=>contains(text));
async function selectedElement(expression){
  const found=await until('element '+expression,()=>js(`(()=>{const el=${expression};return !!el&&el.getClientRects().length>0})()`));
  assert.ok(found);
  return await js(`(()=>{const el=${expression};el.scrollIntoView({block:'center',inline:'nearest'});const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,visible:!!hit&&(el.contains(hit)||hit===el),disabled:!!el.disabled,actual:hit?.outerHTML?.slice(0,160)}})()`);
}
async function clickExpression(expression){
  let pos=await selectedElement(expression);
  if(!pos.visible){await sleep(100);pos=await selectedElement(expression)}
  assert.ok(pos.visible,'click center obstructed: '+JSON.stringify(pos));assert.ok(!pos.disabled,'button disabled');
  await req('Input.dispatchMouseEvent',{type:'mouseMoved',x:pos.x,y:pos.y});
  await req('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',x:pos.x,y:pos.y,clickCount:1});
  await req('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',x:pos.x,y:pos.y,clickCount:1});
  await sleep(110);
}
const click=(text,scope='body',selector='button')=>clickExpression(find(text,scope,selector));
const css=s=>`document.querySelector(${q(s)})`;
const field=s=>clickExpression(css(s));
const read=selector=>js(`document.querySelector(${q(selector)})?.innerText??''`);
const disabled=(text,scope='body')=>js(`(()=>{let el=${find(text,scope)};return !!el&&el.disabled})()`);
async function clickLabel(text,scope='body'){
  const expr=`[...document.querySelectorAll(${q(scope)}+' label')].find(el=>el.innerText.includes(${q(text)})&&el.querySelector('input[type=radio]'))`;
  await clickExpression(expr);
}
async function selectByKeyboard(selector,value) {
  // Only the prototype's synthetic scenario controls may be initialized as fixtures.
  // Try real keyboard input first; no production/business control uses a DOM setter.
  assert.ok(['[aria-label="模拟调度场景"]','[aria-label="原型演示结果"]'].includes(selector));
  const expr=css(selector);
  const info=await js(`(()=>{const s=${expr};return {index:s.selectedIndex,options:[...s.options].map(o=>o.value)}})()`);
  const dest=info.options.indexOf(value);assert.ok(dest>=0);
  if(dest===info.index)return;
  await js(`(()=>{const s=${expr};s.scrollIntoView({block:'center'});s.focus();return document.activeElement===s})()`);
  const key=dest>info.index?'ArrowDown':'ArrowUp';
  for(let times=0;times<Math.abs(dest-info.index);times++)await press(key);
  if(await js(`${expr}.value===${q(value)}`))return;
  // Native select popup key delivery differs in macOS headless Chrome.
  // Select the intended synthetic fixture without claiming native select verification.
  await js(`(()=>{const s=${expr};Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,${q(value)});s.dispatchEvent(new Event('change',{bubbles:true}));return s.value})()`);
  await until('select scenario '+value,()=>js(`${expr}.value===${q(value)}`));
  scenarioFixtureSelections.push({selector,value,method:'synthetic scenario fixture only'});
}
async function press(key,modifiers=0){
  const codes={Enter:13,ArrowDown:40,ArrowUp:38,End:35,Home:36,Backspace:8,a:65,Escape:27};
  const code=codes[key]??0;
  await req('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code:key.length===1?'Key'+key.toUpperCase():key,windowsVirtualKeyCode:code,modifiers});
  await req('Input.dispatchKeyEvent',{type:'keyUp',key,code:key.length===1?'Key'+key.toUpperCase():key,windowsVirtualKeyCode:code,modifiers});
}
async function input(selector,value,{select=false}={}){
  await field(selector);
  if(select)await press('a',2);
  await req('Input.insertText',{text:value});
  await sleep(100);
}
async function snapshot(name){
  await sleep(180);
  const shot=await req('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const path=resolve(evidence,name+'.png');await writeFile(path,Buffer.from(shot.data,'base64'));screens.push(name+'.png');
}
function passed(label){steps.push({label,status:'pass'});console.log('PASS',label)}
async function navigate(query,width=1440,height=900){
  await req('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await req('Page.navigate',{url:origin+'/?'+query});
  await until('page ready',()=>js(`document.readyState==='complete'&&document.querySelector('.m16-workspace')!==null`));
  await sleep(160);
}
const query=(mode,theme='light')=>'preview=m16&f35=1&m16='+mode+'&theme='+theme;
const sidebarCount=async()=>js(`Number([...document.querySelectorAll('.m16-sidebar .m16-side-link')].find(e=>e.textContent.includes('全部计划')).querySelector('span').textContent)`);
const trialCount=async()=>js(`Number([...document.querySelectorAll('.m16-sidebar .m16-side-link')].find(e=>e.textContent.includes('试运行与草稿')).querySelector('span').textContent)`);
const promptText=()=>read('.m16-prompt-holder .cm-content');
let succeeded=false, failure='';
try{
  const active=await until('private Chrome DevTools port',async()=>{try{return (await readFile(resolve(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]}catch{return null}},15000);
  const targets=await (await fetch('http://127.0.0.1:'+active+'/json/list')).json();
  const target=targets.find(t=>t.type==='page');assert.ok(target);
  ws=new WebSocket(target.webSocketDebuggerUrl);
  ws.addEventListener('message',ev=>{
    const msg=JSON.parse(ev.data);
    if(msg.id){const p=pending.get(msg.id);if(p){clearTimeout(p.timer);pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result)}}
    else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description??msg.params.exceptionDetails.text);
  });
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
  await req('Page.enable');await req('Runtime.enable');

  // Exact prior review link: no scheduling question even without optimizing.
  await navigate(query('prompt-trial-question'));
  await until('original example input',()=>js("document.querySelector('.m16-form-main input')?.value.includes('每日开源项目分析')"));
  const fixedPlans=await sidebarCount(),fixedPrompt=await promptText();
  await click('试运行','.m16-dialog');
  await waitText('WillYou 内置定时任务（固定）');
  assert.equal(await js("document.querySelector('[aria-label=\"原型演示结果\"]').value"),'known-context');
  assert.ok((await read('.m16-wb-config-summary')).includes('WillYou 内置定时任务（固定）'));
  await snapshot('00-fixed-schedule-setup');
  await click('开始试运行','.m16-dialog');
  let sawQuestion=false;
  await until('known scheduling facts continue without question',async()=>{
    if(await js("!!document.querySelector('.m16-wb-question')"))sawQuestion=true;
    return await contains('采用此版本并启用');
  });
  assert.equal(sawQuestion,false);
  assert.equal(await contains('每日自动运行想用哪种方式触发'),false);
  assert.equal(await contains('另行考虑外部调度'),false);
  assert.equal(await trialCount(),1);assert.equal(await sidebarCount(),fixedPlans);
  await snapshot('00b-no-scheduling-question');
  await click('执行过程','.m16-trial-page');
  await waitText('WillYou 固定调度上下文');
  await waitText('已自动应用固定调度信息');
  await snapshot('00c-fixed-schedule-process');
  await click('返回修改','.m16-trial-page');
  assert.equal(await promptText(),fixedPrompt);
  await click('查看记录','.m16-dialog');
  await click('采用此版本并启用','.m16-trial-page');
  await click('确认启用','.m16-wb-trial-confirm');
  await waitText('暂无运行记录，首次执行后将在这里显示');
  assert.equal(await sidebarCount(),fixedPlans+1);
  passed('原评审链接无调度问答，未润色原文也可按固定 WillYou 调度完成一次试跑并启用');

  // This plan does not specify first-run analysis scope. A missing genuine
  // business rule in formal execution ends in a report, never a question card.
  await selectByKeyboard('[aria-label="模拟调度场景"]','unattended-question');
  await click('模拟触发','.m16-content');
  await waitText('需补充执行规则');
  await click('查看原因','.m16-history');
  await waitText('本次运行失败');
  await waitText('是否也需要对已有的 Fork 项目进行一轮分析');
  assert.equal(await js("!!document.querySelector('.m16-wb-question')"),false);
  assert.equal(await contains('询问定时触发方式'),false);
  await click('执行过程','.m16-run-page');
  await waitText('WillYou 固定调度上下文');
  await waitText('核对已确认的业务规则');
  await snapshot('10-formal-unresolved');
  passed('正式执行确认固定调度；仅真实缺少业务规则时汇报后收口，不等待用户选择');

  // A different route explicitly demonstrates a real unresolved business rule.
  await navigate(query('prompt-trial-business-question'));
  await until('example plan input',()=>js("document.querySelector('.m16-form-main input')?.value.includes('每日开源项目分析')"));await waitText('AI 优化');
  assert.equal(await js("document.documentElement.dataset.theme"),'light');
  const plansBefore=await sidebarCount();
  const original=await promptText();assert.ok(original.includes('每天分析'));
  await snapshot('01-editor-light');
  passed('编辑器打开且未增加正式计划');

  await click('AI 优化','.m16-dialog');
  await waitText('准备优化提示词');
  await click('开始优化','.m16-dialog');
  await waitText('应用优化');
  await until('candidate available',async()=>!(await disabled('应用优化','.m16-dialog')));
  assert.equal(await read('[aria-label="原始提示词内容"]'),original);
  assert.ok((await read('[aria-label="优化后的提示词内容"]')).includes('无人值守执行规则'));
  assert.ok(!(await read('[aria-label="优化后的提示词内容"]')).includes('本计划唯一的正式调度入口'));
  await snapshot('02-ai-compare');
  const delegationLabel=`[...document.querySelectorAll('.m16-form-settings label')].find(el=>el.textContent.includes('启用多 Agent 委派'))`;
  await clickExpression(delegationLabel);
  await waitText('计划配置已变化');
  assert.equal(await disabled('应用优化','.m16-dialog'),true);
  await clickExpression(delegationLabel);
  await until('matching config restores apply',async()=>!(await disabled('应用优化','.m16-dialog')));
  await input('[aria-label="追加优化要求"]','只报告新增发现');
  await click('继续调整','.m16-dialog');
  await until('refined text',async()=>(await read('[aria-label="优化后的提示词内容"]')).includes('只报告新增发现'));
  await click('取消优化','.m16-dialog');
  assert.equal(await promptText(),original);
  passed('AI 优化对比、补充要求和取消不修改草稿');

  await click('AI 优化','.m16-dialog');
  await waitText('准备优化提示词');
  await click('开始优化','.m16-dialog');
  await until('candidate after reenter',async()=>(await read('[aria-label="优化后的提示词内容"]')).includes('无人值守执行规则'));
  await input('[aria-label="追加优化要求"]','仅报告重要新增发现');
  await click('继续调整','.m16-dialog');
  await until('refined second candidate',async()=>(await read('[aria-label="优化后的提示词内容"]')).includes('仅报告重要新增发现'));
  await click('应用优化','.m16-dialog');
  assert.ok((await promptText()).includes('无人值守执行规则')||await contains('无人值守执行规则'));
  assert.equal(await sidebarCount(),plansBefore);
  await click('预览','.m16-dialog');
  await until('Markdown preview',()=>js("!![...document.querySelectorAll('.schedule-markdown-preview h2')].find(h=>h.textContent.includes('无人值守执行规则'))"));
  await click('编辑','.m16-dialog');
  passed('明确应用才写入草稿并支持 Markdown 预览，未创建计划');

  await click('试运行','.m16-dialog');
  await waitText('先试跑一遍，再正式启用');
  await clickLabel('独立 Git Worktree','.m16-dialog');
  assert.equal(await js("document.querySelector('[aria-label=\"原型演示结果\"]').value"),'question');
  await snapshot('03-trial-setup');
  await click('开始试运行','.m16-dialog');
  await waitText('需要补充业务规则');
  assert.ok((await read('.m16-wb-question-title')).includes('已有的 Fork'));
  assert.equal(await contains('每日自动运行想用哪种方式触发'),false);
  assert.equal(await contains('另行考虑外部调度'),false);
  assert.equal(await js("document.querySelectorAll('.m16-wb-question input[type=radio]:checked').length"),0);
  assert.equal(await disabled('提交回答','.m16-wb-question'),true);
  assert.equal(await sidebarCount(),plansBefore);assert.equal(await trialCount(),1);
  await snapshot('04-trial-question');
  await clickLabel('建立基线，并分析已有项目中的重点能力','.m16-wb-question');
  await click('提交回答','.m16-wb-question');
  await waitText('将试跑决定加入提示词');
  await waitText('尚未验证无人值守');
  assert.equal(await js(`!!(${find('采用此版本并启用','.m16-trial-page')})`),false);
  await snapshot('05-human-result');
  passed('独立试跑仅澄清真实业务规则，未预选答案，同轮完成不等于无人值守通过');

  await click('补入草稿','.m16-trial-page');
  await waitText('草稿已修改 · 前次测试不再匹配');
  await click('试运行','.m16-dialog');
  assert.equal(await js("document.querySelector('[aria-label=\"原型演示结果\"]').value"),'completed');
  await clickLabel('独立 Git Worktree','.m16-dialog');
  await selectByKeyboard('[aria-label="原型演示结果"]','question');
  await click('开始试运行','.m16-dialog');
  await waitText('采用此版本并启用');
  assert.equal(await js("!!document.querySelector('.m16-wb-question')"),false);
  assert.equal(await trialCount(),2);assert.equal(await sidebarCount(),plansBefore);
  await waitText('最终回复');await snapshot('06-unattended-result');
  await click('执行过程','.m16-trial-page','button');
  await waitText('开始执行提示词');
  await waitText('已按草稿中的业务规则继续');
  await click('运行结果','.m16-trial-page','button');
  await waitText('执行回执汇总');
  await click('查看完整测试任务','.m16-trial-page');
  await waitText('独立测试会话');
  await waitText('开始执行提示词');
  await snapshot('06b-independent-task');
  await click('返回试运行记录','.m16-trial-page');
  await click('采用此版本并启用','.m16-trial-page');
  await waitText('确认保存并启用正式计划');
  await snapshot('07-adopt-confirmation');
  assert.equal(await sidebarCount(),plansBefore);
  await click('确认启用','.m16-wb-trial-confirm');
  await waitText('暂无运行记录，首次执行后将在这里显示');
  assert.equal(await sidebarCount(),plansBefore+1);
  await snapshot('08-formal-plan');
  passed('补规则后二次试跑完成，确认启用只创建一个正式计划且无正式历史');

  await clickExpression(`[...document.querySelectorAll('.m16-sidebar button')].find(e=>e.textContent.includes('试运行与草稿'))`);
  await waitText('待确认草稿');
  assert.equal(await js("document.querySelectorAll('.m16-wb-history-card:nth-of-type(2) .m16-wb-history-row').length"),2);
  await snapshot('09-independent-history');
  passed('两个独立试跑仍可追溯');
  await field('.app-rail [aria-label="工作台"]');
  await until('normal workspace route',()=>js("!document.querySelector('.m16-workspace')&&!!document.querySelector('.sidebar:not(.scheduled-sidebar)')"));
  assert.equal(await js("[...document.querySelectorAll('.sidebar:not(.scheduled-sidebar)')].some(s=>s.innerText.includes('每日开源项目分析'))"),false);
  await snapshot('09b-home-task-list');
  await field('.app-rail [aria-label="定时任务"]');
  await waitText('试运行与草稿');
  assert.equal(await trialCount(),2);
  passed('普通工作台不出现试跑或正式定时计划任务；切回仍保留试跑记录');

  // The confirmed rule now exists in the adopted draft. The same question
  // fixture must continue automatically even when it appears in a formal run.
  await clickExpression(`[...document.querySelectorAll('.m16-sidebar button.m16-side-plan')].find(e=>e.textContent.includes('每日开源项目分析'))`);
  await selectByKeyboard('[aria-label="模拟调度场景"]','unattended-question');
  await click('模拟触发','.m16-content');
  await waitText('按已确认业务规则继续，同一轮获得最终结果');
  await click('查看结果','.m16-history');
  await waitText('最终回复');
  assert.equal(await js("!!document.querySelector('.m16-wb-question')"),false);
  await snapshot('10b-formal-resolved');
  passed('正式运行发现已确认的真实业务规则，按规则同轮完成且无问答');

  await navigate(query('prompt-trial','dark'),1280,800);
  await click('AI 优化','.m16-dialog');
  await waitText('准备优化提示词');
  await click('开始优化','.m16-dialog');
  await until('dark comparison ready',async()=>(await read('[aria-label="优化后的提示词内容"]')).includes('无人值守'));
  assert.equal(await js("document.documentElement.dataset.theme"),'dark');
  await snapshot('11-optimizer-dark');
  await click('演示控制','.m16-dialog','summary');
  await click('模拟优化失败','.m16-dialog');
  await waitText('本次优化请求失败（合成）');
  assert.equal(await disabled('应用优化','.m16-dialog'),true);
  await click('重试优化','.m16-dialog');
  await until('candidate restored after failure',async()=>!(await disabled('应用优化','.m16-dialog')));
  assert.ok(await js("document.querySelector('.m16-dialog').getBoundingClientRect().width<=innerWidth"));
  await click('取消优化','.m16-dialog');
  await click('试运行','.m16-dialog');
  await selectByKeyboard('[aria-label="原型演示结果"]','waiting');
  await click('开始试运行','.m16-dialog');
  await waitText('等待本人授权（合成）');
  assert.equal(await js(`!!(${find('采用此版本并启用','.m16-trial-page')})`),false);
  await snapshot('12-approval-dark');
  await click('本人批准继续（合成）','.m16-trial-page');
  await until('approval test completed',()=>js("!!document.querySelector('.m16-trial-page .m16-run-status.completed')"));
  await waitText('尚未验证无人值守');
  assert.equal(await js(`!!(${find('采用此版本并启用','.m16-trial-page')})`),false);
  passed('深色主题和实际审批模拟，不能自动批准或计为无人值守通过');

  await navigate(query('prompt-trial-edit','light'),780,780);
  await waitText('编辑计划');
  assert.ok(await js("document.querySelector('.m16-dialog').getBoundingClientRect().width<=innerWidth"));
  await click('AI 优化','.m16-dialog');
  await waitText('准备优化提示词');
  await click('开始优化','.m16-dialog');
  await until('narrow comparison',async()=>(await read('[aria-label="优化后的提示词内容"]')).includes('无人值守'));
  await snapshot('13-optimizer-narrow');
  await click('取消优化','.m16-dialog');
  await click('试运行','.m16-dialog');
  await selectByKeyboard('[aria-label="原型演示结果"]','failed');
  const baseline=await sidebarCount();
  await click('开始试运行','.m16-dialog');
  await waitText('本次运行失败');
  assert.equal(await sidebarCount(),baseline);
  assert.equal(await js(`!!(${find('采用此版本并启用','.m16-trial-page')})`),false);
  await click('返回修改','.m16-trial-page');
  await click('保存并启用','.m16-dialog');
  await waitText('当前版本未验证无人值守');
  await snapshot('14-unverified-confirmation-narrow');
  assert.equal(await sidebarCount(),baseline);
  passed('已有计划失败试跑不改原计划；窄窗口可操作且未验证启用需明确确认');
  await navigate(query('create','light'),1440,900);
  assert.equal(await js("document.querySelector('.m16-form-main input')?.value"),'');
  assert.equal(await trialCount(),0);
  await click('取消','.m16-dialog');
  await until('old create dismissed',()=>js("!document.querySelector('.m16-workbench-form')"));
  assert.ok(await sidebarCount()>=1);
  passed('原有 M16 空白新建和列表入口继续可用');
  assert.deepEqual(errors,[]);
  succeeded=true;
} catch(e) {
  failure=e.stack??String(e);
  console.error(failure);
  if(ws&&ws.readyState===WebSocket.OPEN){
    try{await snapshot('failure');console.error((await js("document.body.innerText")).slice(0,4500))}catch{}
  }
} finally {
  await writeFile(resolve(evidence,'browser-report.json'),JSON.stringify({succeeded,steps,screens,errors,scenarioFixtureSelections,failure,origin,chromePid:child.pid,environment:'isolated headless Chrome; synthetic prototype; no real AI or installed App'},null,2));
  if(ws&&ws.readyState===WebSocket.OPEN){ws.close()}
  if(child.exitCode===null){child.kill('SIGTERM');await sleep(400)}
}
if(!succeeded)process.exitCode=1;
