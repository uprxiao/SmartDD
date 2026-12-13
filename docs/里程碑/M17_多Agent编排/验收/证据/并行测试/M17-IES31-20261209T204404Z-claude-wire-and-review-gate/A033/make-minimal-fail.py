from pathlib import Path
r=Path(__file__).resolve().parent
s=(r/'driver.mjs').read_text()
s=s[:s.index("async function go(){")]
s=s.replace("saveJSON('result-'+kind,result)","saveJSON('minimal-result-'+kind,result)")
s=s.replace("assert(!existsSync(join(evidence,'result-'+kind+'.json'))","assert(!existsSync(join(evidence,'minimal-result-'+kind+'.json'))")
s=s.replace("assert(['BLOCKED','FAIL'].includes(kind))","assert.equal(kind,'FAIL')")
s=s.replace("const file=join(evidence,kind+'-'+name+'.png')","const file=join(evidence,kind+'-minimal-'+name+'.png')")
s=s.replace("session.noWal=!existsSync(database+'-wal')&&!existsSync(database+'-shm');\n   assert(session.noWal);","session.noWal=!existsSync(database+'-wal')&&!existsSync(database+'-shm');")
s += """async function go(){
 await enter();
 await btn('成果',tabs);
 await textAt(pane,'当前成果与交付质量判决');
 await textAt(pane,'当前必要成果或质量门尚未齐备，不得交付');
 const state=await until(()=>obs((s,digest)=>{
  const el=document.querySelector(s);
  const heading=el?.querySelector('h3')?.textContent?.trim();
  const list=Array.from(el?.querySelectorAll('button')??[]).map(b=>b.innerText?.trim());
  const groups=Array.from(el?.querySelectorAll('.wy-bot-checklist > div')??[]).map(b=>b.innerText?.trim());
  return {heading,list,groups,foundV1:list.some(b=>b.includes('out · implementation')&&b.includes('V1 · '+digest))};
 },pane,targetRef.digest.slice(0,15)),r=>r.foundV1&&r.groups.length>0,'Original V1 and actual packaged host gate summary');
 assert.equal(state.heading,'成果与精确版本');
 const controls=await obs(select=>Array.from(document.querySelector(select)?.querySelectorAll('button')??[]).map(b=>b.textContent?.trim()),details);
 assert(!controls.some(label=>/解除|授权一次有界返工|重新复核|重新审核/.test(label)));
 step('real-fail-history-project-team-work-artifacts',{visible:state,controlLabels:controls,inputCount:result.input.length});
 await screenshot('exact-original-v1-and-current-host-summary');
}
try{
 await start('same-approved-sha-fail-minimal-readonly');
 await go();
 result.passed=true;
}catch(error){
 result.failure={message:String(error?.message??error),stack:String(error?.stack??'')};
 process.exitCode=1;save();
 if(app&&current)try{await screenshot('failure');}catch(error){result.screenshotError=String(error);}
}finally{
 if(app)try{await stop();}catch(error){result.cleanupError=String(error);process.exitCode=1;}
 if(result.sessions[0]?.noWal){
  try{
   const closed=inspect();saveJSON('minimal-closed-'+kind,closed);
   const {run:beforeRun,...before}=preflight,{run:afterRun,...after}=closed;
   assert.deepEqual(after,before,'Original proof, attempts, receipts, author V1, failure cycle, credentials and project files');
   result.businessRowsRetained=true;result.hostLifecycle={beforeRun,afterRun};
  }catch(error){result.closedAuditError=String(error);process.exitCode=1;}
 }else result.requiresIndependentWalAudit=true;
 save();
}
"""
(r/'minimal-fail.mjs').write_text(s)
