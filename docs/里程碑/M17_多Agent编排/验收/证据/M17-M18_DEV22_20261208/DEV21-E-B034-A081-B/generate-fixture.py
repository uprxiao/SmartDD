from pathlib import Path
import hashlib,json
D=Path(__file__).resolve().parent
assert D.name=='DEV21-E-B034-A081-B' and str(D).startswith('/private/tmp/willyou-bot-development.')
S=D.parent/'DEV21-source'; O=S/'src/main/core/bots/plan-service.test.ts'; P=D/'fixture-source/src/main/core/bots/plan-service.test.ts'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(O)==sha(P)==json.loads((D/'source-precheck.json').read_text())['fixtureOriginalTestSHA256']
s=O.read_text()
initial=s[:s.index("describe('DEV-03 dynamic")]; helpers=s[s.index('function deferredPlan('):s.index("describe('DEV-03B governed")]
# Only adapt the original controlled-native fixture to permanent physical data and independent projects;
# keep original service helpers and all proof/quality checks. No production source file is changed.
initial=initial.replace("import { randomUUID } from 'node:crypto';", "import { randomUUID,createHash } from 'node:crypto';")
initial=initial.replace('existsSync,readFileSync }','existsSync,readFileSync,readdirSync,lstatSync }')
initial=initial.replace("import { join } from 'node:path';", "import { join,relative,isAbsolute } from 'node:path';")
initial=initial.replace("import { AgentStore } from '../agent/agent-store';", "import { AgentStore } from '../agent/agent-store';\nimport {GitWorkspaces,runWorkspaceCommand} from '../agent/git-workspaces';")
start=initial.index('function fixture('); start_work=initial.index('  const draft=works.createDraft',start)
initial=initial[:start]+'''const own=realpathSync(process.env.WY_DEV21_ROOT!);
if(!own.endsWith('/DEV21-E-B034-A081-B')||!own.startsWith('/private/tmp/willyou-bot-development.'))throw Error('exact exclusive private fixture root required');
const privateRoot=join(own,'private-data'),home=join(own,'app-home'),hooks=join(own,'empty-git-hooks');
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const inside=(r:string,p:string)=>{const x=relative(r,p);return !isAbsolute(x)&&x!=='..'&&!x.startsWith('../')};
const gitEnv={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_SYSTEM:'/dev/null',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_CONFIG_COUNT:'0'};
function git(cwd:string,...args:string[]){if(!inside(own,realpathSync(cwd)))throw Error('private Git only');return execFileSync('/usr/bin/git',args,{cwd,env:gitEnv,encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024}).trim();}
function fixture({unconfirmed=false,officialMethod=false,shared}:{unconfirmed?:boolean;officialMethod?:boolean;shared?:any}={}){
  const root=privateRoot,dir=join(root,'project-P1'),otherDir=join(root,'project-P2');
  const projectId=shared?.scope.projectId??randomUUID(),otherProjectId=shared?.other.projectId??randomUUID(),dirId=shared?.work.directoryId??randomUUID(),otherDirId=shared?.otherDirId??randomUUID();
  if(!shared){if(existsSync(root)||!existsSync(home)||!existsSync(hooks))throw Error('new actual physical private root only');mkdirSync(root,{mode:0o700});mkdirSync(dir);mkdirSync(otherDir);}
  const db:Database.Database=shared?.db??new Database(join(root,'smartdd.db'));
  if(!shared){dbs.push(db);db.pragma('foreign_keys=ON');runBundledMigrations(db);
    const project=db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)');project.run(projectId,'B034 Git 原封存项目 P1',1,2);project.run(otherProjectId,'B034 Git 独立项目 P2',1,2);
    db.exec("INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('profile','No real model — controlled native fixture','codex',1,2),('wrong-profile','Other controlled fixture','codex',1,2);");
    const d=db.prepare('INSERT INTO project_dirs(id,project_id,path,label,is_default,created_at,updated_at) VALUES(?,?,?,?,?,?,?)');d.run(dirId,projectId,dir,'原私有 Git 主目录',1,1,2);d.run(otherDirId,otherProjectId,otherDir,'第二独立项目目录',1,1,2);
  }
  const methodStore=shared?.methodStore??(officialMethod?new OfficialBotMethods(db,root):undefined);if(!shared)methodStore?.install();
  const time=()=>timestamp,works:BotWorkService=shared?.works??new BotWorkService(db,join(root,'bot-work-content'),{now:time,monotonic:()=>1000000});
  const bots=new BotConfigurationService(db,join(root,'bot-content'),{now:time,officialMethodAvailable:id=>methodStore?.status(id)?.available===true});
  const teams:BotTeamService=shared?.teams??new BotTeamService(bots,time,undefined,works.clock);
  const configuration:BotConfigInput={name:'Fixture',description:'Synthetic model fixture only',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'profile',model:'sample',effort:'high'},skills:[],soul:'仅已确认目标',scope:'仅已授权输入',sop:'按证据核验'};
  let team:ReturnType<BotTeamService['getTeam']>,other:ReturnType<BotTeamService['getTeam']>;
  if(shared){team=teams.getTeam({projectId,teamId:shared.team.id});other=teams.getTeam({projectId:otherProjectId,teamId:shared.other.id});}
  else{
    const templates=['lead','author','reviewer','tester'].map(roleKey=>bots.createTemplate({config:{...configuration,name:'本地夹具 '+roleKey,roleKeys:[roleKey],skills:roleKey==='author'&&methodStore?['grilling','code-review'].map(key=>({kind:'catalog' as const,capabilityId:methodStore.officialId(key)})):[]}}));
    const slots=templates.map(t=>({slotId:randomUUID(),templateId:t.id,templateRevisionId:t.revision.id}));
    team=teams.createTeam({projectId,name:'B034 Git 原工作团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
    other=teams.createTeam({projectId:otherProjectId,name:'B034 Git 第二独立团队',source:{kind:'custom',slots,leadSlotId:slots[0].slotId}});
  }
  const member=(role:string)=>{const m=team.members.find(m=>m.revision.config.roleKeys.includes(role));if(!m)throw Error('member missing');return m;};
  const leader=member('lead'),author=member('author'),reviewer=member('reviewer'),tester=member('tester');
'''+initial[start_work:]
# Adapt only fixture-specific identifiers and init paths.
start=initial.index('  const draft=works.createDraft'); tail=initial[start:]
tail=tail.replace("projectId:'project'","projectId").replace("directoryId:'dir'","directoryId:dirId").replace("clientRequestId:'new actual goal'","clientRequestId:randomUUID()")
tail=tail.replace("title:'Structured acceptance'","title:shared?'B034 已撤权 Work B':'B034 历史成果 Work A'")
tail=tail.replace("const store=new AgentStore(db);", "const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')});")
tail=tail.replace("function live(member:Member,profileId='profile',parentTaskId?:string){", "function live(member:Member,profileId='profile',parentTaskId?:string,existingTaskId?:string,actualCwd=dir){")
tail=tail.replace("const taskId=store.createTask({projectId,dirId:'dir',cwd:dir,", "const taskId=existingTaskId??store.createTask({projectId,dirId,cwd:actualCwd,")
tail=tail.replace("cwd_identity:dir", "cwd_identity:actualCwd").replace("owner:{instanceId:'fixture-only',pid:1,startedAt:null}","owner:{instanceId:'fixture-only',pid:process.pid,startedAt:null}").replace("store.attachRunProcess(runId,taskId,1234,null)","store.attachRunProcess(runId,taskId,process.pid,null)")
tail=tail.replace("return {methodStore,root,dir,db,works", "return {methodStore,root,dir,otherDir,otherDirId,projectId,otherProjectId,dirId,db,works")
initial=initial[:start]+tail
assert "existingTaskId??store.createTask" in initial and "dirId:'dir'" not in tail and "projectId:'project'" not in tail
helpers=helpers.replace("gitFlow=false,deferredFlow=false}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean}={})){", "gitFlow=false,deferredFlow=false,shared}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;shared?:any}={})){" ) if False else helpers
old="function executionFixture({withReview=true,officialMethod=false,gitFlow=false,deferredFlow=false}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean}={}){\n  const f=fixture({officialMethod});"
new="function executionFixture({withReview=true,officialMethod=false,gitFlow=false,deferredFlow=false,shared}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;shared?:any}={}){\n  const f=fixture({officialMethod,shared});"
assert old in helpers; helpers=helpers.replace(old,new)
helpers=helpers.replace("join(f.root,'work-content')","join(f.root,'bot-work-content')")
old="  function childFor(attemptId:string,member:Member,previous?:Child):Child{"
new="  async function childFor(attemptId:string,member:Member,previous?:Child,prepareChild?:(id:string)=>Promise<string>):Promise<Child>{"
assert old in helpers;helpers=helpers.replace(old,new)
old="      const live=f.live(member,'profile',f.actor.taskId);"
new='''      let live:ReturnType<typeof f.live>;
      if(prepareChild){
        const id=f.store.createTask({projectId:f.projectId,dirId:f.dirId,cwd:f.dir,title:'Controlled local M14 Git author',parentTaskId:f.actor.taskId,selection:{driverId:'codex-app-server',profileId:'profile',tier:'ask'}});
        const actualCwd=await prepareChild(id);
        // Same persisted association as production DelegationService after
        // actual GitWorkspaces.create. Synthetic native carrier is not run.
        expect(f.db.prepare('UPDATE tasks SET cwd=? WHERE id=?').run(actualCwd,id).changes).toBe(1);
        live=f.live(member,'profile',f.actor.taskId,id,actualCwd);
      }else live=f.live(member,'profile',f.actor.taskId);'''
assert old in helpers;helpers=helpers.replace(old,new)
content=initial+helpers+(D/'fixture-body.ts.txt').read_text()
f=D/'fixture-source/src/main/core/bots/dev21-historical-artifact-fixture.test.ts'; assert not f.exists(); f.write_text(content); (D/'fixture-source-evidence.test.ts').write_text(content)
print('fixture source',sha(f),'parent original',sha(O))
