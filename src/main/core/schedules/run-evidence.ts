export type ScheduleToolEvidenceItem={itemId:string;taskId:string;turnId?:string|null;type:string;ordinal:number;terminal:string|null;payload:any};
export type ScheduleToolOutcome='succeeded'|'failed'|'unconfirmed'|'running'|'daemon';
export type ScheduleToolReportEntry={itemId:string;taskId:string;label:string;outcome:ScheduleToolOutcome;exitCode:number|null;attempts:number;reason:string|null;recoveryEligible:boolean;workingDirectory:string|null};
const obj=(v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,any>:{};
export function evidenceItem(item:ScheduleToolEvidenceItem):ScheduleToolReportEntry{
  const p=obj(item.payload),input=obj(p.input),output=obj(p.output);
  const command=typeof input.CommandLine==='string'?input.CommandLine:typeof p.command==='string'?p.command:typeof input.command==='string'?input.command:undefined;
  const directory=[input.Cwd,input.cwd,input.WorkingDirectory,input.Directory,p.cwd].find(v=>typeof v==='string');
  const label=(command??(typeof p.name==='string'?p.name:item.type)).slice(0,500);
  const code=[output.exit_code,output.exitCode,p.exit_code,p.exitCode].find(v=>typeof v==='number');
  const raw=typeof output.output==='string'?output.output:typeof p.output==='string'?p.output:typeof p.aggregatedOutput==='string'?p.aggregatedOutput:'';
  const relevant=raw.split(/\r?\n/).filter(s=>/(?:^|\s)(?:fatal:|error:)|operation not permitted|permission denied/i.test(s)).slice(-3).map(s=>s.trim().slice(0,220)).join('；');
  const transient=/\b(?:curl (?:18|28|56)|early EOF|connection reset by peer|connection timed out|HTTP (?:502|503|504))\b/i.test(raw);
  const daemon=input.IsDaemon===true||p.daemon===true;
  const outcome:ScheduleToolOutcome=daemon?'daemon':code!==undefined&&code!==0||item.terminal==='failed'?'failed':item.terminal==='completed'?'succeeded':item.terminal==='unconfirmed'?'unconfirmed':'running';
  return{itemId:item.itemId,taskId:item.taskId,label,workingDirectory:directory??null,outcome,exitCode:code??null,attempts:1,reason:outcome==='failed'?(relevant||(p.hostRecovery===true&&raw.trim()?raw.trim().split(/\r?\n/)[0].slice(0,220):code!==undefined?`退出码 ${code}`:'工具返回失败')):outcome==='unconfirmed'?'没有最终工具回执':null,recoveryEligible:outcome==='failed'&&code!==undefined&&transient&&typeof input.CommandLine==='string'&&typeof command==='string'&&/^git(?: -C [A-Za-z0-9_.-]+)? pull --ff-only$/.test(command)};
}
export function buildScheduleToolReport(items:ScheduleToolEvidenceItem[],incomplete=false){
  const entries=new Map<string,ScheduleToolReportEntry>();
  const duplicateCommands=new Map<string,number>();
  for(const item of items){const entry=evidenceItem(item),p=obj(item.payload),input=obj(p.input);
    // Link a host attempt only to its exact original item, never collapse independent
    // commands that happen to have identical text (or ran in different directories).
    const linked=p.hostRecovery===true&&typeof p.recoveryOf==='string'&&entries.has(p.recoveryOf);
    const key=linked?p.recoveryOf:item.itemId,prev=entries.get(key);
    if(linked&&prev&&(prev.taskId!==item.taskId||prev.label!==entry.label))continue;
    entries.set(key,{...entry,itemId:key,workingDirectory:prev?.workingDirectory??entry.workingDirectory,attempts:(prev?.attempts??0)+1});
    if(!linked&&typeof input.CommandLine==='string'){
      const identity=JSON.stringify([item.taskId,entry.label]);duplicateCommands.set(identity,(duplicateCommands.get(identity)??0)+1);
    }
  }
  for(const row of entries.values())if((duplicateCommands.get(JSON.stringify([row.taskId,row.label]))??0)>1)row.recoveryEligible=false;
  const all=[...entries.values()],count=(state:ScheduleToolOutcome)=>all.filter(x=>x.outcome===state).length;
  return{entries:all.slice(0,200),total:all.length,succeeded:count('succeeded'),failed:count('failed'),unconfirmed:count('unconfirmed'),running:count('running'),daemon:count('daemon'),incomplete:incomplete||all.length>200};
}
export function unresolvedTool(item:ScheduleToolEvidenceItem){const outcome=evidenceItem(item).outcome;return outcome==='running'||outcome==='unconfirmed';}
