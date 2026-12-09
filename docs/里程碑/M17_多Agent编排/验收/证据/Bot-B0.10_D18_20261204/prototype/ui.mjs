import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from '/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright/index.mjs';
const out=new URL('.',import.meta.url).pathname;
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
async function scenario(name,theme,width,height,test){
 const page=await browser.newPage({viewport:{width,height}});const errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const url=r.request().url();
  if(/^https?:/.test(url)&&!url.startsWith('http://127.0.0.1:5179/')){external.push(new URL(url).origin);return r.abort();}
  return r.continue();
 });
 try{
  await test(page,'http://127.0.0.1:5179/?theme='+theme+'&preview=');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  results.push({name,theme,width,height,pass:true,screenshots:true});
 }catch(e){results.push({name,theme,width,height,pass:false,error:String(e),errors,external});await page.screenshot({path:out+name+'-failure.png'});}
 finally{await page.close();}
}
await scenario('bot-library-dark','dark',1440,900,async(p,base)=>{
 await p.goto(base+'m17');
 const list=p.locator('.pt-library-list');
 const fallback=list.getByRole('button',{name:/研发 · DeepSeek Flash（备用）/});
 await fallback.waitFor({timeout:10000});await fallback.click();
 assert.match(await p.locator('.pt-library-detail').innerText(),/DeepSeek-V4\.1-Flash（示例）/);
 assert.match(await p.locator('.pt-library-detail').innerText(),/Claude Code · DeepSeek/);
 assert.doesNotMatch(await list.innerText(),/研发 · GLM/);
 await p.screenshot({path:out+'bot-library-dark.png'});
 await list.getByRole('button',{name:/产品经理/}).click();
 assert.match(await p.locator('.pt-library-detail').innerText(),/claude-opus-5-5（示例）/);
 await p.screenshot({path:out+'opus-template-dark.png'});
});
await scenario('team-rules-memory-light','light',980,760,async(p,base)=>{
 await p.goto(base+'m18');
 await p.getByRole('button',{name:'管理团队',exact:true}).click();
 await p.getByRole('button',{name:'工作规则',exact:true}).click();
 const rules=p.locator('.pt-page');
 assert.match(await rules.innerText(),/每个 Bot 活动执行上限 1/);
 assert.match(await rules.innerText(),/自动返工 3 次/);
 assert.match(await rules.innerText(),/连续四轮审核未通过反馈执行故障/);
 await rules.getByRole('heading',{name:'执行限制',exact:true}).scrollIntoViewIfNeeded();
 await p.screenshot({path:out+'team-rules-light.png'});
 await p.getByRole('button',{name:'编辑负责人工作配置',exact:true}).click();
 const dialog=p.getByRole('dialog');
 await dialog.getByRole('button',{name:/工作规范/}).click();
 assert.match(await dialog.innerText(),/宿主自动返工上限/);
 assert.match(await dialog.innerText(),/连续四轮未通过/);
 assert.equal(await dialog.getByLabel('最多返工次数',{exact:true}).count(),0);
 await dialog.getByText('宿主自动返工上限',{exact:true}).scrollIntoViewIfNeeded();
 await p.screenshot({path:out+'lead-limits-light.png'});
 await dialog.getByRole('button',{name:'关闭',exact:true}).click();
 await p.getByRole('button',{name:'团队记忆',exact:true}).click();
 const memory=p.locator('.pt-memory');
 assert.match(await memory.innerText(),/重要业务规则需用户确认/);
 assert.match(await memory.innerText(),/不是永久删除/);
 await memory.getByLabel('长期记忆',{exact:true}).fill('合成测试经验：保留原有标签行为');
 await memory.getByRole('button',{name:'保存记忆',exact:true}).click();
 assert.equal(await memory.getByRole('button',{name:'停止使用',exact:true}).isEnabled(),true);
 await memory.getByRole('button',{name:'停止使用',exact:true}).click();
 assert.equal(await memory.getByLabel('长期记忆',{exact:true}).inputValue(),'');
 assert.match(await memory.innerText(),/合成测试经验：保留原有标签行为/);
 assert.match(await memory.innerText(),/用户停止使用（合成）/);
 assert.equal(await p.evaluate(()=>document.body.scrollWidth),980);
 await p.screenshot({path:out+'memory-withdraw-light.png'});
});
await browser.close();
await fs.writeFile(out+'ui-results.json',JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results));
assert(results.every(r=>r.pass),'prototype UI scenario failed');
