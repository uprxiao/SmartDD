import assert from 'node:assert/strict';
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/tmp/d13-ui/regression',base='http://127.0.0.1:5179';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
const A='优化任务列表筛选交互（工作A）',B='跨模块重构任务看板（工作B）',C='优化列表排序提示（工作C）';
async function test(name,fn,viewport={width:1440,height:900}){
 const c=await browser.newContext({viewport,deviceScaleFactor:1}),p=await c.newPage(),errs=[],resourceErrors=[],external=[];
 p.on('request',r=>{if(!r.url().startsWith(base)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))external.push(r.url())});p.setDefaultTimeout(7000);p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400)resourceErrors.push([r.status(),r.url()])});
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
  assert.deepEqual(errs,[]);assert.deepEqual(resourceErrors,[]);assert.deepEqual(external,[]);results.push({name,ok:true,errs,resourceErrors,external});console.log('PASS',name)
 }catch(e){await snap('FAIL-'+name);await fs.writeFile(out+'/FAIL-'+name+'.txt',await p.locator('body').innerText());results.push({name,ok:false,error:String(e),errs,resourceErrors,external});console.error('FAIL',name,String(e),errs,resourceErrors.slice(0,3));}
 finally{await c.close()}
}
const owner='研发 · DeepSeek', reviewer='规格评审';
const row=(p,name)=>p.locator('.m17-worker-row').filter({has:p.getByText(name,{exact:true})});
const author=async l=>l.locator('.pt-group-msg-meta b').innerText();
const taskDetail=p=>p.locator('.m17-worker-detail');
const version=async p=>(await p.locator('.pt-output-file small').innerText());
await test('K01-draft-native-artifacts', async({p,btn,box,shown,snap,send,prepare,confirm})=>{
 await btn('打开右侧面板').click();await shown(p.locator('.pt-native-workspace .m14-rp'));assert.equal(await p.locator('.pt-native-workspace .pt-group').count(),0);await snap('K01-顶部独立原生文件栏');await btn('收起右侧面板').click();
 await send(A);await prepare();assert.ok(await p.locator('.pt-draft-aside .pt-phase').count()>=3);assert.equal(await p.locator('.m17-run').count(),0);await snap('K02-分阶段拟定计划');
 const confirmCard=p.locator('.pt-confirm-card');await confirmCard.locator('summary').first().click();await btn('在右侧打开需求文档').click();const native=p.locator('.pt-native-workspace');await shown(native);assert.match(await native.innerText(),/需求文档.md/);assert.match(await native.innerText(),new RegExp(A.replace(/[（）]/g,'.')));assert.match(await native.innerText(),/成果版本：R2/);assert.ok(await confirmCard.isVisible());await snap('K03-确认稿需求文档原生栏');
 await btn('最大化面板').click();assert.equal(await p.locator('.pt-main').isVisible(),false);await snap('K04-原生栏最大化');await btn('还原面板').click();await btn('收起右侧面板').click();
 await confirmCard.locator('summary').nth(1).click();await btn('在右侧打开原型示例链接').click();await shown(p.locator('.pt-native-workspace .m14-browser-surface'));await p.getByLabel('地址栏').waitFor();await p.waitForFunction(()=>document.querySelector('[aria-label="地址栏"]')?.value?.includes('prototype.example.test'));assert.match(await p.getByLabel('地址栏').inputValue(),/prototype.example.test/);await snap('K05-确认稿原型链接浏览器');await p.getByRole('button',{name:'关闭网页 prototype.example.test'}).click();await p.getByText('这个任务还没有打开网页。',{exact:true}).waitFor();await btn('收起右侧面板').click();await btn('在右侧打开原型示例链接').click();await p.getByLabel('地址栏').waitFor();await p.waitForFunction(()=>document.querySelector('[aria-label="地址栏"]')?.value?.includes('prototype.example.test'));assert.match(await p.getByLabel('地址栏').inputValue(),/prototype.example.test/);await snap('K05b-关闭最后网页后重新打开');
 await btn('收起右侧面板').click();await confirm();await shown(p.locator('.m17-run'));assert.match(await p.locator('.m17-inspector').innerText(),/已封存/);await snap('K06-确认后原群工作');
});
await test('K02-grouped-plan-four-tabs-contract',async({p,btn,shown,snap,start,pauseAuto,step})=>{
 await start(B);await pauseAuto();const tabs=p.locator('.m17-inspector-tabs button');assert.deepEqual(await tabs.allInnerTexts(),['计划','任务','成员','成果']);const phases=p.locator('.pt-plan-phases .pt-phase');assert.ok(await phases.count()>=5);
 const phaseCount=await phases.count();const develop=phases.filter({hasText:'功能实现'});assert.equal(await develop.getAttribute('open'),null);await develop.locator('summary').click();assert.match(await develop.innerText(),/看板数据接口与状态/);await snap('K07-计划阶段和展开具体工作');
 await btn('任务',p.locator('.m17-inspector-tabs')).click();let rows=p.locator('.m17-stage-list .m17-worker-row');assert.ok(await rows.count()>phaseCount);assert.equal(await p.locator('.m17-stage-list').getByText('研发任务计划',{exact:true}).count(),0);assert.equal(await p.locator('.m17-stage-list').getByText('质量关卡',{exact:true}).count(),0);await snap('K08-任务是具体分工不含宿主关卡');
 await row(p,'看板数据接口与状态').click();const d=taskDetail(p);assert.match(await d.innerText(),/任务交接信息[\s\S]*派发人[\s\S]*任务目标[\s\S]*输入资料[\s\S]*预期成果[\s\S]*验收标准[\s\S]*复核 Bot[\s\S]*执行过程/);assert.match(await d.innerText(),/尚未派发/);assert.equal(await p.getByLabel('执行尝试',{exact:true}).count(),0);await snap('K09-派发前任务合同');
 await btn('成员',p.locator('.m17-inspector-tabs')).click();assert.match(await p.locator('.m17-inspector').innerText(),/成员与本次分工/);await snap('K10-团队成员具体分工');await btn('成果',p.locator('.m17-inspector-tabs')).click();assert.match(await p.locator('.m17-inspector').innerText(),/本次工作成果/);await snap('K11-成果面板');
 await btn('工作信息').click();assert.match(await p.locator('.m17-inspector').innerText(),/运行概要[\s\S]*派发次数[\s\S]*实际用量[\s\S]*启动凭证/);assert.equal(await tabs.count(),4);await snap('K12-更多高级信息不占第五Tab');
});
await test('K03-configured-review-history-rework-final',async({p,btn,shown,snap,start,pauseAuto,step,finish})=>{
 await btn('管理团队').click();await p.locator('.pt-list-row').filter({has:p.getByText(owner,{exact:true})}).click();
 const modal=p.getByRole('dialog',{name:'项目 Bot 实例'});await shown(modal);console.log('EDITOR TABS',await modal.locator('.pt-editor-nav').innerText());await modal.locator('.pt-editor-nav button').filter({hasText:'工作规范'}).click();assert.ok(await modal.getByLabel('强制指定另一位 Bot 复核').isChecked());assert.match(await modal.getByLabel('选择复核 Bot').locator('option:checked').innerText(),/规格评审/);assert.match(await modal.innerText(),/A 提交当前版本，B 独立复核/);await snap('K13-项目配置A到B到A');
 await btn('取消',modal).click();await btn('返回工作群').click();
 await start(A);await pauseAuto();await btn('任务',p.locator('.m17-inspector-tabs')).click();
 // Open queued producer earlier than dispatch; test against known reviewer.
 await row(p,'功能实现').click();assert.match(await taskDetail(p).innerText(),/尚未派发/);await snap('K14-待执行合同指定复核');
 const contract=await p.locator('.pt-task-contract').innerText();assert.match(contract,/复核 Bot\s*规格评审/);
 // Advance scope and test-plan; current task first attempt has no history.
 await step();await step();assert.match(await taskDetail(p).innerText(),/运行中/);assert.equal(await p.getByLabel('执行尝试',{exact:true}).count(),0);await snap('K15-单次执行无历史选择');
 await step();assert.match(await taskDetail(p).innerText(),/待复核/);const v1=await version(p);await snap('K16-A首版待复核');
 await btn('成果',p.locator('.m17-inspector-tabs')).click();assert.match(await p.locator('.m17-artifact').filter({hasText:'实现成果'}).first().innerText(),/待复核/);await snap('K17-成果首版待复核');await btn('任务',p.locator('.m17-inspector-tabs')).click();await row(p,'功能实现 · 独立复审').click();
 assert.match(await taskDetail(p).innerText(),/派发人\s*研发 · DeepSeek/);assert.match(await p.locator('.pt-task-contract').innerText(),new RegExp('实现成果[\\s\\S]*'+v1));await snap('K18-B当前首版复核合同');
 await btn('模拟业务未通过').click();const thread=p.locator('.m17-thread'),failure=thread.locator('.pt-group-message').filter({hasText:'本轮独立评审未通过'}).last(),rework=thread.locator('.pt-group-message').filter({hasText:'收到复核反馈，我将按问题清单修改'}).last();await shown(failure);await shown(rework);assert.equal(await author(failure),reviewer);assert.equal(await author(rework),owner);await snap('K19-B退回A自动返工');
 await btn('返回阶段与任务').click();await row(p,'功能实现').click();const history=p.getByLabel('执行尝试',{exact:true});await shown(history);assert.match(await history.locator('option:checked').innerText(),/尝试 2/);assert.match(await taskDetail(p).innerText(),/本次返工依据/);await history.scrollIntoViewIfNeeded();await snap('K20-A返工默认最新会话与反馈');
 await history.selectOption({index:1});assert.match(await history.locator('option:checked').innerText(),/尝试 1/);assert.equal(await version(p),v1);await history.scrollIntoViewIfNeeded();await snap('K21-A明确选择只读历史');
 await history.selectOption({index:0});await step();assert.match(await taskDetail(p).innerText(),/待复核/);const v2=await version(p);assert.notEqual(v1,v2);assert.match(v2,/a2\/artifact/);await snap('K22-A第二版待复核');
 await btn('返回阶段与任务').click();await row(p,'功能实现 · 独立复审').click();assert.match(await p.locator('.pt-task-contract').innerText(),new RegExp(v2));assert.match(await p.getByLabel('执行尝试',{exact:true}).locator('option:checked').innerText(),/尝试 2/);
 await step();const passed=thread.locator('.pt-group-message').filter({hasText:'当前版本独立复核通过，结论已登记。'}).last(),delivery=thread.locator('.pt-group-message').filter({hasText:'独立复核当前版本并通过，正式交付。'}).last();await shown(delivery);assert.equal(await author(passed),reviewer);assert.equal(await author(delivery),owner);assert.match(await delivery.innerText(),new RegExp(v2));assert.doesNotMatch(await delivery.innerText(),new RegExp(v1));await snap('K23-B复核最新版本A正式交付');
 await finish();assert.equal(await btn('确认验收').count(),0);await btn('成果',p.locator('.m17-inspector-tabs')).click();const result=p.locator('.m17-artifact').filter({has:p.getByText('实现成果',{exact:true})});assert.match(await result.innerText(),/当前版本/);await result.click();assert.match(await p.locator('.pt-native-workspace').innerText(),new RegExp(v2));await snap('K24-当前版本成果可打开原生栏');
});
await test('K04-multiple-work-projection',async({p,btn,shown,snap,start,pauseAuto,step,all,send,prepare,confirm,focus,note})=>{
 await start(A);await pauseAuto();await step();await note('A-独立备注');await all();await send(B);await prepare();await confirm();await pauseAuto();await note('B-独立备注');await all();await send(C);await prepare();assert.equal(await p.locator('.pt-work-card').count(),3);await snap('K25-三个工作混合列表');
 await focus(A);assert.match(await p.locator('.m17-thread').innerText(),/A-独立备注/);assert.doesNotMatch(await p.locator('.m17-thread').innerText(),/B-独立备注/);await btn('成果',p.locator('.m17-inspector-tabs')).click();await p.locator('.m17-artifact').filter({has:p.getByText('需求文档',{exact:true})}).click();assert.match(await p.locator('.pt-native-workspace').innerText(),/工作A/);await snap('K26-A当前工作成果关联');await btn('收起右侧面板').click();
 await focus(B);assert.match(await p.locator('.m17-thread').innerText(),/B-独立备注/);assert.doesNotMatch(await p.locator('.m17-thread').innerText(),/A-独立备注/);await focus(C);assert.match(await p.locator('.pt-confirm-card').innerText(),/工作C/);await all();const feed=p.locator('.pt-chat-scroll');assert.match(await feed.innerText(),/A-独立备注/);assert.match(await feed.innerText(),/B-独立备注/);assert.match(await feed.innerText(),/工作C/);await snap('K27-全部工作可追溯');
});
await test('K05-narrow-light-native-separation',async({p,btn,shown,snap,send,prepare,confirm,width,pauseAuto})=>{
 await btn('切换主题').click();const init=await width();await send(A);await prepare();assert.equal(await width(),init);await p.locator('.pt-confirm-card summary').first().click();await btn('在右侧打开需求文档').click();await shown(p.locator('.pt-native-workspace'));assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);await snap('K28-980浅色原生文件面板');await btn('收起右侧面板').click();assert.equal(await width(),init);await confirm();await pauseAuto();assert.equal(await width(),init);assert.deepEqual(await p.locator('.m17-inspector-tabs button').allInnerTexts(),['计划','任务','成员','成果']);await snap('K29-980浅色四Tab');
 await btn('任务',p.locator('.m17-inspector-tabs')).click();await row(p,'功能实现').click();await snap('K30-980任务交接信息');await btn('工作信息').click();assert.match(await p.locator('.m17-inspector').innerText(),/运行概要/);assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);assert.equal(await width(),init);await snap('K31-980更多工作信息');
},{width:980,height:720});
await browser.close();await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log('RESULT',results.filter(x=>x.ok).length+'/'+results.length);if(results.some(x=>!x.ok))process.exitCode=1;
