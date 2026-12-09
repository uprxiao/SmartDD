import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,readSeed,readImmutable,validatePrecondition,expectedPrompt,expectedAction,readMembers,assertMembers} from './a052-readonly-actions.mjs';
import {expression,locate,stableHoverPoint,assertFinalStablePoint} from './a052-geometry.mjs';
const p=readSeed(),i=readImmutable(),checks=[];
function pass(name,f){f();checks.push({name,passed:true});}
pass('exact-seed-read-only',()=>validatePrecondition(p,i));
pass('dynamic-members-expression-compiles',()=>new Function('return ('+expression(readMembers,p.A.memberId)+')'));
pass('dynamic-navigation-expressions-compile',()=>{for(const s of [{selector:'[data-testid="sidebar-bot-group"]',text:p.A.teamName},{selector:'[data-testid="bot-group"] nav[aria-label="团队工作四页签"] button[role="tab"]',text:'成员'},{selector:'[data-testid="bot-group"] .wy-bot-work-pane .wy-bot-notice small',text:'原宿主判定：user-terminal-current-directory-unverified'}])new Function('return ('+expression(locate,s)+')')});
const view=k=>({title:p[k].title,heading:'成员与实际资源',cardCount:1,matched:1,member:p[k].memberName,memberId:p[k].memberId,waitLine:'原准入待派发：'+(k==='A'?1:0)+' · 本 Work 实际占用 无已登记占用',notices:k==='A'?[{text:expectedPrompt+expectedAction+'原宿主判定：user-terminal-current-directory-unverified',raw:['原宿主判定：user-terminal-current-directory-unverified'],buttons:[]}]:[]});
pass('A-Chinese-raw-origin-and-no-action-controls',()=>assertMembers(view('A'),p,'A'));
pass('Q-independent-no-original-wait',()=>assertMembers(view('Q'),p,'Q'));
pass('reject-english-only-old-interface',()=>assert.throws(()=>assertMembers({...view('A'),notices:[{text:'user-terminal-current-directory-unverified',raw:[],buttons:[]}]},p,'A')));
pass('reject-wrong-member-scope',()=>assert.throws(()=>assertMembers({...view('A'),memberId:p.Q.memberId},p,'A')));
pass('reject-missing-current-wait-count',()=>assert.throws(()=>assertMembers({...view('A'),waitLine:'原准入待派发：0 · 本 Work 实际占用 无已登记占用'},p,'A')));
pass('reject-any-action-on-wait-notice',()=>{const v=view('A');v.notices[0].buttons=['关闭终端'];assert.throws(()=>assertMembers(v,p,'A'));});
pass('reject-Q-cross-domain-notice',()=>assert.throws(()=>assertMembers({...view('Q'),notices:view('A').notices},p,'Q')));
const result={passed:true,checks,scope:'Pure preflight only, no App/CDP/actual DOM, no model/terminal/business RPC; exact previously validated geometry source reused.'};writeFileSync(join(ROOT,'driver/pure-preflight.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:true,count:checks.length}));
