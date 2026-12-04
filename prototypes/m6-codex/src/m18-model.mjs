// B0.2 synthetic Bot configuration / reference checks only. M17 owns Runs and execution.
import {modelBinding} from './m17-config.mjs';
import {fixtureSkills,templates} from './m17-fixtures.mjs';
export const projectOptions=['WillYou 演示项目','AIS 测试项目'];
export const blankBot=(id,fields={})=>({id,revision:0,name:'',description:'',principles:'',avatar:'bot',profileId:'',modelId:'',effort:null,skills:[],projects:[],bindings:[],memory:'',memoryRecords:[],state:'active',...fields});
export const officialBotTemplate={id:'official-dev-manager',label:'软件研发经理',description:'沟通需求、协调专业执行团队、核对事实进度和交付。',principles:'只使用已获准的项目、方法与工作流；不自动发布；以宿主证据为准。',avatar:'manager',skills:[],workflowRequirements:[{workflowId:'feature'}]};
export function templateDraft(id){
  return blankBot(id,{name:officialBotTemplate.label,description:officialBotTemplate.description,principles:officialBotTemplate.principles,avatar:officialBotTemplate.avatar});
}
export function defaultBot(){
  const first=templates.find(w=>w.id==='feature');
  return {...templateDraft('bot-development'),revision:1,profileId:'gemini-demo',modelId:'gemini-demo-v1',effort:'standard',projects:[...projectOptions],
    bindings:first?[{workflowId:first.id,revisionNumber:first.revisionNumber,teamId:'team-development'}]:[]};
}
export const savedWorkflow=(context,id,revision)=>context.histories[id]?.find(w=>w.revisionNumber===revision)??null;
export function botErrors(bot,context,selectedWorkflow=null){
  const errors=[];
  if(!bot?.name?.trim()||!bot?.description?.trim())errors.push('请填写名称与职责');
  const model=modelBinding(bot,context.profiles);
  if(!model||!model.model.efforts.includes(model.effort))errors.push('协调模型或推理等级不可用');
  if(!bot?.projects?.length||bot.projects.some(x=>!projectOptions.includes(x)))errors.push('请选择有效的项目范围');
  if((bot?.memoryRecords??[]).some(r=>!r.content?.trim()||!r.source?.trim()))errors.push('请填写记忆内容及来源');
  if((bot?.skills??[]).some(x=>!fixtureSkills.has(x)))errors.push('存在未管理的 Bot Skill');
  if(new Set((bot?.bindings??[]).map(x=>x.workflowId)).size!==(bot?.bindings??[]).length)errors.push('一个 Bot 对同一工作流只能有一个现行绑定');
  for(const ref of (bot?.bindings??[]).filter(ref=>!selectedWorkflow||ref.workflowId===selectedWorkflow)){
    if(!savedWorkflow(context,ref.workflowId,ref.revisionNumber))errors.push('绑定的工作流修订不可用：'+ref.workflowId);
    if(!context.teams.some(t=>t.id===ref.teamId))errors.push('绑定团队不可用：'+ref.teamId);
  }
  return errors;
}
export function saveBot(bot,existing,context){
  const errors=botErrors(bot,context);
  if(errors.length)return {errors,bot:null};
  return {errors:[],bot:{...structuredClone(bot),name:bot.name.trim(),revision:(existing?.revision??0)+1}};
}
export function proposalFor(bot,workflowId,project,goal,requestId,context){
  const errors=botErrors(bot,context,workflowId);
  if(bot?.state!=='active')errors.push('Bot 已停用或归档，不接收新工作');
  if(!goal?.trim()||!requestId)errors.push('请填写工作目标与请求标识');
  if(!bot?.projects.includes(project))errors.push('不在 Bot 项目范围内');
  const binding=bot?.bindings.find(b=>b.workflowId===workflowId);
  if(!binding)errors.push('工作流未绑定到此 Bot');
  if(errors.length)return {errors,proposal:null};
  return {errors:[],proposal:{botId:bot.id,botRevision:bot.revision,botName:bot.name,requestId,project,goal:goal.trim(),
    templateId:binding.workflowId,revisionNumber:binding.revisionNumber,teamId:binding.teamId,coordinator:{profileId:bot.profileId,modelId:bot.modelId,effort:bot.effort}}};
}
export function proposalErrors(p,bots,context){
  if(!p)return ['没有 Bot 交接请求'];
  const bot=bots.find(b=>b.id===p.botId);
  if(!bot||bot.revision!==p.botRevision)return ['Bot 配置已变更或失效，请重新选择'];
  const next=proposalFor(bot,p.templateId,p.project,p.goal,p.requestId,context);
  if(next.errors.length)return next.errors;
  if(JSON.stringify(next.proposal)!==JSON.stringify(p))return ['绑定、身份或输入不匹配，不能静默换流程、团队或项目'];
  return [];
}
export function runsForBot(runs,botId){return runs.filter(r=>r.botOrigin?.botId===botId)}
export function changeBotState(bot,state){
  if(!['active','disabled','archived'].includes(state))return bot;
  if(bot.state===state)return bot;
  return {...structuredClone(bot),revision:bot.revision+1,state};
}

// A deliberately limited synthetic routing illustration; no model call, no automatic launch.
export function routeBotGoal(bot,text,mode='auto',selected='',context){
  const bindings=bot.bindings??[],valid=selected&&bindings.some(b=>b.workflowId===selected)?selected:'';
  const goal=text.trim(),mentions=bindings.filter(b=>{const w=savedWorkflow(context,b.workflowId,b.revisionNumber);return w?.name&&goal.includes(w.name.replace(/（示例）$/,''))});
  if(mode==='ordinary'||mode==='dynamic')return {mode,workflowId:'',clarify:false};
  if(mode==='standard')return {mode,workflowId:valid||(mentions.length===1?mentions[0].workflowId:bindings.length===1?bindings[0].workflowId:''),clarify:false};
  if(/[？?]$|^(什么|如何|为什么|解释|请问)/.test(goal))return {mode:'ordinary',workflowId:'',clarify:false};
  // Only match an exact bound name or a clear phrase from its declared example.
  // Ambiguous work requests, even if only one workflow is bound, are clarified.
  const matches=mentions.length?mentions:bindings.filter(b=>{const w=savedWorkflow(context,b.workflowId,b.revisionNumber),sample=w?.goal??'';return Array.from({length:Math.max(0,goal.length-3)},(_,i)=>goal.slice(i,i+4)).some(part=>part.trim().length===4&&sample.includes(part))});
  if(matches.length===1)return {mode:'standard',workflowId:matches[0].workflowId,clarify:false};
  return {mode:'auto',workflowId:'',clarify:true};
}
