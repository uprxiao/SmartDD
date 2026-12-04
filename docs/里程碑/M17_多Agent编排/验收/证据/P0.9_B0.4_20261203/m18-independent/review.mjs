import assert from 'node:assert/strict';
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/tmp/d08-m18-final-review',base='http://127.0.0.1:5187';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
async function test(name,fn,viewport={width:1440,height:900}){
 const c=await browser.newContext({viewport,deviceScaleFactor:1}),p=await c.newPage(),errs=[],resourceErrors=[];
 p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400)resourceErrors.push([r.status(),r.url()])});
 const btn=(name,base=p)=>base.getByRole('button',{name,exact:typeof name==='string'});
 const box=(name,base=p)=>base.getByRole('textbox',{name,exact:true});
 const combo=(name,base=p)=>base.getByRole('combobox',{name,exact:true});
 const shown=async l=>{await l.waitFor({state:'visible'});assert.ok(await l.isVisible())};
 const snap=async n=>p.screenshot({path:out+'/'+n+'.png'});
 const send=async(text)=>{await box('给团队发消息').fill(text);await btn('发送给团队').click()};
 const start=async(text,path)=>{
  await send(text);let d=p.getByRole('dialog');await shown(d);assert.match(await d.innerText(),new RegExp(path));const ack=d.getByText('我已知悉实际策略',{exact:true});if(await ack.count())await ack.click();await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));
 };
 const step=()=>btn('演示推进 1 步').click();
 const card=(n)=>p.locator('.pt-activity-card').filter({hasText:n});
 const untilFinished=async()=>{for(let i=0;i<24;i++){
   if(await btn('确认验收').count())return;
   if(await p.locator('.m17-gate-card').count()){await btn('确认继续').click();continue}
   if(await btn(/确认.*执行|确认计划/).count()){await btn(/确认.*执行|确认计划/).click();continue}
   if(await btn('演示推进 1 步').isEnabled()){await step();continue}throw new Error('无法自动继续 '+await p.locator('.m17-run').innerText());
  }throw new Error('步数超限')};
 const settings=async()=>{await btn('管理团队').click();await shown(p.locator('.pt-settings'))};
 const group=async project=>{await btn('进入 '+project+' 团队工作群').click();await shown(p.locator('.pt-group'))};
 const saveMemberMemory=async(text)=>{let d=p.getByRole('dialog');await d.getByText('实例记忆 MEMORY.md',{exact:true}).click();await box('长期记忆',d).fill(text);await btn('保存记忆',d).click();await btn('保存成员',d).click()};
 try{await p.goto(base+'/?preview=m18',{waitUntil:'domcontentloaded'});await shown(p.locator('.pt-group'));await fn({p,btn,box,combo,shown,snap,send,start,step,card,untilFinished,settings,group,saveMemberMemory});assert.deepEqual(errs,[]);results.push({name,ok:true,errs,resourceErrors});console.log('PASS',name);}
 catch(e){await snap('FAIL-'+name);await fs.writeFile(out+'/FAIL-'+name+'.txt',await p.locator('body').innerText());results.push({name,ok:false,error:String(e),errs,resourceErrors});console.error('FAIL',name,String(e),errs,resourceErrors.slice(0,3))}
 finally{await c.close();}
}
await test('G01-group-simple-lifecycle',async({p,btn,shown,snap,send,start,step,card,untilFinished,group})=>{
 assert.equal(await p.locator('.pt-member-row').count(),8);assert.equal(await p.locator('.pt-task-row').count(),2);
 await snap('G01-首页');await send('进度如何？');await shown(p.getByText(/从右侧查看各项工作状态/));assert.equal(await p.getByRole('dialog').count(),0);
 await send('优化任务列表筛选交互');let d=p.getByRole('dialog');await shown(d);assert.match(await d.innerText(),/轻量路径/);assert.match(await d.innerText(),/7 个阶段 · 1 个人工关卡 · 1 个硬质量检查/);assert.doesNotMatch(await d.locator('.pt-flow-chips').innerText(),/技术方案|并行研发/);await snap('G02-轻量启动');
 await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));assert.equal(await p.locator('.pt-task-row').count(),2);
 await shown(card('理解需求'));assert.match(await card('理解需求').innerText(),/产品经理/);await card('理解需求').click();await shown(p.locator('.m17-worker-detail'));assert.match(await p.locator('.m17-worker-detail').innerText(),/产品经理/);await snap('G03-成员执行详情');
 await step();await shown(p.locator('.m17-gate-card'));assert.match(await p.locator('.m17-gate-card').innerText(),/审核 · 需求文档/);assert.ok(await btn('演示推进 1 步').isDisabled());await snap('G04-需求人工关卡');
 await btn('查看关卡').click();await shown(p.locator('.m17-worker-detail'));
 await btn('确认继续').click();await untilFinished();await snap('G05-轻量交付待验收');await btn('确认验收').click();await shown(p.getByText('你已验收',{exact:true}));
 await group('WILL');assert.equal(await p.locator('.pt-work-card').count(),1);assert.match(await p.locator('.pt-work-card').innerText(),/已验收/);assert.equal(await p.locator('.pt-task-row').count(),2);await snap('G06-群工作已验收');
});
await test('G02-complex-flow-parallel',async({p,btn,shown,snap,send,step,card,untilFinished,group})=>{
 await send('跨模块重构任务看板与数据统计');let d=p.getByRole('dialog');await shown(d);assert.match(await d.innerText(),/复杂路径/);assert.match(await d.locator('.pt-flow-chips').innerText(),/技术方案/);assert.match(await d.locator('.pt-flow-chips').innerText(),/并行研发/);await snap('G07-复杂启动');await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));
 await step();await shown(p.locator('.m17-gate-card'));await btn('确认继续').click();await step();await shown(p.getByTestId('m17-plan-card'));await snap('G08-待确认研发分工');
 const plan=p.getByTestId('m17-plan-card');assert.match(await plan.innerText(),/3 项任务 · 2 独立 · 1 有前置依赖/);
 let sel=plan.getByRole('combobox',{name:'T2 执行成员'});await sel.selectOption({label:(await sel.locator('option').allTextContents()).find(t=>t.includes('Codex'))});
 const confirm=plan.getByRole('button',{name:/确认.*执行|确认计划|确认.*派发/});await shown(confirm);await confirm.click();await shown(card('独立切片 A'));await shown(card('独立切片 B'));assert.match(await card('独立切片 A').innerText(),/执行中|运行中/);assert.match(await card('独立切片 B').innerText(),/执行中|运行中/);assert.match(await card('汇合验证').innerText(),/待运行|等待|未开始|待执行/);
 await snap('G09-并发分工');await card('独立切片 B').click();await shown(p.locator('.m17-worker-detail'));assert.match(await p.locator('.m17-worker-detail').innerText(),/Codex/);await snap('G10-独立成员任务详情');
 await untilFinished();await snap('G11-复杂交付待验收');await btn('确认验收').click();await group('WILL');assert.match(await p.locator('.pt-work-card').innerText(),/已验收/);
});
await test('G03-team-instance-memory-reuse',async({p,btn,box,combo,shown,snap,settings,group,saveMemberMemory})=>{
 await settings();await btn('团队记忆').click();await box('长期记忆').fill('WILL 项目私有团队记忆');await btn('保存记忆').click();await shown(p.locator('.pt-memory-entry p').getByText('WILL 项目私有团队记忆',{exact:true}));
 await btn('成员').click();await p.locator('.pt-settings .pt-list-row').filter({hasText:'产品经理'}).click();let d=p.getByRole('dialog');await shown(d);assert.match(await d.innerText(),/独立实例.*team-will/);await saveMemberMemory('WILL 产品经理私有记忆');
 await btn('为 AIS 创建团队').click();d=p.getByRole('dialog');await shown(d);await snap('G12-AIS创建模板');await box('团队名称',d).fill('AIS 独立团队');await btn('创建团队并进入工作群',d).click();await shown(p.locator('.pt-group'));
 assert.match(await p.locator('.pt-group-head').innerText(),/AIS 独立团队/);assert.equal(await p.locator('.pt-member-row').count(),8);await settings();await btn('团队记忆').click();assert.equal(await box('长期记忆').inputValue(),'');assert.equal(await p.getByText('WILL 项目私有团队记忆',{exact:true}).count(),0);
 await btn('成员').click();await p.locator('.pt-settings .pt-list-row').filter({hasText:'产品经理'}).click();d=p.getByRole('dialog');await d.getByText('实例记忆 MEMORY.md',{exact:true}).click();assert.equal(await box('长期记忆',d).inputValue(),'');assert.doesNotMatch(await d.innerText(),/WILL 产品经理私有记忆/);await snap('G13-AIS独立记忆');await btn('关闭',d).click();
 await group('WILL');await settings();await btn('团队记忆').click();assert.equal(await box('长期记忆').inputValue(),'WILL 项目私有团队记忆');await btn('成员').click();await p.locator('.pt-settings .pt-list-row').filter({hasText:'产品经理'}).click();d=p.getByRole('dialog');await d.getByText('实例记忆 MEMORY.md',{exact:true}).click();assert.equal(await box('长期记忆',d).inputValue(),'WILL 产品经理私有记忆');await snap('G14-WILL成员私有记忆');
});
await test('G04-human-gate-settings',async({p,btn,combo,shown,snap,settings,group,send,step,untilFinished})=>{
 await settings();await btn('人工审核').click();const gate=p.getByRole('checkbox',{name:'需求文档 人工审核'});assert.ok(await gate.isChecked());await gate.uncheck();
 await shown(p.getByText(/独立评审、测试证据、强制权限及宿主质量检查不可关闭/));
 await combo('成员').selectOption({label:'研发 · DeepSeek'});await combo('成果').selectOption('实现成果');await btn('添加').click();assert.ok(await p.getByRole('checkbox',{name:'实现成果 人工审核'}).isChecked());await snap('G15-人工审核可配置');
 await group('WILL');await send('优化简单交互');let d=p.getByRole('dialog');await shown(d);assert.match(await d.innerText(),/7 个阶段 · 1 个人工关卡 · 1 个硬质量检查/);await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));await step();assert.equal(await p.locator('.m17-gate-card').count(),0);await step();await shown(p.locator('.m17-gate-card'));assert.match(await p.locator('.m17-gate-card').innerText(),/审核 · 实现成果/);await snap('G16-新人工审核生效');
 await btn('确认继续').click();await untilFinished();assert.ok(await btn('确认验收').isEnabled());
});
await test('G05-group-roster-current-details',async({p,btn,shown,snap,start,group})=>{
 await start('优化任务列表筛选样式','轻量路径');await group('WILL');
 const row=p.locator('.pt-member-row').filter({hasText:'产品经理'});assert.match(await row.innerText(),/理解需求.*工作中/s);
 await row.click();await shown(p.locator('.m17-worker-detail'));assert.match(await p.locator('.m17-worker-detail').innerText(),/产品经理/);await snap('G17-群成员直接打开工作详情');
});
await test('G06-prepare-receipt-recovery',async({p,btn,shown,snap,send,group})=>{
 await send('优化启动请求演示');let d=p.getByRole('dialog');await btn('查看阶段、成员与执行约束',d).click();await d.getByText('启动准备凭证与异常（合成）',{exact:true}).click();
 await btn('仅保存准备凭证',d).click();let id=(await d.innerText()).match(/request-[a-f0-9]+/)[0];await btn('模拟回执未知',d).click();await btn('关闭',d).click();
 await p.getByText('无 Run 的准备请求',{exact:true}).click();let receipt=p.locator('.pt-receipt-link');assert.match(await receipt.innerText(),new RegExp(id));assert.match(await receipt.innerText(),/结果未知/);await snap('G18-群未知请求待核实');
 await receipt.click();d=p.getByRole('dialog');assert.ok(await btn('开始执行',d).isDisabled());if(await btn('查看阶段、成员与执行约束',d).count())await btn('查看阶段、成员与执行约束',d).click();await d.getByText('启动准备凭证与异常（合成）',{exact:true}).click();assert.match(await d.innerText(),new RegExp(id));
 await btn('核实原请求',d).click();assert.ok(await btn('开始执行',d).isEnabled());await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));
 await group('WILL');assert.equal(await p.locator('.pt-work-card').count(),1);assert.equal(await p.locator('.pt-receipt-link').count(),0);await snap('G19-请求转唯一工作');
});
await test('G07-copy-team-memory-and-config',async({p,btn,box,combo,shown,snap,settings,group,saveMemberMemory})=>{
 await settings();await btn('团队记忆').click();await box('长期记忆').fill('WILL 原团队私有');await btn('保存记忆').click();await btn('成员').click();
 await p.locator('.pt-settings .pt-list-row').filter({hasText:'产品经理'}).click();let d=p.getByRole('dialog');await box('名称',d).fill('WILL 自定义产品经理');await saveMemberMemory('WILL 原成员私有');
 await btn('为 AIS 创建团队').click();d=p.getByRole('dialog');await btn('复制团队',d).click();assert.match(await box('团队名称',d).inputValue(),/副本/);await box('团队名称',d).fill('AIS 复制验证团队');await btn('创建团队并进入工作群',d).click();await shown(p.locator('.pt-group'));
 assert.match(await p.locator('.pt-group-aside').innerText(),/WILL 自定义产品经理/);await settings();await btn('团队记忆').click();assert.equal(await box('长期记忆').inputValue(),'');
 await btn('成员').click();await p.locator('.pt-settings .pt-list-row').filter({hasText:'WILL 自定义产品经理'}).click();d=p.getByRole('dialog');await d.getByText('实例记忆 MEMORY.md',{exact:true}).click();assert.equal(await box('长期记忆',d).inputValue(),'');assert.doesNotMatch(await d.innerText(),/WILL 原成员私有/);await snap('G20-复制配置无私有记忆');
});
await test('G08-solo-path-nonmodifying',async({p,btn,combo,shown,snap,send,untilFinished,group})=>{
 await send('总结现有任务说明仅查看');let d=p.getByRole('dialog');await shown(d);assert.match(await d.innerText(),/负责人单人处理 · 非修改型/);assert.match(await d.innerText(),/2 个阶段 · 0 个人工关卡 · 0 个硬质量检查/);await snap('G21-单人路径');
 const warning=d.getByText('我已知悉实际策略',{exact:true});if(await warning.count())await warning.click();await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));await untilFinished();await btn('确认验收').click();await group('WILL');
 await send('修改任务模块功能');d=p.getByRole('dialog');await btn('查看阶段、成员与执行约束',d).click();await combo('需求规模（仅合成演示）',d).selectOption('solo');await shown(d.getByText(/仅明确非修改型工作允许单人路径/));assert.ok(await btn('开始执行',d).isDisabled());await snap('G22-修改任务单人路径拦截');
});
await test('G09-narrow-light',async({p,btn,box,shown,snap,send})=>{
 await btn('切换主题').click();await snap('G23-980浅色工作群');
 assert.ok(await box('给团队发消息').isVisible());assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);
 await send('优化窄屏布局');let d=p.getByRole('dialog');await shown(d);assert.ok(await btn('开始执行',d).isVisible());await snap('G24-980浅色预检');
 await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));await p.locator('.pt-activity-card').filter({hasText:'理解需求'}).click();await shown(p.locator('.m17-worker-detail'));assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);await snap('G25-980浅色执行详情');
},{width:980,height:720});
await test('G10-configured-auto-plan-and-producer-rework',async({p,btn,box,shown,snap,settings,group,start,step,card,untilFinished})=>{
 await settings();await btn('协作策略').click();const confirm=p.getByRole('checkbox',{name:'并行任务清单需要我确认'});assert.ok(await confirm.isChecked());await confirm.uncheck();assert.ok(!(await confirm.isChecked()));await snap('G26-自动封存策略');
 await group('WILL');await start('跨模块重构复杂流程自动封存','复杂路径');
 await step();await shown(p.locator('.m17-gate-card'));await btn('需要调整').click();await box('反馈意见').fill('请补充原需求的验收边界');await snap('G27-人工审核反馈');await btn('提交意见并返工').click();
 assert.equal(await p.locator('.m17-gate-card').count(),0);assert.match(await card('理解需求').innerText(),/运行中/);await card('理解需求').click();assert.match(await p.locator('.m17-worker-detail').innerText(),/尝试 2/);assert.match(await p.locator('.m17-worker-detail').innerText(),/尝试 1/);await snap('G28-生产者返工第二次尝试');
 await step();await shown(p.locator('.m17-gate-card'));await btn('确认继续').click();await step();
 await shown(p.getByText(/按已批准策略自动核验并封存/));assert.equal(await p.getByTestId('m17-plan-card').count(),0);assert.match(await card('独立切片 A').innerText(),/运行中/);assert.match(await card('独立切片 B').innerText(),/运行中/);await snap('G29-自动封存后并行');
 await untilFinished();await btn('确认验收').click();await shown(p.getByText('你已验收',{exact:true}));
});
await browser.close();await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log('RESULT',results.filter(x=>x.ok).length+'/'+results.length);if(results.some(r=>!r.ok))process.exitCode=1;
