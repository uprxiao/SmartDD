import assert from 'node:assert/strict';
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
const out='/tmp/d08-solo-change-review',base='http://127.0.0.1:5187';
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1}), p=await context.newPage(),errs=[],resourceErrors=[];
p.setDefaultTimeout(5000);p.on('pageerror',e=>errs.push(e.message));p.on('response',r=>{if(r.status()>=400)resourceErrors.push([r.status(),r.url()])});
const btn=(name,scope=p)=>scope.getByRole('button',{name,exact:typeof name==='string'});
const shown=async l=>{await l.waitFor({state:'visible'});assert.ok(await l.isVisible())};
const snap=async n=>p.screenshot({path:out+'/'+n+'.png'});
const send=async(text)=>{await p.getByRole('textbox',{name:'给团队发消息'}).fill(text);await btn('发送给团队').click();const d=p.getByRole('dialog');await shown(d);return d};
const result={name:'低风险单人修改 opt-in',ok:false,checks:[]};
try{
 await p.goto(base+'/?preview=m18',{waitUntil:'domcontentloaded'});await shown(p.locator('.pt-group'));
 let d=await send('调整按钮文字为保存');assert.match(await d.innerText(),/轻量路径/);assert.doesNotMatch(await d.innerText(),/单人低风险小改动/);result.checks.push('默认关闭时小改动走正常轻量研发');
 await btn('关闭',d).click();await btn('管理团队').click();await btn('协作策略').click();
 const opt=p.getByRole('checkbox',{name:'允许低风险小改动由一人实现和自测'});assert.ok(!(await opt.isChecked()));await opt.check();assert.ok(await opt.isChecked());await snap('S01-opt-in');result.checks.push('显式启用成功');
 await btn('进入 WILL 团队工作群').click();d=await send('调整按钮文字为保存');assert.match(await d.innerText(),/单人/);assert.match(await d.innerText(),/小改动/);assert.match(await d.innerText(),/3 个阶段 · 0 个人工关卡 · 1 个硬质量检查/);assert.match(await d.innerText(),/单人理解、实现及自测/);await snap('S02-小改动预检');result.checks.push('开启后匹配3阶段专门路径，不含独立评审冒充');
 const ack=d.getByText('我已知悉实际策略',{exact:true});if(await ack.count())await ack.click();await btn('开始执行',d).click();await shown(p.locator('.pt-run-area'));
 const cards=p.locator('.pt-activity-card');assert.equal(await cards.count(),2);const cardsNames=await cards.locator('span:nth-child(2) b').allTextContents();assert.equal(new Set(cardsNames).size,1);assert.match(cardsNames[0],/研发/);assert.match(await cards.first().innerText(),/单人理解、实现及自测/);
 await cards.first().click();await shown(p.locator('.m17-worker-detail'));assert.match(await p.locator('.m17-worker-detail').innerText(),/自测记录/);await snap('S03-唯一研发人员执行详情');await btn('演示推进 1 步').click();
 assert.match(await p.locator('.m17-worker-detail').innerText(),/小改动与自测记录/);assert.match(await p.locator('.m17-thread').innerText(),/自测证据检查/);await snap('S04-自测证据硬检查');await btn('演示推进 1 步').click();await shown(btn('确认验收'));await snap('S05-最终验收');await btn('确认验收').click();await shown(p.getByText('你已验收',{exact:true}));result.checks.push('仅同一研发成员完成实现、自测、硬证据检查及交付；最终人工验收');
 await btn('进入 WILL 团队工作群').click();d=await send('跨模块重构任务模块的按钮文字');assert.match(await d.innerText(),/复杂路径/);assert.match(await d.innerText(),/独立评审/);await snap('S06-跨模块走复杂路径');
 await btn('查看阶段、成员与执行约束',d).click();await d.getByRole('combobox',{name:'需求规模（仅合成演示）'}).selectOption('solo-change');await shown(d.getByText(/只有团队明确启用且符合低风险/));assert.ok(await btn('开始执行',d).isDisabled());await snap('S07-强制单人高风险被拦截');await btn('关闭',d).click();
 d=await send('调整权限设置按钮文字为保存');assert.doesNotMatch(await d.innerText(),/单人低风险/);assert.match(await d.innerText(),/独立评审/);await snap('S08-权限文字组合不降级');result.checks.push('复杂及权限影响不会自动降级且手动强选被拦截');
 assert.deepEqual(errs,[]);assert.deepEqual(resourceErrors,[]);result.ok=true;console.log('PASS',result.checks);
}catch(e){result.error=String(e);await snap('FAIL');await fs.writeFile(out+'/FAIL.txt',await p.locator('body').innerText());console.log('FAIL',String(e));}
finally{result.errs=errs;result.resourceErrors=resourceErrors;await fs.writeFile(out+'/results.json',JSON.stringify(result,null,2));await browser.close();if(!result.ok)process.exitCode=1;}
