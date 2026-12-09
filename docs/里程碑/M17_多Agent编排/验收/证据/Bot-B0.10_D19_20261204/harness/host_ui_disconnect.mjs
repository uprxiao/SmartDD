import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const [base,out,signals]=process.argv.slice(2);assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync']});const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',timezoneId:'UTC'});const page=await ctx.newPage();const external=[],errors=[];let result={passed:false};
await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==base){external.push(u.origin);await r.abort();}else await r.continue();});page.on('pageerror',e=>errors.push(String(e)));
const loc=id=>page.locator(id);
try{
 const created=await fetch(base+'/api/materials',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({request_id:randomUUID(),sku:'STOP-01',name:'合成断线',category:'独立合成'})});assert.equal(created.status,201);
 await page.goto(base+'/');await page.waitForFunction(()=>document.querySelector('#mat-rows').innerText.includes('STOP-01'));assert.equal(await loc('#mat-rows tr').count(),1);
 await fs.writeFile(path.join(signals,'ready'),'actual item rendered');
 let stop=false;const until=Date.now()+12000;while(Date.now()<until){try{await fs.access(path.join(signals,'stopped'));stop=true;break}catch{}await new Promise(r=>setTimeout(r,50));}assert(stop,'host did not confirm actual server stop');
 await loc('#mat-search').click();
 await page.waitForFunction(()=>document.querySelector('#toast-text').innerText.includes('无法连接服务，请确认程序已启动')&&document.querySelectorAll('#mat-rows tr').length===0);
 result.actual={toast:await loc('#toast-text').innerText(),afterRows:await loc('#mat-rows tr').count()};result.passed=true;
}catch(e){result.error=String(e)}
finally{await page.screenshot({path:path.join(out,'actual-disconnected.png')});await ctx.close();await browser.close();}
result.pageErrors=errors;result.externalRequests=external;await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2));if(!result.passed||errors.length||external.length)process.exitCode=1;
