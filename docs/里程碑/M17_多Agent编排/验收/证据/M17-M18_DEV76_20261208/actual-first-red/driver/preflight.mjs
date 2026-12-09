import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,readSeed,readImmutable,validatePrecondition,readWorkBudget,readAttemptUsage,assertWorkView,assertAttemptView,exactBudgetIpc} from './a065-usage-actions.mjs';
import {expression,locate} from './a065-geometry.mjs';
const p=readSeed(),im=readImmutable(),checks=[];
function ok(name,fn){fn();checks.push(name);}
function fail(name,fn){assert.throws(fn);checks.push(name);}
const summary=['宿主管理回合：已发行 6 · 已预留 0 · 上限 6','已报告客户端估算（非账单）：0.001 USD · 未知 5 个原操作','实际费用：尚无可核费用 · 未知 6 个原操作','已报告 token：120 · 未知 5 个原操作'];
const work={count:1,visible:true,info:'true',summary,text:summary.join('\n')+'\n实际计量未知不记零。硬金额上限没有真实可强制证明时会受阻。\n原计量回执存在异值冲突 '+p.conflict.operation.id};
function attempt(k){
 const a=p[k],o=a.operation,u=o.usage;
 const m=k==='known'?'客户端估算：0.001 USD · 实际费用：未知 · 已报告 token：120':'客户端估算：未知 · 实际费用：未知 · 已报告 token：未知';
 const t='原计量操作 '+o.id+' · 原 Task '+a.taskId+' / Turn '+a.source.turnId+'\nProfile '+o.input.profileId+' · 配置模型 '+o.input.model+' / '+o.input.effort+'\n'+m+'\n'+(k==='known'?u.source:'原计量回执异值或不可核，待核。')+' · 原 SDK 结果 '+u.clientEstimate.nativeResultUuid+' · 回执摘要 '+u.clientEstimate.digest+'\nSDK 累积模型条目：a065-private-reported-model / a065-controlled-sdk-provider / 托管估算';
 return {count:1,open:true,visible:true,title:k+' · 尝试 1',text:t+'\n客户端估算非账单或费用硬限',rows:[{text:t,paragraphs:[m]}]};
}
ok('actual exact fresh immutable precondition without opening DB',()=>validatePrecondition(p,im));
fail('other physical root cannot bind',()=>validatePrecondition({...p,root:'/private/tmp/another-root'},im));
fail('changed original SDK receipt cannot bind',()=>{const x=structuredClone(p);x.known.operation.usage.tokens=999;validatePrecondition(x,im)});
ok('actual readonly IPC contract seed',()=>exactBudgetIpc(p.final,p));
fail('double counted total rejected',()=>{const x=structuredClone(p.final);x.observedUsage.tokens.knownTokens=200;exactBudgetIpc(x,p)});
fail('original conflicting receipt replacement rejected',()=>{const x=structuredClone(p.final);x.operations.find(v=>v.id===p.conflict.operation.id).usage=null;exactBudgetIpc(x,p)});
ok('strict Work UI expected text matcher',()=>assertWorkView(work,p));
fail('unknown incorrectly called zero',()=>assertWorkView({...work,summary:summary.map(l=>l.includes('实际费用')?'实际费用：0 USD':l)},p));
fail('missing conflict ID',()=>assertWorkView({...work,text:work.text.replace(p.conflict.operation.id,'')},p));
ok('strict known attempt matcher',()=>assertAttemptView(attempt('known'),p,'known'));
ok('strict original conflict matcher',()=>assertAttemptView(attempt('conflict'),p,'conflict'));
fail('wrong attempt source key',()=>assertAttemptView(attempt('conflict'),p,'known'));
fail('conflict incorrectly still numerically displayed',()=>{const x=attempt('conflict');x.rows[0].paragraphs=['客户端估算：0.002 USD · 实际费用：未知 · 已报告 token：80'];assertAttemptView(x,p,'conflict')});
fail('two operations in original attempt view rejected',()=>{const x=attempt('known');x.rows.push(attempt('conflict').rows[0]);assertAttemptView(x,p,'known')});
fail('closed details cannot count as actual visible',()=>assertAttemptView({...attempt('known'),open:false},p,'known'));
for(const [f,args] of [[readWorkBudget,[]],[readAttemptUsage,[]],[locate,[{selector:'button',text:'原按钮'},null]]]){
 ok('dynamic expression compiles '+f.name,()=>new Function('return '+expression(f,...args)));
}
const result={kind:'pure strict precondition / UI assertion / dynamic syntax only, no App/CLI/endpoint',checks,count:checks.length,passed:checks.length,actualAppLaunches:0};
writeFileSync(join(ROOT,'driver/pure-preflight.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
console.log(result.count);
