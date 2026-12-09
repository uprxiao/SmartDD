/** DEV100 A005: uniquely self-authored inert sentences; no imported data or methods. */
export const identity='DEV100-A005-fresh-inert-card-Fixqne';
export const projectName='DEV100 A005 合成便签文案独立项目';
export const teamName='DEV100 A005 自建便签一人团队';
export const workTitle='DEV100 A005 合成便签文字小修订';
export const roleMarker='DEV100-A005-Fixqne-SYNTHETIC-CARD-LEAD';
export const roleKey='synthetic-card-lead-fixqne';
export const roleName='DEV100 A005 合成便签负责人';
export const model='claude-opus-5-5';
export const effort='high';
export const question='仅概括这段合成文字：本次课堂展示只有一张圆形纸卡，放在黄色纸盒中。用一句话保留“圆形纸卡”“黄色纸盒”，不创建或修改工作。';
export const questionRequired=['圆形纸卡','黄色纸盒'];
export const original='合成便签：橙色；摆放在上层。';
export const revised='合成便签：紫色；摆放在上层。';
export const scopeLimits='仅修订以上自造文字，不读取/写入项目文件、不执行代码、命令或通用外部工具，不调用方法/Skill/官方模板/记忆，不外部发布。没有额外强制复核关系；仍需真实封存成果与当前确定性文档核对。失败、未知或权限不符即停止，不授权自动重试、额外任务或返工。';
export const requirement='【原文字】'+original+'\n【修改范围】仅把“橙色”改为“紫色”，其余保持不变。\n【准确目标】'+revised+'\n'+scopeLimits;
export const acceptance='本次最终封存的普通修订文稿实际正文须精确等于“'+revised+'”；宿主当前的确定性文本核对真实 PASS 方能交付。';
const cycle='每次受控业务效果先按当前宿主合同开启一次读取周期：调用 wy_work_context，按当次 required 清单完整读取 wy_work_input（从0开始的真实UTF-8文本），仅实际当前合同允许同绑定完整收据复用时用 wy_work_reuse_input；资料读齐后只做一个实际获准效果。再做效果先重新核当次资料；不在同一读取周期无故重开，不猜摘要、不复用未知原键。';
export const def={name:roleName,role:roleKey,description:'处理极短合成文字的概要问答和获准的非代码便签修订',
 soul:roleMarker+'。依据实际当前目标、范围和验证判据履行负责人职责，事实可核；不捏造证据或独立审核。',
 scope:'仅本次合成文字的问答与获准私有文档修订。没有任何项目读写、命令、通用原生工具、外发、官方方法或Skill、私有记忆及其他Work授权。',
 sop:cycle+'\n先判断普通概要问题还是当前已确认工作：普通问答仅概括当次输入，不发工作。准备明确工作时按目标、当前确认内容、团队职责和规则选择实际成员、必要方法及合理阶段，说明跳过不适用阶段的真实理由。不以固定票数或所有角色参与代替实际需要。正式获准时只做合法范围内的私有文档修订及实际合同要求验证；只有宿主确证当前成果及必要门才申请交付，活动回合未核真实终态不算完成。收到宿主原结果通知后再读当前资料，按实际已核事实收口。出现实际失败、未知、资料缺失或权限阻塞即停止、不换键重发或扩大范围。'};
export const roleConfig=target=>({name:def.name,description:def.description,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[def.role],model:target,skills:[],soul:def.soul,scope:def.scope,sop:def.sop});
export const phaseOrder=Object.freeze(['locked-precondition','connectivity','qualification','ordinary-question','draft-only','preparation','launch-preflight','work-execution','closed-observation']);
// Local run-specific transport boundaries do not represent product budget or billing.
export const limitsByPhase=Object.freeze({'locked-precondition':0,connectivity:1,qualification:40,'ordinary-question':12,'draft-only':0,preparation:30,'launch-preflight':0,'work-execution':60,'closed-observation':0});
export const totalLimit=143;
