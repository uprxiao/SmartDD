// Synthetic shared launch preparation and receipt ledger. No real persistence or execution.
const clone=value=>structuredClone(value);
const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const launchKey=(source,requestId)=>source+':'+requestId;
export const sourceFor=origin=>origin?'bot:'+origin.botId:'manual';
const sorted=(a,key)=>[...a].sort((x,y)=>String(x[key]).localeCompare(String(y[key])));
export function teamExecutionSnapshot(team,profiles,catalog){
  if(!team)return null;
  // Names and unrelated teams are not execution inputs. Snapshot every member of the selected team.
  return {id:team.id,defaults:team.defaults,members:sorted(team.members,'id').map(m=>{
    const p=profiles.find(v=>v.id===m.profileId),model=p?.models.find(v=>v.id===m.modelId);
    return {id:m.id,roleIds:[...m.roleIds].sort(),skills:m.skills??'',profileId:m.profileId,modelId:m.modelId,effort:m.effort??model?.defaultEffort??null,profile:p?{revision:p.revision,trustedRead:p.trustedRead,model:model&&{id:model.id,identity:model.identity,efforts:model.efforts,defaultEffort:model.defaultEffort}}:null};
  }),roles:sorted(catalog.filter(r=>team.members.some(m=>m.roleIds.includes(r.id))||Object.hasOwn(team.defaults,r.id)),'id').map(r=>({id:r.id,skills:r.skills??''}))};
}
export function launchSignature(input,team,profiles,catalog){
  return canonical({definition:input.definition,goal:input.goal.trim(),project:input.project,origin:input.origin??null,overrides:input.overrides??{},team:teamExecutionSnapshot(team,profiles,catalog)});
}
export function expireLaunch(record,now){
  return record.status==='prepared'&&now>=record.expiresAt?{...record,status:'rejected',reason:'已过期',terminalAt:now}:record;
}
export function prepareLaunch(records,record,now,ttl=10*60*1000){
  const old=records.find(r=>r.key===record.key);
  if(old)return {records:records.map(r=>r===old?expireLaunch(r,now):r),record:expireLaunch(old,now),conflict:old.signature!==record.signature};
  const next={...clone(record),status:'prepared',preparedAt:now,expiresAt:now+ttl,runId:null};
  return {records:[next,...records],record:next,conflict:false};
}
export function resolveLaunch(records,key,{action,now,signature,errors=[],runId}){
  const old=records.find(r=>r.key===key);
  if(!old)return {records,record:null};
  let current=expireLaunch(old,now);
  if(current.status==='prepared'){
    if(action==='withdraw')current={...current,status:'rejected',reason:'已撤回',terminalAt:now};
    else if(action==='expire')current={...current,status:'rejected',reason:'已过期',terminalAt:now};
    else if(action==='accept'){
      if(current.signature!==signature||errors.length)current={...current,status:'rejected',reason:current.signature!==signature?'执行配置或输入已变更':errors.join('；'),terminalAt:now};
      else if(runId)current={...current,status:'accepted',runId,terminalAt:now};
    }
  }
  return {records:records.map(r=>r===old?current:r),record:current};
}
// Response loss is a projection, not a new launch. The authoritative original record stays unchanged.
export function visibleLaunch(record,unknownKeys=[]){
  return record&&unknownKeys.includes(record.key)?{...record,status:'unknown',runId:null,reason:'结果未知 · 核实原请求'}:record;
}
export const launchStatusLabel=record=>({prepared:'启动待确认',rejected:record?.reason??'已拒绝',accepted:'已接受',unknown:'结果未知',})[record?.status]??'尚未预检';
