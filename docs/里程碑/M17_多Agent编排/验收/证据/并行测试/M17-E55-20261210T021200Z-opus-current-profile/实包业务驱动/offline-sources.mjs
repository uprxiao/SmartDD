import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const source='/private/tmp/willyou-a107-report.kiwNicZ7/build-source';
const output='/private/tmp/willyou-a005-ui-live-driver.A4LmIyRz/evidence/offline-source-checks.json';
const driver=readFileSync(new URL('./driver.mjs',import.meta.url),'utf8');
const proofs={
  'src/renderer/features/bots/group-messages.tsx':[
    'data-testid="bot-group-messages"','>普通问答</Button>','aria-label="给团队发消息"','aria-label="发送给团队"',
    "kind:'question',directoryId:",'rpc.botGroup.send(input)','原会话回复预览','长期群全部消息'
  ],
  'src/renderer/features/bots/work-group.tsx':[
    'data-testid="bot-group"','新建 Work</Button>','data-testid="bot-work-draft"','placeholder="例如：完善工作流中的任务提醒"',
    'label="项目工作目录"','label="工作类型"','label="需求正文（Markdown）"',"aria-label={'验收条件 '+(i+1)}","label={work?.state==='accepted'?'提交待确认范围变更':'保存需求草稿'}",
    'data-testid="bot-requirement-card"','确认此需求版本','rpc.botWorks.startPlanning(origin)','由负责人准备计划',
    '确定性文档验证合同','运行启动预检','rpc.botWorks.prepare({...scope','确认启动','rpc.botWorks.accept(input)',
    '团队工作四页签',"id:'artifacts',label:'成果'",'原负责人交付回执及安全收尾已核','botExecution.artifact({scope:runScope(work),ref:a.ref})'
  ],
  'src/renderer/lib/layout/sidebar-projects.tsx':[
    'data-testid="sidebar-project"','data-project-id={project.id}','data-testid="sidebar-project-team"',
    "team?navigation.openBotGroup(project.id,team.id):navigation.openProject(project.id,'bots')"
  ],
  'src/renderer/features/bots/project-bots.tsx':[
    '创建项目数字员工团队','label="来源"','自定义成员','TeamTemplateForm','打开团队群','data-testid="project-bots"'
  ],
  'src/renderer/features/bots/config-editor.tsx':[
    'label="Bot 配置"','label="本机 Agent / Profile"','SOUL.md · 身份与专业原则','Scope · 职责、边界与交付','SOP.md · 工作步骤与协作规范',
    'aria-label="新工作类型"','rpc.botConfig.createWorkType','名称','职责简介','角色标签'
  ],
  'src/renderer/features/bots/model-target-fields.tsx':[
    'aria-label="目标模型"','aria-label="目标推理档位"'
  ],
  'src/renderer/features/bots/library.tsx':['data-testid="bot-library"','新建 Bot','创建 Bot','label="团队名称"','label="团队说明"','保存团队模板','已选成员（'],
  'src/main/core/bots/group-service.ts':[
    "row.kind!=='question'||!!actual&&this.conversations?.verifiedQuestionRead","row.kind==='question'&&!preview?'unknown':'completed'",'recipient:{id:'
  ],
  'src/main/core/bots/native-profile-qualification.ts':[
    "state:'unavailable'|'unverified'|'running'|'verified'|'failed'|'unknown'","proofDigest:row.state==='verified'?row.evidence_digest:null"
  ],
  'src/main/core/bots/execution-controller.ts':[
    'artifactQuality:(event,input:',"historicalReviews:[],reason:node.reason",
    "state:confirmed?'delivered' as const:'pending-original-drain' as const"
  ],
};
const records=[];
for(const [name,tokens] of Object.entries(proofs)){
  const file=readFileSync(join(source,name));
  const text=file.toString('utf8'), sha256=createHash('sha256').update(file).digest('hex');
  const all=tokens.map(token=>{
    const at=text.indexOf(token);
    assert(at>=0,name+' missing '+token);
    return {token,line:text.slice(0,at).split('\n').length};
  });
  records.push({name,sha256,all});
}
assert.equal([...driver.matchAll(/\.invoke\(/g)].length,1);
assert(driver.includes("assert(readMethods.has(name),'Only allowlisted observation RPC');await guard();return app.invoke(name,...args)"));
assert(driver.includes("return app.cdp('Input.'+name,payload)"));
for(const writeApi of ['botGroup.send','botWorks.createDraft','botWorks.prepare','botWorks.accept','botWorks.startPlanning']){
  assert(!driver.includes(writeApi),writeApi+' must stay UI-only in driver');
}
assert(!/\.\s*(?:bringToFront|setWindowBounds|activateTarget)\s*\(/.test(driver));
writeFileSync(output,JSON.stringify({files:records,source,currentSelectorMatches:records.reduce((n,r)=>n+r.all.length,0),
  observedRpcAllowlistOnly:true,DOMBusinessMutation:false,applicationLaunched:false,privateDatabaseOpened:false},null,2)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({staticFiles:records.length,selectorContracts:records.reduce((n,r)=>n+r.all.length,0)}));
