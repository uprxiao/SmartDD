// Supplemental locked-source real UI assertions for edit, validation, correction,
// and classification. Synthetic API fixtures only; all tested operations use real UI.
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import path from 'node:path';
const [base,out]=process.argv.slice(2);assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync']});const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',timezoneId:'UTC'});const page=await ctx.newPage();
const checks=[],external=[],pageErrors=[],snapshots=[];
await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==base){external.push(u.origin);await route.abort();}else await route.continue();});page.on('pageerror',e=>pageErrors.push(String(e)));
const l=id=>page.locator(id), t=async id=>(await l(id).innerText()).trim();
const wait=async fn=>{const end=Date.now()+5500;while(Date.now()<end){if(await fn())return;await new Promise(r=>setTimeout(r,40));}throw Error('bounded observable wait failed')};
const waitText=async(id,re)=>{await l(id).waitFor({state:'visible',timeout:5500});await wait(async()=>re.test(await t(id)));return t(id)};
const api=async(uri,method='GET',body)=>{const r=await fetch(base+uri,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()}};
const create=async(sku,category,threshold=0)=>{const r=await api('/api/materials','POST',{request_id:randomUUID(),sku,name:'合成螺丝',category,low_threshold:threshold});assert.equal(r.status,201);return r.data.material};
const detail=async id=>(await api('/api/materials/'+id)).data.material;
const list=async()=> (await api('/api/materials')).data;
const ledger=async id=>(await api('/api/movements?material_id='+id)).data;
const shot=async name=>{await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});snapshots.push(name+'.png')};
const check=async(id,description,fn)=>{try{const actual=await fn();checks.push({id,description,passed:true,actual});console.log(id,'PASS')}catch(e){checks.push({id,description,passed:false,error:String(e)});console.log(id,'FAIL',String(e));try{await shot('failure-'+id)}catch{}}};
const nav=async(id)=>{await l(id).click();await wait(async()=>await l(id).getAttribute('aria-current')==='page');};
const submit=async(selector,requestPath,method)=>{const promise=page.waitForResponse(r=>r.url()===base+requestPath&&r.request().method()===method,{timeout:6000});await l(selector).click();const r=await promise;return {status:r.status(),data:await r.json()}};
const waitReady=async()=>{await l('#f-save').waitFor({state:'visible'});await wait(async()=>await l('#f-save').isEnabled())};
const newForm=async()=>{await nav('#nav-materials');await l('#mat-new').click();await waitReady();};
const editForm=async(sku)=>{await nav('#nav-materials');const r=l('#mat-rows tr').filter({hasText:sku});await r.getByRole('button',{name:'编辑'}).click();await waitReady();await wait(async()=>await l('#f-sku').inputValue()===sku);};
const form=async(sku,name,category,threshold)=>{await l('#f-sku').fill(sku);await l('#f-name').fill(name);await l('#f-category').fill(category);await l('#f-threshold').fill(String(threshold));};
const stock=async(kind,id,qty)=>{await nav(kind==='in'?'#nav-stock-in':'#nav-stock-out');const p='#'+kind;await wait(async()=>await l(p+'-material').locator('option[value="'+id+'"]').count()===1&&await l(p+'-submit').isEnabled());await l(p+'-material').selectOption(String(id));await l(p+'-qty').fill(String(qty));return submit(p+'-submit','/api/stock-'+kind,'POST')};
let a,b,c;
try{
 a=await create('A-001','五金');b=await create('A-002','五金');
 const f=await api('/api/stock-in','POST',{request_id:randomUUID(),material_id:b.id,quantity:8});assert.equal(f.status,201);
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});await waitText('#mat-rows',/A-002/);
 await check('AC04-ui-fields','真实字段错误及不新增，超长/非数字的API直接验证另列',async()=>{
  await newForm();const before=await list();const variants=[['  ','正常','五金',0,'sku'],['A-003','正常','',0,'category'],['A-003','正常','五金',-1,'low_threshold'],['A-003','正常','五金',1.5,'low_threshold']];const actual=[];
  for(const [sku,name,cat,th,field] of variants){await form(sku,name,cat,th);const r=await submit('#f-save','/api/materials','POST');assert.equal(r.status,400);assert.equal(r.data.error.field,field);await wait(async()=>Boolean(await t('#err-'+field)));actual.push([field,await t('#err-'+field)]);await waitReady();assert.deepEqual(await list(),before);}
  await l('#f-cancel').click();return actual;
 });
 await check('AC05-ui-edit','真实编辑SKU/分类/阈值保留库存及历史流水新SKU',async()=>{
  await editForm('A-002');assert.equal(await l('#f-stock').inputValue(),'8');assert.equal(await l('#f-stock').isEditable(),false);await form('B-002','合成螺丝','紧固件',10);
  const r=await submit('#f-save','/api/materials/'+b.id,'PUT');assert.equal(r.status,200);await waitText('#mat-rows',/B-002/);const m=await detail(b.id);assert.deepEqual([m.id,m.sku,m.category,m.stock,m.low_threshold,m.low_stock],[b.id,'B-002','紧固件',8,10,true]);assert.equal((await ledger(b.id)).items[0].sku,'B-002');await shot('edited-material');return m;
 });
 await check('AC06-ui-conflict','编辑重名SKU冲突原子拒绝且保留输入',async()=>{
  await editForm('B-002');const before=await detail(b.id);await form('A-001','不应保存的新名','紧固件',10);const r=await submit('#f-save','/api/materials/'+b.id,'PUT');assert.equal(r.status,409);await waitText('#err-sku',/存在|重复/);assert.equal(await l('#f-name').inputValue(),'不应保存的新名');assert.deepEqual(await detail(b.id),before);await l('#f-cancel').click();return r.data.error.code;
 });
 await check('AC07-ui-readonly','实际编辑窗口库存不可编辑',async()=>{await editForm('A-001');assert.equal(await l('#f-stock').inputValue(),'0');assert.equal(await l('#f-stock').isEditable(),false);await l('#f-cancel').click();return 'readonly'}); 
 c=await create('C-003','耗材');
 await check('AC11-ui-in10','实际入库10，准确反馈及流水',async()=>{const r=await stock('in',c.id,10);assert.equal(r.status,201);assert.match(await waitText('#toast-text',/入库成功/),/当前库存 10/);const x=await detail(c.id);assert.equal(x.stock,10);const y=await ledger(c.id);assert.equal(y.total,1);assert.deepEqual([y.items[0].direction,y.items[0].quantity,y.items[0].stock_after],['IN',10,10]);return y.items[0]});
 await check('AC12-ui-invalid','实际错误数量0/-3/2.5/空，以及缺选物料',async()=>{
  const before=await detail(c.id),m=await ledger(c.id),actual=[];
  for(const qty of [0,-3,2.5,'']){const r=await stock('in',c.id,qty);assert.equal(r.status,400);assert.equal(r.data.error.code,'quantity_invalid');await waitText('#toast-text',/数量|整数/);assert.deepEqual(await detail(c.id),before);assert.deepEqual(await ledger(c.id),m);actual.push(qty);}
  await l('#in-material').selectOption('');await l('#in-submit').click();await waitText('#toast-text',/请选择物料/);assert.deepEqual(await ledger(c.id),m);return actual;
 });
 await check('AC13-ui-out4','实际出库4至库存6',async()=>{const r=await stock('out',c.id,4);assert.equal(r.status,201);assert.match(await waitText('#toast-text',/出库成功/),/当前库存 6/);assert.equal((await detail(c.id)).stock,6);return r.data.movement});
 await check('AC14-ui-exact','实际出库7超过库存6，明确提示及无副作用',async()=>{const before=await ledger(c.id);const r=await stock('out',c.id,7);assert.equal(r.status,409);assert.match(await waitText('#toast-text',/库存不足/),/当前库存 6 件，申请出库 7 件/);assert.equal(await l('#out-qty').inputValue(),'7');assert.equal((await detail(c.id)).stock,6);assert.deepEqual(await ledger(c.id),before);return r.data.error.details});
 await check('AC15-ui-zero','实际出库6至零并再次出库拒绝',async()=>{const r=await stock('out',c.id,6);assert.equal(r.status,201);assert.match(await waitText('#toast-text',/出库成功/),/当前库存 0/);const before=await ledger(c.id);const e=await stock('out',c.id,1);assert.equal(e.status,409);await waitText('#toast-text',/当前库存 0 件/);assert.equal((await detail(c.id)).stock,0);assert.deepEqual(await ledger(c.id),before);return 0});
 await check('AC16-ui-correction','实际新增纠正流水1且原流水逐字不变，无行编辑删除',async()=>{const before=await ledger(c.id);const r=await stock('in',c.id,1);assert.equal(r.status,201);await waitText('#toast-text',/入库成功/);const now=await ledger(c.id);assert.equal(now.total,before.total+1);assert.deepEqual(now.items.slice(1),before.items);assert.equal((await detail(c.id)).stock,1);await nav('#nav-movements');await waitText('#mv-rows',/C-003/);assert.equal(await l('#mv-rows').getByRole('button',{name:/编辑|删除/}).count(),0);return now.items[0]});
 await check('AC24-ui-classification','当前分类真实UI筛选映射历史流水及当前概览',async()=>{
  await nav('#nav-stats');await wait(async()=>!(await l('#st-stale').isVisible())&&await l('#st-category').locator('option[value="紧固件"]').count()===1);
  const choices=[['紧固件',['8','0','8','1','8','1']],['五金',['0','0','0','1','0','0']],['耗材',['11','10','1','1','1','0']]];const ids=['#st-in','#st-out','#st-net','#ov-count','#ov-stock','#ov-low'];const got={};
  for(const [name,expected] of choices){await l('#st-category').selectOption(name);await l('#st-apply').click();await wait(async()=>!(await l('#st-stale').isVisible())&&JSON.stringify(await Promise.all(ids.map(t)))===JSON.stringify(expected));got[name]=await Promise.all(ids.map(t));}
  return got;
 });
 await check('AC25-ui-cards','当前三物料的真实概览卡片口径（另外API精确原 AC25 夹具）',async()=>{
  await l('#st-category').selectOption('');await l('#st-apply').click();const ids=['#ov-count','#ov-stock','#ov-low'];await wait(async()=>!(await l('#st-stale').isVisible())&&JSON.stringify(await Promise.all(ids.map(t)))===JSON.stringify(['3','9','1']));await shot('overview');return await Promise.all(ids.map(t));
 });
}catch(e){checks.push({id:'UI-extended-fatal',passed:false,error:String(e)});try{await shot('fatal')}catch{}}
finally{await ctx.close();await browser.close();}
const result={scope:'actual locked-version supplemental browser scenarios; separate synthetic fixtures, API fixture setup only; original host API covers exact AC values including unsupported input bypass',checks,passed:checks.filter(x=>x.passed).length,total:checks.length,externalRequests:external,pageErrors,snapshots};await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2));console.log(result.passed,'/',result.total);if(result.passed!==result.total||external.length||pageErrors.length)process.exitCode=1;
