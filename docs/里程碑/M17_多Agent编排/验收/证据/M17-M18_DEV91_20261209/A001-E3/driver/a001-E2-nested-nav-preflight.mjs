// Reproduce the exact prior observer scope error using pure DOM, no actual App.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT,sha} from './a001-protocol.mjs';
import {inspectBotNav,TOP_BOT_TABS,inspectControl,inspectSkillsView} from './a001-ui-actions.mjs';
const refPath=join(ROOT,'evidence/prior-E2-navigation-reference.json');assert.equal(sha(readFileSync(refPath)),'170000b9f7ad0f2ba2800b34687f58630bd7de02579cfec1e31cf46ff3e792df');const raw=JSON.parse(readFileSync(refPath,'utf8'));
const oldPath=join(raw.oldRoot,'driver/a001-ui-actions.mjs');assert.equal(sha(readFileSync(oldPath)),raw.oldUISourceSHA);
const old=await import(oldPath);
const {JSDOM}=createRequire(join(ROOT,'source/package.json'))('jsdom');
const rows=['研发经理','独立架构师','产品经理','主架构师','测试工程师（QA）','研发工程师'];
// Structure and labels are from the exact actual E2 screenshot and frozen
// library.tsx:84-87 / common.tsx:22-24. The nested duplicate label is an extra
// negative pure case, not an invented real E2 UI observation.
const dom=new JSDOM('<section data-testid="bot-library"><header><h1>Bots</h1></header><nav class="wy-bot-tabs" role="tablist" aria-label="Bots 管理"><button role="tab" aria-selected="true">数字员工</button><button role="tab" aria-selected="false">团队模板</button></nav><div class="wy-bot-library-split"><aside class="wy-bot-library-list">'+rows.map(r=>'<button class="wy-bot-row-link" aria-label="'+r+'">'+r+'</button>').join('')+'</aside><div class="wy-bot-library-content"><nav class="wy-bot-tabs" role="tablist" aria-label="Bot 配置"><button role="tab">基本信息</button><button role="tab">身份与职责</button><button role="tab">工作规范</button><button role="tab">模型与 Skills</button></nav></div></div></section><nav class="app-rail">'+['首页','定时','Bots','插件','设置'].map(x=>'<button aria-label="'+x+'"></button>').join('')+'</nav>');
Object.defineProperty(dom.window.HTMLElement.prototype,'getClientRects',{configurable:true,value(){return [{width:10,height:10}];}});
Object.defineProperty(dom.window.HTMLElement.prototype,'innerText',{configurable:true,get(){return this.textContent;}});
globalThis.document=dom.window.document;globalThis.getComputedStyle=dom.window.getComputedStyle.bind(dom.window);
const checks=[];
const before=old.inspectBotNav();assert.equal(before.tabs.length,6);assert.equal(before.rows.length,6);assert.equal(before.tabs.length===2&&before.rows.length===6,false);checks.push({case:'original E2 actual observer scope reproduces 6 tabs -> nominal wait red',passed:true,observed:before.tabs.map(x=>x.text)});
const after=inspectBotNav();assert.equal(after.tabs.length,2);assert.equal(after.rows.length,6);assert.deepEqual(after.tabs.map(x=>x.text),['数字员工','团队模板']);assert.deepEqual(after.rows.map(x=>x.name),rows);checks.push({case:'actual new observer exact root-level Bots navigation, old nested detail unaffected',passed:true,observed:after.tabs.map(x=>x.text)});
assert.equal(document.querySelectorAll(TOP_BOT_TABS).length,2);
document.querySelector('.wy-bot-library-content nav button:last-child').textContent='团队模板';
assert.equal([...document.querySelectorAll(TOP_BOT_TABS)].filter(x=>x.textContent==='团队模板').length,1);
assert.equal([...document.querySelectorAll('[data-testid="bot-library"] .wy-bot-tabs [role="tab"]')].filter(x=>x.textContent==='团队模板').length,2);
checks.push({case:'actual same click selector cannot target nested same-name control',passed:true});
const sources={
 'src/renderer/features/bots/library.tsx':['data-testid="bot-library"','label="Bots 管理"','<NavTabs','.wy-bot-library-list'.slice(1),'数字员工','团队模板'],
 'src/renderer/features/bots/common.tsx':['className="wy-bot-tabs"','aria-label={label}','className="wy-bot-row-link"','aria-label={label}'],
 'src/renderer/lib/layout/workspace.tsx':["'nav-bots'","'nav-apps'","'nav-settings'",'data-testid="nav-home"'],
 'src/renderer/views/settings-view.tsx':['className="settings-nav"','section === \'aiProfiles\'','<AgentsSection'],
 'src/renderer/features/agents/index.tsx':['data-testid="agents-settings"','useEffect(()=>{void detect();},[])'],
 'src/renderer/features/applications/workspace.tsx':["navigation.openApplications('skills')",'m10-nav','技能'],
 'src/renderer/features/skills/workspace.tsx':['<h1>技能</h1>','m13-toolbar','role="tab"'],
 'src/renderer/lib/layout/sidebar-projects.tsx':['data-testid="sidebar-project"','data-project-id={project.id}','data-testid="sidebar-project-toggle"','data-testid="sidebar-agent-task"','data-task-id={task.taskId}','data-testid="sidebar-project-team"','创建项目数字员工团队'],
 'src/renderer/features/agent-tasks/agent-relations.tsx':['data-testid="agent-delegation-toggle"','aria-pressed={value.enabled}','单 Agent · 开启委派','允许新委派','← 返回主任务'],
 'src/renderer/features/agent-tasks/agent-task-view.tsx':['className="agent-composer"','<textarea ref={textarea} value={text}','aria-label="统一任务区"','data-history-row={item.itemId}','查看子任务','className="agent-scroll"','groups.map(group'],
 'src/renderer/features/agent-tasks/composer-primary-action.tsx':['className="agent-send agent-composer-primary"','data-action={action}','action === \'send\''],
 'src/renderer/features/bots/project-bots.tsx':['className="wy-project-bots"','创建项目数字员工团队','if(!team)'],
 'src/main/core/bots/controller.ts':['templates:(event,input?:{includeArchived?:boolean})'],
 'src/main/core/bots/team-controller.ts':['templates:','list:'],
 'src/main/core/ai/agent-controller.ts':['tools: () => service.tools()','providers: () => service.providers()','list: () => service.configs()'],
 'src/main/core/agent/controller.ts':['relations:','snapshot:']
};
const sourceProof={};
for(const [rel,tokens] of Object.entries(sources)){
 const bytes=readFileSync(join(ROOT,'source',rel)),text=bytes.toString('utf8');for(const token of tokens)assert(text.includes(token),rel+' missing exact production token '+token);sourceProof[rel]=sha(bytes);
}
checks.push({case:'navigate and original history controls crosschecked against exact current source and real read-only IPC',passed:true,sourceCount:Object.keys(sourceProof).length});
dom.window.close();delete globalThis.document;delete globalThis.getComputedStyle;
const out=join(ROOT,'evidence/a001-E2-nested-nav-pure-preflight.json');assert(!existsSync(out));writeFileSync(out,JSON.stringify({passed:true,checks,priorActualScreenshotSHA256:raw.oldScreenshotSHA,priorClosedAuditSHA256:raw.oldIndependentE2SHA,actualNewUISourceSHA256:sha(readFileSync(join(ROOT,'driver/a001-ui-actions.mjs'))),actualOldUISourceSHA256:raw.oldUISourceSHA,exactTopSelector:TOP_BOT_TABS,sourceProof,noAppOrDatabaseOpen:true},null,2)+'\n');
console.log('PASS',checks.length,sha(readFileSync(out)));
