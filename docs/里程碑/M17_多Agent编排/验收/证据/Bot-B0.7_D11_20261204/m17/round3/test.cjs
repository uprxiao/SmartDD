const {chromium}=require('/Users/liubu/.npm/_npx/0b9ff77863cb6e9f/node_modules/playwright');
const assert=require('node:assert/strict'),fs=require('fs'),cp=require('child_process'),path=require('path');
const dir=__dirname,cwd='/Users/liubu/hx/4.uprxiao/SmartDD/prototypes/m6-codex';
const hash=()=>cp.execSync('shasum -a 256 src/ProjectTeamPreview.jsx src/project-bot-model.mjs src/project-team-model.mjs src/project-group-model.mjs src/project-team.css src/ProjectSessionPreview.jsx src/M17OrchestrationPreview.jsx src/m17-launch.mjs src/m17-model.mjs src/m17-config.mjs src/M14TaskArea.jsx src/App.jsx',{cwd,encoding:'utf8'});
const imagePath=path.join(dir,'avatar.png');fs.writeFileSync(imagePath,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=','base64'));
const url=(s='m17',theme='dark')=>'http://127.0.0.1:5179/?preview='+s+'&theme='+theme;
const btn=(p,n)=>p.getByRole('button',{name:n,exact:true}),dia=p=>p.getByRole('dialog'),snap=(p,n)=>p.screenshot({path:path.join(dir,n+'.png')});
const visible=async l=>{await l.waitFor({state:'visible'});assert(await l.isVisible())};
const open=async(p,s='m17',t='dark')=>{await p.goto(url(s,t));await visible(p.locator('.pt-root'));assert((await p.locator('.pt-demo-tag').innerText()).includes('B0.7'))};
const global=async p=>{await p.locator('.pt-sidebar').getByRole('button',{name:'Bot',exact:true}).click();await visible(p.locator('.pt-library'))};
const selectBot=async(p,name)=>{await p.getByRole('textbox',{name:'搜索 Bot 模板'}).fill(name);await p.locator('.pt-library-list').getByRole('button').filter({has:p.getByText(name,{exact:true})}).click()};
const field=(p,label)=>p.locator('.pt-field').filter({hasText:new RegExp('^'+label+'(?:$|.*)')}).locator('input,textarea,select').first();
const editorTab=async(p,label)=>dia(p).locator('.pt-editor-nav').getByRole('button').filter({hasText:label}).click();
const teamSettings=async p=>{await btn(p,'管理团队').click();await visible(p.locator('.pt-settings'))};
const member=async(p,name)=>{await p.locator('.pt-settings .pt-list button.pt-list-row').filter({hasText:name}).first().click();await visible(dia(p))};
const willGroup=async p=>{await p.getByRole('button',{name:'进入 WILL 团队工作群'}).click();await visible(p.locator('.pt-group'))};
const results=[];
(async()=>{let b=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
async function run(name,f,viewport={width:1440,height:900}){const p=await b.newPage({viewport});p.setDefaultTimeout(5000);const errors=[],from=hash(),facts={};p.on('pageerror',e=>errors.push(e.message));try{await f(p,facts);assert.deepEqual(errors,[]);results.push({name,status:'PASS',from,until:hash(),errors,facts});console.log('PASS',name,JSON.stringify(facts))}catch(e){results.push({name,status:'FAIL',reason:String(e.stack),errors,from,until:hash(),facts});fs.writeFileSync(path.join(dir,'fail-'+name+'.txt'),await p.locator('body').innerText());await snap(p,'fail-'+name);console.error('FAIL',name,e.message)}finally{await p.close()}}
await run('05-duplicate-reviewer-label-regression',async(p,facts)=>{
 await open(p,'m18','dark');await teamSettings(p);await btn(p,'添加成员').click();let d=dia(p);await d.getByLabel('搜索 Bot',{exact:true}).fill('架构师');await d.locator('.pt-list-row').filter({hasText:'架构师'}).click();assert((await p.locator('.pt-settings').innerText()).includes('9 位数字员工'));
 await member(p,'研发 · Codex');await editorTab(p,'工作规范');let sel=dia(p).getByLabel('选择复核 Bot');let opts=sel.locator('option').filter({hasText:'架构师'});assert.equal(await opts.count(),2);facts.options=await opts.evaluateAll(os=>os.map(o=>({label:o.textContent,value:o.value})));assert.equal(new Set(facts.options.map(o=>o.label)).size,2);assert(facts.options.every(o=>o.label.includes('实例 '+o.value.slice(-8))&&o.label.includes('Claude Opus（示例）')));await snap(p,'01-duplicate-options-distinct');
 const chosen=facts.options[1];await sel.selectOption(chosen.value);assert.equal(await sel.inputValue(),chosen.value);const label=chosen.label.split(' · Claude Opus')[0];assert((await dia(p).locator('.pt-rule-summary').innerText()).includes(label));await snap(p,'02-selected-specific-bot');await btn(dia(p),'保存成员').click();await btn(p,'工作规则').click();facts.rule=await p.locator('.pt-settings .pt-list-row').filter({hasText:'研发 · Codex →'}).innerText();assert(facts.rule.includes('研发 · Codex → '+label));assert((await p.locator('.pt-settings').innerText()).includes('架构师 · 实例 '+facts.options[0].value.slice(-8)+' → 规格评审'));await snap(p,'03-policy-specific-bot');
 await btn(p,'成员').click();await member(p,'研发 · Codex');await editorTab(p,'工作规范');assert.equal(await dia(p).getByLabel('选择复核 Bot').inputValue(),chosen.value);await snap(p,'04-reopened-specific-bot');
});
await b.close();fs.writeFileSync(path.join(dir,'results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(x=>({name:x.name,status:x.status,reason:x.reason,sameHash:x.from===x.until})),null,2));process.exit(results.some(x=>x.status==='FAIL')?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
