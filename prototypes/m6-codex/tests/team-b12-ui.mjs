import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.B12_PREVIEW_URL,dir=process.env.B12_SCREENSHOTS;
assert(base&&new URL(base).hostname==='127.0.0.1','use only isolated loopback prototype');
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.B12_CHROME?{executablePath:process.env.B12_CHROME}:{})});
const checks=[],errors=[],requests=[];
const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
await ctx.route('**/*',route=>{const url=route.request().url();if(!url.startsWith(base)&&!url.startsWith('data:')&&!url.startsWith('blob:')){requests.push(url);return route.abort()}return route.continue()});
const page=await ctx.newPage();page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(16000);
const btn=name=>page.getByRole('button',{name,exact:true}),visible=async x=>{await x.waitFor({state:'visible'});assert(await x.isVisible());};
const snap=async name=>{if(dir)await page.screenshot({path:join(dir,name+'.png')});checks.push(name)};
async function startScenario(label){
 await btn(label).click();
 await visible(btn('整理确认稿'));await btn('整理确认稿').click();await visible(btn('确认需求并开始执行'));await btn('确认需求并开始执行').click();
 const ack=page.getByRole('button',{name:'知悉提示并开始',exact:true});
 if(await ack.isVisible())await ack.click();
 await visible(page.locator('.m17-run-head'));
 const pause=btn('暂停演示');if(await pause.isVisible())await pause.click();
 await visible(btn('计划'));await visible(btn('任务'));await visible(btn('成员'));await visible(btn('成果'));
 assert.equal(await page.locator('.m17-inspector-tabs button').count(),4);
}
async function drain(){
 for(let i=0;i<30;i++){
  if((await page.locator('.m17-run-head').innerText()).includes('已完成'))break;
  const step=btn('推进 1 步');if(!await step.isEnabled())break;
  await step.click();
 }
 await visible(page.locator('.m17-run-head').getByText('已完成（合成）',{exact:true}));
}
async function rules(){
 await btn('管理团队').click();await btn('工作规则').click();await visible(page.getByRole('region',{name:'团队成果条件与质量门'}));
}
try{
 await page.goto(base+'/?preview=m17');await visible(page.getByText('研发工程师',{exact:true}).first());
 const main=page.locator('.pt-main');assert.match(await main.innerText(),/独立架构师/);assert(!/工程规范评审/.test(await main.innerText()));
 await snap('01-m17-six-role-library-dark');
 await page.goto(base+'/?preview=m18&qualityRules=1&theme=light');await visible(page.getByRole('region',{name:'团队成果条件与质量门'}));
 const toggle=page.getByRole('checkbox',{name:'普通 Bug 开启独立实现评审'});
 assert.equal(await toggle.isChecked(),false);await visible(page.getByText(/默认 NOT_REQUIRED/));await snap('02-team-quality-rules-light');
 await startScenario('已确认普通 Bug');await btn('成果').click();let gate=page.getByRole('region',{name:'当前适用质量门'});assert.match(await gate.innerText(),/普通 Bug 可配置独立评审\s+NOT_EXECUTED/);assert.match(await gate.innerText(),/NOT_EXECUTED/);
 await snap('03-bug-off-before-qa');await drain();assert.match(await gate.innerText(),/独立 QA 复测\s+PASS/);assert.match(await gate.innerText(),/普通 Bug 可配置独立评审\s+NOT_REQUIRED/);await snap('04-bug-off-qa-and-delivery');
 await rules();await toggle.check();await btn('保存工作规则（原型）').click();await visible(page.getByText('规则 R2',{exact:true}));assert.match(await page.getByRole('combobox',{name:'普通 Bug 指定独立评审 Bot'}).locator('option:checked').innerText(),/独立架构师/);await snap('05-bug-on-review-binding');
 await startScenario('已确认普通 Bug');await btn('任务').click();await visible(page.getByRole('button',{name:/指定 Bot · 普通 Bug 修复评审/}));await btn('成果').click();gate=page.getByRole('region',{name:'当前适用质量门'});assert.match(await gate.innerText(),/规则 R2/);assert.match(await gate.innerText(),/普通 Bug 可配置独立评审\s+NOT_EXECUTED/);await drain();assert.match(await gate.innerText(),/普通 Bug 可配置独立评审\s+PASS/);await snap('06-bug-on-review-and-qa');
 await rules();await startScenario('架构参与');await btn('计划').click();await visible(page.getByText('主架 / 独架绑定门',{exact:true}));await snap('07-architecture-plan');
 await btn('任务').click();const impl=page.getByRole('button',{name:/独立架构师 · 代码实现双维评审/});await visible(impl);await impl.click();await visible(page.getByText('架构 / 工程质量',{exact:true}));await visible(page.getByText('业务实现符合性',{exact:true}));
 await snap('08-implementation-review-two-dimensions');await btn('成果').click();await drain();await snap('09-architecture-completed-gates');
 await btn('成员').click();await visible(page.getByText('成员与本次分工',{exact:true}));await snap('10-architecture-members');
 await btn('成果').click();const artifact=page.locator('.m17-inspector button.m17-artifact').first();await visible(artifact);await artifact.click();
 await visible(page.getByRole('button',{name:'收起右侧面板'}).or(page.getByRole('button',{name:'关闭右侧面板'})).first());await snap('11-existing-right-workspace');
 await page.goto(base+'/?preview=m18&qualityRules=1');
 await btn('为 内容项目 创建团队').click();await btn('自定义').click();const dlg=page.getByRole('dialog');
 await dlg.getByText('团队名称',{exact:true}).locator('..').getByRole('textbox').fill('内容项目自建团队');
 await dlg.locator('.pt-checkgrid label').filter({hasText:'研发经理'}).locator('input').check();await dlg.locator('.pt-checkgrid label').filter({hasText:'产品经理'}).locator('input').check();await dlg.locator('.pt-checkgrid label').filter({hasText:'独立架构师'}).locator('input').check();
 await btn('创建团队并进入工作群').click();await rules();
 assert.match(await page.getByRole('region',{name:'团队成果条件与质量门'}).innerText(),/自建通用团队/);
 await page.getByRole('checkbox',{name:'开启文档成果独立复核'}).check();
 const producer=page.getByRole('combobox',{name:'文档成果责任 Bot'}),reviewer=page.getByRole('combobox',{name:'文档独立评审 Bot'});
 await producer.selectOption({label:(await producer.locator('option').allTextContents()).find(t=>t.startsWith('产品经理'))});await reviewer.selectOption({label:(await reviewer.locator('option').allTextContents()).find(t=>t.startsWith('独立架构师'))});
 await btn('保存工作规则（原型）').click();await snap('12-custom-team-generic-rule');
 await startScenario('自建团队成果');await btn('成果').click();gate=page.getByRole('region',{name:'当前适用质量门'});assert.match(await gate.innerText(),/软件专项质量门\s+NOT_REQUIRED/);await drain();await snap('13-custom-team-generic-delivery');
 await rules();await startScenario('自建团队成果');await btn('推进 1 步').click();
 await btn('任务').click();const doc=page.locator('.m17-worker-row').filter({hasText:'整理当前文档成果'});
 await visible(doc);assert.equal(await doc.count(),1);assert.match(await doc.innerText(),/产品经理[\s\S]*运行中/);await doc.click();await visible(btn('模拟原任务终态但无成果'));await btn('模拟原任务终态但无成果').click();
 const supplement=page.getByTestId('m17-missing-output-supplement');await visible(supplement);
 assert.match(await supplement.innerText(),/当前质量仍受阻/);await snap('15-original-output-missing');
 await supplement.getByRole('button',{name:'授权一次原任务补证'}).click();
 assert.equal(await supplement.getByRole('button',{name:'确认本次补证授权'}).isEnabled(),false);
 await supplement.getByRole('button',{name:'返回'}).click();
 assert(await supplement.getByRole('button',{name:'授权一次原任务补证'}).isVisible());
 await supplement.getByRole('button',{name:'授权一次原任务补证'}).click();
 await supplement.getByLabel('本次明确补证原因').fill('仅核对原任务并补齐原本应提交的文档');
 await supplement.getByRole('button',{name:'确认本次补证授权'}).click();
 await visible(supplement.getByText(/已授权一次原任务补证。不会自动执行/));
 assert.equal(await supplement.getByRole('button',{name:'授权一次原任务补证'}).count(),0);
 await btn('成果').click();gate=page.getByRole('region',{name:'当前适用质量门'});assert.match(await gate.innerText(),/独立成果复核\s+BLOCKED/);
 assert.equal(await btn('推进 1 步').isEnabled(),false);await snap('16-original-output-authorized');
 await page.goto(base+'/?preview=m18&botVersion=0.11&qualityRules=1');await visible(page.getByText('代码改动双评审',{exact:true}));await snap('14-legacy-d32-route');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('B0.12 headless prototype checks:',checks.join(', '));
}finally{
 if(dir)await writeFile(join(dir,'ui-result.json'),JSON.stringify({base,browser:'headless Chromium (local, isolated)',checks,errors,blockedExternalRequests:requests,actualApp:false},null,2)+'\n');
 await browser.close();
}
