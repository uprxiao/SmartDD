const group='[data-testid="bot-group"]',draft='[data-testid="bot-work-draft"]',requirement='[data-testid="bot-requirement-card"]';
const taskHeader='.agent-task-head';
const planPane=group+' .wy-bot-work-pane';
const fields={body:draft+' textarea',ac:draft+' input[aria-label="验收条件 1"]'};
const body='只整理原 T 已提供的书架工作说明。用户保留原独立输入；本 Work 只新增明确范围，不改项目文件。';
const ac='在工作说明中保留原书架要求，并明确禁止写项目源文件。';
const teamScope={projectId,teamId};
const origin=task=>({kind:'task',taskId:task.taskId});
const scopeFor=w=>({...teamScope,workId:w.id,origin:w.origin});
const teamWorks=()=>readOnly('botWorks.list',teamScope);
const taskWorks=task=>readOnly('botWorks.list',{...teamScope,origin:origin(task)});
const scope=task=>task.taskId;

async function exactTask(task){
 const q=await readOnly('agentTasks.snapshot',scope(task));
 assert.equal(q.taskId,task.taskId);assert.equal(q.projectId,projectId);assert.equal(q.title,task.title);
 assert.equal(q.parentTaskId,null);assert.equal(q.archivedAt,null);assert.equal(q.cwd,seed.project);
 assert(q.workReadOnly!==true);assert.equal(q.run,null);assert.equal(q.queuedTotal,0);
 return {taskId:q.taskId,projectId:q.projectId,title:q.title,cwd:q.cwd,status:q.status,
   native:q.run,queuedTotal:q.queuedTotal,workReadOnly:q.workReadOnly??false};
}
async function openTask(task,foreign){
 const row='[data-testid="sidebar-agent-task"][data-task-id='+JSON.stringify(task.taskId)+']';
 const collapsed='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-toggle"][aria-expanded="false"]';
 if(await obs(s=>!!document.querySelector(s),collapsed))await click({selector:collapsed});
 await click({selector:row});
 const view=await until(()=>obs((t,foreignText)=>{
   const title=document.querySelector('.agent-task-head h1')?.textContent?.trim();
   const message=[...document.querySelectorAll('.agent-task-view .agent-user-message')].map(x=>x.innerText);
   const input=document.querySelector('.agent-task-view form.agent-composer textarea');
   return {title,message,hasOriginal:message.some(x=>x.includes(t.originalText)),foreign:message.some(x=>x.includes(foreignText)),
      composerEditable:!!input&&!input.disabled&&!input.readOnly,teamOwner:!!document.querySelector('.agent-task-head .agent-work-source-btn')};
 },task,foreign.originalText),v=>v.title===task.title&&v.hasOriginal&&v.composerEditable,'exact ordinary original message and composer '+task.title);
 assert(!view.foreign&&!view.teamOwner);
 assert.equal(view.message.filter(t=>t.includes(task.originalText)).length,1);
 return {view,facts:await exactTask(task)};
}
async function actualTransfer(){
 await click({selector:taskHeader+' button[title="更多"]'});
 const label=await textAt('[data-testid="agent-to-bot-team"]','交给数字员工团队');
 assert.equal(label.trim(),'交给数字员工团队');
 await click({selector:'[data-testid="agent-to-bot-team"]'});
 await textAt(group+' header h1',seed.teamName);
}
async function sourceForm(task,other){
 const state=await until(()=>obs((selector,t,foreign)=>{
   const p=document.querySelector(selector);
   const dir=[...p?.querySelectorAll('select')??[]].find(x=>x.closest('label')?.querySelector(':scope > span')?.textContent==='项目工作目录');
   return p?{title:p.querySelector('input[placeholder="例如：完善工作流中的任务提醒"]')?.value,
     owner:[...p.querySelectorAll('[role=alert],.wy-bot-notice')].map(x=>x.innerText).find(x=>x.includes('原 Agent 任务')),
     directory:dir?.value,locked:dir?.disabled,body:p.querySelector('textarea')?.value,foreign:p.innerText.includes(foreign.title),
     preserve:p.innerText.includes('确认前不转移运行权')}:null;
 },draft,task,other),x=>x?.title===task.title&&x.preserve&&x.owner?.includes(task.title),'Unsubmitted exact source-bound draft');
 assert.equal(state.directory,seed.directoryId);assert(state.locked);
 assert.equal(state.body,'');assert(!state.foreign);
 return state;
}
async function fill(selector,text){
 await click({selector});
 const content=()=>obs(s=>document.activeElement?.matches(s)?document.activeElement.value:null,selector);
 assert.equal(await content(),'');
 await input('insertText',{text});
 assert.equal(await content(),text);
 result.input.push({pid:owner.pid,kind:'insertText',selector,size:text.length});save();
}
async function workInView(w){
 const visible=await until(()=>obs((s,id,title)=>{
   const card=document.querySelector(s),head=card?.querySelector('h2');
   return {title:head?.textContent,exact:head?.textContent===title&&card.querySelector('.wy-bot-detail-head').innerText.includes(id.slice(0,12)),
      newSourceDraft:!!document.querySelector('[data-testid="bot-work-draft"]')};
 },group+' .wy-bot-work-detail',w.id,w.requirement.title),x=>x.exact&&!x.newSourceDraft,'renders accurate existing Work');
 assert.deepEqual(await readOnly('botWorks.get',scopeFor(w)),w);
 return visible;
}
async function cold(){
 await click({selector:'[data-testid="nav-home"]'});
 const before=await openTask(seed.source,seed.control);
 assert.deepEqual(await teamWorks(),[]);
 await screenshot('01-original-ordinary-t-identity-and-input');
 await actualTransfer();
 const form=await sourceForm(seed.source,seed.control);
 assert.deepEqual(await teamWorks(),[]);
 await screenshot('02-actual-transfer-form-before-saving');
 await fill(fields.body,body);await fill(fields.ac,ac);
 await btn('保存需求草稿',draft+' button');
 const w=await until(async()=>(await taskWorks(seed.source))[0],a=>a?.state==='draft','Actual task-origin draft persisted');
 assert.deepEqual(w.origin,origin(seed.source));assert.equal(w.directoryId,seed.directoryId);
 assert.equal(w.run,null);assert.equal(w.confirmation,null);
 assert.equal(w.requirement.title,seed.source.title);assert.equal(w.requirement.markdown,body);
 assert.equal(w.requirement.number,1);
 assert.deepEqual(w.requirement.acceptanceCriteria,[{id:'AC1',description:ac}]);
 await workInView(w);
 assert.deepEqual(await taskWorks(seed.control),[]);
 assert.deepEqual(await teamWorks(),[w]);
 step('Actual original task enrolled as exactly one manually saved, unconfirmed branch with no Run',{before,form,work:w});
 await screenshot('03-single-exact-source-work-draft');

 const originalAgain=await openTask(seed.source,seed.control);
 assert.deepEqual(originalAgain,before);
 await actualTransfer();await workInView(w);assert.deepEqual(await teamWorks(),[w]);
 const negative=await openTask(seed.control,seed.source);
 await actualTransfer();
 const isolated=await sourceForm(seed.control,seed.source);
 assert.deepEqual(await taskWorks(seed.control),[]);assert.deepEqual(await teamWorks(),[w]);
 await screenshot('04-other-task-must-not-alias-existing-work');
 // Leaving an unsubmitted form has no necessary mutation.
 await openTask(seed.source,seed.control);await actualTransfer();await workInView(w);
 const groupLink='[data-testid="sidebar-project"][data-project-id='+JSON.stringify(projectId)+'] [data-testid="sidebar-project-team"]';
 await click({selector:groupLink});await textAt(group+' header h1',seed.teamName);
 await click({selector:group+' .wy-bot-work-list button',childSelector:'strong',childText:w.requirement.title});
 await workInView(w);
 step('Real round trips of Original Task, project group and ordinary O protect original ownership, input, scope and Work identity',{originalAgain,negative,isolated});

 await btn('确认此需求版本',requirement+' button');
 await textAt(requirement,'需求已确认');
 const confirmed=await until(()=>readOnly('botWorks.get',scopeFor(w)),a=>a?.state==='confirmed','actual user requirement confirmation');
 assert.equal(confirmed.run,null);assert.equal(confirmed.requirement.id,w.requirement.id);
 assert.equal(confirmed.confirmation.revisionId,w.requirement.id);assert.equal(confirmed.confirmation.requirementDigest,w.requirement.digest);
 assert.equal(confirmed.confirmation.actorRef,'local-user');
 const profile=await readOnly('botNativeProfile.status',seed.target);
 assert.equal(profile.state,'unavailable');assert.equal(profile.requestId,null);assert.equal(profile.proofDigest,null);
 const why='原供应商目标 offering 未确认可用：'+seed.target.model;assert.equal(profile.detail,why);
 const pre=await readOnly('botWorks.planningStatus',scopeFor(w));
 assert.equal(pre.state,'blocked');assert.equal(pre.taskId,null);assert.equal(pre.originalTurn,null);
 assert.equal(pre.checks.find(x=>x.key==='profile').state,'verified');
 const role=pre.checks.find(x=>x.key==='role-and-access');
 assert.equal(role.state,'blocked');assert(role.detail.includes(why));await textAt(planPane,role.detail);
 await btn('由负责人准备计划',planPane+' button');
 const after=await readOnly('botWorks.planningStatus',scopeFor(w));assert.deepEqual(after,pre);
 const plan=await readOnly('botPlans.current',{...teamScope,workId:w.id});
 assert.equal(plan.candidate,null);assert.equal(plan.latest,null);
 assert.deepEqual(await readOnly('botWorks.launchHistory',scopeFor(w)),[]);
 assert.deepEqual(await teamWorks(),[confirmed]);assert.deepEqual(await taskWorks(seed.control),[]);
 await screenshot('05-post-confirm-real-bound-preparation-protection');
 const final=await openTask(seed.source,seed.control);assert.deepEqual(final,before);
 step('Real confirmation followed by blocked bound-profile preparation and continued original ordinary ownership',{confirmed,profile,pre,after,final});
 return confirmed;
}
function validateClosed(snapshot,w){
 for(const key of ['originalTasks','legacy','turns','items','selections','productionCounts','projectMarker'])assert.deepEqual(snapshot[key],preflight[key]);
 assert.equal(snapshot.works.length,1);const actual=snapshot.works[0];
 assert.equal(actual.id,w.id);assert.equal(actual.entry_kind,'task');assert.equal(actual.origin_id,seed.source.taskId);assert.equal(actual.source_task_id,seed.source.taskId);
 assert.equal(actual.directory_id,seed.directoryId);assert.equal(actual.state,'confirmed');assert.equal(actual.current_revision_id,w.requirement.id);
 assert.equal(snapshot.confirmations.length,1);assert.equal(snapshot.confirmations[0].id,w.confirmation.id);
 assert.equal(snapshot.confirmations[0].requirement_digest,w.requirement.digest);
 assert.deepEqual(snapshot.events.map(e=>e.kind),['draft-created','requirement-confirmed']);
 assert(snapshot.events.every(e=>e.work_run_id===null&&e.work_id===w.id&&e.authority==='local-user'));
 assert(snapshot.noCredentials);
}
save();
try{
 await start('existing-original-task-user-transfer');
 const w=await cold();await stop();
 const first=inspect();validateClosed(first,w);saveJSON('closed-first',first);
 await start('cold-read-exact-original-task-work');
 await click({selector:'[data-testid="nav-home"]'});
 const t=await openTask(seed.source,seed.control);await actualTransfer();await workInView(w);
 assert.deepEqual(await teamWorks(),[w]);assert.deepEqual(await taskWorks(seed.control),[]);
 await screenshot('06-cold-original-task-to-same-confirmed-work');
 await stop();
 const after=inspect();validateClosed(after,w);assert.deepEqual(after,first);saveJSON('closed-cold',after);
 step('Cold original Task routes into same unique confirmed Work and exact original history is still intact',{t,workId:w.id,requirement:w.requirement.id});
 result.status='passed-observed-partial-e';
}catch(error){
 result.status='failed-observed-e';result.failure={message:String(error),stack:error.stack};
 if(app&&current)try{await screenshot('failure');}catch(e){result.screenshotError=String(e);}
 throw error;
}finally{
 if(app)try{await stop();}catch(e){result.cleanupError=String(e);process.exitCode=1;}
 result.finishedAt=new Date().toISOString();save();
}
