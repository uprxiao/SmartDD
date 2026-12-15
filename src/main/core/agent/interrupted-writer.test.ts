import Database from 'better-sqlite3';
import {mkdirSync,mkdtempSync,realpathSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {observeInterruptedWriter} from './interrupted-writer';

it('A059 joins final children with host samples and rejects stale or incomplete exit receipts',()=>{
  const dir=mkdtempSync(join(realpathSync(tmpdir()),'wy-i509-'));
  const db=new Database(join(dir,'smartdd.db'));
  try{
    const directory='turn-Abc123',folder=join(dir,'bot-native-workers',directory);
    mkdirSync(folder,{recursive:true,mode:0o700});
    const file=join(folder,'exit.json');
    writeFileSync(file,'',{mode:0o600});
    const {dev,ino}=statSync(file,{bigint:true});
    const receipt={directory,dev:String(dev),ino:String(ino)};
    const scope={workId:'work',workRunId:'wr',attemptId:'attempt',taskId:'task',runId:'run',turnId:'turn',bindingId:'binding',generation:1};
    const launch={workerId:'4402dcfb-ae8a-4f99-a9cc-c39a704146fd',taskId:'task',runId:'run',turnId:'turn',
      bindingId:'binding',generation:1,preparation:'a'.repeat(64),permitDigest:'b'.repeat(64)};
    const [root,old,last]=[11,12,13].map(pid=>({pid,startedAt:'darwin-proc-v1:123:'+pid}));
    db.exec('CREATE TABLE bot_work_events(seq INTEGER PRIMARY KEY,work_id,work_run_id,causation_id,authority,kind,payload_json)');
    const add=(kind:string,payload:unknown)=>db.prepare("INSERT INTO bot_work_events VALUES(NULL,'work','wr','attempt','host',?,?)")
      .run('native-git-author-worker-'+kind,JSON.stringify(payload));
    add('armed',launch);
    add('attached',{...launch,root,receipt});
    add('descendants',{...launch,root,descendants:[old]});
    const inspect=(live=0)=>observeInterruptedWriter(db,scope,{read:()=>null,state:p=>p.pid===live?'running':'stopped',
      ownedGroup:()=>({state:'stopped',processes:[]})});
    const record={schema:1,exitCode:0,root,descendants:[last]};
    const save=(value:unknown)=>writeFileSync(file,JSON.stringify(value)+'\n',{mode:0o600});
    expect(inspect()).toBeNull();
    for(const invalid of [{root:old},{exitCode:1},{descendants:[]},{descendants:[last,last]},{descendants:[root]}]){
      save({...record,...invalid});
      expect(inspect()).toBeNull();
    }
    save(record);
    expect(inspect()).toMatchObject({verifiedExit:true,root,descendants:[old,last]});
    for(const id of [root,old,last])expect(inspect(id.pid)).toBeNull();
    renameSync(file,file+'.old');
    save(record);
    expect(inspect()).toBeNull();
  }finally{db.close();rmSync(dir,{recursive:true});}
});
