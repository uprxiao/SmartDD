// Independent browser acceptance, based on the architecture's published S00–S07 control IDs.
// No DOM/store mutations or external URLs; all tested actions are real browser clicks/inputs.
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
const [base,out]=process.argv.slice(2);assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync']});
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',timezoneId:'UTC'});
let page=await ctx.newPage();
const external=[],pageErrors=[],checks=[],snapshots=[];let activeRoute=null;
await ctx.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.origin!==base){external.push(u.origin+u.pathname);await route.abort();return;}
 if(activeRoute && u.pathname==='/api/stock-in' && route.request().method()==='POST'){
  activeRoute.count++;
  // Preserve the real server response, delay only its delivery to observe pending button state.
  const response=await route.fetch();
  activeRoute.backendStatus=response.status();
  await new Promise(r=>setTimeout(r,450));
  await route.fulfill({response});
 }else await route.continue();
});
page.on('pageerror',e=>pageErrors.push(String(e)));
const loc=id=>page.locator(id);
const text=async id=>(await loc(id).innerText()).trim();
const waitText=async (id,re)=>{await loc(id).waitFor({state:'visible',timeout:5000});let end=Date.now()+5000;while(Date.now()<end){const t=await text(id);if(re.test(t))return t;await new Promise(r=>setTimeout(r,50))}throw Error(id+' text mismatch: '+await text(id))};
const api=async (route,method='GET',body)=>{const res=await fetch(base+route,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});return {status:res.status,data:await res.json()}};
const list=async q=>(await api('/api/materials'+(q?'?'+q:''))).data;
const detail=async id=>(await api('/api/materials/'+id)).data.material;
const movementTotal=async id=>(await api('/api/movements?material_id='+id)).data.total;
const rid=()=>randomUUID();
const shot=async name=>{await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});snapshots.push(name+'.png')};
const nav=async id=>{await loc(id).click();const h=String(await loc(id).getAttribute('href'));if(h.startsWith('#'))await page.waitForURL('**/'+h,{timeout:5000}).catch(()=>{});};
const check=async(id,description,fn)=>{
 try {const actual=await fn();checks.push({id,description,passed:true,actual});console.log(id,'PASS',description);}
 catch(e){checks.push({id,description,passed:false,error:String(e)});console.log(id,'FAIL',String(e).slice(0,300));try{await shot('failure-'+id.replace(/[^a-zA-Z0-9-]/g,'-'))}catch{}}
};
const saveMat=async({sku,name,category,threshold})=>{
 await nav('#nav-materials');await loc('#mat-new').click();await loc('#f-sku').fill(sku);await loc('#f-name').fill(name);await loc('#f-category').fill(category);await loc('#f-threshold').fill(threshold===undefined?'':String(threshold));await loc('#f-save').click();
};
const findBySku=async sku=>{const r=await list('q='+encodeURIComponent(sku));const m=r.items.find(x=>x.sku.toLowerCase()===sku.toLowerCase());assert(m,sku+' missing');return m};
const clickEdit=async sku=>{
 await nav('#nav-materials');await loc('#mat-q').fill(sku);await loc('#mat-search').click();
 const row=loc('#mat-rows tr').filter({hasText:sku});await row.getByRole('button',{name:'编辑'}).click();
};
const stockOp=async(kind,id,qty)=>{
 await nav(kind==='in'?'#nav-stock-in':'#nav-stock-out');const pre='#'+kind;
 await loc(pre+'-material').selectOption(String(id));await loc(pre+'-qty').fill(String(qty));await loc(pre+'-submit').click();
};
let a,b;
try {
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 await check('AC27-ui','空库真实首页与六导航',async()=>{await waitText('#mat-empty',/暂无物料/);for(const id of ['#nav-materials','#nav-stock-in','#nav-stock-out','#nav-stock','#nav-movements','#nav-stats'])assert(await loc(id).isVisible());assert.equal((await loc('#nav-materials').getAttribute('aria-current')),'page');return 'real empty landing'});
 await check('AC01-ui','实际新增字段、去空白及成功返回',async()=>{await saveMat({sku:'  UI-A001 ',name:'界面同名M3',category:'五金'});await waitText('#toast-text',/保存/);await waitText('#mat-rows',/UI-A001/);a=await findBySku('UI-A001');assert.equal(a.stock,0);assert.equal(a.low_threshold,0);return a.id});
 if(!a)throw Error('UI creation prerequisite blocked');
 await check('AC02-ui','实际重复编码错误',async()=>{await saveMat({sku:'ui-a001',name:'重复',category:'五金'});await waitText('#err-sku',/存在|重复/);assert.equal((await list()).total,1);await loc('#f-cancel').click();return 'duplicate rejected'});
 await check('AC03-ui','同名不同编码新增',async()=>{await saveMat({sku:'UI-B002',name:'界面同名M3',category:'紧固件',threshold:5});await waitText('#toast-text',/保存/);await waitText('#mat-rows',/UI-B002/);b=await findBySku('UI-B002');assert.equal((await list()).total,2);return b.id});
 if(!b)throw Error('second material prerequisite blocked');
 await check('AC09-ui','搜索空状态与清除筛选',async()=>{await nav('#nav-materials');await loc('#mat-q').fill('找不到的合成XYZ');await loc('#mat-search').click();await waitText('#mat-empty',/没有符合/);assert(await loc('#mat-clear').isVisible());assert(await loc('#mat-prev').isDisabled());assert(await loc('#mat-next').isDisabled());await loc('#mat-clear').click();await waitText('#mat-rows',/UI-A001/);assert.equal(await loc('#mat-q').inputValue(),'');return 'clear succeeded'});
 await check('AC08-ui','实际关键词与分类交集',async()=>{await loc('#mat-q').fill('m3');await loc('#mat-category').selectOption('五金');await loc('#mat-search').click();await waitText('#mat-rows',/UI-A001/);assert(!/UI-B002/.test(await text('#mat-rows')));await loc('#mat-clear').click();return 'visible category filtering'});
 await check('AC17-ui','重复点击：服务真实返回延迟期间按钮禁用，且仅一条流水',async()=>{
   await nav('#nav-stock-in');await loc('#in-material').selectOption(String(a.id));await loc('#in-qty').fill('5');activeRoute={count:0};
   const n=await movementTotal(a.id);await loc('#in-submit').click();assert(await loc('#in-submit').isDisabled());
   const box=await loc('#in-submit').boundingBox();assert(box);await page.mouse.click(box.x+box.width/2,box.y+box.height/2);await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
   const msg=await waitText('#toast-text',/入库成功/);assert.equal(activeRoute.count,1);assert.equal(activeRoute.backendStatus,201);assert.equal(await movementTotal(a.id),n+1);assert.equal((await detail(a.id)).stock,5);
   const receipt={requestCount:activeRoute.count,actualServiceStatus:activeRoute.backendStatus,toast:msg};activeRoute=null;return receipt;
 });
 activeRoute=null;
 await check('AC14-ui','实际库存不足反馈并保留输入',async()=>{await stockOp('out',a.id,6);const msg=await waitText('#toast-text',/库存不足/);assert.match(msg,/5/);assert.equal(await loc('#out-qty').inputValue(),'6');assert.equal((await detail(a.id)).stock,5);return msg});
 await check('AC13-ui','真实出库4、库存1',async()=>{await loc('#out-qty').fill('4');await loc('#out-submit').click();await waitText('#toast-text',/出库成功/);assert.equal((await detail(a.id)).stock,1);return 1});
 await check('AC18-ui','低库存页签：6>5排除，5=5包含，阈值0撤销',async()=>{
   await stockOp('in',b.id,6);await waitText('#toast-text',/入库成功/);await nav('#nav-stock');await loc('#stock-tab-low').click();await waitText('#stock-empty',/没有低库存/);
   await stockOp('out',b.id,1);await waitText('#toast-text',/出库成功/);await nav('#nav-stock');await loc('#stock-tab-low').click();await waitText('#stock-rows',/UI-B002/);assert.equal(await loc('#stock-tab-low').getAttribute('aria-selected'),'true');await shot('stock-low');
   await clickEdit('UI-B002');await page.waitForFunction(()=>document.querySelector('#f-stock').value==='5'&&document.querySelector('#f-threshold').value==='5'&&!document.querySelector('#f-save').disabled,{},{timeout:5000});await loc('#f-threshold').fill('0');assert.equal(await loc('#f-threshold').inputValue(),'0');const put=page.waitForResponse(r=>r.url()===base+'/api/materials/'+b.id&&r.request().method()==='PUT');await loc('#f-save').click();const saved=await put;assert.equal(saved.status(),200);assert.equal((await saved.json()).material.low_threshold,0);await waitText('#toast-text',/保存/);assert.equal((await detail(b.id)).low_threshold,0);await nav('#nav-stock');await loc('#stock-tab-low').click();await waitText('#stock-empty',/没有低库存/);return '6→5 and threshold off';
 });
 await check('AC19-ui','无预警空状态',async()=>{await nav('#nav-stock');await loc('#stock-tab-low').click();return await waitText('#stock-empty',/没有低库存/)});
 await check('AC20-ui','流水：物料/类型筛选、空状态、错误日期',async()=>{
   await nav('#nav-movements');await loc('#mv-material').selectOption(String(a.id));await loc('#mv-direction').selectOption('OUT');await loc('#mv-query').click();const row=await waitText('#mv-rows',/UI-A001/);assert(!/UI-B002/.test(row));await shot('movements');
   await loc('#mv-from').fill('2025-01-01');await loc('#mv-to').fill('2025-01-01');await loc('#mv-query').click();await waitText('#mv-empty',/没有符合/);await loc('#mv-clear').click();await loc('#mv-from').fill('2026-12-02');await loc('#mv-to').fill('2026-12-01');await loc('#mv-query').click();const m=await waitText('#mv-date-error',/起始日期不能晚于结束日期/);return m;
 });
 await check('AC16-ui','真实流水不提供修改删除入口',async()=>{await nav('#nav-movements');await loc('#mv-clear').click();await waitText('#mv-rows',/UI-A001/);assert.equal(await loc('#mv-rows').getByRole('button',{name:/编辑|删除/}).count(),0);return 'no row mutation actions'});
 await check('AC22-ui','统计默认UTC日期文本',async()=>{await nav('#nav-stats');await loc('#st-to').waitFor();let end=Date.now()+5000;while(!(await loc('#st-to').inputValue())&&Date.now()<end)await new Promise(r=>setTimeout(r,50));const today=new Date();const from=new Date(today);from.setUTCDate(from.getUTCDate()-29);const exp=[from.toISOString().slice(0,10),today.toISOString().slice(0,10)];assert.deepEqual([await loc('#st-from').inputValue(),await loc('#st-to').inputValue()],exp);await shot('stats');return exp});
 await check('AC23-ui','统计无记录提示与零值',async()=>{await loc('#st-from').fill('2025-01-01');await loc('#st-to').fill('2025-01-01');await loc('#st-apply').click();await waitText('#st-hint',/没有出入库记录/);for(const id of ['#st-in','#st-out','#st-net'])assert.match(await text(id),/0/);return 'empty statistics'});
 await check('AC10-ui','实际分页20+5，上一页下一页按钮',async()=>{
   // Explicit API fixture setup only, then exercise actual rendered pagination.
   for(let i=0;i<23;i++){const z=await api('/api/materials','POST',{request_id:rid(),sku:'UI-FILL-'+String(i).padStart(2,'0'),name:'分页合成',category:'分页',low_threshold:0});assert.equal(z.status,201);}
   await nav('#nav-materials');if((await loc('#mat-q').inputValue())||(await loc('#mat-category').inputValue())){await loc('#mat-clear').click();assert.equal(await loc('#mat-q').inputValue(),'');assert.equal(await loc('#mat-category').inputValue(),'');}await waitText('#mat-page-info',/共 25 条/);assert.equal(await loc('#mat-rows tr').count(),20);assert(await loc('#mat-prev').isDisabled());await loc('#mat-next').click();await waitText('#mat-page-info',/第 2 页/);assert.equal(await loc('#mat-rows tr').count(),5);assert(await loc('#mat-next').isDisabled());await loc('#mat-prev').click();await waitText('#mat-page-info',/第 1 页/);await shot('materials');return '20+5 via UI';
 });
} catch(e){checks.push({id:'UI-fatal',passed:false,error:String(e)});try{await shot('fatal')}catch{}}
finally{await ctx.close();await browser.close();}
const outObj={scope:'Independent actual browser UI test with fresh loopback app; stable DOM IDs from architecture; no external navigation; UI error cases collected',checks,passed:checks.filter(x=>x.passed).length,total:checks.length,externalRequests:external,pageErrors,snapshots};
await fs.writeFile(path.join(out,'result.json'),JSON.stringify(outObj,null,2));
console.log('UI',outObj.passed,'/',outObj.total,'errors',pageErrors.length,'external',external.length);
if(outObj.passed!==outObj.total||external.length||pageErrors.length)process.exitCode=1;
