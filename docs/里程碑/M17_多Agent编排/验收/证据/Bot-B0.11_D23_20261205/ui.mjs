import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base=process.env.D23_PREVIEW_URL;
assert(base&&new URL(base).hostname==='127.0.0.1','Use the isolated loopback prototype only');
const out=fileURLToPath(new URL('.',import.meta.url));
const b=await chromium.launch({headless:true,...(process.env.D23_CHROME?{executablePath:process.env.D23_CHROME}:{})});
const results=[];
async function scenario(name,viewport,theme,fn){
 const context=await b.newContext({viewport});
 const p=await context.newPage(),errors=[],external=[];
 p.setDefaultTimeout(10000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(['http:','https:'].includes(u.protocol)&&u.origin!==new URL(base).origin){external.push(u.origin);return r.abort();}
  return r.continue();
 });
 const btn=(name,scope=p)=>scope.getByRole('button',{name,exact:true});
 const snap=name=>p.screenshot({path:join(out,name+'.png')});
 try{
  const detail=await fn(p,btn,snap,theme);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  results.push({name,viewport,theme,passed:true,...detail,errors,external});
 }catch(e){
  results.push({name,viewport,theme,passed:false,error:String(e),errors,external});
  await snap(name+'-failure');
 }finally{await context.close();}
}
try{
 await scenario('official-library',{width:1440,height:900},'dark',async(p,btn,snap,theme)=>{
  await p.goto(base+'/?preview=m17&theme='+theme);
  const list=p.locator('.pt-library-list > button');
  await list.first().waitFor();
  const names=await list.locator('b').allTextContents();
  assert.equal(names.length,8);
  assert.deepEqual(new Set(names),new Set(['研发经理','产品经理','架构师','研发 · DeepSeek','研发 · Codex','测试工程师','工程规范评审','规格评审']));
  assert(!names.some(n=>/备用|文档负责人|文档作者|部署工程师/.test(n)));
  await snap('official-bots-dark');
  await btn('团队模板').click();
  const teams=await list.locator('b').allTextContents();
  assert.deepEqual(teams,['AI 软件研发团队']);
  await snap('official-team-dark');
  return {officialBotCandidates:names,officialTeams:teams};
 });
 await scenario('custom-creation-and-team-picker',{width:1240,height:810},'light',async(p,btn,snap,theme)=>{
  await p.goto(base+'/?preview=m17&theme='+theme);
  await btn('新建 Bot 模板').click();
  const dialog=p.getByRole('dialog');
  await dialog.getByText('AI 辅助生成草案（合成）',{exact:true}).click();
  await dialog.getByLabel('希望 Bot 承担什么职责？').fill('编写用户手册与文档');
  await btn('生成可编辑草案',dialog).click();
  assert.equal(await dialog.getByLabel('Bot 名称').inputValue(),'自定义 Bot（草案）');
  assert(await btn('保存 Bot 模板',dialog).isDisabled(),'custom role must be chosen');
  await dialog.getByLabel('Bot 名称').fill('我的文档顾问');
  await btn('添加工作类型',dialog).click();
  await dialog.getByLabel('新工作类型名称').fill('文档业务（自建）');
  await btn('创建并添加',dialog).click();
  await btn('保存 Bot 模板',dialog).click();
  await p.locator('.pt-library-list').getByText('我的文档顾问',{exact:true}).waitFor();
  const after=await p.locator('.pt-library-list > button b').allTextContents();
  assert.equal(after.length,9);
  await p.getByRole('button',{name:'为 AIS 创建团队',exact:true}).click();
  const td=p.getByRole('dialog',{name:'组建项目团队'});
  await td.waitFor();
  const choices=await td.locator('.pt-choice-list > button b').allTextContents();
  assert.deepEqual(choices,['AI 软件研发团队']);
  await snap('project-team-picker-light');
  await btn('AI 辅助',td).click();
  await td.getByLabel('你希望这支团队做什么？').fill('负责用户手册和内容更新');
  await btn('生成推荐草案（合成）',td).click();
  assert.equal(await td.getByLabel('团队名称').inputValue(),'自定义团队（草案）');
  assert.equal(await td.locator('.pt-checkgrid input:checked').count(),0);
  assert(await btn('创建团队并进入工作群',td).isDisabled());
  const choose=async name=>{const row=td.locator('.pt-checkgrid label').filter({hasText:name});assert.equal(await row.count(),1);await row.getByRole('checkbox').check();};
  await choose('研发经理');await choose('我的文档顾问');
  await btn('创建团队并进入工作群',td).click();
  const entry=p.getByRole('button',{name:'进入 AIS 团队工作群',exact:true});
  await entry.waitFor();
  assert.match(await entry.getAttribute('title'),/自定义团队（草案） · 2 位成员/);
  await snap('custom-team-light');
  return {userCreatedBot:'我的文档顾问',globalBotCountAfterUserCreation:after.length,officialTeamChoices:choices,customTeamMembers:2};
 });
}finally{
 await b.close();
 await writeFile(join(out,'ui-results.json'),JSON.stringify({scope:'synthetic B0.11 local prototype only, no actual model/installation/production',results},null,2)+'\n');
}
if(results.some(x=>!x.passed))process.exitCode=1;
