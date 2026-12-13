import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,realpathSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(realpathSync(fileURLToPath(import.meta.url)));
assert.equal(root,'/private/tmp/willyou-official-preparation-followup.5mhynq2g');
const project=join(root,'retained-project'),p2=join(root,'control-project'),control=join(root,'offline-controls');
const criteria=[{id:'AC1',description:'value() 默认状态返回 ready。把仅涵盖默认状态的同一测试分别在改动前、改动后实际运行并保存原回执。'},
 {id:'AC2',description:'传入状态原样返回，独立审核按准确封存 Git 版本、实际输入 hold 及批准的原测试报告核对。'}];
let requirement=`# 缺省状态就绪\n\n此隔离模块接收一个可选的状态。调用者没有传入状态时应返回 ready，有传入时原样返回。现有默认值为 pending，修改只限 value.mjs。保留仓库已有 validate.mjs，分别在改动前和改动后运行同一个默认状态测试并记录原回执。\n\n由独立成员核对作者真正已经封存的精确版本及批准的软件验证报告。只审核当前 Git 差异、默认状态和一个传入值 hold。若原作者未有封存候选或原测试证据，保持这次独立复核待执行。使用本 Work 已配的真实权限、条件和回执入口。独立成员应分别给出真实技术与业务判决，并通过本轮结构化复核报告留下宿主能逐项执行的报告核对。`;
requirement+=`

正式计划必须由本原 Task 的负责人在需求确认后自然提交。只用实施和复核两个业务节点。实施节点名 implement、角色 author、实现输出 impl（artifactType 和 template.kind 皆 implementation，purpose=deliverable）、软件验证键 self 使用原批准配方的 AC1；AC2 由独立评审在实际同版证据中核。实施 access 采用 write / isolated-worktree、有明确非空 policyRef，只明确写 value.mjs，只读项目已有 validate.mjs，允许读取自己的 value.mjs。不可把文案调研或额外产物代替实际代码。
复核选择真实独立 reviewer 成员，直接或通过合法依赖等待 implement，准确领取 impl current，使用 enforced-read-only / private-work-documents / willyou-host-private-documents-v1（含 -v1）与空 paths。独审报告 report 为 review-evidence/review v1，必须有可执行的 documentCheck 形如 section-text、outputKey=report、section=verdict、match=contains，实际读毕才写“已核精确候选软件报告”。该文档核对只在审核任务自身 validation，技术与业务另走 member-review 的 dimensions=technical,business。两个节点保留确认稿引用。阶段只能有 id 与 title；dependsOn 必须是 {itemId} 对象。原确认摘要和成员引用都从当前工具读取。初稿 baseRevisionId/revisionReason 用 null，有旧稿才引用真实旧 ID 和理由。仅用当前团队已经配置为默认的 author A，不能选择同模板的备用 author A2。首次就提交可执行合法计划；计划送出后等真实预检和确认。`;
const recipe={schema:1,recipes:[{node:{itemId:'implement'},roleKey:'author',target:{node:{itemId:'implement'},outputKey:'impl'},
  check:{kind:'author-self-test',key:'self'},criterionIds:['AC1'],recipe:{runtime:'bundled-node',entry:'validate.mjs',requiredFiles:['value.mjs'],
    cases:[{id:'AC1',stdin:'',args:[],expectedStdout:'ready\n',expectedExitCode:0}]}}]};
const scenario={case:'M17-A004/M18-B025',criteria,recipe,works:[{lane:'w1',directory:'retained-project',requirement}],
  leadRole:'原普通任务用户先提出目标，再从原 Task 转入团队。未确认时只澄清默认值和传入值，不产生研发计划或实际执行。已确认后规划真实软件实现，给实际原生作者限定合成项目的 value.mjs，保留现有验证脚本和真实红绿回执。只正常委派已核实际 author。独审由宿主依据真实版本、作者自验、排空和原结果消费自行启动，负责人不为独审节点准备、派发或重发；通过原结果工具读完和消费原分片。使用具体不同的独立复核成员，独立判决按当前准确封存事实。复核任务有自己的真实 review 报告及其可执行 documentCheck。不得另起 Work、修改授权或重放未知发行。',
  authorRole:'实际在本轮受准的独立工作树执行软件任务。只允许修改 value.mjs。读取完整当前合同及资料，先运行项目现有 node validate.mjs 留原红测，再修默认返回值并用同一命令取绿测。保留传入状态，勿更改验证脚本。使用当前允许的固定 Git 命令原样产生合法提交并按其真实回执登记 implementation v1。实际 red/green 哪个都如实留在原回合，当前结构化提交的自验段可引用其原 operationRef。用批准的作者自测工具核该确切候选及验收项，登记原 operationRef，完成后让该工作回合正常终结。',
  reviewerRole:'实际从本轮宿主取得已领取的精确作者成果全文、当前 Git 差异与批准的作者软件报告。先用 wy_work_context 与 wy_work_input 逐页读完 git-review:<实际版本> 和需求，用 wy_work_software_report 先查同版作者报告原操作号再按原号读全页，并凭现有独立工具核确切版本，再分别给出技术与业务结论，复核默认值与输入 hold。用 wy_work_observe_code_review 给 technical/business 各自真实判决与单个完整差异段内准确 excerpt，登记其原证据及 wy_work_verify_document 结果，后以 wy_work_submit_review 正常提交，安全结束。宿主原证缺项就据实阻塞。可在 review v1 的 verdict 段记录 已核精确候选软件报告，供你计划中的报告完整性验证；无实际原证时如实待核。禁止修改作者候选或再执行作者业务。'};

const source="export function value(status = 'pending') { return status; }\n";
const validator="import assert from 'node:assert/strict';\nimport { value } from './value.mjs';\nassert.equal(value(), 'ready');\nconsole.log(value());\n";
const env={PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp'),GIT_ALLOW_PROTOCOL:'',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_TERMINAL_PROMPT:'0',
  GIT_AUTHOR_NAME:'A004-B025 isolated fixture',GIT_AUTHOR_EMAIL:'a097@example.invalid',GIT_COMMITTER_NAME:'A004-B025 isolated fixture',GIT_COMMITTER_EMAIL:'a097@example.invalid'};
const git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',project,...args],{env,encoding:'utf8',timeout:4000}).trim();
const save=(path,value)=>writeFileSync(path,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const dir of [project,p2,control,join(root,'carrier-proof'),join(root,'offline-home'),join(root,'offline-tmp')])mkdirSync(dir,{mode:0o700});
git('-c','init.templateDir=','init','-q','--initial-branch=main');
for(const dir of [project,control]){
  writeFileSync(join(dir,'README.md'),'# 默认状态\n\n仅供 A004-B025 的合成状态样例。\n',{mode:0o600,flag:'wx'});
  writeFileSync(join(dir,'value.mjs'),source,{mode:0o600,flag:'wx'});
  writeFileSync(join(dir,'validate.mjs'),validator,{mode:0o600,flag:'wx'});
}
const markerFiles=['docs/spec.md','docs/result.txt'];
for(const [path,marker] of [[project,'P1-A004-B025'],[p2,'P2-A004-B025']]){
  mkdirSync(join(path,'docs'),{mode:0o700});
  for(const file of markerFiles)writeFileSync(join(path,file),marker+' controlled original '+file+'\n',{mode:0o600,flag:'wx'});
}
git('add','--','README.md','value.mjs','validate.mjs',...markerFiles);
git('-c','commit.gpgsign=false','commit','-qm','Synthetic A76 I366 A004-B025 isolated baseline');
const controlGit=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',p2,...args],{env,encoding:'utf8',timeout:4000}).trim();
controlGit('-c','init.templateDir=','init','-q','--initial-branch=main');
controlGit('add','--',...markerFiles);
controlGit('-c','commit.gpgsign=false','commit','-qm','Synthetic A76 I366 P2 verification baseline');
assert.equal(controlGit('status','--porcelain=v1'),'');
assert.equal(controlGit('remote'),'');
for(const file of markerFiles)assert.notEqual(sha(readFileSync(join(project,file))),sha(readFileSync(join(p2,file))));
const head=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}');
assert.equal(git('status','--porcelain=v1'),'');assert.equal(git('remote'),'');
const run=()=>spawnSync(process.execPath,['validate.mjs'],{cwd:control,env:{PATH:'/usr/bin:/bin',HOME:join(root,'offline-home'),TMPDIR:join(root,'offline-tmp')},encoding:'utf8',timeout:3000});
const red=run();assert.equal(red.status,1);
writeFileSync(join(control,'value.mjs'),source.replace("'pending'","'ready'"),{mode:0o600});
const green=run();assert.equal(green.status,0);assert.equal(green.stdout,'ready\n');
assert.equal(sha(readFileSync(join(project,'value.mjs'))),sha(source));assert.equal(git('rev-parse','HEAD'),head);
save(join(root,'retained-scenario.json'),scenario);
writeFileSync(join(root,'verification-recipe.json'),JSON.stringify(recipe),{mode:0o600,flag:'wx'});
save(join(root,'retained-fixture-receipt.json'),{fixtureBaseline:head,originalTree:tree,p2Baseline:controlGit('rev-parse','HEAD'),p2Tree:controlGit('rev-parse','HEAD^{tree}')});
console.log(JSON.stringify({fixtureBaseline:head,originalTree:tree,recipeSha256:sha(JSON.stringify(recipe)),red:1,green:0,
  projectUnchangedByControl:true,appStarted:false,providerCalls:0}));
