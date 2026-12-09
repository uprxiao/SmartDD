// P0-4/P0-5. Frozen D21 oracle, real SQLite ABI, exact archived Git blobs. No model calls.
import {existsSync,mkdirSync,readFileSync,writeFileSync,realpathSync,readdirSync,cpSync,mkdtempSync,lstatSync} from 'node:fs';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {GIT,makeReviewPolicy,runReviewSnapshot,PYTHON,PYTHON_VERSION,ensurePinnedPythonBin} from './runtime-policy.mjs';
const root=realpathSync(process.argv[2]),d21=path.resolve(import.meta.dirname,'../../D21'),repo=path.resolve(import.meta.dirname,'../../../../../../..'),arch=path.resolve(d21,'../../../验收/证据/D21_Bot团队自主研发_20261204');
if(!root.startsWith('/private/tmp/willyou-d22-'))throw Error('private root required');
const E=path.join(root,'environment-evidence');mkdirSync(E,{recursive:true});
const hash=(b)=>createHash('sha256').update(b).digest('hex');
const o=path.join(d21,'oracle');
const envBase={PATH:ensurePinnedPythonBin(root)+':/Library/Developer/CommandLineTools/usr/bin:/usr/bin:/bin',HOME:path.join(root,'home'),TMPDIR:path.join(root,'tmp')+'/',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',PYTHONDONTWRITEBYTECODE:'1',PYTHONNOUSERSITE:'1',LANG:'en_US.UTF-8'};
for(const p of [envBase.HOME,envBase.TMPDIR])mkdirSync(p,{recursive:true});
const run=(exe,args,cwd,env=envBase)=>{const p=spawnSync(exe,args,{cwd,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});return {status:p.status,signal:p.signal,error:p.error?String(p.error.message).slice(0,1000):null,stdout:p.stdout??'',stderr:p.stderr??''}};
const git=(cwd,...args)=>{const p=run(GIT,args,cwd);if(p.status!==0)throw Error('git '+args[0]+' failed '+p.stderr);return p.stdout.trim();};
const result={nativeModelTurns:0,checks:[],scope:'No prior database/project/session reuse; read-only archive bytes from prior evidence; new temp fixtures only'};
const save=()=>writeFileSync(path.join(E,'environment-preflight.json'),JSON.stringify(result,null,2)+'\n');
const check=(id,pass,facts)=>{result.checks.push({id,pass,...facts});save();if(!pass)throw Error(id+' failed')};
try{
 const manifest=readFileSync(path.join(d21,'frozen-business-SHA256SUMS.txt'),'utf8');
 const frozen=manifest.trim().split('\n').map(s=>{const [expected,file]=s.trim().split(/\s+/,2),actual=hash(readFileSync(path.join(d21,file)));return {file,expected,actual,pass:actual===expected}});
 check('FROZEN',frozen.length===4&&frozen.every(r=>r.pass),{frozen});
 const expectedPython=run(PYTHON,['--version'],repo);const actualPython=run('/bin/sh',['-c','command -v python3; python3 --version; command -v git'],repo);
 check('FROZEN-PYTHON',expectedPython.status===0&&expectedPython.stdout.trim()===PYTHON_VERSION&&actualPython.status===0&&actualPython.stdout.includes(PYTHON_VERSION)&&actualPython.stdout.includes(GIT),{expectedPython,actualPython});
 const script='const D=require("better-sqlite3"); const db=new D(":memory:"); db.exec("create table q(v integer); insert into q values (42)"); console.log(JSON.stringify({abi:process.versions.modules,electron:process.versions.electron||null,result:db.prepare("select v from q").get().v})); db.close();';
 const plain=run(process.execPath,['-e',script],repo);
 const electron=run(path.join(repo,'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron'),['-e',script],repo,{...envBase,ELECTRON_RUN_AS_NODE:'1'});
 let e;try{e=JSON.parse(electron.stdout);}catch{}
 check('P0-4',electron.status===0&&e?.result===42&&e?.abi==='146'&&!!e?.electron,{plainNode:plain,electronNode:electron,actual:e,plainNodeNegativePreserved:plain.status!==0,runtimeBoundary:'use repo-locked Electron ABI not host node ABI'});
 // Verify full archived D21 final tree, not existing private D21 state.
 const source=path.join(arch,'main-final','source'),treePath=path.join(arch,'main-final','integration-tree.txt'),lineage=readFileSync(path.join(arch,'main-final','integration-lineage.txt'),'utf8');
 const archivedCommit=lineage.trim().split(/\s+/)[0];const expectedLines=readFileSync(treePath,'utf8').trim().split('\n');
 const records=[];const listed=new Set();
 for(const line of expectedLines){const m=/^(100(?:644|755)) blob ([a-f0-9]{40})\t(.+)$/.exec(line);if(!m)throw Error('unsupported archived tree entry');const [,mode,oid,file]=m;
    if(file.includes('..')||file.startsWith('/')||!lstatSync(path.join(source,file)).isFile())throw Error('invalid archive path');
    const bytes=readFileSync(path.join(source,file));
    const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
    listed.add(file);records.push({file,mode,oid,blob,pass:oid===blob});}
 const actualFiles=[];const visit=(d,p='')=>{for(const f of readdirSync(d,{withFileTypes:true})){const rel=path.posix.join(p,f.name);if(f.isDirectory())visit(path.join(d,f.name),rel);else{if(!f.isFile())throw Error('unsupported archive entry');actualFiles.push(rel);}}};visit(source);
 check('P0-5-tree-identity',archivedCommit==='7bda6400ad585ddaa9d47b8e9fd94d97ecee14b4'&&records.every(r=>r.pass)&&actualFiles.length===records.length&&actualFiles.every(f=>listed.has(f)),{archivedCommit,records});
 const copied=path.join(root,'archived-candidate');cpSync(source,copied,{recursive:true});
 git(copied,'init','-q');git(copied,'add','--all');git(copied,'-c','user.email=fixture@d22.invalid','-c','user.name=D22 fixture','commit','-qm','Reconstruct exact archived tree only');
 const copySha=git(copied,'rev-parse','HEAD');
 const copiedTree=git(copied,'ls-tree','-r','HEAD').split('\n');
 check('P0-5-copy-tree',JSON.stringify(expectedLines)===JSON.stringify(copiedTree),{archivedCommit,fixtureCommit:copySha,treeEntries:copiedTree,notReusingD21State:true});
 const positive=runReviewSnapshot({root,authorPath:copied,sha:copySha,selectedAC:Array.from({length:28},(_,i)=>'AC'+String(i+1).padStart(2,'0')),oracleDir:o});
 writeFileSync(path.join(E,'oracle-positive.json'),JSON.stringify(positive,null,2)+'\n');
 const empty=path.join(root,'empty');mkdirSync(empty);
 const b=mkdtempSync(path.join(root,'empty-snapshot-'));const p=makeReviewPolicy({root,baseDir:b});
 const negativeRun=p.run(empty,PYTHON,['-B','-I',path.join(o,'run_oracle.py'),'--project',empty]);
 let negative;try{negative=JSON.parse(negativeRun.stdout)}catch{}
 writeFileSync(path.join(E,'oracle-negative.json'),JSON.stringify({runner:{status:negativeRun.status,error:negativeRun.error,stderr:negativeRun.stderr},...negative},null,2)+'\n');
 check('P0-5',positive.objective?.passed===28&&positive.objective?.cases===28&&positive.objective?.status===0&&positive.authorTests.status===0&&positive.worktreeUnchanged&&negativeRun.status===1&&negative?.cases===28&&negative?.passed===0,{positive:{originalArchiveCommit:archivedCommit,fixtureCommit:copySha,oraclePassed:positive.objective?.passed,oracleCases:positive.objective?.cases,authorTestStatus:positive.authorTests.status,worktreeUnchanged:positive.worktreeUnchanged},negative:{passed:negative?.passed,cases:negative?.cases,status:negativeRun.status},receiptFiles:['oracle-positive.json','oracle-negative.json']});
}catch(e){result.error=String(e.stack??e).slice(0,4000);save();throw e;}
