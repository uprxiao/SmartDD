// AC21 user-visible date/classification path with a stopped-server synthetic UTC fixture.
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';import assert from 'node:assert/strict';import path from 'node:path';
const [base,out]=process.argv.slice(2);assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
await fs.mkdir(out,{recursive:true});const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync']});const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',timezoneId:'UTC'});const p=await ctx.newPage();const external=[],pageErrors=[],checks=[];
await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==base){external.push(u.origin);await r.abort()}else await r.continue()});p.on('pageerror',e=>pageErrors.push(String(e)));
const l=id=>p.locator(id),t=async id=>(await l(id).innerText()).trim(),cards=['#st-in','#st-out','#st-net'];
const wait=async fn=>{const e=Date.now()+6000;while(Date.now()<e){if(await fn())return;await new Promise(r=>setTimeout(r,50))}throw Error('bounded observable UI wait')};
try{await p.goto(base+'/');await l('#nav-stats').click();await wait(async()=>!(await l('#st-stale').isVisible())&&await l('#st-category').locator('option[value="五金"]').count()===1);
 await l('#st-from').fill('2026-11-01');await l('#st-to').fill('2026-11-30');await l('#st-apply').click();
 await wait(async()=>!(await l('#st-stale').isVisible())&&JSON.stringify(await Promise.all(cards.map(t)))===JSON.stringify(['17','3','14']));
 const all=await Promise.all(cards.map(t));await p.screenshot({path:path.join(out,'nov-all.png')});
 await l('#st-category').selectOption('五金');await l('#st-apply').click();
 await wait(async()=>!(await l('#st-stale').isVisible())&&JSON.stringify(await Promise.all(cards.map(t)))===JSON.stringify(['10','3','7']));
 const subset=await Promise.all(cards.map(t));await p.screenshot({path:path.join(out,'nov-hardware.png')});
 assert.equal(await l('#st-from').inputValue(),'2026-11-01');assert.equal(await l('#st-to').inputValue(),'2026-11-30');
 checks.push({id:'AC21-ui-cross-day',description:'真实统计页闭区间及分类过滤',passed:true,actual:{all,subset,from:'2026-11-01',to:'2026-11-30'}});
}catch(e){checks.push({id:'AC21-ui-cross-day',description:'真实统计页闭区间及分类过滤',passed:false,error:String(e)});await p.screenshot({path:path.join(out,'failure.png')});}
finally{await ctx.close();await browser.close();}
const x={scope:'actual locked-source browser, fixed UTC synthetic fixture seeded when server stopped',checks,passed:checks.filter(x=>x.passed).length,total:checks.length,externalRequests:external,pageErrors};await fs.writeFile(path.join(out,'result.json'),JSON.stringify(x,null,2));console.log(x);if(x.passed!==x.total||external.length||pageErrors.length)process.exitCode=1;
