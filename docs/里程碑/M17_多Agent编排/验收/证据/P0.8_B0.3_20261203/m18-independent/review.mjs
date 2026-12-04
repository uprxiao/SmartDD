import assert from 'node:assert/strict';
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/tmp/willyou-m18-b03-final-review',base='http://127.0.0.1:5198';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
async function test(name,fn,viewport={width:1440,height:900}){
 const c=await browser.newContext({viewport,deviceScaleFactor:1}),p=await c.newPage(),errs=[],resourceErrors=[];
 p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>399)resourceErrors.push([r.status(),r.url()])}); 
 const btn=(name,base=p)=>base.getByRole('button',{name,exact:true});
 const box=(name,base=p)=>base.getByRole('textbox',{name,exact:true});
 const combo=(name,base=p)=>base.getByRole('combobox',{name,exact:true});
 const shown=async l=>{await l.waitFor({state:'visible'});assert.ok(await l.isVisible())};
 const snap=async n=>p.screenshot({path:out+'/'+n+'.png'});
 const latest=()=>p.locator('.m18-message').last();
 const send=async (text,mode,project)=>{
   if(mode) await combo('Bot 工作方式').selectOption(mode);
   if(project) await combo('Bot 关联项目').selectOption(project);
   await box('Bot 消息').fill(text);await btn('发送消息（合成）').click(); await shown(latest().getByText(text,{exact:true}));
 };
 const openItems=async()=>{await p.locator('.m18-bot-nav').getByRole('button',{name:/工作与需要你/}).click();await shown(p.getByRole('heading',{name:'工作与需要你'}))};
 const row=()=>p.locator('.m18-work-list button');
 const propose=async (text,flow='feature',project='WillYou 演示项目')=>{
    await send(text,'auto',project);
    const m=latest();if(await btn('使用标准工作流',m).count())await btn('使用标准工作流',m).click();await shown(m.getByRole('combobox',{name:'建议工作流'}));await combo('建议工作流',m).selectOption(flow);await combo('建议项目',m).selectOption(project);
    await btn('确认建议并进入预检',m).click();
    await shown(btn('生成预检凭证'));
    assert.ok(await combo('本次执行团队').isDisabled());assert.ok(await combo('关联项目').isDisabled());
 };
 const prepare=async()=>{
    const ack=p.getByRole('checkbox',{name:'知悉提示只读策略'});if(await ack.count())await ack.check();
    await btn('生成预检凭证').click();await shown(p.getByText('启动准备记录',{exact:true}));
    const receipt=p.locator('.m17-receipt');return {text:await receipt.innerText(),id:(await receipt.innerText()).match(/request-[a-f0-9]+/)[0]};
 };
 const goBot=async()=>{await btn('数字员工').click();await shown(p.locator('.m18-chat-head'))};
 const edit=async()=>{await btn('编辑配置').click();await shown(p.getByRole('heading',{name:/编辑数字员工/}))};
 const tab=async n=>btn(n,p.getByRole('navigation',{name:'Bot 配置页签'})).click();
 const pick=async name=>{await p.locator('.m17-side-section .m17-recent').filter({hasText:name}).getByRole('button').click();await shown(p.getByRole('heading',{name,exact:true}))};
 const create=async(name,memory)=>{
   await btn('新建 Bot').click();await btn('从空白创建').click();
   await box('Bot 名称').fill(name);await box('Bot 职责').fill('合成文档协作');
   await tab('模型与能力');await combo('Bot Profile').selectOption('codex-demo');await combo('添加 Bot Skill').selectOption('technical-writing');
   await tab('项目与工作流');await p.getByRole('checkbox',{name:'项目范围 WillYou 演示项目'}).check();
   await btn('添加工作流绑定').click();await combo('绑定 1 工作流').selectOption('sample-docs');await combo('绑定 1 团队').selectOption('team-docs-demo');
   await tab('记忆');await btn('新增记忆').click();await box('记忆内容').fill(memory);
   await btn('保存 Bot 修订').click();await shown(p.getByRole('heading',{name,exact:true}));
 };
 try{
  await p.goto(base+'/?preview=m18',{waitUntil:'domcontentloaded'});await shown(p.getByRole('heading',{name:'软件研发经理',exact:true}));
  await fn({p,btn,box,combo,shown,snap,send,latest,openItems,row,propose,prepare,goBot,edit,tab,pick,create});
  assert.deepEqual(errs,[]);
  results.push({name,ok:true,errs,resourceErrors});console.log('PASS',name);
 }catch(e){await snap('FAIL-'+name);let s=await p.locator('body').innerText();await fs.writeFile(out+'/FAIL-'+name+'.txt',s);
   results.push({name,ok:false,error:String(e),errs,resourceErrors});console.error('FAIL',name,String(e),errs,resourceErrors.slice(0,3));}
 finally{await c.close();}
}
await test('B01-home-routing',async({p,btn,combo,shown,snap,send,latest,openItems,row})=>{
 await shown(p.getByRole('heading',{name:'你好，我是软件研发经理。'}));await snap('B01-首页');
 await send('什么是产品术语？');await shown(latest().getByText(/M14 普通会话/));
 await send('合成临时工作','dynamic');await shown(latest().getByText(/M14 临时委派/));
 await send('这个','auto');await shown(latest().getByText(/我需要确认一下/));await btn('直接回答',latest()).click();await shown(latest().getByText(/M14 普通会话/));
 await send('帮我整理需求','auto');await shown(latest().getByText(/我需要确认一下/));await btn('使用标准工作流',latest()).click();await combo('建议工作流',latest()).selectOption('feature');await shown(latest().getByText(/建议使用下列已绑定工作流/));await snap('B02-分流与建议');
 await openItems();assert.equal(await row().count(),0);
});
await test('B02-prepare-and-same-run',async({p,btn,shown,snap,propose,prepare,goBot,openItems,row})=>{
 await propose('帮我测试 B03 唯一传递');
 let r=await prepare();assert.match(r.text,/未创建 Run/);await snap('B03-准备凭证');
 await goBot();await openItems();assert.equal(await row().count(),1);assert.match(await row().first().innerText(),new RegExp(r.id));assert.match(await row().first().innerText(),/无 Run/);
 await btn('需要你 1').click();assert.equal(await row().count(),1);await snap('B04-待启动列表');
 await row().first().click();assert.match(await p.locator('.m17-receipt').innerText(),new RegExp(r.id));
 await btn('确认并启动演示').click();await shown(p.getByText(/M18 · 软件研发经理（Bot 合成）/).first());
 await btn('概要',p.locator('.m17-inspector')).click();let runText=await p.locator('.m17-inspector').innerText();let run=runText.match(/demo-[a-f0-9]+/)[0];assert.match(runText,new RegExp(r.id));
 await goBot();await openItems();assert.equal(await row().count(),1);assert.match(await row().first().innerText(),new RegExp(run));
 await row().first().click();await btn('概要',p.locator('.m17-inspector')).click();assert.match(await p.locator('.m17-inspector').innerText(),new RegExp(run));await snap('B05-原运行复用');
 await goBot();await btn('打开原运行').click();await btn('概要',p.locator('.m17-inspector')).click();assert.match(await p.locator('.m17-inspector').innerText(),new RegExp(run));
});
await test('B03-receipt-unknown-withdraw',async({p,btn,shown,snap,propose,prepare,goBot,openItems,row})=>{
 await propose('帮我核实唯一请求');const r=await prepare();
 await p.locator('.m17-receipt summary').click();await btn('模拟回执未知').click();await shown(btn('核实原请求'));
 await goBot();await openItems();assert.equal(await row().count(),1);assert.match(await row().innerText(),new RegExp(r.id));assert.match(await row().innerText(),/结果未知/);
 await row().click();await btn('核实原请求').click();await shown(btn('撤回准备'));
 await btn('撤回准备').click();await shown(p.getByText(/终结拒绝：已撤回/));await snap('B06-拒绝收据');
 await goBot();await openItems();await btn('历史').click();assert.equal(await row().count(),1);assert.match(await row().innerText(),new RegExp(r.id));assert.match(await row().innerText(),/已撤回/);
 await row().click();await btn('重新预检（新请求）').click();let second=await prepare();assert.notEqual(second.id,r.id);
 await goBot();await openItems();assert.equal(await row().count(),2);assert.match(await row().first().innerText(),new RegExp(second.id));
});
await test('B04-config-memory-isolation',async({p,btn,box,combo,shown,snap,send,latest,edit,tab,pick,create})=>{
 await send('原研发经理私有聊天','ordinary');
 await edit();await tab('记忆');await btn('新增记忆').click();await box('记忆内容').fill('原研发经理私有记忆');await box('记忆来源').fill('合成来源 A');await btn('保存 Bot 修订').click();
 await shown(p.getByText('原研发经理私有聊天',{exact:true}));
 await btn('加载扩展示例（合成）').click();await create('文档协作 Bot','文档私有记忆');
 assert.equal(await p.getByText('原研发经理私有聊天',{exact:true}).count(),0);await send('文档 Bot 私有聊天','ordinary');
 await edit();await tab('记忆');assert.equal(await box('记忆内容').inputValue(),'文档私有记忆');await snap('B07-文档Bot记忆');
 await btn('取消').click();await pick('软件研发经理');assert.equal(await p.getByText('文档 Bot 私有聊天',{exact:true}).count(),0);await shown(p.getByText('原研发经理私有聊天',{exact:true}));
 await edit();await tab('记忆');assert.equal(await box('记忆内容').inputValue(),'原研发经理私有记忆');assert.equal(await box('记忆来源').inputValue(),'合成来源 A');await snap('B08-独立记忆');
});
await test('B05-narrow-light',async({p,btn,box,shown,snap,send})=>{
 await btn('切换主题').click();await snap('B09-浅色980首页');
 await send('帮我核对宽度');await shown(p.getByText(/我需要确认一下/));assert.equal(await p.getByRole('combobox',{name:'建议工作流'}).count(),0);await snap('B10-浅色980澄清');
 assert.ok(await box('Bot 消息').isVisible());
 const scroll=await p.evaluate(()=>({w:innerWidth,body:document.body.scrollWidth,main:document.querySelector('.m18-chat-main').scrollWidth,mainClient:document.querySelector('.m18-chat-main').clientWidth}));assert.equal(scroll.w,scroll.body);assert.equal(scroll.main,scroll.mainClient);
 await btn('切换工作侧栏').click();await btn('切换工作侧栏').click();
},{width:980,height:720});
await test('B06-multibot-multiflow-regression',async({p,btn,combo,shown,snap,send,latest,openItems,row,propose,prepare,goBot,edit,tab,pick,create})=>{
 const bind=async(i,w,t)=>{await btn('添加工作流绑定').click();await combo('绑定 '+i+' 工作流').selectOption(w);await combo('绑定 '+i+' 团队').selectOption(t)};
 const start=async(text,flow)=>{await propose(text,flow);const r=await prepare();await btn('确认并启动演示').click();await btn('概要',p.locator('.m17-inspector')).click();const record=await p.locator('.m17-inspector').innerText();assert.match(record,new RegExp(r.id));return record.match(/demo-[a-f0-9]+/)[0]};
 const complete=async(names)=>{for(const name of names){await p.locator('.m17-active-dock').getByRole('button',{name,exact:true}).click();await btn('模拟提交完整证据').click()}await shown(p.getByText('演示流程已结束',{exact:true}))};
 await btn('加载扩展示例（合成）').click();await edit();await tab('项目与工作流');await bind(2,'sample-review','team-development');await btn('保存 Bot 修订').click();
 await send('帮我整理一下','auto','WillYou 演示项目');await shown(latest().getByText(/我需要确认一下/));await btn('使用标准工作流',latest()).click();assert.equal(await combo('建议工作流',latest()).inputValue(),'');assert.ok(await btn('确认建议并进入预检',latest()).isDisabled());await snap('B11-多流程澄清选择');
 let review1=await start('帮我执行独立代码质量评审','sample-review');await complete(['冻结评审范围','独立质量评审','交付质量意见']);await goBot();
 await create('文档协作 Bot','合成记忆');await edit();await tab('项目与工作流');await bind(2,'sample-review','team-development');await snap('B12-一个Bot多流程多团队');await btn('保存 Bot 修订').click();
 let review2=await start('帮我执行独立代码质量评审','sample-review');assert.notEqual(review1,review2);await complete(['冻结评审范围','独立质量评审','交付质量意见']);await goBot();
 let doc=await start('帮我执行项目文档交付','sample-docs');assert.notEqual(review1,doc);assert.notEqual(review2,doc);
 await shown(p.locator('.m17-active-dock').getByRole('button',{name:'梳理文档范围'}));await shown(p.locator('.m17-active-dock').getByRole('button',{name:'核对术语'}));assert.equal(await p.locator('.m17-active-dock').getByRole('button',{name:'撰写文档'}).count(),0);await snap('B13-文档并发');
 await complete(['梳理文档范围','核对术语','撰写文档','独立文档审校','交付文档']);await goBot();
 await p.locator('.m18-side-config summary').click();await btn('停用 Bot').click();assert.ok(await btn('发送消息（合成）').isDisabled());await openItems();assert.equal(await row().count(),2);assert.match(await p.locator('.m18-work-list').innerText(),new RegExp(review2));assert.match(await p.locator('.m18-work-list').innerText(),new RegExp(doc));assert.doesNotMatch(await p.locator('.m18-work-list').innerText(),new RegExp(review1));await snap('B14-停用保留原运行');
 await pick('软件研发经理');await openItems();assert.equal(await row().count(),1);assert.match(await row().innerText(),new RegExp(review1));
});
await test('B07-auto-route-narrow-match',async({p,btn,combo,shown,snap,send,latest,openItems,row})=>{
 await send('帮我核对宽度','auto');await shown(latest().getByText(/我需要确认一下/));assert.equal(await combo('建议工作流',latest()).count(),0);await snap('B15-宽度请求须澄清');
 await btn('使用标准工作流',latest()).click();await shown(combo('建议工作流',latest()));assert.ok(await btn('确认建议并进入预检',latest()).isDisabled());
 await send('请执行完整需求研发','auto');assert.equal(await combo('建议工作流',latest()).inputValue(),'feature');
 await send('帮我增加状态筛选','auto');assert.equal(await combo('建议工作流',latest()).inputValue(),'feature');await snap('B16-示例短语明显匹配');
 await send('帮我执行独立代码质量评审','auto');await shown(latest().getByText(/我需要确认一下/));assert.equal(await combo('建议工作流',latest()).count(),0);
 await openItems();assert.equal(await row().count(),0);
});
await test('B08-memory-revision-history',async({p,btn,box,shown,snap,edit,tab})=>{
 await edit();await tab('记忆');await btn('新增记忆').click();await box('记忆内容').fill('版本一的私有记忆');await box('记忆来源').fill('私有来源一');await btn('保存 Bot 修订').click();
 await edit();await tab('记忆');await box('记忆内容').fill('版本二的私有记忆');await box('记忆来源').fill('私有来源二');await btn('保存 Bot 修订').click();
 await edit();await tab('记忆');let history=p.locator('details').filter({has:p.locator('summary').getByText('历史记忆修订（只读）')});await history.locator('summary').click();await shown(history.getByText('版本一的私有记忆',{exact:true}));await shown(history.getByText('版本二的私有记忆',{exact:true}));assert.match(await history.innerText(),/私有来源一/);assert.match(await history.innerText(),/私有来源二/);await snap('B17-记忆历史');
});
await test('B09-work-attention-count-unified',async({p,btn,box,combo,shown,snap,propose,prepare,goBot,openItems,row,edit,tab})=>{
 await btn('编排工作台').click();await p.locator('.m17-brand').getByRole('button',{name:'新建工作流'}).click();
 await box('工作流名称').fill('合成限额校验');await box('工作流用途').fill('两步资料整理');await box('预期交付物').fill('整理清单');
 await p.locator('.m17-policy summary').click();await p.getByRole('spinbutton',{name:'总派发次数上限'}).fill('1');
 await btn('新增 / 插入').click();await box('节点名称').fill('限额步骤一');await box('节点任务指令').fill('核对合成清单');await box('节点验收要求').fill('清单结果');
 await btn('新增 / 插入').click();await box('节点名称').fill('限额步骤二');await box('节点任务指令').fill('整理合成清单');await box('节点验收要求').fill('完整清单');
 await btn('保存工作流').click();await goBot();await edit();await tab('项目与工作流');await btn('添加工作流绑定').click();
 await combo('绑定 2 工作流').selectOption({label:'合成限额校验'});let flow=await combo('绑定 2 工作流').inputValue();await combo('绑定 2 团队').selectOption('team-development');
 await btn('保存 Bot 修订').click();await propose('请执行合成限额校验',flow);await prepare();await btn('确认并启动演示').click();
 await p.locator('.m17-active-dock').getByRole('button',{name:'限额步骤一',exact:true}).click();await btn('模拟提交完整证据').click();
 await shown(p.locator('.m17-notice').getByText(/已达派发次数上限/));await goBot();
 const side=p.locator('.m18-count'),home=p.locator('.m18-stats button').nth(1);assert.equal((await side.innerText()).trim(),'1');assert.match(await home.innerText(),/^1\s*需要你/);await snap('B18-限额待处理首页');
 await openItems();await btn('需要你 1').click();assert.equal(await row().count(),1);assert.match(await row().innerText(),/派发上限/);await snap('B19-限额待处理列表');
 await row().click();await btn('停止编排').click();await goBot();assert.equal((await side.innerText()).trim(),'0');assert.match(await home.innerText(),/^0\s*需要你/);await openItems();await btn('需要你 0').click();assert.equal(await row().count(),0);
});
await browser.close();await fs.writeFile(out+'/results.json',JSON.stringify(results,null,2));console.log('RESULT',results.filter(x=>x.ok).length+'/'+results.length);if(results.some(x=>!x.ok))process.exitCode=1;
