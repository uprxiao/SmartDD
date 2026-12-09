/** Entirely new, hand-authored inert text. No imported Work, template, Skill or project input. */
export const roleMarkers=['DEV44-DIRECT-DESK-SYNTHETIC-LEAD'];
export const roleKey='synthetic-desk-lead';
export const roleName='DEV44 合成桌牌单人负责人';
export const projectName='DEV44 全新合成桌牌文字修订项目';
export const teamName='DEV44 独立合成桌牌一人团队';
export const workTitle='DEV44 合成桌牌说明文字小修订';
export const question='合成资料：登记卡只有纸质版本，放在蓝色文件盒中。请仅用一句话概括，保留“纸质”“蓝色文件盒”，不创建 Work 或修改文件。';
export const questionRequired=['纸质','蓝色文件盒'];
export const original='合成桌牌：绿签；位置：左侧。';
export const v1Literal='合成桌牌：蓝签；位置：左侧。';
export const v2Literal='合成桌牌：蓝签；位置：右侧。';
export const skipReason='仅小型非代码文字修订，无额外独立复核规则，一人直接修订与确定性自验，不启研发链。';
const limits='仅修订下列自造原文字稿的普通文案，不读取/写入原项目文件、不启动外部发布、代码、命令或通用工具；仅由本团队唯一自建负责人用宿主私有文档产物及真实确定性文本验收，不使用额外成员、官方模板正文、方法/Skill或记忆输入。无强制独立复核关系。本轮失败或未知则停，不授权自动重试、追加任务或返工。';
export const requirementV1='【原文字稿】'+original+'\n【初始修订范围】仅把绿签改为蓝签，位置保持左侧。\n【初始准确目标】'+v1Literal+'\n'+limits;
export const requirementV2='【原文字稿】'+original+'\n【当前补充后的修订范围】把绿签改为蓝签，位置同时由左侧改为右侧。此前 V1 的“保持左侧”不再有效。\n【当前准确目标】'+v2Literal+'\n'+limits;
export const acceptanceV1='唯一普通修订文稿的成果正文须精确等于“'+v1Literal+'”；实际宿主确定性文档核对 PASS 方可交付。';
export const acceptanceV2='唯一普通修订文稿的成果正文须精确等于“'+v2Literal+'”；实际宿主确定性文档核对 PASS 方可交付。';
const cycle='每次受控效果只开启一次当前读取周期：wy_work_context 一次 → 按返回 required 清单逐项从offset=0完整读取 wy_work_input 原UTF8 text（若当次实际指明同绑定且完整收据可显式复用才用 wy_work_reuse_input）→ 直接一个获准效果。不要在读取与效果之间再请求 context。按实际原标识，不猜摘要、不另键重发未知。效果后开新的周期。';
export const def={
 name:roleName,role:roleKey,description:'由唯一负责人真实处理极短合成概要问答及获准的小型非代码文字修订',
 soul:roleMarkers[0]+'。准确遵守真实当前任务类型、当次用户输入和宿主冻结版本；不虚构证据或独立审核。',
 scope:'仅本次独立合成普通问答和合成桌牌私有文本修订。没有项目路径读取或写入、命令、通用原生工具、外发、官方方法/Skill、其他Work、私人记忆或独审。',
 sop:cycle+'\n先根据当前原委托判断是普通概述还是已确认工作：概要问答只处理用户当次提供的文字，直接一句话，不另发Work。获准文字修订按当前已确认的范围/验收，选择恰当成员与必要方法，并说明为什么可省略不适用的研发或独立复核；在仅有本人、没有额外复核规则且确为小文档时，直接承担修订及可判的实际自验。只做实际业务需要，不扩展范围，不擅自接受候选。明确的文字判据用宿主当前确定性文档验证合同；成果须为当前准确原文的修订稿，不以口头声明替代封存版本或真实验证证据。按宿主当前公开的受控协议和真实原回执推进；活动回合不把尚未核证的自验或资源视为终态，不提前申请交付。完成本回合后等待真实原宿主通知；如果收到原直接文档完成通知，读取当次获准的当前材料与原节点/尝试状态，依据已亲自执行的事实，只有当前全部门、原终态和权限均成立才申请原工作交付一次，由宿主独立重核。不要跨回合强读不在当前清单的旧原件。失败、未知、缺资料、权限受阻即停，不换键重发、额外任务、重新计划或扩大权限；没有重试授权。'
};
export const roleConfig=target=>({name:def.name,description:def.description,avatar:{kind:'initials',color:'#167d68'},workTypeIds:[],roleKeys:[def.role],model:target,skills:[],soul:def.soul,scope:def.scope,sop:def.sop});
export const limitsByPhase=Object.freeze({'locked-precondition':0,qualification:40,'ordinary-question':12,preparation:30,'work-execution':50,'closed-observation':0});
export const totalLimit=132;
