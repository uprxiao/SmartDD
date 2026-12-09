import assert from 'node:assert/strict';
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/tmp/d10-m18-review',base='http://127.0.0.1:5179';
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
 const prepare=async()=>{await btn('整理确认稿').click();await shown(p.locator('.pt-confirm-card'));assert.equal(await p.locator('.m17-run').count(),0);};
 const confirm=async()=>{await btn('确认需求并开始执行').click();await shown(p.locator('.pt-focus-title'));};
 const start=async text=>{await send(text);await shown(p.locator('.pt-draft-header'));await prepare();await confirm();await shown(p.locator('.m17-run'))};
 const note=async text=>{await box('补充说明').fill(text);await btn('添加合成备注').click();await shown(p.locator('.m17-thread').getByText(text,{exact:false}).first())};
 const pauseAuto=async()=>{if(await btn('暂停演示').count())await btn('暂停演示').click()};
 const step=()=>btn('推进 1 步').click();
 const finish=async()=>{await pauseAuto();for(let i=0;i<45;i++){
  if(await p.getByText('团队已完成验收 · 负责人已交付',{exact:true}).count())return;
  assert.equal(await p.locator('.m17-gate-card').count(),0);assert.equal(await p.getByTestId('m17-plan-card').count(),0);
  if(await btn('推进 1 步').isEnabled()){await step();continue}
  throw new Error('无法推进 '+await p.locator('.m17-progress').innerText());
 }throw new Error('超限')};
 const width=async()=>{const w=await p.locator('.pt-group-aside,.pt-focused-aside').first().boundingBox();assert.ok(w);assert.equal(await p.evaluate(()=>document.body.scrollWidth),viewport.width);return Math.round(w.width)};
 try{
  await p.goto(base+'/?preview=m18',{waitUntil:'domcontentloaded'});await shown(p.locator('.pt-group'));
  await fn({p,btn,box,combo,shown,snap,send,all,card,focus,prepare,confirm,start,note,pauseAuto,step,finish,width});
  assert.deepEqual(errs,[]);assert.deepEqual(resourceErrors,[]);results.push({name,ok:true,errs,resourceErrors});console.log('PASS',name)
 }catch(e){await snap('FAIL-'+name);await fs.writeFile(out+'/FAIL-'+name+'.txt',await p.locator('body').innerText());results.push({name,ok:false,error:String(e),errs,resourceErrors});console.error('FAIL',name,String(e),errs,resourceErrors.slice(0,3));}
 finally{await c.close()}
}
await test('J01-clarification-pm-confirm-session-normal',async({p,btn,box,shown,snap,send,prepare,confirm,width,finish})=>{
 const allWidth=await width();await snap('J01-群首页');
 await send(A);await shown(p.locator('.pt-draft-header'));assert.equal(await p.locator('.m17-run').count(),0);assert.equal(await p.locator('.m17-thread').count(),0);assert.match(await p.locator('.pt-draft-header').innerText(),/尚未开始研发执行/);assert.match(await p.locator('.pt-draft-aside .pt-tabs button').first().innerText(),/计划/);assert.equal(await width(),allWidth);assert.equal(await p.locator('.pt-task-row').count(),2);await snap('J02-需求澄清非Run');
 await p.locator('input[type=file]').setInputFiles([{name:'验收边界.md',mimeType:'text/plain',buffer:Buffer.from('synthetic')},{name:'页面原型.png',mimeType:'image/png',buffer:Buffer.from('synthetic')} ]);await shown(p.locator('.pt-group-composer').getByText('验收边界.md',{exact:true}));await send('保留原分页规则，新增状态筛选');await shown(p.getByText(/还有哪些具体业务规则/));assert.equal(await p.locator('.pt-confirm-card').count(),0);await send('必须覆盖空列表及组合筛选');await shown(p.locator('.pt-confirm-card'));assert.equal(await p.locator('.m17-run').count(),0);
 const draft=p.locator('.pt-confirm-card');assert.match(await draft.innerText(),/保留原分页规则/);assert.match(await draft.innerText(),/必须覆盖空列表/);assert.match(await draft.innerText(),/验收边界.md/);assert.match(await draft.innerText(),/页面原型.png/);await shown(p.locator('.pt-chat-scroll').getByText(/@产品经理/));await snap('J03-多轮与附件确认稿');
 await draft.locator('summary').first().click();assert.match(await draft.innerText(),/验收基线/);
 await btn('负责人会话').click();const panel=p.locator('.pt-draft-aside .pt-session');await shown(panel);assert.match(await panel.innerText(),/协调与需求沟通/);const session=(await panel.locator('.pt-session-meta code').innerText());assert.match(session,/manager-session-/);await btn('展开完整会话',panel).click();let d=p.getByRole('dialog',{name:'完整执行会话'});await shown(d);await snap('J04-负责人完整会话');
 await btn(/加载更多/,d).click();const count=await d.locator('.m14-entry').count();assert.ok(count>12);
 await box('搜索执行记录',d).fill('验收边界.md');await shown(d.locator('.m14-entry').first());assert.ok((await d.locator('.m14-entry').count())<count);await d.locator('.m14-entry button').first().click();await snap('J05-负责人会话搜索展开');
 await btn('关闭完整执行会话',d).click();await btn('计划',p.locator('.pt-draft-aside')).click();await confirm();await shown(p.locator('.m17-run'));assert.equal(await width(),allWidth);assert.equal(await p.locator('.m17-inspector-tabs button').first().innerText(),'计划');assert.match(await p.locator('.m17-inspector-tabs button').first().getAttribute('class'),/active/);await snap('J06-封存计划同宽');
 await btn('查看负责人协调会话').click();const rpanel=p.locator('.m17-worker-detail .pt-session');await shown(rpanel);assert.equal(await rpanel.locator('.pt-session-meta code').innerText(),session);await snap('J07-执行中同一负责人会话');
 await finish();assert.equal(await btn('确认验收').count(),0);await snap('J08-团队自主验收交付');
});
await test('J02-abc-isolation-filter-background',async({p,btn,shown,snap,send,start,all,card,focus,prepare,confirm,note})=>{
 await start(A);await shown(p.locator('.m17-run'));await note('A-执行备注独立');const prog=await card(A).innerText();await all();
 await send(B);await send('B-澄清需求仅第二项');await shown(p.locator('.pt-draft-header'));await all();
 await send(C);await send('C-澄清需求仅第三项');await prepare();assert.equal(await p.locator('.pt-work-card').count(),3);await snap('J09-ABC混合草稿和Run');
 await focus(B);assert.match(await p.locator('.pt-chat-scroll').innerText(),/B-澄清需求仅第二项/);assert.doesNotMatch(await p.locator('.pt-chat-scroll').innerText(),/A-执行备注独立|C-澄清需求仅第三项/);
 await focus(C);assert.match(await p.locator('.pt-confirm-card').innerText(),/C-澄清需求仅第三项/);assert.doesNotMatch(await p.locator('.pt-chat-scroll').innerText(),/B-澄清需求仅第二项|A-执行备注独立/);
 await p.waitForFunction(({title,prog})=>[...document.querySelectorAll('.pt-work-card')].find(x=>x.textContent.includes(title))?.innerText!==prog,{title:A,prog});await snap('J10-A在其他草稿上后台推进');
 await p.getByRole('tab',{name:/需要你/}).click();await shown(card(C));assert.equal(await card(B).count(),0);await snap('J11-需要你仅第三项确认稿');await p.getByRole('tab',{name:/全部/}).click();
 await confirm();await shown(p.locator('.m17-run'));assert.equal(await p.locator('.pt-work-card').count(),3);assert.match(await p.locator('.m17-thread').innerText(),/C-澄清需求仅第三项/);assert.doesNotMatch(await p.locator('.m17-thread').innerText(),/B-澄清需求仅第二项|A-执行备注独立/);
 await all();const feed=p.locator('.pt-chat-scroll');assert.match(await feed.innerText(),/A-执行备注独立/);assert.match(await feed.innerText(),/B-澄清需求仅第二项/);assert.match(await feed.innerText(),/C-澄清需求仅第三项/);for(const [title,text] of [[A,'A-执行备注独立'],[B,'B-澄清需求仅第二项'],[C,'C-澄清需求仅第三项']]){const row=feed.locator('.pt-group-message').filter({hasText:text});assert.match(await row.locator('.pt-work-tag').innerText(),new RegExp(title));}await snap('J12-全消息各归属');
});
await test('J03-autonomous-complex-dual-review',async({p,btn,shown,snap,start,finish})=>{
 await start(B);
 await p.getByText(/本轮独立评审未通过/).waitFor({state:'visible',timeout:30000});await shown(p.getByText(/根据本次反馈返工/).first());await snap('J13-技术双人复审失败主动返工');
 await p.getByText(/按已批准策略自动核验并封存/).waitFor({state:'visible',timeout:30000});assert.equal(await p.getByTestId('m17-plan-card').count(),0);assert.equal(await p.locator('.m17-gate-card').count(),0);await snap('J14-复杂计划自动封存');
 await finish();assert.equal(await btn('确认验收').count(),0);await snap('J15-复杂完整交付');
});
await test('J04-original-m14-handoff',async({p,btn,shown,snap,prepare,confirm})=>{
 const task=p.locator('.pt-task-row').filter({hasText:'优化任务列表筛选'});await task.click();await shown(p.locator('.pt-m14'));await snap('J16-M14原始任务');
 await btn(/交给团队处理/).click();await shown(p.locator('.pt-draft-header'));assert.equal(await p.locator('.pt-task-row').count(),2);await prepare();await confirm();await shown(p.locator('.m17-run'));assert.equal(await p.locator('.pt-task-row').count(),2);
 await task.click();await shown(btn('原会话记录'));await btn('原会话记录').click();await shown(p.locator('.pt-old-history'));assert.match(await p.locator('.pt-old-history').innerText(),/原单 Agent 会话已交接给团队，不再并行派发/);assert.ok(await p.locator('.pt-old-history .pt-m14').count());await snap('J17-原会话只读保留');await btn('返回团队工作',p.locator('.pt-old-history')).click();
});
await test('J05-warning-original-receipt-withdraw-blocked',async({p,btn,shown,snap,send,prepare,confirm,all,card})=>{
 await send('总结现有任务说明仅查看');await prepare();await confirm();await shown(p.getByText(/执行前有需要知悉的实际约束/));assert.equal(await p.locator('.m17-run').count(),0);await snap('J18-无Run提示需知悉');
 const pending=p.locator('.pt-pending-requests');await pending.locator('summary').click();let r=p.locator('.pt-receipt-link');assert.equal(await r.count(),1);await r.click();let d=p.getByRole('dialog',{name:'启动请求记录'});await shown(d);const id=(await d.innerText()).match(/request-[a-f0-9]+/)[0];await btn('模拟回执未知',d).click();await shown(d.getByText(/结果未知/));await btn('关闭',d).click();await snap('J19-原请求未知');
 await r.click();d=p.getByRole('dialog',{name:'启动请求记录'});assert.match(await d.innerText(),new RegExp(id));await btn('模拟核实原请求',d).click();await btn('撤回准备',d).click();await shown(p.getByText(/执行前置仍有阻塞/));assert.equal(await p.locator('.m17-run').count(),0);await r.click();d=p.getByRole('dialog',{name:'启动请求记录'});assert.match(await d.innerText(),new RegExp(id));assert.match(await d.innerText(),/已撤回|拒绝/);await snap('J20-原请求撤回收据');await btn('关闭',d).click();
 await btn('重新整理确认稿').click();await confirm();await shown(p.getByText(/执行前有需要知悉的实际约束/).last());assert.equal(await r.count(),2);await btn('知悉提示并开始').last().click();await shown(p.locator('.m17-run'));await snap('J21-新请求唯一Run');
});
await test('J06-light-narrow-width-stable',async({p,btn,box,shown,snap,send,all,prepare,confirm,width,note})=>{
 await btn('切换主题').click();const a=await width();await snap('J22-980浅色全部');
 await send(A);await shown(p.locator('.pt-draft-header'));assert.equal(await width(),a);await send('核对现有分页边界');await prepare();await snap('J23-980浅色确认稿');assert.equal(await width(),a);
 await confirm();await shown(p.locator('.m17-run'));assert.equal(await width(),a);assert.match(await p.locator('.m17-inspector-tabs button').first().getAttribute('class'),/active/);await note('窄屏追加');await snap('J24-980浅色已确认同宽');
 await all();assert.equal(await width(),a);assert.ok(await box('给团队发消息').isVisible());
},{width:980,height:720});
await test('J07-team-drift-and-paused-receipt-block',async({p,btn,shown,snap,send,prepare,confirm,focus})=>{
 await send('优化状态提示交互');await prepare();await shown(p.locator('.pt-confirm-card'));
 await btn('管理团队').click();await p.getByText('团队接单与归档成员',{exact:true}).click();await p.getByRole('checkbox',{name:'接收新工作'}).uncheck();
 await btn('返回工作群').click();await focus('优化状态提示交互');await confirm();await shown(p.getByText(/团队配置已变更/));assert.equal(await p.locator('.m17-run').count(),0);await snap('J25-确认前团队配置漂移阻塞');
 await btn('重新整理确认稿').click();await confirm();await shown(p.getByText(/执行前置未通过/));assert.equal(await p.locator('.m17-run').count(),0);await snap('J26-团队停接单仍无Run');
});
await browser.close();await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log('RESULT',results.filter(x=>x.ok).length+'/'+results.length);if(results.some(x=>!x.ok))process.exitCode=1;
