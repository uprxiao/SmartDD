// Extracted from R5 CONFIG attempt-005, helpers adapted only in seed runner/tool/model metadata.
const fs=require('node:fs'), path=require('node:path'), {createHash}=require('node:crypto'), assert=require('node:assert/strict');
module.exports=function(runtime){
const sha=x=>createHash('sha256').update(x).digest('hex'), json=JSON.stringify, copy=x=>JSON.parse(json(x)), digest=x=>sha(json(x)), quote=n=>'"'+n.replaceAll('"','""')+'"';
const t=1796173200000;
const all=(d,q,...a)=>d.prepare(q).all(...a), get=(d,q,...a)=>d.prepare(q).get(...a), run=(d,q,...a)=>d.prepare(q).run(...a), row=(d,t,v)=>{const k=Object.keys(v);return run(d,'INSERT INTO '+quote(t)+'('+k.map(quote).join(',')+') VALUES('+k.map(()=>'?').join(',')+')',...k.map(x=>v[x]));};
function guard(x,msg){if(!x)throw Error(msg);}
const modelFor={p1:'fixture-model',p2:'fixture-model',p3:'fixture-model',p4:'fixture-model',p5:'fixture-model'};
const skillFiles={};
function addSkill(d,id,name,runner='codex'){
 const source=path.join(runtime,id+'.md'),content='# '+name+'\nfixture '+id+' v1\n';fs.writeFileSync(source,content);skillFiles[id]=source;
 row(d,'capability_registry',{id,kind:'skill',name,runner,source_path:source,source_scope:'user',source_label:'synthetic local fixture',version:'v1',validity:'valid',issues:'[]',managed:1,enabled:1,present:1,discovered_at:t,scanned_at:t});
 row(d,'skill_versions',{id:id+'-v1',skill_id:id,name,version:'v1',hash:sha(content),installed_at:t,active:1});
}
function seedBase(d){
 d.transaction(()=>{
 row(d,'projects',{id:'proj',name:'isolated fixture project',created_at:t,updated_at:t});
 row(d,'project_dirs',{id:'dir',project_id:'proj',path:runtime,label:'fixture',created_at:t,updated_at:t});
 for(const [id,model] of Object.entries(modelFor)){
 row(d,'ai_profiles',{id,name:'fixture-'+id,runner:'codex',check_status:'ok',created_at:t,updated_at:t});
 row(d,'ai_tools',{id:'tool-'+id,kind:'codex',executable:'/fixture/not-executed',version:'v1',installed:1,login:'api',created_at:t,updated_at:t});
 row(d,'ai_providers',{id:'prov-'+id,name:'fixture-'+id,endpoints:'{}',identity_revision:1,created_at:t,updated_at:t});
 row(d,'ai_run_configs',{profile_id:id,tool_id:'tool-'+id,source:'provider',provider_id:'prov-'+id,models:json([model]),default_model:model,sort_order:Number(id.slice(-1))});
 }
 for(const [i,n,r] of [['s-role','shared role'],['s-member','member specialist'],['s-node','node specialist'],['s-mandatory','project standard'],['s-review','review'],['s-conflict','project standard'],['s-incompatible','wrong runner','codex']])addSkill(d,i,n,r);
 row(d,'project_capabilities',{id:'pc',project_id:'proj',capability_id:'s-mandatory',enabled:1});
 // Representative old row stays byte-equivalent through candidate migration, no run services invoked.
 row(d,'tasks',{id:'older-task',project_id:'proj',dir_id:'dir',cwd:runtime,ai_profile_id:'p1',ai_profile_name:'fixture-p1',runner:'codex',title:'legacy fixture',created_at:t,updated_at:t});
 })();
}
function skillRefs(d,type,rev,ids){
 const k={'role-revision':'role_rev_id','member-revision':'member_rev_id','definition-revision':'definition_rev_id'}[type];
 for(const id of new Set(ids))row(d,'r5_skill_refs',{owner_type:type,[k]:rev,skill_id:id});
}
function role(d,id,name,skillIds){row(d,'r5_roles',{id,name});saveRole(d,id,'1',name+' duties',skillIds);}
function saveRole(d,id,seq,duties,skillIds){return d.transaction(()=>{const rev=id+'@'+seq,c={duties,skillIds};row(d,'r5_role_revisions',{id:rev,role_id:id,seq:Number(seq),content:json(c),content_hash:digest(c)});skillRefs(d,'role-revision',rev,skillIds);return rev;})();}
function team(d,id,name){row(d,'r5_teams',{id,name});}
function editTeam(d,id,expected,fn){return d.transaction(()=>{const t=get(d,'SELECT * FROM r5_teams WHERE id=?',id);guard(t&&t.revision===expected,'stale-team-revision');fn();assert.equal(run(d,'UPDATE r5_teams SET revision=revision+1 WHERE id=? AND revision=?',id,expected).changes,1);return expected+1;}).immediate();}
function member(d,team,id,profile,skills=[]){row(d,'r5_members',{id,team_id:team,name:id});saveMember(d,id,1,profile,modelFor[profile],'medium',skills);}
function saveMember(d,id,seq,profile,model,effort,skillIds){return d.transaction(()=>{const rev=id+'@'+seq,c={skillIds,accessPreference:'ask'};row(d,'r5_member_revisions',{id:rev,member_id:id,seq,profile_id:profile,model,effort,content:json(c),content_hash:digest(c)});skillRefs(d,'member-revision',rev,skillIds);return rev;})();}
function assignment(d,team,role,member,def){row(d,'r5_role_assignments',{team_id:team,role_id:role,member_id:member,is_default:def?1:0});}
function defaultTo(d,team,role,member,expected){return editTeam(d,team,expected,()=>{guard(get(d,'SELECT 1 v FROM r5_role_assignments WHERE team_id=? AND role_id=? AND member_id=?',team,role,member),'not-a-candidate');run(d,'UPDATE r5_role_assignments SET is_default=0 WHERE team_id=? AND role_id=?',team,role);run(d,'UPDATE r5_role_assignments SET is_default=1 WHERE team_id=? AND role_id=? AND member_id=?',team,role,member);});}
const graph=()=>({starts:['research','requirements'],completes:['delivery'],nodes:[
 {id:'research',type:'work',roleId:'dev',dependencies:[],instruction:'research',skillIds:['s-node'],strictRead:false},
 {id:'requirements',type:'work',roleId:'dev',dependencies:[],instruction:'requirements',skillIds:[],strictRead:false},
 {id:'implementation',type:'group',roleId:'dev',dependencies:['research','requirements'],instruction:'implement',skillIds:[],strictRead:false},
 {id:'review',type:'review',slots:[{id:'r1',roleId:'reviewer'},{id:'r2',roleId:'reviewer'}],independence:'session',distinctMembers:true,dependencies:['implementation'],instruction:'review',skillIds:['s-node'],strictRead:true},
 {id:'gate',type:'gate',dependencies:['review'],instruction:'host validates evidence',skillIds:[],strictRead:false},
 {id:'delivery',type:'delivery',dependencies:['gate'],instruction:'deliver',skillIds:[],strictRead:false}
]});
function keys(x,list){guard(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>list.includes(k)),'unknown-template-field');}
function validGraph(d,g){
 keys(g,['starts','completes','nodes']);for(const k of ['starts','completes','nodes'])guard(Array.isArray(g[k])&&g[k].length,'empty-'+k);
 const by=new Map();for(const n of g.nodes){keys(n,['id','type','roleId','slots','independence','distinctMembers','dependencies','instruction','skillIds','strictRead']);guard(typeof n.id==='string'&&n.id&&!by.has(n.id),'duplicate-node');
 guard(['work','group','review','decision','gate','delivery'].includes(n.type),'bad-node-type');guard(Array.isArray(n.dependencies)&&new Set(n.dependencies).size===n.dependencies.length,'bad-dependencies');
 guard(Array.isArray(n.skillIds)&&n.skillIds.every(x=>typeof x==='string')&&typeof n.instruction==='string'&&typeof n.strictRead==='boolean','bad-node-content');
 for(const s of n.skillIds)guard(get(d,'SELECT 1 v FROM capability_registry WHERE id=?',s),'unknown-skill-reference');
 if(['work','group'].includes(n.type))guard(typeof n.roleId==='string'&&get(d,'SELECT 1 v FROM r5_roles WHERE id=?',n.roleId),'unknown-role');
 else guard(!('roleId' in n),'unexpected-role');
 if(n.type==='review'){guard(!('roleId' in n)&&Array.isArray(n.slots)&&n.slots.length&&['session','strict-model'].includes(n.independence)&&typeof n.distinctMembers==='boolean','bad-review-policy');const slots=new Set();for(const sl of n.slots){keys(sl,['id','roleId']);guard(typeof sl.id==='string'&&sl.id&&!slots.has(sl.id),'duplicate-slot');guard(get(d,'SELECT 1 v FROM r5_roles WHERE id=?',sl.roleId),'unknown-role');slots.add(sl.id);}}
 else guard(!('slots'in n)&&!('independence'in n)&&!('distinctMembers'in n),'unexpected-review-policy');
 by.set(n.id,n);}
 for(const list of [g.starts,g.completes])guard(new Set(list).size===list.length&&list.every(i=>by.has(i)),'unknown-boundary');
 const edges=new Map([...by].map(([id,n])=>[id,[]]));for(const n of g.nodes)for(const p of n.dependencies){guard(by.has(p),'dangling-dependency');guard(p!==n.id,'self-dependency');edges.get(p).push(n.id);}
 const indegree=new Map([...by].map(([id,n])=>[id,n.dependencies.length]));const roots=[...by.values()].filter(n=>n.dependencies.length===0).map(n=>n.id).sort();guard(json(roots)===json([...g.starts].sort()),'explicit-start-boundary');
 const ready=[...roots];let count=0;while(ready.length){const id=ready.shift();count++;for(const to of edges.get(id)){const k=indegree.get(to)-1;indegree.set(to,k);if(k===0)ready.push(to);}}guard(count===by.size,'cycle-or-unreachable');
 const sinks=[...edges].filter(([,es])=>!es.length).map(([id])=>id).sort();guard(json(sinks)===json([...g.completes].sort()),'explicit-completion-boundary');
 // Every required node lies on a start→declared completion path by root/sink match and DAG.
 return digest(g);
}
function saveDef(d,id,rev,seq,g){return d.transaction(()=>{validGraph(d,g);row(d,'r5_definition_revisions',{id:rev,definition_id:id,seq,graph:json(g),graph_hash:digest(g)});skillRefs(d,'definition-revision',rev,g.nodes.flatMap(n=>n.skillIds));return rev;})();}
function newDef(d,id,name,source,sourceRev,g){return d.transaction(()=>{row(d,'r5_definitions',{id,name,source,copied_from_revision:sourceRev});saveDef(d,id,id+'@1',1,g);return id+'@1';})();}
function copyOfficial(d,id,name,rev){const old=get(d,'SELECT r.*,x.source FROM r5_definition_revisions r JOIN r5_definitions x on x.id=r.definition_id WHERE r.id=?',rev);guard(old&&old.source==='official','not-official');return newDef(d,id,name,'custom',rev,JSON.parse(old.graph));}
function profile(d,m){
 const p=get(d,'SELECT p.id AS profileId,p.runner,p.updated_at,p.command_pending,p.check_status,p.executable,p.args,p.env,c.source,c.provider_id,c.tool_id,c.models,c.default_model,c.logged_out,t.installed,t.version AS toolVersion,t.kind,t.login,t.executable AS toolExecutable,t.custom_path,q.identity_revision,q.endpoints,q.auth_type FROM ai_profiles p JOIN ai_run_configs c ON c.profile_id=p.id JOIN ai_tools t ON t.id=c.tool_id LEFT JOIN ai_providers q ON q.id=c.provider_id WHERE p.id=?',m.profile_id);
 guard(p&&!p.command_pending&&!p.logged_out&&p.installed&&p.check_status==='ok','profile-invalid');
 guard(JSON.parse(p.models).includes(m.model),'model-unavailable');const proof=get(d,'SELECT * FROM r5_profile_proof WHERE profile_id=? AND model=?',m.profile_id,m.model);guard(proof&&proof.available,'model-proof-missing');
 return {profileId:p.profileId,runner:p.runner,toolId:p.tool_id,providerId:p.provider_id,providerRevision:p.identity_revision,model:m.model,effort:m.effort,revision:digest({p,proof}),fixtureProof:proof};
}
function skills(d,project,role,member,node,runner){
 const roleContent=JSON.parse(role.content),memberContent=JSON.parse(member.content);
 const mandatory=all(d,'SELECT s.skill_id,p.enabled FROM r5_project_skill_policy s LEFT JOIN project_capabilities p ON p.project_id=s.project_id AND p.capability_id=s.skill_id WHERE s.project_id=?',project);
 guard(mandatory.every(x=>x.enabled===1),'mandatory-project-disabled');const sources=new Map();
 for(const [scope,ids] of [['role',roleContent.skillIds],['member',memberContent.skillIds],['node',node.skillIds],['mandatory',mandatory.map(x=>x.skill_id)]])
   for(const id of ids){const scopes=sources.get(id)||[];scopes.push(scope);sources.set(id,scopes);}
 const names=new Map(),out=[];
 for(const [id,scopes] of sources){const k=get(d,'SELECT * FROM capability_registry WHERE id=?',id);guard(k&&k.enabled&&k.present&&k.validity==='valid'&&k.kind==='skill','skill-missing-disabled-invalid:'+id);guard(k.runner===runner,'skill-incompatible:'+id);guard(!names.has(k.name)||names.get(k.name)===id,'same-name-skill-conflict:'+k.name);names.set(k.name,id);
   const vs=all(d,'SELECT * FROM skill_versions WHERE skill_id=? AND active=1',id);guard(vs.length===1,'skill-version-ambiguous:'+id);const v=vs[0];guard(k.version===v.version,'skill-version-mismatch:'+id);const fp=path.resolve(k.source_path);guard(fp.startsWith(runtime+path.sep)&&fs.existsSync(fp),'skill-file-missing:'+id);const content=fs.readFileSync(fp,'utf8');guard(sha(content)===v.hash,'skill-hash-mismatch:'+id);
   out.push({id,name:k.name,version:v.version,versionId:v.id,hash:v.hash,scopes,content});}
 return out;
}
function preflight(d,request){
 const def=get(d,'SELECT r.*,x.enabled AS definitionEnabled FROM r5_definition_revisions r JOIN r5_definitions x ON x.id=r.definition_id WHERE r.id=?',request.definitionRevision);guard(def&&def.definitionEnabled,'definition-missing-disabled');const g=JSON.parse(def.graph);guard(validGraph(d,g)===def.graph_hash,'graph-hash');
 const team=get(d,'SELECT * FROM r5_teams WHERE id=?',request.teamId);guard(team&&team.enabled,'team-missing-disabled');
 guard(get(d,'SELECT 1 v FROM projects WHERE id=?',request.projectId),'project-missing');
 const bind=[],validSlot=new Set(),validRole=new Set();
 for(const node of g.nodes){
   const slots=node.type==='review'?node.slots.map(x=>({key:node.id+':'+x.id,roleId:x.roleId})):node.roleId?[{key:node.id,roleId:node.roleId}]:[];
   for(const sl of slots){
    validSlot.add(sl.key);validRole.add(sl.roleId);
    const role=get(d,'SELECT r.*,a.enabled AS roleEnabled FROM r5_role_revisions r JOIN r5_roles a ON a.id=r.role_id WHERE r.role_id=? ORDER BY seq DESC LIMIT 1',sl.roleId);guard(role&&role.roleEnabled,'role-disabled');
    let memberId,chosenBy;
    if(Object.hasOwn(request.nodeChoices,sl.key)){memberId=request.nodeChoices[sl.key];chosenBy='node';}
    else if(Object.hasOwn(request.roleChoices,sl.roleId)){memberId=request.roleChoices[sl.roleId];chosenBy='role';}
    else {const def=get(d,'SELECT member_id FROM r5_role_assignments WHERE team_id=? AND role_id=? AND is_default=1',team.id,sl.roleId);guard(def,'no-role-default:'+sl.roleId);memberId=def.member_id;chosenBy='team-default';}
    guard(get(d,'SELECT 1 v FROM r5_role_assignments WHERE team_id=? AND role_id=? AND member_id=?',team.id,sl.roleId,memberId),'not-a-candidate:'+sl.key);
    const m=get(d,'SELECT r.*,a.enabled AS memberEnabled,a.team_id FROM r5_member_revisions r JOIN r5_members a ON a.id=r.member_id WHERE r.member_id=? ORDER BY seq DESC LIMIT 1',memberId);guard(m&&m.memberEnabled&&m.team_id===team.id,'member-disabled:'+sl.key);
    const p=profile(d,m);guard(!node.strictRead||p.fixtureProof.read_only_proven,'strict-read-unproved:'+sl.key);
    const ss=skills(d,request.projectId,role,m,node,p.runner);
    bind.push({nodeSlot:sl.key,nodeId:node.id,roleId:sl.roleId,roleRevision:role.id,roleContent:JSON.parse(role.content),memberId,memberRevision:m.id,memberContent:JSON.parse(m.content),chosenBy,profile:p,skills:ss});
   }
   if(node.type==='review'){const review=bind.filter(x=>x.nodeId===node.id);if(node.distinctMembers)guard(new Set(review.map(x=>x.memberId)).size===review.length,'review-member-not-distinct');
    if(node.independence==='strict-model')guard(review.every(x=>x.profile.fixtureProof.physical_identity)&&new Set(review.map(x=>x.profile.fixtureProof.physical_identity)).size===review.length,'strict-model-identity-unproved');}
 }
 guard(Object.keys(request.nodeChoices).every(x=>validSlot.has(x))&&Object.keys(request.roleChoices).every(x=>validRole.has(x)),'unknown-explicit-choice');
 const snapshot={definitionId:def.definition_id,definitionRevision:def.id,graph:g,graphHash:def.graph_hash,teamId:team.id,teamRevision:team.revision,projectId:request.projectId,bindings:bind,independence:'actual runtime receipts still required'};
 return {snapshot,signature:digest(snapshot)};
}
function start(d,request,sig,op,inject=false){
 const requestHash=digest({request,sig});return d.transaction(()=>{
 const old=get(d,'SELECT * FROM r5_run_receipts WHERE operation_key=?',op);if(old){guard(old.request_hash===requestHash,'operation-key-conflict');return JSON.parse(old.receipt_json);}
 const current=preflight(d,request);guard(current.signature===sig,'preflight-stale');const s=current.snapshot,id='run-'+op;
 row(d,'r5_runs',{id,definition_id:s.definitionId,definition_revision:s.definitionRevision,team_id:s.teamId,project_id:s.projectId,team_revision:s.teamRevision,snapshot:json(s),snapshot_hash:sig,state:'accepted'});
 for(const b of s.bindings)row(d,'r5_run_bindings',{run_id:id,node_slot:b.nodeSlot,role_id:b.roleId,role_revision:b.roleRevision,member_id:b.memberId,member_revision:b.memberRevision,binding_json:json(b),binding_hash:digest(b)});
 if(inject)throw Error('injected-before-receipt');const r={runId:id,receipt:op,snapshotHash:sig};row(d,'r5_run_receipts',{operation_key:op,request_hash:requestHash,run_id:id,receipt_json:json(r)});return r;
 }).immediate();
}
return {sha,digest,json,row,get,run,all,seedBase,role,team,member,assignment,saveRole,saveMember,saveDef,newDef,preflight,start,defaultTo};
};
