import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { existsSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,realpathSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';
import { expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { BotContentStore } from './content-store';
import { BotConfigurationService } from './configuration-service';
import { BotTeamService } from './team-service';
import { BotWorkService } from './work-service';

const sha=(x:Buffer|string)=>createHash('sha256').update(x).digest('hex');
it('A087 actual stage-only fsynced bytes on live owned child; SIGKILL before final link; new actual process validates no committed read and preserves unknown',async()=>{
  const D=realpathSync(process.env.WY_A087_ROOT!);
  const evidence=join(D,'evidence'),root=join(D,'physical-work'),dbPath=join(root,'state.sqlite'),project=join(root,'project');
  mkdirSync(root);mkdirSync(project);
  const db=new Database(dbPath);
  const actualRoot=join(root,'work-content');
  const require=createRequire(import.meta.url);
  const esbuild=createRequire(require.resolve('vite/package.json'))('esbuild');
  const bundle=join(evidence,'content-store-compiled.cjs');
  const source=resolve('src/main/core/bots/content-store.ts');
  esbuild.buildSync({entryPoints:[source],bundle:true,platform:'node',format:'cjs',outfile:bundle,alias:{'@shared':resolve('src/shared')}});
  const runtime=require('electron'),worker=join(D,'stage-worker.cjs'),payload=Buffer.from('A087 private stage-only immutable bytes\n普通本地样例。','utf8');
  const commandLog:unknown[]=[];
  const children:ReturnType<typeof spawn>[]=[];
  const observations:Record<string,unknown>={};
  function launch(mode:string,q:string){
    const args=[worker,mode,q];
    const child=spawn(runtime,args,{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','pipe','pipe']});
    children.push(child);
    let stdout='',stderr='';child.stdout!.on('data',b=>stdout+=b);child.stderr!.on('data',b=>stderr+=b);
    const complete=new Promise<{code:number|null;signal:string|null;error?:string}>(done=>{
      child.once('error',err=>done({code:null,signal:null,error:String(err)}));
      child.once('close',(code,signal)=>done({code,signal}));
    }).then(v=>{commandLog.push({mode,command:[runtime,...args],pid:child.pid,...v,stdout,stderr});writeFileSync(join(evidence,'child-commands.json'),JSON.stringify(commandLog,null,2));return v});
    return {child,complete};
  }
  try{
    db.pragma('foreign_keys=ON');db.pragma('journal_mode=WAL');const migrations=runBundledMigrations(db);
    db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('a087-project','A087 isolated project',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('a087-reference','Unused local fixture reference','codex',1,2);");
    db.prepare("INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)").run('a087-dir','a087-project',project,1,2);
    const works=new BotWorkService(db,actualRoot);
    const bots=new BotConfigurationService(db,join(root,'config-content'),{now:()=>1796652000000});
    const teams=new BotTeamService(bots,()=>1796652000000,undefined,works.clock);
    const template=bots.createTemplate({config:{name:'A087 owner-only local role',description:'No model or native actor executed',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:'a087-reference',model:'fixture-not-used',effort:'high'},skills:[],soul:'普通合法本地测试',scope:'仅自建目录',sop:'不运行外部模型'}});
    const team=teams.createTeam({projectId:'a087-project',name:'A087 own private team',source:{kind:'custom',slots:[{slotId:'11641f5a-5480-4146-87d5-63e5b1a8290a',templateId:template.id,templateRevisionId:template.revision.id}],leadSlotId:'11641f5a-5480-4146-87d5-63e5b1a8290a'}});
    const scope={projectId:'a087-project',teamId:team.id,origin:{kind:'group',groupId:team.groupId}};
    const work=works.createDraft({...scope,clientRequestId:'A087-real-private-original-work',directoryId:'a087-dir',requirement:{title:'Stable original Work',markdown:'原真实已提交需求，stage断点不得改写。',workTypeId:null,attachments:[]}});
    const owner={kind:'work' as const,id:work.id,projectId:work.projectId};
    const baselineRow=db.prepare("SELECT id,digest,bytes FROM bot_content_objects WHERE owner_id=? AND content_kind='requirement'").get(work.id) as {id:string;digest:string;bytes:number};
    const content=new BotContentStore(db,actualRoot);
    const baselineBytes=content.read(owner,'requirement',baselineRow);
    const q={db:dbPath,root:actualRoot,bundle,databaseModule:require.resolve('better-sqlite3'),owner,payload:payload.toString('hex'),baseline:{ref:baselineRow,bytes:baselineBytes.toString('hex')},marker:join(evidence,'stage-marker.json'),restartObservation:join(evidence,'restart-observation.json')};
    const argument=join(evidence,'stage-input.json');writeFileSync(argument,JSON.stringify(q,null,2));
    observations.baseline={work:work.id,requirement:work.requirement.id,bytesSha:sha(baselineBytes),migrations:migrations.length,dbPath,owner,workRow:db.prepare('SELECT id,state,current_revision_id FROM bot_works WHERE id=?').get(work.id)};
    const interrupt=launch('interrupt-before-final-link',argument);
    const deadline=Date.now()+6000;
    while(!existsSync(q.marker)&&interrupt.child.exitCode===null&&Date.now()<deadline)await delay(25);
    expect(existsSync(q.marker)).toBe(true);
    const marker=JSON.parse(readFileSync(q.marker,'utf8'));
    expect(marker.pid).toBe(interrupt.child.pid);
    expect(marker.observedBytes).toBe(q.payload);
    expect(existsSync(marker.stage)).toBe(true);expect(existsSync(marker.destination)).toBe(false);
    const op=db.prepare("SELECT state,id,manifest_json FROM bot_content_operations WHERE owner_id=? AND state='prepared'").get(work.id) as {state:string;id:string;manifest_json:string};
    expect(op.state).toBe('prepared');
    const prepared=JSON.parse(op.manifest_json);
    expect(prepared.owner).toEqual(owner);expect(sha(readFileSync(marker.stage))).toBe(prepared.objects[0].ref.digest);
    expect(prepared.objects[0].ref.digest).toBe(sha(payload));
    expect(db.prepare('SELECT count(*) FROM bot_content_objects WHERE operation_id=?').pluck().get(op.id)).toBe(0);
    expect(()=>content.read(owner,'artifact',prepared.objects[0].ref)).toThrow('提交');
    copyFileSync(marker.stage,join(evidence,'stage-observed-original.bin'));
    observations.beforeInterrupt={marker,op,stageSha:sha(payload),registeredCount:0,actualChild:interrupt.child.pid};
    expect(interrupt.child.kill('SIGKILL')).toBe(true);
    const ended=await interrupt.complete;
    expect(ended.code).toBe(null);expect(ended.signal).toBe('SIGKILL');
    observations.interruption=ended;
    expect(existsSync(marker.stage)).toBe(true);expect(existsSync(marker.destination)).toBe(false);
    const restartArgument=join(evidence,'restart-input.json');
    writeFileSync(restartArgument,JSON.stringify({...q,operation:op.id},null,2));
    const restart=launch('restart-check',restartArgument);const restarted=await restart.complete;
    expect(restarted).toEqual({code:0,signal:null});expect(restart.child.pid).not.toBe(interrupt.child.pid);
    expect(existsSync(q.restartObservation)).toBe(true);
    observations.restart=JSON.parse(readFileSync(q.restartObservation,'utf8'));
    // The original work pointer, original committed requirement, and all counts
    // must be unaffected by an unregistered stage operation or a failed registration.
    const afterRestart=works.getWork({...scope,workId:work.id});
    expect(afterRestart.requirement.id).toBe(work.requirement.id);
    expect(content.read(owner,'requirement',baselineRow)).toEqual(baselineBytes);
    expect(db.prepare("SELECT count(*) FROM bot_work_runs").pluck().get()).toBe(0);
    expect(db.prepare("SELECT count(*) FROM agent_tasks").pluck().get()).toBe(0);
    expect(db.prepare("SELECT count(*) FROM bot_artifact_versions").pluck().get()).toBe(0);
    expect(content.recoverAborted(['work'])).toEqual([]);expect(existsSync(marker.stage)).toBe(true);
    observations.preservedUnknown={stageSha:sha(readFileSync(marker.stage)),exactState:db.prepare("SELECT state FROM bot_content_operations WHERE id=?").pluck().get(op.id),originalWork:afterRestart.id,originalRequirement:afterRestart.requirement.id,runCount:0,agentTaskCount:0,artifactVersionCount:0};
    // After this fixture has positively confirmed its own exact child died
    // before the final link, release only that known aborted operation.
    content.abort(op.id);
    expect(existsSync(marker.stage)).toBe(false);expect(existsSync(marker.destination)).toBe(false);
    expect(db.prepare('SELECT state FROM bot_content_operations WHERE id=?').pluck().get(op.id)).toBe('aborted');
    expect(content.recoverAborted(['work'])).toEqual([{id:op.id,removed:0,retained:[]}]);
    expect(content.read(owner,'requirement',baselineRow)).toEqual(baselineBytes);
    observations.confirmedAbort={operation:op.id,stageRemoved:true,noFinalObject:true,baselineSha:sha(content.read(owner,'requirement',baselineRow))};
    expect(db.pragma('foreign_key_check')).toEqual([]);
    observations.pass=true;
  }finally{
    for(const child of children)if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');}
    db.close();
    writeFileSync(join(evidence,'observations.json'),JSON.stringify(observations,null,2));
  }
},20000);
