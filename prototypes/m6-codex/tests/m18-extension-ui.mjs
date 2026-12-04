import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.M17_PREVIEW_URL||'http://127.0.0.1:5179',evidence=process.env.M17_SCREENSHOTS;
if(evidence)await mkdir(evidence,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.M17_CHROME?{executablePath:process.env.M17_CHROME}:{})});
const page=await (await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1})).newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
const btn=name=>page.getByRole('button',{name,exact:true});
const combo=name=>page.getByRole('combobox',{name,exact:true});
const box=name=>page.getByRole('textbox',{name,exact:true});
const shown=async loc=>{await loc.waitFor({state:'visible'});assert.ok(await loc.isVisible())};
const snap=async name=>{if(evidence)await page.screenshot({path:join(evidence,name+'.png')})};
const bots=()=>page.locator('.m17-side-section .m17-recent');
const pickBot=async name=>{await bots().filter({hasText:name}).getByRole('button').click();await shown(page.getByRole('heading',{name,exact:true}))};
const bind=async(i,w,t)=>{await btn('添加工作流绑定').click();await combo('绑定 '+i+' 工作流').selectOption(w);await combo('绑定 '+i+' 团队').selectOption(t)};
const propose=async flow=>{
  await combo('Bot 工作方式').selectOption('standard');await combo('Bot 工作流').selectOption(flow);await btn('填入合成示例').click();await combo('Bot 关联项目').selectOption('WillYou 演示项目');await btn('发送消息（合成）').click();await shown(btn('确认建议并进入预检'));
};
const start=async()=>{
  await btn('确认建议并进入预检').click();await shown(btn('生成预检凭证'));
  assert.ok(await combo('本次执行团队').isDisabled());assert.ok(await combo('关联项目').isDisabled());
  const ack=page.getByRole('checkbox',{name:'知悉提示只读策略'});if(await ack.count())await ack.check();
  await btn('生成预检凭证').click();await btn('确认并启动演示').click();
};
const complete=async(names)=>{
  for(const name of names){await page.locator('.m17-active-dock').getByRole('button',{name,exact:true}).click();await btn('模拟提交完整证据').click()}
  await shown(page.getByText('演示流程已结束',{exact:true}));
};
try{
  await page.goto(base+'/?preview=m18&legacy=1');
  await shown(page.getByRole('heading',{name:'软件研发经理',exact:true}));
  await combo('Bot 工作方式').selectOption('ordinary');await box('Bot 消息').fill('解释产品词汇');await btn('发送消息（合成）').click();await shown(page.getByText(/M14 普通会话/));await snap('B15_普通问答分流');
  await combo('Bot 工作方式').selectOption('dynamic');await box('Bot 消息').fill('临时协调文档整理');await btn('发送消息（合成）').click();await shown(page.getByText(/M14 临时委派/));await combo('Bot 工作方式').selectOption('standard');
  await btn('加载扩展示例（合成）').click();
  await btn('编辑配置').click();await btn('项目与工作流').click();
  await bind(2,'sample-review','team-development');await snap('B08_一个Bot绑定两个工作流');
  await btn('保存 Bot 修订').click();await shown(page.getByRole('heading',{name:'软件研发经理',exact:true}));
  await propose('sample-review');await start();
  await shown(page.getByText(/M18 · 软件研发经理（Bot 合成）/).first());
  await complete(['冻结评审范围','独立质量评审','交付质量意见']);await snap('P07_独立评审完成');
  await btn('数字员工').click();
  await shown(page.getByRole('heading',{name:'软件研发经理',exact:true}));await btn('查看工作').click();
  await shown(page.getByText(/Bot R2/).first());await snap('B09_Bot工作共享Run');
  // Open exactly the same Run from Items, then back, not a recreated run.
  await page.locator('.m17-history button').first().click();await shown(page.getByText('演示流程已结束',{exact:true}));await btn('数字员工').click();
  // User creates a new Bot without changing the execution engine.
  await btn('新建 Bot').click();await shown(page.getByRole('heading',{name:'创建数字员工'}));await snap('B10_模板和空白入口');
  await box('辅助创建描述').fill('整理文档');await btn('准备草稿（合成）').click();assert.equal(await box('Bot 职责').inputValue(),'整理文档');assert.ok(await btn('保存 Bot 修订').isDisabled());await btn('取消').click();await btn('新建 Bot').click();await btn('从官方模板创建').click();assert.ok(await btn('保存 Bot 修订').isDisabled());await btn('取消').click();
  await btn('新建 Bot').click();await btn('从空白创建').click();
  await box('Bot 名称').fill('文档协作 Bot');await box('Bot 职责').fill('文档整理与独立审校');
  await btn('模型与能力').click();await combo('Bot Profile').selectOption('codex-demo');await combo('添加 Bot Skill').selectOption('technical-writing');await btn('记忆').click();await btn('新增记忆').click();await box('记忆内容').fill('先确认资料来源；仅合成记忆。');await btn('项目与工作流').click();await page.getByRole('checkbox',{name:'项目范围 WillYou 演示项目'}).check();
  await bind(1,'sample-review','team-development');await bind(2,'sample-docs','team-docs-demo');await snap('B11_自定义Bot与两个不同团队');
  await btn('保存 Bot 修订').click();await shown(page.getByRole('heading',{name:'文档协作 Bot',exact:true}));
  assert.equal(await combo('Bot 关联项目').locator('option').count(),2);
  await propose('sample-review');await start();
  await shown(page.getByText(/M18 · 文档协作 Bot（Bot 合成）/).first());
  await complete(['冻结评审范围','独立质量评审','交付质量意见']);await btn('数字员工').click();
  await propose('sample-docs');await start();
  // Two independent input nodes are active together, write waits for both.
  await shown(page.locator('.m17-active-dock').getByRole('button',{name:'梳理文档范围'}));
  await shown(page.locator('.m17-active-dock').getByRole('button',{name:'核对术语'}));
  assert.equal(await page.locator('.m17-active-dock').getByRole('button',{name:'撰写文档'}).count(),0);await snap('P08_非研发并行工作流');
  await complete(['梳理文档范围','核对术语','撰写文档','独立文档审校','交付文档']);await btn('数字员工').click();
  await page.getByText('更多管理与修订',{exact:true}).click();await btn('停用 Bot').click();assert.ok(await btn('发送消息（合成）').isDisabled());
  await btn('查看工作').click();assert.equal(await page.locator('.m17-history button').count(),2);await snap('B12_停用保留已有工作');
  await pickBot('软件研发经理');await btn('查看工作').click();assert.equal(await page.locator('.m17-history button').count(),1);
  await pickBot('文档协作 Bot');await page.getByText('更多管理与修订',{exact:true}).click();await btn('启用 Bot').click();
  // M17 creates a new local definition, Bot editor sees it without reload or duplicated template list.
  await btn('编排工作台').click();await shown(btn('新建工作流').first());await page.locator('.m17-brand').getByRole('button',{name:'新建工作流'}).click();
  await box('工作流名称').fill('本地会议资料整理');await box('工作流用途').fill('仅整理会议公开资料');await box('预期交付物').fill('清单');
  await btn('新增 / 插入').click();await box('节点名称').fill('整理资料');await box('节点任务指令').fill('整理已选资料');await box('节点验收要求').fill('清单');await btn('保存工作流').click();
  await btn('数字员工').click();await btn('编辑配置').click();await btn('项目与工作流').click();await btn('添加工作流绑定').click();
  const opts=await combo('绑定 3 工作流').locator('option').allTextContents();assert.ok(opts.includes('本地会议资料整理'));await combo('绑定 3 工作流').selectOption({label:'本地会议资料整理'});await combo('绑定 3 团队').selectOption('team-docs-demo');
  await btn('保存 Bot 修订').click();await shown(page.getByRole('heading',{name:'文档协作 Bot',exact:true}));await snap('B13_M17新建即时可绑定');
  await page.setViewportSize({width:980,height:720});await btn('切换主题').click();await snap('B14_窄屏浅色');
  assert.deepEqual(errors,[]);
  console.log('B0.3/P0.8: multi-Bot/multi-flow shared catalog and exact Runs, no reload, binding revisions, local user-created workflow, disable retains history, two additional workflows complete (synthetic).');
}finally{await browser.close();}
