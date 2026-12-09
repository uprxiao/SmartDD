"""Summarize completed evidence without provider invocation."""
from pathlib import Path
import json,hashlib
r=Path('/tmp/d13-team-chain')
def j(p):return json.loads((r/p).read_text())
m=j('evidence/result.json');s=j('supplement/evidence/result.json');c=j('root-cause/evidence/result.json');md=j('memory-probe/evidence/offline-reconciled.json')
cfg=j('bot-prototype-config.json'); ar=j('evidence/v2-host-tests.json'); ext=j('evidence/v2-exact-extra.json'); v1=j('evidence/v1-host-reconciled.json')
allroles={**m['roles'],**s['roles'],**c['roles']}
mapids={
'def-member-lead':['lead','lead-delivery','delivery-schema-v2'],
'def-member-architect':['architect'],
'def-member-developer':['dev-deepseek','development-root-cause'],
'def-member-developer-glm':[],
'def-member-developer-codex':['dev-codex-v1','dev-codex-v2','development-codex-root-cause'],
'def-member-tester':['tester','tester-schema-v2'],
'def-member-standard':['standard-review'],
'def-member-spec':['spec-review-v1','spec-review-v2'],
'def-product':['product'],
'def-doc':['doc-author'],
'def-deploy':['deploy-preparation'],
'def-docs-lead':['docs-lead']}
matrix=[]
for x in cfg['definitions']:
 roles=mapids[x['id']]
 good=[allroles[k] for k in roles if allroles.get(k,{}).get('status')=='passed-native-role']
 names=sorted(set(n for a in good for n in a.get('skillNames',{})))
 notconsumed=sorted(set(x['skills'])-set(names))
 matrix.append({'id':x['id'],'name':x['name'],'prototypeModelId':x['modelId'],'prototypeProfileId':x['profileId'],'configuredMethods':x['skills'],'nativeRoleOperations':{k:allroles.get(k,{}).get('status','not-run') for k in roles},'positiveActualModelRoutes':sorted(set(a.get('route','')+':'+a.get('actualModel','') for a in good)),'actualConsumedCandidateNames':names,'configuredNotConsumed':notconsumed,'cannotClaimExactProductionModelOrPack':True})
consumed=sorted(set(n for a in allroles.values() if a.get('status')=='passed-native-role' for n in a.get('skillNames',{}) if not n.endswith('-candidate')))
positive=sum(a.get('status')=='passed-native-role' for a in allroles.values())
count=m['modelPromptsIssued']+s['modelPromptsIssued']+c['modelPromptsIssued']+2
summary={'status':'default candidate actual model role slot loop passed under corrected schema; formal implementation not verified; nondefault document coordinator unknown; GLM blocked','actualNativeUserPrompts':count,'nativeRolePositivePrompts':positive,'memoryPositiveNativePrompts':sum(x['passed'] for x in md['roles'].values()),'actualSourceMethodsConsumedInAdaptation':consumed,'countMethods':len(consumed),'originalGateChecks':m['checks'],'correctedGateChecks':s['checks'][:3],'rootCauseChecks':c['checks'],'memoryOffline':{k:v for k,v in md.items() if k!='roles'},'realV1Red':v1,'exactV2Primary':ar,'exactV2Extended':ext,'matrix':matrix,'default8':cfg['teamTemplates'][0]['definitionIds'],'limitations':['Role/native sessions and Skills research adaptations real, not formal default template config or full production M13/14/17/18 integration.','AGY Gemini-4-hydrogen; Claude Code DeepSeek-flash route (not Opus); DeepSeek-flash via Claude native compat (not demo Coding Provider wiring); Codex gpt-6.1-sol. Exact GLM and Opus unavailable in prior authorized env.','V1 defect intentionally controlled; host initially declined duplicate helper; independent B still diagnosed casefold. Offline extraction preserved exact bodies and identical helper AST; primary V1 no assertion receipt; red 4/7 actual reconciled.','V2 primary raw exact SHA 6/6, repeated 6/6, extension 7/7 reexecuted against exact SHA after normalized extraction mismatch detected by tester.','Tester returns observed host verification and own designs, not claims own runtime execution. Actual tests host orchestrated.','First tester schema lacked top-level verdict; strict initial gate stayed blocked despite manager ready. New revision explicitly specified verdict and digest, both actual tester and manager rerun then strict gate accepted.','Memory evidence positive from original actual native tool receipts recovered offline after initial collector concatenated commentary with JSON; no ACL/security isolation or actual app persistence proof.','Nondefault docs-lead timeout unknown (no retry); doc-author based on confirmed owner facts only, deployment is read-only prep, both local research-only placeholder adapters.']}
(r/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
lines=['# D13 真实 Bot + Skills + 模型研发交付链（隔离候选研究）','',
'## 结论和范围',
f'- 实际新 native user prompts {count} 个；默认八个角色槽均有真实候选模型成功且全部角色的选定（可证源）Skill 实际加载/消费。原型配置仍是 demo alias，不可宣称生产真实组合全部已验证。',
f'- 实际 native 角色正向 {positive} prompts；另两真实记忆会话由离线收据核验通过 {sum(x["passed"] for x in md["roles"].values())}/2；文档负责人一次提交 130s 无终态，原键未重发；GLM 未配置阻塞。',
f'- 已冻结源并实际 native 消费的不同方法 {len(consumed)} 个（{", ".join(consumed)}）。此为从真实已审计第三方源写成的 research adapters；不是将原包所有脚本与依赖正式发行。',
'- 研发小任务：本地 Python 任务筛选纯函数，真实产物逐角色传递；合成业务数据，不访问用户日常资料，不做发布。测试实际运行独立临时项目，AST 限定纯函数、无网络与外部 IO。','',
'## 实际角色配置覆盖','',
'| Bot | 真实实际候选模型/驱动 | 正向方法消费 | 仍未消费的正式配置 |',
'|---|---|---|---|']
for x in matrix:
 lines.append('| '+x['name']+' | '+(', '.join(x['positiveActualModelRoutes']) or '无；'+', '.join(x['nativeRoleOperations'].values()))+' | '+(', '.join(x['actualConsumedCandidateNames']) or '无')+' | '+(', '.join(x['configuredNotConsumed']) or '无（仅本轮适配消费层）')+' |')
lines+=['','**实际模式差异**：AGY gemini-4-hydrogen；产品/架构/规范/文档作者的 Claude Code 实际账号是 deepseek-flash，不是 Opus；研发·DeepSeek 使用 Claude-native Anthropic compat 已批准路由而非演示 coding-demo；Codex 实际 gpt-6.1-sol 不等同已配置应用默认。GLM 无已证明确配置；不得静默替换。四个模板占位 technical-writing、test-evidence、review-checklist、project-verification 尚缺正式冻结包。本轮 doc-author、deploy 仅本地 research-only 附加 adapter，明确不是正式占位名已安装。','',
'## 真实 A/B 研发审核闭环与错误保留','',
'- 负责人/产品/架构：实际 origin Skills marker 与原生完成工具收据；产品文档列出空参数、顺序、原对象、casefold 与 AND 等验收；架构比较两结构，形成两个纯函数接口。',
'- DeepSeek 产出实际 matches_status；Codex A 实际初版 filter_tasks 故意只做 case-sensitive，是**受控红例，不宣称模型自由生成缺陷**。它额外复述完全相同 helper，初版宿主 integration AST 拒绝重复实现，保留 v1-host-tests.json。B 在真实独立 native session 发现主 host 断言为空，同时独立指出缺 casefold 使 beta 仅匹配 c，应该 b、c。离线只按职责抽取原生成函数、验证重复 helper AST 完全一致，V1 4/7 红点可重现。',
'- A 在同一 native thread 续做 V2，B 在自己的原独立 native thread 续审。V2 真实 primary host 6/6，规格评审明确当前 V2 PASS，规范独立 PASS。额外 Unicode Straße/STRASSE 与原对象/不改输入 7 条；tester 识别不同空行造成额外提取的 digest 不同，追加保留主 raw V2 原字节同 SHA 复跑 7/7。真实 SHA '+ar['codeSHA256']+'。',
'- 主 tester 原真实输出四个 case verdict PASS，但没有顶层 verdict，原严格门禁未通过，负责人说 ready 也不得放行。补正是**新合同修订**，非重发未知：同一主 V2 原字节 6/6 重复执行，新的真实 tester 明确顶层 PASS、主 artifact digest，负责人新真实回合明确 digest/ready，独立 spec/standard PASS，严格候选 gate 通过。新 tester 不宣称独立运行测试，只核 host 实跑证据；host 才是客观执行。',
'',
'## 真实 Bot 私有 / 团队共享记忆消费',
'- 真实 Codex A/B 新 native session 各自只得到 own private/shared team/current task 三个独立合成文件。实际 cat 工具成功返回完全匹配的三份字节 SHA；不同私有 preference marker、同团队 decision digest、各自 task 正确。未提供对方私有文件或 marker；两角色互不输出对方 marker。原 collector 因拼接 commentary + final message 产生 JSON parse error，离线从真实 completed final JSON/原始 read receipts 重新核验，不新增模型请求，保留红记录。',
'- 只证明选装上下文实际消费，不证明 OS/宿主 ACL、跨项目真实拒绝、生产记忆持久化/Reopen 或长期存储。','',
'## 必须继续验证的正式接线',
'1. 实际真实 Provider 选配目录、真实 model IDs/账号路由与能力，Opus/GLM 不自动替换；模板应绑定清晰选配，不承诺示例别名已生效。',
'2. 正式 M13 Registry 安装、独立 Bot Skill allowlist、冻结包/版本/digest、四个占位补真包及条件触发/冲突。不能因为本轮适配真实消费便把 raw 原包所有外部脚本、tracker 或新权限开放。',
'3. 正式 Host 结构化 verdict schema（明确顶层、当前确切 artifact bytes digest、reviewer session 实证、未知/迟到/撤权/重启）与 D12 小规模桥接结合；源等价不代表 digest 相同。现行 M14 普通 completed 不代表审核通过。',
'4. 真实生产 Bot/Team/Work 身份、记忆存储与 ACL、同一事务/recovery、Provider 回执与队列、正式 UI 以及全部 I/E/S 验收，未完成。','',
'## 证据入口','- 主链 evidence/result.json；各 role *-result.json、*-native.json / *-rpc-redacted.json、*-skills/NOTICE.json，artifact/ 真实产物，原 v1/v2-host-tests.json 与 v1/v2-host-reconciled.json、v2-exact-extra.json。',
'- supplement/evidence/result.json（明确新 tester schema 与最终候选 gate、非默认）；root-cause/evidence/result.json（补充实际 root-cause 方法源和两开发候选）。',
'- memory-probe/evidence/result.json 原 collector 红记录与 offline-reconciled.json 真实收据核验。',
'- summary.json 是本报告的机器可读完整覆盖矩阵；base-commit、prototype-source 和 native-binaries SHA；manifest SHA、cleanup-all 与 secret-scan 确保边界。未经授权不复制 runtime、真实账户秘钥或日常目录，不改生产源码。','']
(r/'README.md').write_text('\n'.join(lines))
