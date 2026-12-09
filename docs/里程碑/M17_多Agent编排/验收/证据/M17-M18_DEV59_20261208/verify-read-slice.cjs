const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),cp=require('node:child_process');
const ts=require(require.resolve('typescript',{paths:[process.cwd()]})); 
const root=process.argv[2],out=process.argv[3];assert(root.startsWith('/private/tmp/willyou-bot-development.')&&out.startsWith(root+'/DEV59-A080-Adjudication/'));
const read=p=>fs.readFileSync(p),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const src=(n,p)=>path.join(root,n+'-source',p);
const manifests={},names=['DEV25','DEV49'];
for(const n of names){const manifest=path.join(root,n+'-source-manifest.json'),x=JSON.parse(read(manifest));manifests[n]={digest:sha(read(manifest)),paths:new Map([...x.overlay,...x.approvedAssets].map(q=>[q.path,q.sha256]))};}
const candidates=[
 'src/main/core/bots/execution-controller.ts','src/main/core/bots/artifact-repository.ts','src/main/core/bots/quality-engine.ts','src/main/core/bots/quality-service.ts','src/main/core/bots/plan-service.ts','src/main/core/bots/work-service.ts','src/main/core/bots/actor-service.ts','src/main/core/bots/result-service.ts','src/main/core/bots/work-controller.ts','src/main/core/agent/timeline.ts',
 'src/renderer/core/navigation.ts','src/renderer/features/agent-tasks/agent-task-view.tsx','src/renderer/features/agent-tasks/agent-tasks.css','src/renderer/features/bots/document-markdown.tsx','src/renderer/features/bots/style.css','src/renderer/features/bots/project-bots.tsx','src/renderer/features/bots/api.ts',
];
function fileDigest(n,p){const q=sha(read(src(n,p)));assert.equal(q,manifests[n].paths.get(p),p+': '+n);if(n==='DEV49'){assert.equal(sha(read(p)),q);assert.equal(sha(cp.execFileSync('git',['show',':'+p],{maxBuffer:20*1024*1024})),q);}return q;}
let whole=[];for(const p of candidates){const a=fileDigest('DEV25',p),b=fileDigest('DEV49',p);assert.equal(a,b,p);whole.push({path:p,sha256:a});}
function parse(n,p){const x=read(src(n,p)).toString('utf8');return ts.createSourceFile(p,x,ts.ScriptTarget.Latest,true,p.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);}
function get(f,name){const found=[];const add=n=>{if(n.name&&n.name.getText(f)===name)found.push(n);};for(const st of f.statements){if(ts.isFunctionDeclaration(st))add(st);if(ts.isVariableStatement(st))for(const n of st.declarationList.declarations)add(n);if(ts.isClassDeclaration(st))for(const n of st.members)if(ts.isMethodDeclaration(n))add(n);}assert.equal(found.length,1,[f.fileName,name,found.length].join(' '));return found[0].getText(f);}
const selections={
 'src/renderer/features/bots/work-group.tsx':['TaskAttemptDetail','TaskPane','ArtifactDetail','ArtifactsPane','RecordedReview','GateDetails','BotGroupWorkspace','runScope','workScope'],
 'src/main/core/bots/attempt-service.ts':['row','inputs','handoff','view','handoffForUser','originalAttempt','timelineForUser','contextReceiptsForUser','listInternal'],
 'src/main/core/agent/agent-task-service.ts':['snapshot','list','isWorkOwnedTask']
};
const symbols=[];
for(const [p,ss] of Object.entries(selections)){const files=Object.fromEntries(names.map(n=>[n,{ast:parse(n,p),sha:fileDigest(n,p)}]));for(const s of ss){const a=get(files.DEV25.ast,s),b=get(files.DEV49.ast,s);assert.equal(a,b,p+' '+s);symbols.push({path:p,symbol:s,sourceBytes:Buffer.byteLength(a),sha256:sha(a),oldFileSHA256:files.DEV25.sha,currentFileSHA256:files.DEV49.sha});}}
const p='src/renderer/features/bots/work-group.tsx',a=parse('DEV25',p),b=parse('DEV49',p);
const changed=['PlanningView','PlanQualityContract','MembersPane','WorkOverview'].map(name=>({symbol:name,oldSourceSHA256:sha(get(a,name)),currentSourceSHA256:sha(get(b,name))}));assert(changed.every(x=>x.oldSourceSHA256!==x.currentSourceSHA256));
const files=Object.fromEntries(names.map(n=>[n,{manifestSHA256:manifests[n].digest,manifestSize:manifests[n].paths.size}]));
const report={scope:'A080 read projection exact unchanged symbol/source slices from previously verified DEV25 to current frozen DEV49; changed surrounding components are not called byte-identical',...files,wholeFileExact:whole,exactSymbols:symbols,changedUI:changed};
fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log('exact files',whole.length,'exact symbols',symbols.length,'changed UI',changed.length);
