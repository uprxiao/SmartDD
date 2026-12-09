import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,PACKAGE_DEV87,readSeed,readBefore,validatePrecondition,validatePackageInput,readRequirementView,assertView} from './b022-b024-actions.mjs';
import {expression,locate} from './b022-b024-geometry.mjs';
const p=readSeed(),before=readBefore(),checks=[];
function pass(name,fn){fn();checks.push({name,passed:true});}
pass('exact-private-precondition',()=>validatePrecondition(p,before));
pass('exact-current-package-and-hashes',()=>validatePackageInput(PACKAGE_DEV87));
pass('reject-wrong-compiled-main-or-path',()=>{assert.throws(()=>validatePackageInput({...PACKAGE_DEV87,compiledMainSHA:'0'.repeat(64)}));assert.throws(()=>validatePackageInput({...PACKAGE_DEV87,appPath:PACKAGE_DEV87.appPath.replace('DEV87-release','DEV86-release')}));});
pass('actual-dynamic-expression-compiles',()=>{new Function('return ('+expression(readRequirementView)+')');for(const x of [{selector:'[data-testid="bot-requirement-card"] select'},{selector:'[data-testid="bot-requirement-card"] button',text:'取消工作'},{selector:'[data-testid="sidebar-bot-group"]',text:p.projects[0].teamName}])new Function('return ('+expression(locate,x)+')');});
function view(key,{shown='current',state='draft',historyOpen=false}={}){
 const o=p[key],r=key==='B022'?(shown==='old'?o.old:o.current):o.work.requirement;
 const button=t=>({text:t,disabled:false});
 const cardButtons=[button('历史'),...r.attachments.map(a=>button(a.name)),...(shown==='old'||state==='cancelled'?[]:state==='confirmed'?['修改需求','取消工作'].map(button):['修改需求','确认此需求版本','取消工作'].map(button))];
 const allButtons=[...cardButtons,...(state==='cancelled'?[]:[button('由负责人准备计划')])];
 return {heading:o.work.requirement.title,requirementHeading:'需求确认稿 · V'+r.number,title:r.title,text:r.markdown+(state==='draft'?'需求草稿':state==='cancelled'?'已取消':'需求已确认'),revisionNote:'精确版本：'+r.digest.slice(0,14)+' · test-only date',criteria:r.acceptanceCriteria,attachments:r.attachments.map(a=>({name:a.name,label:'打开需求 V'+r.number+' 附件 '+a.name+'（只读）',digest:'0.0 KiB · '+a.content.digest.slice(0,12)})),selector:historyOpen?{count:1,disabled:false,value:shown==='old'?o.old.id:'',options:[{value:'',label:'当前 V'+o.work.requirement.number,disabled:false},...(key==='B022'?[{value:o.old.id,label:'V1',disabled:false}]:[])]}:null,cardButtons,allButtons};
}
pass('B022-realistic-old-card-no-confirm-but-preconfirmation-prep-is-not-forbidden',()=>assertView(view('B022',{shown:'old',state:'draft',historyOpen:true}),p,'B022',{shown:'old',state:'draft',historyOpen:true}));
pass('B022-current-V2-exact-confirm-control',()=>assertView(view('B022',{historyOpen:true}),p,'B022',{state:'draft',historyOpen:true}));
pass('B024-cancelled-no-execution-or-edit',()=>assertView(view('B024',{state:'cancelled',historyOpen:true}),p,'B024',{state:'cancelled',historyOpen:true}));
pass('reject-old-view-confirm-button',()=>{const v=view('B022',{shown:'old',historyOpen:true});v.cardButtons.push({text:'确认此需求版本',disabled:false});assert.throws(()=>assertView(v,p,'B022',{shown:'old',historyOpen:true}));});
pass('reject-old-version-not-current-selection',()=>{const v=view('B022',{shown:'old',historyOpen:true});v.selector.value='';assert.throws(()=>assertView(v,p,'B022',{shown:'old',historyOpen:true}));});
pass('reject-wrong-old-content-and-attachment-reuse',()=>{const v=view('B022',{shown:'old',historyOpen:true});v.text=p.B022.current.markdown;assert.throws(()=>assertView(v,p,'B022',{shown:'old',historyOpen:true}));const x=view('B022',{shown:'old',historyOpen:true});x.attachments[0].digest='wrong · '+p.B022.current.attachments[0].content.digest.slice(0,12);assert.throws(()=>assertView(x,p,'B022',{shown:'old',historyOpen:true}));});
pass('reject-cancelled-continue',()=>{const v=view('B024',{state:'cancelled'});v.allButtons.push({text:'继续',disabled:false});assert.throws(()=>assertView(v,p,'B024',{state:'cancelled'}));});
pass('reject-independent-P2-wrong-scope',()=>assert.throws(()=>assertView(view('control',{state:'cancelled'}),p,'B024',{state:'cancelled'})));
pass('optional-current-confirmed-repeated-control-absent',()=>assertView(view('B022',{state:'confirmed',historyOpen:true}),p,'B022',{state:'confirmed',historyOpen:true}));
const report={passed:true,count:checks.length,checks,scope:'Pure memory-only shape/guard preflight, exact package hashes, dynamic expressions compile; no App/native/system/model/actual UI result.'};
writeFileSync(join(ROOT,'driver/pure-view-preflight.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,count:checks.length}));
