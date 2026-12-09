from pathlib import Path
import hashlib,sys
root=Path(sys.argv[1]); source=root/'source/src/main/core/bots/plan-service.test.ts'; orig=source.read_text()
header=orig[:orig.index('const dbs:')]
header=header.replace("import { join } from 'node:path';","import { join,relative,isAbsolute } from 'node:path';\nimport { statSync } from 'node:fs';")
header=header.replace("import { GitWorkspaces } from '../agent/git-workspaces';","import { GitWorkspaces,runWorkspaceCommand } from '../agent/git-workspaces';\nimport { cleanupGitArgs,cleanupGitEnv } from '../agent/registered-workspace-cleanup';")
fixture=orig[orig.index('const timestamp='):orig.index("describe('DEV-03 dynamic plan")]
helpers=orig[orig.index('function deferredPlan('):orig.index("describe('DEV-03B governed handoff")]
# Only test-side plan factory extension, not a production alteration. Existing
# actual SQLite/M14 controlled carrier remains identical otherwise.
old="singleLeadArtifactType='document'}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string}={})"
new="singleLeadArtifactType='document',documentOverride}:{withReview?:boolean;officialMethod?:boolean;gitFlow?:boolean;deferredFlow?:boolean;documentFlow?:boolean;textCandidateFlow?:boolean;independentDocumentFlow?:boolean;singleLead?:boolean;singleLeadPolicy?:boolean;singleLeadArtifactType?:string;documentOverride?:(f:ReturnType<typeof fixture>)=>PlanInput}={})"
assert helpers.count(old)==1
helpers=helpers.replace(old,new)
old='const checked=f.submit(deferredFlow?deferredPlan(f).document:';new='const checked=f.submit(documentOverride?documentOverride(f):deferredFlow?deferredPlan(f).document:'
assert helpers.count(old)==1;helpers=helpers.replace(old,new)
# Optional environment-bound evidence for this private test. A portable
# regression can replace this setup with standard private temp-dir cleanup.
setup='''const dbs:Database.Database[]=[],roots:string[]=[];
const evidenceDir=process.env.WY_DEV106_EVIDENCE_DIR;
if(!evidenceDir||!existsSync(evidenceDir)||realpathSync(evidenceDir)!==evidenceDir||!evidenceDir.startsWith('/private/tmp/willyou-dev106-git-scope-'))throw Error('DEV106 requires its isolated evidence directory');
const sha=(bytes:Buffer|string)=>createHash('sha256').update(bytes).digest('hex');
const local=(outer:string,inner:string)=>{const rel=relative(outer,inner);return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('../'));};
function save(name:string,data:unknown){writeFileSync(join(evidenceDir!,name+'.json'),JSON.stringify(data,null,2)+'\\n',{flag:'wx'});}
let closed=0;
afterEach(()=>{
  const closedFacts:unknown[]=[];const all=dbs.splice(0),dirs=roots.splice(0);
  try{
    for(const [i,db] of all.entries()){
      const root=realpathSync(dirs[i]),path=join(root,'state.sqlite');
      const activeRows=db.open?{
        controlledOpenRuns:Number(db.prepare("SELECT count(*) FROM capability_runs WHERE state IN ('preparing','prepared','active','stopping')").pluck().get()),
        controlledUnknownTurns:Number(db.prepare("SELECT count(*) FROM agent_turns WHERE status='unknown'").pluck().get()),
        controlledUnsettledAttempts:Number(db.prepare("SELECT count(*) FROM bot_execution_attempts WHERE settled_at IS NULL").pluck().get()),
        artifacts:Number(db.prepare('SELECT count(*) FROM bot_artifact_versions').pluck().get()),
      }:null;
      if(db.open)db.close();
      const s=statSync(path,{bigint:true});
      closedFacts.push({root,path,device:String(s.dev),inode:String(s.ino),size:String(s.size),sha256:sha(readFileSync(path)),closed:!db.open,
        sidecars:['-wal','-shm','-journal'].map(suffix=>({suffix,exists:existsSync(path+suffix)})),activeRows});
    }
  }finally{for(const db of all)if(db.open)db.close();}
  save('fixture-close-'+(++closed),{workerPid:process.pid,controlledFixture:true,noApp:true,noNative:true,externalCalls:0,closedAt:new Date().toISOString(),closedFacts});
});
'''
append=(root/'driver/new-tests.ts').read_text()
newfile=header+setup+fixture+helpers+'\n'+append
out=root/'source/src/main/core/bots/dev106-git-candidate-scope.test.ts';assert not out.exists();out.write_text(newfile)
print(out,hashlib.sha256(out.read_bytes()).hexdigest(),len(newfile.splitlines()))
