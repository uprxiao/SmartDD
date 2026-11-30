import type {ScheduleRunTrigger} from '@shared/schedule';
import type {DriverId} from '../agent/capabilities';

export const FIXED_SCHEDULE_CONTEXT='本计划唯一正式调度入口是 WillYou 内置定时任务。宿主负责触发；不需要询问用户如何定时，也不要另行创建或配置调度。';
export const SCHEDULE_RESULT_MARKER='WILLYOU_SCHEDULE_RESULT';
export const SCHEDULE_QUESTION_CODE='schedule_question_handled';
export type ScheduleQuestionKind='fixed_context'|'business'|'optimization';
export type ScheduleQuestionState='declining'|'declined'|'stopped'|'unconfirmed';
export type ScheduleQuestionRecord={kind:ScheduleQuestionKind;state:ScheduleQuestionState;question:string;nativeRequest:string};

export function scheduleDispatchContext(trigger:ScheduleRunTrigger):string|undefined{
  if(trigger==='optimization')return undefined;
  if(trigger==='trial')return ['【WillYou 宿主执行上下文】本次是独立试运行，由当前按钮即时发起，不创建或启用正式计划。',FIXED_SCHEDULE_CONTEXT,'请执行本轮业务并提交最终结果，只有缺少影响结果的必要业务规则时才请求澄清。已知规则自行执行；实际授权和登录遵循原机制。'].join('\n');
  return ['【WillYou 宿主执行上下文】'+(trigger==='scheduled'?'本次由 WillYou 内置调度器自动触发。':'本次由用户点击 WillYou 定时计划的立即运行。')+'这是无人值守的正式计划执行。',FIXED_SCHEDULE_CONTEXT,'按用户已明确的业务范围和权限执行；普通低风险决定自行判断并记录依据，不请求用户选择。必须本人授权、登录等仍使用原审批机制。遇到不可推断的必要业务规则或工具失败，提供原回执、已完成部分、原因和待处理项，不把进度当最终结果。','如果本轮业务澄清未获回答，仍应完成可执行的部分。最终回复必须给出本轮成果和未完成事项，并在末尾独立一行写 '+SCHEDULE_RESULT_MARKER+': COMPLETED（确已完成）或 '+SCHEDULE_RESULT_MARKER+': NEEDS_RULE（仍缺规则）；不得谎报完成。'].join('\n');
}
type NativeQuestion={question?:unknown;header?:unknown;options?:unknown;isSecret?:unknown;secret?:unknown;type?:unknown};
function questions(payload:unknown):NativeQuestion[]{
  if(!payload||typeof payload!=='object')return [];
  const p=payload as {input?:{questions?:unknown};params?:{questions?:unknown}};
  const data=p.input?.questions??p.params?.questions;
  return Array.isArray(data)?data.filter((q):q is NativeQuestion=>!!q&&typeof q==='object').slice(0,20):[];
}
const text=(v:unknown)=>typeof v==='string'?v:'';
const optionText=(q:NativeQuestion)=>Array.isArray(q.options)?q.options.map(o=>o&&typeof o==='object'?text((o as {label?:unknown}).label):text(o)).join(' '):'';
export function isSecretQuestion(payload:unknown):boolean{
  return questions(payload).some(q=>q.isSecret===true||q.secret===true||q.type==='secret'||/(密码|验证码|密钥|令牌|api[ _-]?key|password|one.time code|credential|access token)/i.test([text(q.header),text(q.question)].join(' ')));
}
function fixedQuestion(q:NativeQuestion):boolean{
    const label=[text(q.header),text(q.question)].join(' '),options=optionText(q);
    const mechanism=/(定时|调度|每日自动|定期自动|automati[cs]|schedul|cron|launchd)/i.test(label);
    const mechanismChoice=/(触发(?:方式|机制|方法)|定时方式|调度方式|调度机制|(?:哪种|什么|如何|怎么).{0,15}触发|trigger (?:method|mechanism)|(?:how|which).{0,25}(?:trigger|schedul)|schedul(?:er|ing method))/i.test(label);
    const implementationOptions=/(willyou|will[\s·_-]*(?:自己|自身|内置)|will[\s·_-]*schedul)/i.test(options)&&/(launchd|cron|systemd|外部|other schedul|both|两种)/i.test(options);
    return mechanism&&(mechanismChoice||implementationOptions)||implementationOptions&&/(触发|schedul|定时|自动运行)/i.test(label);
}
export function isFixedScheduleQuestion(payload:unknown):boolean{return questions(payload).some(fixedQuestion);}
export const questionSummary=(payload:unknown)=>questions(payload).filter(q=>!q.isSecret&&!q.secret).map(q=>[text(q.header),text(q.question)].filter(Boolean).join(' · ').slice(0,500)).filter(Boolean).slice(0,8).join('\n')||'未提供可读取的业务问题';
export function scheduleQuestionKind(trigger:ScheduleRunTrigger,driver:DriverId,payload:unknown):ScheduleQuestionKind|null{
  if(driver!=='claude-sdk'&&driver!=='codex-app-server')return null;
  if(trigger==='optimization')return 'optimization';
  if(isSecretQuestion(payload))return null;
  if(isFixedScheduleQuestion(payload)){
    if(trigger!=='trial'&&questions(payload).some(q=>!fixedQuestion(q)))return 'business';
    return 'fixed_context';
  }
  return trigger==='trial'?null:'business';
}
export function scheduledQuestionDecline(driver:DriverId,kind:ScheduleQuestionKind):unknown{
  if(driver==='codex-app-server')return {answers:{}};
  if(driver!=='claude-sdk')throw new Error('当前执行器不支持业务问答拒绝协议');
  const message=kind==='optimization'?'本次仅整理提示词，不执行任务或请求用户输入。请直接返回优化文本。':kind==='fixed_context'?FIXED_SCHEDULE_CONTEXT+' 若仍有必要业务澄清，请只在试运行中重新提出真正的业务问题，不夹带已知调度信息。':FIXED_SCHEDULE_CONTEXT+' 无人值守正式计划，不向用户请求业务答案。按已确认的规则继续；若确实缺少必要业务规则，请报告已完成部分和缺口，并明确本轮是否完成。';
  return {behavior:'deny',message};
}
export function scheduleResultMarker(reply:string|undefined):'completed'|'needs_rule'|null{
  const m=reply?.trimEnd().match(new RegExp('(?:^|\\n)'+SCHEDULE_RESULT_MARKER+':\\s*(COMPLETED|NEEDS_RULE)\\s*$','i'));
  return m?.[1].toUpperCase()==='COMPLETED'?'completed':m?.[1].toUpperCase()==='NEEDS_RULE'?'needs_rule':null;
}
export function scheduleResultBody(reply:string|undefined):string{
  return (reply??'').replace(/(?:^|\n)WILLYOU_SCHEDULE_RESULT:\s*(?:COMPLETED|NEEDS_RULE)\s*$/i,'').trim();
}
