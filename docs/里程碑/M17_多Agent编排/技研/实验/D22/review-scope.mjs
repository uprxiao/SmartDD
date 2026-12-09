// Scope-aware *ticket review* selection. The independent final oracle is never filtered.
export function reviewScope({ticket,plan,treePaths,requiredAC,metadata}){
 const current=plan?.tickets?.find(x=>x.ticket===ticket);
 if(!current||!Array.isArray(treePaths)||!metadata?.requires)throw Error('invalid review scope evidence');
 const tree=new Set(treePaths),ancestors=new Set();
 const walk=id=>{const t=plan.tickets.find(x=>x.ticket===id);if(!t)throw Error('unknown plan dependency');for(const dep of t.dependsOn)if(!ancestors.has(dep)){ancestors.add(dep);walk(dep);}};
 walk(ticket);
 const selected=[],deferred=[],unresolved=[];
 for(const ac of requiredAC){
  const required=metadata.requires[ac];if(!Array.isArray(required)||!required.length)throw Error('unknown frozen AC scope '+ac);
  const missing=required.filter(p=>!tree.has(p));
  if(!missing.length){selected.push(ac);continue;}
  const detail=missing.map(path=>({path,plannedOwners:plan.tickets.filter(x=>x.outputs.includes(path)).map(x=>x.ticket)}));
  // Missing self-owned, declared prerequisite, or unowned artifacts are not
  // expected future scope: run the oracle and preserve its actual red.
  const expected=detail.every(x=>x.plannedOwners.length>0&&x.plannedOwners.every(id=>id!==ticket&&!ancestors.has(id)));
  if(expected)deferred.push({ac,missing:detail,classification:'DEFERRED_INTEGRATION_ONLY',reason:'expected planned peer/future output not in exact current review snapshot; final oracle must run it'});
  else {selected.push(ac);unresolved.push({ac,missing:detail,classification:'RUN_AND_KEEP_ACTUAL_RESULT'});}
 }
 return {selected,deferred,unresolved,allAssigned:requiredAC,finalOracleUnchanged:true};
}
