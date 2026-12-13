from pathlib import Path

root=Path(__file__).resolve().parent
s=(root/'driver.first.mjs').read_text()
s=s.replace("const save=()=>saveJSON('result',result);", "const resume=['--resume','--resume-preflight'].includes(result.mode);\nconst save=()=>saveJSON(resume?'resume-result':'result',result);")
s=s.replace("assert.equal(seed.dbSha256,sha(database));", "if(!resume)assert.equal(seed.dbSha256,sha(database));")
s=s.replace("assert.equal(preflight.projectCount,0);assert.equal(preflight.templateIds.length,0);", """assert.equal(preflight.templateIds.length,0);
if(resume){
 const first=JSON.parse(readFileSync(join(evidence,'result.json')));
 const [owned]=first.sessions;
 assert(first.failure.message.includes('Invalid input: expected'));
 assert.equal(first.input.length,35);
 assert.deepEqual(owned.exit,{pid:owned.owner.pid,code:0,signal:null});
 assert.equal(owned.processAfter.state,'stopped');assert.equal(owned.portAfter,'ECONNREFUSED');assert(owned.noWal);
 assert.equal(preflight.projectCount,1);assert.equal(preflight.projects[0].id,'a42c8b51-c475-4852-9085-577e03c48cb1');
 assert.equal(preflight.teams.length,0);assert.equal(preflight.work.length,0);
}else assert.equal(preflight.projectCount,0);""")
s=s.replace("""assert.equal(result.mode,'--execute');
assert(!existsSync(join(evidence,'result.json')),'One actual execution per fresh test copy');
assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).baseline);""",
"""if(result.mode==='--resume-preflight'){
 saveJSON('resume-preflight',{root,dbSha256:sha(database),identity:identity(database),baseline:preflight,startedApp:false});
 console.log(JSON.stringify({root,dbSha256:sha(database),existingProject:preflight.projects[0].id,startedApp:false}));process.exit(0);
}
if(resume){
 assert.equal(result.mode,'--resume');
 const prior=JSON.parse(readFileSync(join(evidence,'resume-preflight.json')));
 assert.equal(sha(database),prior.dbSha256);assert.deepEqual(identity(database),prior.identity);assert.deepEqual(preflight,prior.baseline);
 assert(!existsSync(join(evidence,'resume-result.json')));
}else{
 assert.equal(result.mode,'--execute');
 assert(!existsSync(join(evidence,'result.json')),'One actual execution per fresh test copy');
 assert.deepEqual(preflight,JSON.parse(readFileSync(join(evidence,'preflight.json'))).baseline);
}""")
needle=""" await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-new-project"]'});"""
assert needle in s
s=s.replace(needle,""" if(!resume){
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:'[data-testid="sidebar-new-project"]'});""",1)
s=s.replace("await btn('创建','[role=\"dialog\"] button');", "await btn('创建','[role=\"dialog\"] button');\n }")
s=s.replace(" const projectId=all.find(p=>p.name===projectName).id;", " const projectId=all.find(p=>p.name===projectName).id;\n if(resume)assert.equal(projectId,preflight.projects[0].id);")
s=s.replace(""" await enter({selector:'[aria-label="新工作类型"]'},workType);
 await btn('添加',lib+' .wy-bot-inline button');""",""" if(!resume){
  await enter({selector:'[aria-label="新工作类型"]'},workType);
  await btn('添加',lib+' .wy-bot-inline button');
 }else{
  await click({selector:lib+' .wy-bot-check-grid label',text:workType});
 }""")
args="{profileId:seed.profileId,model:seed.model,effort:seed.effort}"
s=s.replace("readOnly('botNativeProfile.status',"+args+")", "readOnly('botNativeProfile.status',exactModel)")
s=s.replace("await screenshot('01-real-independent-project');","if(!resume)await screenshot('01-real-independent-project');")
s=s.replace("try{await screenshot('failure');}", "try{await screenshot(resume?'resume-failure':'failure');}")
assert "readOnly('botNativeProfile.status',exactModel)" in s
s=s.replace("writeFileSync(join(output,", "writeFileSync(join(output,")
(root/'driver.mjs').write_text(s)
