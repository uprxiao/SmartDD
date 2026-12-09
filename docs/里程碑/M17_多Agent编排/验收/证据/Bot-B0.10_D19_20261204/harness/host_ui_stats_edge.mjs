import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
import fs from 'node:fs/promises';import assert from 'node:assert/strict';import path from 'node:path';
const [base,out]=process.argv.slice(2);assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);await fs.mkdir(out,{recursive:true});
const b=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync']});const ctx=await b.newContext({viewport:{width:1440,height:900},locale:'zh-CN',timezoneId:'UTC'});const p=await ctx.newPage();const errors=[],external=[],responses=[];
await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==base){external.push(u.origin);await r.abort();}else await r.continue();});
p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.url().startsWith(base+'/api/stats'))responses.push({url:r.url(),status:r.status()});});
const loc=id=>p.locator(id),txt=async id=>(await loc(id).innerText()).trim();
let result={passed:false};
try{
 await p.goto(base+'/',{waitUntil:'domcontentloaded'});await loc('#nav-stats').click();
 await loc('#st-stale').waitFor({state:'hidden'});const old=await Promise.all(['#st-in','#st-out','#st-net','#ov-count','#ov-stock','#ov-low'].map(txt));assert(old.every(x=>x==='0'),old);
 const later=new Date();later.setUTCDate(later.getUTCDate()+2);const iso=later.toISOString().slice(0,10);
 await loc('#st-from').fill(iso);await loc('#st-to').fill('');
 const resp=p.waitForResponse(r=>r.url().startsWith(base+'/api/stats')&&r.status()===400);await loc('#st-apply').click();const server=await resp;const body=await server.json();
 const deadline=Date.now()+3000;while(Date.now()<deadline && !(await txt('#st-date-error')))await new Promise(r=>setTimeout(r,50));
 const after=await Promise.all(['#st-in','#st-out','#st-net','#ov-count','#ov-stock','#ov-low'].map(txt));result.actual={body,old,after,inline:await txt('#st-date-error'),stale:await loc('#st-stale').isVisible(),toast:await txt('#toast-text'),inputFrom:await loc('#st-from').inputValue(),inputTo:await loc('#st-to').inputValue()};
 assert.equal(body.error.code,'date_range_invalid');assert.equal(result.actual.inline,body.error.message);assert(result.actual.stale);assert.deepEqual(after,old);result.passed=true;
}catch(e){result.error=String(e);}
finally{await p.screenshot({path:path.join(out,'stats-date-error.png')});await ctx.close();await b.close();}
result.responses=responses;result.pageErrors=errors;result.externalRequests=external;
await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2));console.log(result.passed?'PASS':'FAIL',result.error||'',result.actual||'');if(!result.passed||errors.length||external.length)process.exitCode=1;
