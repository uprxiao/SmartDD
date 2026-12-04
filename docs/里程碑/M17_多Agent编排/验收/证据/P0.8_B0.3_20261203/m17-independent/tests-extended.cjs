const {chromium}=require('/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright');
const assert=require('node:assert/strict');
const fs=require('fs'); const cp=require('child_process');
const dir='/tmp/m17-p08-final-review.C0Bvfu';
const base='http://127.0.0.1:5197/?preview=m17';
const cwd='/Users/liubu/hx/4.uprxiao/SmartDD/prototypes/m6-codex';
const hash=()=>cp.execSync('shasum -a 256 src/M17OrchestrationPreview.jsx src/M17ConfigurationPanels.jsx src/M17M18PreviewHost.jsx src/m17-launch.mjs src/m17-model.mjs src/m17-config.mjs src/m17.css src/m17-extension-fixtures.mjs',{cwd,encoding:'utf8'});
const out=[];
const check=(b,msg)=>assert.ok(b,msg);
const btn=(p,n)=>p.getByRole('button',{name:n,exact:true});
const box=(p,n)=>p.getByRole('textbox',{name:n,exact:true});
const combo=(p,n)=>p.getByRole('combobox',{name:n,exact:true});
const visible=async l=>{await l.waitFor({state:'visible',timeout:4000});check(await l.isVisible(),'expected visible')};
const receipt=p=>p.locator('.m17-receipt');
const rq=async p=>(await receipt(p).innerText()).match(/request-[a-z0-9]+/)?.[0];
const ri=async p=>(await p.locator('.m17-run-title').innerText()).match(/demo-[a-z0-9]+/)?.[0];
const snap=(p,name)=>p.screenshot({path:dir+'/'+name+'.png'});
const list=p=>p.locator('.m17-history');
const openLibrary=async p=>{await p.goto(base+'&m17=empty');await visible(p.getByRole('heading',{name:'运行记录'}));await btn(p,'工作流').click();await visible(btn(p,'启动工作流'))};
const launch=async(p,name='完整需求研发',goal)=>{if(goal===undefined)await btn(p,'启动工作流').click();else await btn(p,'启动工作流').click();await visible(box(p,'工作目标')); if(goal)await box(p,'工作目标').fill(goal);else await btn(p,'填入合成示例').click();await combo(p,'关联项目').selectOption('WillYou 演示项目');};
const ack=async p=>{const a=p.getByRole('checkbox',{name:'知悉提示只读策略'});if(await a.count()&&!await a.isChecked())await a.check()};
const gen=async p=>{await ack(p);check(await btn(p,'生成预检凭证').isEnabled(),'prepare not enabled');await btn(p,'生成预检凭证').click();await visible(receipt(p));return rq(p)};
const accepted=async p=>{check(await btn(p,'确认并启动演示').isEnabled(),'accept disabled');await btn(p,'确认并启动演示').click();await visible(p.locator('.m17-run-title'));return ri(p)};
const history=async p=>{await p.locator('.m17-side-nav').getByRole('button',{name:'运行记录',exact:true}).click();await visible(p.getByRole('heading',{name:'运行记录'}))};
const results=(p,n)=>p.getByText(n,{exact:false});
(async()=>{
const b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const run=async (name,f)=>{const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(4500);const errors=[];p.on('pageerror',e=>errors.push(e.message));const from=hash();try{await f(p);assert.deepEqual(errors,[]);out.push({name,status:'pass',from,until:hash()});console.log('PASS',name)}catch(e){out.push({name,status:'FAIL',reason:String(e.stack),errors,from,until:hash()});fs.writeFileSync(dir+'/fail-'+name+'.txt',await p.locator('body').innerText());await snap(p,'ext-fail-'+name);console.error('FAIL',name,e.message)}finally{await p.close()}};
await run('01-folding-preflight',async p=>{
 await openLibrary(p);await snap(p,'ext-01-library');await launch(p);
 check(await btn(p,'生成预检凭证').isDisabled(),'warning acknowledgement not required');
 const normal=p.locator('.m17-preflight-row').filter({has:p.getByText('架构设计',{exact:true})});
 const warning=p.locator('.m17-preflight-row').filter({has:p.getByText('技术调研',{exact:true})});
 check(!await normal.locator('.m17-node-details').evaluate(x=>x.open),'normal defaults open');
 check(await warning.locator('.m17-node-details').evaluate(x=>x.open),'warning defaults closed');
 await normal.locator('.m17-node-details>summary').click();await visible(normal.getByText(/主方法：architect/));
 await normal.locator('.m17-node-details>summary').click();check(!await normal.locator('.m17-node-details').evaluate(x=>x.open),'normal cannot fold');
 await ack(p);await btn(p,'生成预检凭证').scrollIntoViewIfNeeded();await snap(p,'ext-02-preflight');
});
await run('02-prepare-withdraw-reopen',async p=>{
 await openLibrary(p);await launch(p);let id1=await gen(p);check(id1,'no requestID');
 check(await receipt(p).innerText().then(t=>t.includes('未创建 Run')),'prepare incorrectly creates run');await snap(p,'ext-03-prepared');
 await history(p);check((await list(p).first().innerText()).includes(id1),'not in history');await list(p).first().getByRole('button',{name:new RegExp(id1)}).click();assert.equal(await rq(p),id1);
 await btn(p,'撤回准备').click();await visible(p.getByText(/终结拒绝：已撤回/));check(await btn(p,'确认并启动演示').isDisabled(),'withdraw accepted');
 await snap(p,'ext-04-withdrawn');await btn(p,'重新预检（新请求）').click();await ack(p);let id2=await gen(p);check(id2!==id1,'same ID reused');
 const runId=await accepted(p);check(runId,'run absent');await history(p);
 check((await list(p).first().innerText()).includes(id1),'old receipt lost');check((await list(p).first().innerText()).includes(id2),'accepted receipt not listed');
 assert.equal(await list(p).last().getByRole('button').count(),1,'duplicate run');
 await list(p).first().getByRole('button',{name:new RegExp(id2)}).click();await btn(p,'打开原运行').click();assert.equal(await ri(p),runId);await snap(p,'ext-05-accepted-original-run');
});
await run('03-expiry-unknown',async p=>{
 await openLibrary(p);await launch(p);let id1=await gen(p);await receipt(p).getByText('合成异常演示',{exact:true}).click();await btn(p,'模拟回执未知').click();await visible(btn(p,'核实原请求'));
 check(await btn(p,'确认并启动演示').isDisabled(),'unknown allowed acceptance');await snap(p,'ext-06-unknown');
 await history(p);await list(p).first().getByRole('button',{name:new RegExp(id1)}).click();assert.equal(await rq(p),id1);await btn(p,'核实原请求').click();await visible(btn(p,'撤回准备'));assert.equal(await rq(p),id1);
 await receipt(p).getByText('合成异常演示',{exact:true}).click();await btn(p,'模拟过期').click();await visible(p.getByText(/终结拒绝：已过期/));assert.equal(await rq(p),id1);await snap(p,'ext-07-expired');await btn(p,'重新预检（新请求）').click();await ack(p);const id2=await gen(p);check(id2!==id1,'expired ID reused');
});
await run('04-selected-team-drift',async p=>{
 await openLibrary(p);await launch(p);const id1=await gen(p);
 await btn(p,'配置团队成员').click();await combo(p,'研发工程师 默认成员').selectOption({label:'研发 · GLM'});await btn(p,'返回启动配置').click();await visible(p.getByText('预检已失效',{exact:true}));check(await btn(p,'确认并启动演示').isDisabled(),'drift can accept');await snap(p,'ext-08-drift');
 await btn(p,'核实并终结失效请求').click();await visible(p.getByText(/终结拒绝：执行配置或输入已变更/));assert.equal(await rq(p),id1);await history(p);assert.equal(await list(p).count(),1,'unexpected runs list');check((await p.locator('.m17-empty').innerText()).includes('暂无合成运行'),'unexpected run');
});
await run('05-team-display-no-drift',async p=>{
 await openLibrary(p);await launch(p);const id=await gen(p);await btn(p,'配置团队成员').click();await btn(p,'重命名团队').click();await box(p,'团队名称').fill('软件研发团队 · 备注');await btn(p,'保存团队').click();await btn(p,'返回启动配置').click();
 assert.equal(await rq(p),id);check(!await p.getByText('预检已失效',{exact:true}).count(),'display field invalidated');const enabledBefore=await btn(p,'确认并启动演示').isEnabled();await ack(p);await accepted(p);console.log('display-only change enabled before reack',enabledBefore);
});
await run('06-limit',async p=>{
 await openLibrary(p);await btn(p,'复制为自定义').click();await visible(box(p,'工作流名称'));await p.locator('.m17-policy>summary').click();
 await p.getByRole('spinbutton',{name:'总派发次数上限'}).fill('1');await visible(btn(p,'保存工作流'));check(await btn(p,'保存工作流').isEnabled(),'limit not valid');await btn(p,'保存工作流').click();await visible(btn(p,'启动工作流'));await launch(p);await gen(p);await accepted(p);
 await p.locator('.m17-active-dock').getByRole('button',{name:'澄清与领域建模'}).click();await btn(p,'模拟提交完整证据').click();await btn(p,'确认范围').click();await visible(p.getByText(/已达派发次数上限 · 已有尝试/));check(!await p.locator('.m17-active-dock').count(),'worker start after max');await snap(p,'ext-09-dispatch-limit');
});
await run('07-generic-and-narrow',async p=>{
 await openLibrary(p);await btn(p,'加载扩展示例（合成）').click();await p.locator('.m17-template-row').filter({hasText:'项目文档交付（示例）'}).click();
 const detail=p.locator('.m17-template-detail');check(!(await detail.innerText()).includes('研发集成在专属工作树'),'generic detail says development integration');await snap(p,'ext-10-generic-library');await btn(p,'流程结构').click();await visible(detail.getByText('撰写文档',{exact:true}));await btn(p,'概览').click();
 await launch(p,'项目文档交付（示例）');await combo(p,'本次执行团队').selectOption({label:'文档交付团队（扩展示例）'});await gen(p);await accepted(p);
 await p.setViewportSize({width:980,height:720});await snap(p,'ext-11-narrow-workspace');await visible(p.locator('.m17-inspector'));
 const geom=await p.locator('.m17-inspector .m17-worker-row').evaluateAll(rows=>rows.map(r=>{const b=r.getBoundingClientRect(),c=r.closest('.m17-inspector').getBoundingClientRect();const l=r.querySelector('.m17-worker-label')?.getBoundingClientRect();return {name:r.innerText,overRight:b.right>c.right+1||!!l&&l.right>c.right+1,left:b.left<c.left-1,right:b.right,panelRight:c.right,labRight:l?.right}}));
 console.log('narrow geom',JSON.stringify(geom));check(!geom.some(x=>x.overRight||x.left),'clipped right panel content');await btn(p,'切换详情面板').click();check(await p.locator('.m17-inspector').count()===0,'cannot hide inspector');await btn(p,'切换详情面板').click();await visible(p.locator('.m17-inspector'));
 await p.locator('.m17-inspector-tabs').getByRole('button',{name:'证据'}).click();await snap(p,'ext-12-generic-evidence');console.log('generic evidence',await p.locator('.m17-inspector').innerText());
});
await run('08-unused-member-execution-drift',async p=>{
 await openLibrary(p);await launch(p);const id=await gen(p);await btn(p,'配置团队成员').click();
 const member=p.locator('.m17-member-row').filter({hasText:'研发 · GLM'});await member.click();
 await box(p,'成员 Skills').fill('technical-writing');await btn(p,'保存成员').click();await btn(p,'返回启动配置').click();
 assert.equal(await rq(p),id);await visible(p.getByText('预检已失效',{exact:true}));check(await btn(p,'确认并启动演示').isDisabled(),'unused execution configuration should invalidate preparation');await snap(p,'ext-13-unused-member-drift');
});
await run('09-unrelated-team-no-drift',async p=>{
 await openLibrary(p);await btn(p,'加载扩展示例（合成）').click();await launch(p);const id=await gen(p);await btn(p,'配置团队成员').click();
 await combo(p,'选择团队').selectOption({label:'文档交付团队（扩展示例）'});
 await btn(p,'重命名团队').click();await box(p,'团队名称').fill('文档交付辅助组');await btn(p,'保存团队').click();
 await p.locator('.m17-member-row').filter({hasText:'文档作者'}).click();await box(p,'成员 Skills').fill('docs');await btn(p,'保存成员').click();
 await btn(p,'返回启动配置').click();assert.equal(await rq(p),id);assert.equal(await combo(p,'本次执行团队').inputValue(),'team-development');
 check(!await p.getByText('预检已失效',{exact:true}).count(),'unrelated changes invalidate preparation');check(await btn(p,'确认并启动演示').isEnabled(),'unrelated changes force extra confirmation');await accepted(p);
});
await run('10-existing-intent-resume',async p=>{
 await openLibrary(p);await launch(p);const id=await gen(p);
 await btn(p,'返回工作流').click();await launch(p);const resumed=await gen(p);assert.equal(resumed,id,'same unfinished intent created new key');
 await receipt(p).getByText('合成异常演示',{exact:true}).click();await btn(p,'模拟回执未知').click();await visible(btn(p,'核实原请求'));
 await btn(p,'返回工作流').click();await launch(p);const recovered=await gen(p);assert.equal(recovered,id,'unknown intent created new key');
 await visible(btn(p,'核实原请求'));check(await btn(p,'确认并启动演示').isDisabled(),'unknown allowed launch');await history(p);assert.equal(await list(p).first().getByRole('button').count(),1);
});
await b.close();fs.writeFileSync(dir+'/results-extended.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out.map(({name,status,reason,from,until})=>({name,status,reason,sameHash:from===until})),null,2));process.exit(out.some(x=>x.status!=='pass')?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
