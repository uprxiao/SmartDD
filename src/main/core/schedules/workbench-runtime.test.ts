// F38 OPT01: observable payload and response contract only; not a tool isolation
// proof. Tests actual production helper reached by optimizer service.
import {expect,it} from 'vitest';
import {optimizationInput,parseOptimizationCandidate} from '@main/core/schedules/workbench-runtime';
import {newScheduleConfig,newSchedule} from '@shared/schedule';
const ORIG='# F38 原文\n\n- 输出本机合成状态  \n', OPT1='# F38 候选\n\n- 检查结果并报告\n', OPT2='# F38 最终候选\n\n- 列出失败原因和结果\n', REQUIREMENT='每次列出错误原因';
const OLD_CONFIG={...newScheduleConfig(),title:'F38 合成方案',prompt:ORIG,profileId:'chosen-profile'};const OLD_PLAN={schedule:newSchedule(),grace:60};
const content={config:{...OLD_CONFIG,projectId:'synthetic-project',cwd:'/private/tmp/never-send-fixture-path',profileId:'chosen-profile',model:'fixture-model'},schedule:OLD_PLAN.schedule,grace:OLD_PLAN.grace,enabled:false} as Parameters<typeof optimizationInput>[0];
it('sends source Markdown, previous candidate and explicit extra requirement strictly as editing data, not local project paths',()=>{
 const source=optimizationInput(content,{prompt:OPT1,changes:['整理结构']},REQUIREMENT);
 const json=JSON.parse(source.slice(source.lastIndexOf('\n\n')+2));
 expect(json).toMatchObject({title:content.config.title,prompt:ORIG,schedule:content.schedule,previous:{prompt:OPT1,changes:['整理结构']},feedback:REQUIREMENT});
 expect(source).not.toContain('never-send-fixture-path');expect(source).not.toContain('synthetic-project');
 expect(source).toContain('仅输出一个 JSON 对象');
});
it('accepts exact valid candidate Markdown and refuses malformed, empty, missing or extraneous response data',()=>{
 const valid={prompt:OPT2,changes:['追加失败原因']};
 expect(parseOptimizationCandidate(JSON.stringify(valid))).toEqual(valid);
 expect(parseOptimizationCandidate('```json\n'+JSON.stringify(valid)+'\n```')).toEqual(valid);
 for(const text of [undefined,'','只是进度文字','```json\nnot json\n```',JSON.stringify({prompt:'   ',changes:['x']}),JSON.stringify({prompt:OPT2}),JSON.stringify({...valid,extra:'not expected'}),JSON.stringify({prompt:OPT2,changes:['']})])expect(parseOptimizationCandidate(text)).toBeNull();
});
it('rejects oversized prompt payload and candidate rather than truncating and silently adopting',()=>{
 expect(()=>optimizationInput({...content,config:{...content.config,prompt:'中'.repeat(240000)}})).toThrow(/超出|上限/);
 expect(parseOptimizationCandidate(JSON.stringify({prompt:'a'.repeat(240001),changes:[]}))).toBeNull();
});
