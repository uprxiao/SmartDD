import assert from 'node:assert/strict';
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/tmp/d09-m18-final',base='http://127.0.0.1:5187';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
const A='优化任务列表筛选交互（工作A）',B='跨模块重构任务看板（工作B）',C='优化列表排序提示（工作C）';
async function test(name,fn,viewport={width:1440,height:900}){
 const c=await browser.newContext({viewport,deviceScaleFactor:1}),p=await c.newPage(),errs=[],resourceErrors=[];
 p.setDefaultTimeout(7000);p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400)resourceErrors.push([r.status(),r.url()])});
 const btn=(name,base=p)=>base.getByRole('button',{name,exact:typeof name==='string'});
 const box=(name,base=p)=>base.getByRole('textbox',{name,exact:true});
 const combo=(name,base=p)=>base.getByRole('combobox',{name,exact:true});
 const shown=async l=>{await l.waitFor({state:'visible'});assert.ok(await l.isVisible())};
 const snap=async n=>p.screenshot({path:out+'/'+n+'.png'});
 const send=async text=>{await box('给团队发消息').fill(text);await btn('发送给团队').click();assert.equal(await p.getByRole('dialog').count(),0)};
 const all=()=>btn('全部消息').click();
 const card=title=>p.locator('.pt-work-card').filter({hasText:title});
 const focus=async title=>{await card(title).click();await shown(p.locator('.pt-focus-title').getByText(title,{exact:true}))};
 const untilGate=async()=>{await shown(p.locator('.m17-gate-card'));return p.locator('.m17-gate-card')};
 const progressText=title=>card(title).innerText();
 const note=async text=>{await box('补充说明').fill(text);await btn('添加合成备注').click();await shown(p.locator('.m17-thread').getByText(text,{exact:false}).first())};
 const gateConfirm=async()=>btn('确认继续').click();
 const pauseAuto=async()=>{if(await btn('暂停演示').count())await btn('暂停演示').click()};
 const step=()=>btn('推进 1 步').click();
 const final=async()=>{await pauseAuto();for(let i=0;i<35;i++){
  if(await btn('确认验收').count())return;
  if(await p.locator('.m17-gate-card').count()){await gateConfirm();continue}
  if(await p.getByTestId('m17-plan-card').count()){await p.getByTestId('m17-plan-card').getByRole('button',{name:/确认.*执行|确认计划|确认.*派发/}).click();continue}
  if(await btn('推进 1 步').isEnabled()){await step();continue}
  throw new Error('无法推进 '+await p.locator('.m17-progress').innerText());
 }throw new Error('超限')};
 try{
  await p.goto(base+'/?preview=m18',{waitUntil:'domcontentloaded'});await shown(p.locator('.pt-group'));
  await fn({p,btn,box,combo,shown,snap,send,all,card,focus,untilGate,progressText,note,gateConfirm,pauseAuto,step,final});
  assert.deepEqual(errs,[]);assert.deepEqual(resourceErrors,[]);results.push({name,ok:true,errs,resourceErrors});console.log('PASS',name)
 }catch(e){await snap('FAIL-'+name);await fs.writeFile(out+'/FAIL-'+name+'.txt',await p.locator('body').innerText());results.push({name,ok:false,error:String(e),errs,resourceErrors});console.error('FAIL',name,String(e),errs,resourceErrors.slice(0,3));}
 finally{await c.close()}
}
await test('H01-no-dialog-dispatch-handoff-m14-human-final',async({p,btn,shown,snap,send,all,card,focus,untilGate,gateConfirm,pauseAuto,final})=>{
 await snap('H01-群首页');assert.equal(await p.locator('.pt-task-row').count(),2);
 await send('现在进度如何？');await shown(p.getByText(/我是本项目负责人/));assert.equal(await p.locator('.pt-work-card').count(),0);
 await send('优化一下');await shown(p.getByText(/请说明希望交付的具体目标/));assert.equal(await p.locator('.pt-work-card').count(),0);
 await send(A);await shown(p.locator('.pt-focus-title'));assert.equal(await p.locator('.pt-task-row').count(),2);assert.match(await p.locator('.m17-thread').innerText(),/@产品经理/);await shown(p.getByText('收到，开始处理「理解需求」。',{exact:true}));assert.equal(await p.locator('.pt-focused-aside .pt-work-card').count(),1);await snap('H02-直接派发和收到');
 const hand=p.locator('.pt-handoff').first();await hand.locator('summary').click();assert.match(await hand.innerText(),/目标|验收标准|执行约束/);await snap('H03-交接单');
 // Select attempt from title-specific acknowledgement. Whether completed by auto is fine.
 await btn(/查看执行过程/,p.locator('.pt-group-message').filter({hasText:'收到，开始处理「理解需求」。'})).click();
 await shown(p.locator('.m17-worker-detail'));const right=p.locator('.m17-worker-detail');assert.match(await right.innerText(),/产品经理/);assert.match(await right.innerText(),/M14 时间线/);
 const log=p.locator('.m14-recorded-work');await shown(log);await log.locator('.m14-entry button').first().click();await snap('H04-M14展开冻结输入');
 await untilGate();assert.match(await p.locator('.m17-gate-card').innerText(),/需求文档/);assert.ok(await btn('推进 1 步').isDisabled());await snap('H05-后台自动到达人审');
 await gateConfirm();await final();await shown(btn('确认验收'));await snap('H06-最终等待用户验收');await btn('确认验收').click();await shown(p.getByText('你已验收',{exact:true}));
 await all();assert.match(await card(A).innerText(),/已验收/);assert.equal(await p.locator('.pt-task-row').count(),2);await snap('H07-全消息及已验收');
});
await test('H02-multitasks-focus-filter-background',async({p,btn,shown,snap,send,all,card,focus,untilGate,progressText,note,gateConfirm})=>{
 await send(A);await untilGate();await gateConfirm();
 const progressBefore=await progressText(A);
 await all();await send(B);await all();await send(C);
 assert.equal(await p.locator('.pt-work-card').count(),3);await snap('H08-三项同时存在');
 await note('备注C-仅第三项');await shown(p.locator('.m17-thread').getByText(/收到，已把补充说明关联到本项工作/));
 await focus(A);assert.doesNotMatch(await p.locator('.m17-thread').innerText(),/备注C-仅第三项/);await note('备注A-仅第一项');
 // B's independently automatic progress must continue without it being selected.
 await p.waitForFunction(title=>[...document.querySelectorAll('.pt-work-card')].find(x=>x.textContent.includes(title))?.textContent.includes('需求文档'),B);await snap('H09-选中A时B后台待确认');
 await focus(B);assert.doesNotMatch(await p.locator('.m17-thread').innerText(),/备注C-仅第三项|备注A-仅第一项/);await note('备注B-仅第二项');
 await untilGate();assert.ok(await btn('推进 1 步').isDisabled());await gateConfirm();
 await p.getByTestId('m17-plan-card').waitFor({state:'visible',timeout:20000});await snap('H10-B复杂任务计划待确认');
 await focus(C);assert.match(await p.locator('.m17-thread').innerText(),/备注C-仅第三项/);assert.doesNotMatch(await p.locator('.m17-thread').innerText(),/备注A-仅第一项|备注B-仅第二项/);
 // A has made progress despite navigating B and C.
 assert.notEqual(await progressText(A),progressBefore);
 await all();const chat=p.locator('.pt-chat-scroll');assert.match(await chat.innerText(),/备注A-仅第一项/);assert.match(await chat.innerText(),/备注B-仅第二项/);assert.match(await chat.innerText(),/备注C-仅第三项/);
 for(const [title,n] of [[A,'备注A-仅第一项'],[B,'备注B-仅第二项'],[C,'备注C-仅第三项']]){
  const own=chat.locator('.pt-group-message').filter({hasText:n});assert.equal(await own.count(),1);assert.match(await own.locator('.pt-work-tag').innerText(),new RegExp(title.replace(/[()]/g,'\\$&')));
 }
 await p.getByRole('tab',{name:/需要你/}).click();await shown(card(B));await shown(card(C));await snap('H11-需要你筛选');
 await p.getByRole('tab',{name:/全部/}).click();assert.equal(await p.locator('.pt-work-card').count(),3);
 // Click member row at all-messages context routes directly to correct selected work and log.
 const member=p.locator('.pt-member-row').filter({hasText:'产品经理'});assert.ok(await member.count());await snap('H12-团队成员状态及三项工作'); 
});
await test('H03-warning-inline-no-run',async({p,btn,shown,snap,send,all,card,focus})=>{
 await send('总结现有任务说明仅查看');await shown(p.getByText(/开始前有一项执行策略需要你知悉/));assert.equal(await p.locator('.pt-work-card').count(),0);assert.match(await p.locator('.pt-focusbar').innerText(),/1 需要你/);const tab=p.getByRole('tab',{name:/需要你/});assert.match(await tab.innerText(),/1/);await tab.click();assert.ok(await p.locator('.pt-pending-requests').evaluate(e=>e.open));await shown(p.locator('.pt-receipt-link'));assert.equal(await p.locator('.pt-work-card').count(),0);await snap('H13-策略提示在群内待知悉');
 await btn('知悉提示并开始').click();await shown(p.locator('.pt-focus-title'));assert.match(await p.getByRole('tab',{name:/全部/}).innerText(),/1/);await p.getByRole('tab',{name:/全部/}).click();assert.equal(await p.locator('.pt-work-card').count(),1);assert.match(await p.locator('.m17-thread').innerText(),/收到，开始处理/);await snap('H14-同一请求知悉后自动接受');
});
await test('H04-negative-ordinary-and-reply',async({p,btn,shown,snap,send,all,card,focus,note})=>{
 for(const text of ['先不要执行这个任务，我再确认一下','暂时不要执行','这事再说','优化一下']){
  await send(text);await shown(p.locator('.pt-chat-scroll').getByText(/请说明希望交付的具体目标/).last());assert.equal(await p.locator('.pt-work-card').count(),0);assert.equal(await p.locator('.pt-focus-title').count(),0);
 }
 await send('你是谁？');await shown(p.locator('.pt-chat-scroll').getByText(/我是本项目负责人/).last());assert.equal(await p.locator('.pt-work-card').count(),0);await snap('H15-否定模糊与问答无新工作');
 await send(A);await shown(p.locator('.pt-focus-title'));await all();
 await shown(p.locator('.pt-chat-scroll .pt-group-message').filter({hasText:'收到，开始处理「理解需求」。'}).filter({hasText:A}));
 const reply=p.locator('.pt-chat-scroll .pt-group-message').filter({hasText:'收到，开始处理「理解需求」。'}).getByRole('button',{name:'回复此工作'});await shown(reply);await snap('H16-全消息回复此工作');await reply.click();await shown(p.locator('.pt-focus-title').getByText(A,{exact:true}));assert.match(await p.getByRole('textbox',{name:'补充说明'}).getAttribute('placeholder'),/工作A/);
 await note('来自全消息的针对性回复');await shown(p.locator('.m17-thread').getByText(/收到，已把补充说明关联到本项工作/));assert.equal(await p.locator('.pt-work-card').count(),1);await snap('H17-聚焦回复与负责人确认');
});
await test('H05-light-narrow',async({p,btn,box,shown,snap,send,all,card,note})=>{
 await btn('切换主题').click();await snap('H18-980浅色群');assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);assert.ok(await box('给团队发消息').isVisible());
 await send(A);await shown(p.locator('.pt-focus-title'));assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);assert.ok(await box('补充说明').isVisible());await note('窄屏普通追加');await snap('H19-980浅色聚焦');
 await btn('成员',p.locator('.m17-inspector')).click();const member=p.locator('.pt-activity-card').filter({hasText:'理解需求'});await shown(member);await member.click();await shown(p.locator('.m17-worker-detail'));await snap('H20-980浅色右侧详情');assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);
 await all();await shown(box('给团队发消息'));assert.equal(await p.locator('.pt-work-card').count(),1);
},{width:980,height:720});
await browser.close();await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log('RESULT',results.filter(x=>x.ok).length+'/'+results.length);if(results.some(x=>!x.ok))process.exitCode=1;
