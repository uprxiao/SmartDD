import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assertFinalStablePoint,expression,locate,stableHoverPoint} from '../willyou-a059-r496-review-gate-owner.Ze0FFL55/geometry.mjs';
import {workNavigation} from '../willyou-a059-r496-review-gate-owner.Ze0FFL55/resume-work-navigation.mjs';
import {bindSignedPack,source} from '../willyou-a059-r496-review-gate-owner.Ze0FFL55/package-binding.mjs';
import {stateQueries} from '../willyou-a059-r496-review-gate-owner.Ze0FFL55/cold-state.mjs';
import {loadRecoveryBinding} from '/private/tmp/willyou-a059-r496-review-gate-continuation.kTSPE4rq/recovery-binding.mjs';
import {auditSequence,classify,snapshot,sql} from '/private/tmp/willyou-a059-r496-review-gate-continuation.kTSPE4rq/continuation-state.mjs';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
const original='/private/tmp/willyou-a059-r496-review-gate-owner.Ze0FFL55';
assert.notEqual(root,original);
const pin='e265054c2659416f3a5086cde03a6155181f57d00147b7e2c93978ecba0c49c4';
const [mode,manifest,expected,...extra]=process.argv.slice(2);
assert(['--read-budget'].includes(mode)&&manifest===pin&&extra.length===0);
assert(expected==='reject-unknown');
const pack=bindSignedPack(manifest);
const workPanel='[data-testid="bot-group"] .wy-bot-work-detail';
const infoSelector=workPanel+' .wy-bot-detail-head [aria-label="工作信息"]';
const reasonLabel='控制原因（真实宿主决策）';
const prompt='A059 按原确认稿明确继续原工作，核实原发出结果与排队顺序，保留未知原键。';
const field={selector:workPanel+' .wy-bot-card input',label:reasonLabel};
const save=(name,value)=>writeFileSync(join(root,name+'.json'),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});
const active=(selector,label)=>{
 const input=document.activeElement;
 return input?.matches(selector)&&input.closest('label')?.querySelector(':scope > span')?.textContent.trim()===label?input.value:null;
};
const alerts=(selector)=>[...document.querySelectorAll(selector+' [role="alert"]')].map(node=>node.textContent.trim());
const info=(selector)=>document.querySelector(selector)?.getAttribute('aria-expanded')??null;

if(mode==='--check'){
 const dir=join(source,'drizzle'), db=new DatabaseSync(':memory:');
 const applied=JSON.parse(readFileSync(join(dir,'meta/_journal.json'),'utf8')).entries;
 for(const {tag} of applied)db.exec(readFileSync(join(dir,tag+'.sql'),'utf8'));
 for(const query of [...Object.values(sql),...Object.values(stateQueries)])db.prepare(query);
 db.close();
 const expressions=[expression(locate,field),expression(locate,{selector:workPanel+' .wy-bot-card button',text:'继续'}),
   expression(active,field.selector,reasonLabel),expression(alerts,workPanel),expression(info,infoSelector)];
 for(const string of expressions)new Function('return '+string);
 console.log(JSON.stringify({caseId:'M17-A059',frozenQueries:Object.keys(sql).length,coldSnapshotQueries:Object.keys(stateQueries).length,appliedMigrations:applied.length,
  signedManifest:pin,compiledExpressions:expressions.length,appStarted:false,cdpConnected:false,inputsSent:0}));
 process.exit(0);
}

const userData=join(original,'carrier','runtime','userData'),db=join(userData,'smartdd.db');
const trusted=pathToFileURL(join(pack.asar,'out/renderer/index.html')).href;
const {owner,target,scope,witness,before,dataIdentity}=loadRecoveryBinding({
  original,pin,pack,userData,trusted,
});
const pinDb=()=>{assert.equal(realpathSync(db),db);const stat=statSync(db);assert.deepEqual({device:stat.dev,inode:stat.ino},dataIdentity);};
function facts(){
 pinDb();
 const audit=snapshot(db,{witness,before});
 const classification=classify(audit);
 const sequence=auditSequence(audit,before);
 return {run:audit.run,decisions:audit.decisions,classify:classification,sequence,budgetCount:audit.budgetCount,
   y:audit.after.byNode['f3-y'],balances:audit.balances};
}
if(mode==='--audit'){
 console.log(JSON.stringify({work:witness.workId,run:witness.runId,coldOwnerPid:owner.pid,coldOwnerStartedAt:owner.startedAt,dataIdentity,observation:facts(),cdpConnected:false,inputsSent:0},null,2));
 process.exit(0);
}

const currentApp=pid=>JSON.parse(execFileSync(pack.processIdentity,[String(pid)],{encoding:'utf8',timeout:3000}));
const guardProcess=()=>{pinDb();assert.deepEqual(currentApp(owner.pid),owner);};
const fresh=()=>{
 const next=facts();
 assert.equal(next.run.state,'awaiting-continue');
 assert.deepEqual(next.decisions,[]);
 assert(!next.sequence.originalBIssue&&!next.sequence.originalZIssue&&!next.sequence.recoveredYIssue);
 assert.equal(next.classify.kind,expected==='reject-unknown'?'blocked':'can-request');
 return next;
};
guardProcess();
fresh();
const command=execFileSync('/bin/ps',['-ww','-p',String(owner.pid),'-o','command='],{encoding:'utf8',timeout:3000});
assert(command.startsWith(pack.appExe+' ')&&command.includes('--remote-debugging-address=127.0.0.1'));
const [portRow,...otherPortRows]=[...command.matchAll(/(?:^|\s)--remote-debugging-port=(\d+)(?=\s|$)/g)];
const port=Number(portRow?.[1]);
assert(!otherPortRows.length&&port>1024&&port<=65535);
const listeners=execFileSync('/usr/sbin/lsof',['-nP','-a','-p',String(owner.pid),'-iTCP:'+port,'-sTCP:LISTEN','-Fpn'],
 {encoding:'utf8',timeout:3000}).trim().split('\n');
assert(listeners.includes('p'+owner.pid));
assert.deepEqual(listeners.filter(row=>row.startsWith('n')),['n127.0.0.1:'+port]);
const listed=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(4000)})).json();
const pages=listed.filter(row=>row.type==='page');
assert.deepEqual(pages.map(row=>[row.id,row.url]),[[target,trusted]]);
const endpoint=new URL(pages[0].webSocketDebuggerUrl);
assert.deepEqual([endpoint.protocol,endpoint.hostname,endpoint.port,endpoint.pathname,endpoint.search,endpoint.hash],
 ['ws:','127.0.0.1',String(port),'/devtools/page/'+target,'','']);
const {attachElectron}=await import(pathToFileURL(join(source,'scripts/lib/attach-electron.mjs')));
const {pause}=await import(pathToFileURL(join(source,'scripts/lib/electron-harness.mjs')));
const page=await attachElectron(port);
async function guard(){
 guardProcess();
 const {targetInfo}=await page.cdp('Target.getTargetInfo');
 assert.deepEqual([targetInfo.type,targetInfo.targetId,targetInfo.url],['page',target,trusted]);
}
try{
 const start=fresh()
 await guard()
 const work=await page.invoke('botWorks.get',scope)
 assert.deepEqual([work.id,work.run.id,work.run.version],[witness.workId,witness.runId,start.run.version])
 const ui=await page.evaluate(`(()=>{
 const panels=[...document.querySelectorAll('[data-testid="bot-group"] .wy-bot-work-detail')]
 const cards=panels.flatMap(panel=>[...panel.querySelectorAll('h3')].filter(h=>h.textContent.trim()==='Work 预算').map(h=>h.parentElement))
 return {panels:panels.length, cards:cards.length, info:panels[0]?.querySelector('[aria-label="工作信息"]')?.getAttribute('aria-expanded'),
 budget:cards.map(c=>({laidOut:c.getClientRects().length>0,lines:[...c.querySelectorAll('p,small')].map(s=>s.innerText)})),
 rejection:panels.some(p=>p.innerText.includes('原成员占用待按原键核实，不能续发'))}
})()`)
 await guard()
 const end=fresh()
 assert.deepEqual(start,end)
 console.log(JSON.stringify({owner,workId:work.id,runId:work.run.id,version:start.run.version,ui,inputs:0,unchanged:true}))
}finally{page.close()}
