from hashlib import sha256
from pathlib import Path

root=Path(__file__).resolve().parent
src=Path('/private/tmp/willyou-lead-preparation.1a4758nf/owner-a76-group.mjs')
raw=src.read_bytes()
assert sha256(raw).hexdigest()=='48b69c24342c9710177f19168fadd4945766d37ac82ab81a83144a1ab182d410'
s=raw.decode().replace('I343','I366').replace('i343','i366').replace(str(src.parent),str(root))
for file in ('geometry.mjs','cli-scope.mjs'):
 s=s.replace('/private/tmp/willyou-a73-shared-path.l6ymtr50/'+file,'./shared-static/'+file)

def put(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new,1)

put("import {bindA76,packageNegatives} from './package-binding.mjs';","""import {assertCandidatePack} from './candidate-binding.mjs';
import {sameWorkReply,summarize,originalUserBoundary,managerRoleInstruction,pmRoleInstruction,peerRoleInstruction} from './peer-scenario.mjs';
import {verifyJob,verifyPeerExchange,verifySummary,workEventsSql,nativeTurnSql,rowsToEvents} from './actual-preparation.mjs';""")
i=s.index('const phase=process.argv[2];')
j=s.index("const evidence=join(root,'carrier-proof');",i)
s=s[:i]+"""const phase=process.argv[2],arg=process.argv[3];
assert(phase==='--offline'&&arg===undefined&&process.argv.length===3||
  phase==='--verify-package'&&/^[a-f0-9]{64}$/.test(arg??'')&&process.argv.length===4||
  phase==='--live'&&(arg===undefined||arg==='--pm-only')&&process.argv.length<=4,'Expected --offline, --verify-package <SHA256>, or --live [--pm-only]');
const acknowledgment=join(root,'verified-a77-package.json');
const verified=phase==='--live'?JSON.parse(readFileSync(acknowledgment,'utf8')):null;
const requested=phase==='--verify-package'?arg:verified?.build.verificationSha256;
const {source,manifest,appPath,appExe,asar,processIdentity,payloadsMatched:sourceProof,build}=assertCandidatePack(phase,requested);
if(phase==='--verify-package'){
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',appPath],{stdio:'pipe',timeout:30000});
  writeFileSync(acknowledgment,JSON.stringify({build,verifiedPackageRoot:manifest.sourceRoot},null,2)+'\\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify(build));
  process.exit(0);
}
if(phase==='--live')assert.deepEqual(verified.build,build);
const includePeer=arg!=='--pm-only';
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const trusted=asar?pathToFileURL(join(asar,'out/renderer/index.html')).href:'file:///offline/only';
"""+s[j:]
old_line=next(x for x in s.splitlines() if x.startswith('const build={commit:manifest.commit'))
s=s.replace(old_line+'\n','')
put("const readMethods=new Set(['agentSupport.status'","const readMethods=new Set(['botWorks.preparationMaterials','botWorks.requirementHistory','agentSupport.status'")
put("  const report={mode:'offline',build,source,serializedSyntaxChecks:examples.length,fixtureTree,sourceProof,wrongPackageInputsRejected:packageNegatives(),cliGuard:rejectUnapprovedCli(),",
"""  const {verifyOffline}=await import('./offline-controls.mjs');
  const controls=await verifyOffline(root,source);
  const report={mode:'offline',build,source,serializedSyntaxChecks:examples.length,fixtureTree,sourceProof,controls,cliGuard:rejectUnapprovedCli(),""")
put("  await app.invoke('botTeams.updateMember',{...primary,instanceId:oldLead.id,expectedRevisionId:oldLead.revision.id,\n    config:{...oldLead.revision.config,model},review:oldLead.revision.review});",
"""  await app.invoke('botTeams.updateMember',{...primary,instanceId:oldLead.id,expectedRevisionId:oldLead.revision.id,
    config:{...oldLead.revision.config,model,sop:oldLead.revision.config.sop+'\\n'+managerRoleInstruction},review:oldLead.revision.review});""")
put("  assert.deepEqual(manager.revision.config,{...oldLead.revision.config,model});",
"  assert.deepEqual(manager.revision.config,{...oldLead.revision.config,model,sop:oldLead.revision.config.sop+'\\n'+managerRoleInstruction});")
a=s.index("  const pm=byRole(p1.team,'product');");b=s.index("\n}\nasync function enterGroup",a)
s=s[:a]+"""  const originalPm=byRole(p1.team,'product'),originalPeer=byRole(p1.team,'architect');
  assert.deepEqual(originalPm.revision.config.model,{kind:'recommendation',driver:'antigravity',model:'gemini-4-neon',effort:'medium'});
  const altered={};
  for(const [label,member,prompt] of [['pm',originalPm,pmRoleInstruction],...(includePeer?[['peer',originalPeer,peerRoleInstruction]]:[])]){
    assert(member&&member.id!==manager.id);
    await guard();
    await app.invoke('botTeams.updateMember',{...primary,instanceId:member.id,expectedRevisionId:member.revision.id,
      config:{...member.revision.config,model,sop:member.revision.config.sop+'\\n'+prompt},review:member.revision.review});
    const exact=(await inspect('botTeams.team',primary)).members.find(m=>m.id===member.id);
    assert.notEqual(exact.revision.id,member.revision.id);
    assert.equal(exact.revision.sourceTemplateRevisionId,member.revision.sourceTemplateRevisionId);
    assert.deepEqual(exact.revision.config,{...member.revision.config,model,sop:member.revision.config.sop+'\\n'+prompt});
    assert.deepEqual(exact.revision.review,member.revision.review);
    altered[label]=exact;
  }
  p1.team=await inspect('botTeams.team',primary);
  const {pm,peer}=altered;
  save('official-team-and-exact-same-profile-specialist-bindings',{p1:primary,p2:{projectId:p2Control.projectId,teamId:p2Control.teamId},
    manager:{id:manager.id,model,revisionId:manager.revision.id,template:manager.templateId,qualification:qualification.reader.requestId},
    pm:{id:pm.id,before:originalPm.revision.config.model,revisionId:pm.revision.id,model},
    peer:peer?{id:peer.id,before:originalPeer.revision.config.model,revisionId:peer.revision.id,model}:null,
    A:originalPeer.id,A2:A2.id,A3:A3.id,independentReviewer:B.id},'wx');
  return {p1,p2Control,manager,pm,peer};"""+s[b:]
put("async function send({scope,kind,text:prompt,name,attachment,workId=null}){","async function send({scope,kind,text:prompt,name,attachment,workId=null,requireText=true}){")
put("row=>row?.turnState==='completed'&&!!row.reply?.text,'real official manager round for '+name,220000,", "row=>row?.turnState==='completed'&&(!requireText||!!row.reply?.text),'real official manager round for '+name,300000,")
put("async function exactTurn(message){","async function exactTurn(message,requireText=true){")
put(" assert(observed.items.some(item=>item.itemId===message.reply.itemId&&item.turnId===message.turnId));",
""" if(requireText||message.reply)assert(observed.items.some(item=>item.itemId===message.reply.itemId&&item.turnId===message.turnId));""")
put("replyItemId:message.reply.itemId","replyItemId:message.reply?.itemId??null")
put("\ntry{\n  await launch();", (root/'owner-specialist.inc').read_text()+"\ntry{\n  await launch();")
put("  const {p1,p2Control,manager}=await prepareTeams();","  const {p1,p2Control,manager,pm,peer}=await prepareTeams();")
put("  const t1=await exactTurn(m1);",
"""  const t1=await exactTurn(m1);
  assert(/已读|保留|期限|多久|留存/.test(m1.reply.text),'Original manager clarifies the pending business retention boundary.');
  save('A002-B021-original-manager-first-clarification-before-specialists',{workId:w1.id,original:t1,
    reason:'当前未决业务规则为已读记录保留期',actualReply:m1.reply.text},'wx');""")
i=s.index("  await focusWork(w1);\n  const reply=await send")
j=s.index("  await focusWork(w2);\n  const originalW2",i)
s=s[:i]+"""  const originalHidden=[qb.taskId,m1.taskId,m2.taskId];
  let completed,preparationError;
  try{
    completed=await preparedStage({p1,manager,pm,peer,w1,m1,scope,lookup,current:()=>get(w1.id),noResearchBase:originalHidden});
  }catch(error){
    preparationError=String(error.message);
    const checkpoint=await inspect('botWorks.preparationMaterials',lookup(w1.id)).catch(()=>[]);
    const events=await guard().then(()=>rowsToEvents(dbRead(workEventsSql(w1.id)))).catch(()=>null);
    save('A002-B021-real-specialist-partial-boundary',{error:preparationError,checkpoint,events},'wx');
    if(app&&owner&&target)try{await shot('same-work-preparation-stopped-before-complete');}catch{}
  }
  const w1BeforeCancel=await get(w1.id);
  assert.deepEqual([w1BeforeCancel.state,w1BeforeCancel.confirmation,w1BeforeCancel.run],['draft',null,null]);
"""+s[j:]
put("""    w1.requirement.id,w1.requirement.digest,'draft',null]);
  const final=await expectNoResearch(p1,[qb.taskId,m1.taskId,m2.taskId]);""",
"""    w1BeforeCancel.requirement.id,w1BeforeCancel.requirement.digest,'draft',null]);
  await guard();
  const assigned=rowsToEvents(dbRead(workEventsSql(w1.id))).jobs.map(r=>r.data.taskId);
  const final=await expectNoResearch(p1,[...originalHidden,...new Set(assigned)]);""")
put("  result.outcome='B020 runtime chain observed; A002/B021 owner portion only. Full formal totals remain independently reconciled.';",
"""  result.specialist={completed:!!completed,actualDirectPeer:completed?.peerComplete??false,preparationError:preparationError??null};
  result.outcome=completed?.peerComplete?'B020 and original A002/B021 direct preparation path observed; original fixture coverage must be reconciled.':
    'B020 and independent W2 cancellation observed; original qualification, PM or peer evidence is recorded separately.';
  if(preparationError)process.exitCode=1;""")
(root/'owner-a77-group.mjs').write_text(s)
