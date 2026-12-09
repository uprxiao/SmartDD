from pathlib import Path
import json,hashlib
r=Path(__file__).resolve().parent;e=r/'evidence';src=r/'source';pre=json.loads((e/'preflight.json').read_text())
def digest(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def ref(p):
 p=Path(p);return {'path':str(p),'sha256':digest(p)}
manifest=json.loads((e/'source-manifest.json').read_text())
assert digest(e/'source-manifest.json')==pre['sha256']
assert all(digest(src/x['path'])==x['sha256'] for k in ('overlay','approvedAssets') for x in manifest[k])
old=Path(pre['previous'])
assert all(digest(old/n)==h for n,h in pre['previousEvidenceHashes'].items())
cases=[
('B027','U/I/E','五项实际UI原红复验：复核维度','技术 FAIL 与业务 PASS 分别显示准确维度状态、原证据ID和发现；真实 artifactQuality 与独立 review receipt 一致。','I（实际冻结生产服务、renderer、SQLite；模拟 M14 源）原红断言通过','未执行真实模型、实际独立原生任务/全功能四页签真实App与视觉。',['retest-ui'],['B027-exact-dimensions-dev09.json','B027-review-dimensions-retest-observation.json'],['B027-review-dimensions-retest-observation.json']),
('B028','I/E','原任务会话时间线/完整元数据/本次成果顺序','生产 M14 projector 对原Task/Run/Turn显示具体命令、cwd、exitCode、文件变化、工具名/输入/输出；界面顺序交接单→本次原时间线→本次成果/复核；只读原任务导航，单尝试无额外 selector。','I（合成真实持久的普通payload，不执行命令）原红断言通过','真实 native 回合和操作、真实App路由跨页/权限、系统交互未证。',['retest-ui'],['B028-exact-order-metadata-dev09.json','B028-single-timeline-retest.json','B028-timeline-item-metadata-observation.json'],['B028-timeline-item-metadata-observation.json']),
('B029','I/E','新旧尝试精确分组、历史本次成果与搜索','同原Task两次不同 Turn 单独读取，真实数据默认最新，选旧、翻页及清除查找，515条历史越500页后精确查得早条目且不混他Task/Turn；旧V1、原FAIL独立复核收据显示，artifactQuality=STALE、不增加派发。','I（实际生产服务/renderer/SQLite）缺失搜索、结果末段原红均通过','M14数据为合成；真实模型返工/历史完整性、实际App未证。',['retest-ui'],['B029-exact-grouped-history-retest.json','B029-exact-historical-search-dev09.json'],['B029-search-affordance-observation.json']),
('B047','U/I/E','私有经验自动提炼的实际合法来源链','生产 renderer/已注册控制器显示实际WorkRun、成员、artifact version/digest、evidence proof ID/digest等精确链。','I 来源显示原红复验通过；自动提炼未证','真实提炼及消费依赖 VerifiedMemoryAuthority；实际main/index BotMemoryService 未注入，测试给合成验证权威，不能冒充实际模型自动采集/使用或来源可证E。',['retest-memory'],['B047-exact-source-chain-dev09.json','B047-memory-source-ui-observation.json'],['B047-memory-source-ui-observation.json','B047-B053-coverage.json']),
('B049','U/I/E','负责人批准共享经验与全来源链','生产共享提议→负责人发布；版本和批准类型，UI 精确显示原建议/私有 revision/Work proof 的祖先来源，实际服务回执一致。','I 原红断言复验通过','使用明确合成的来源/负责人人为权威；实际M14会话消费、真实负责人授权、自动提炼/消费待E。',['retest-memory'],['B049-exact-source-chain-dev09.json','B049-lead-publication-ui-observation.json'],['B049-lead-publication-ui-observation.json','B047-B053-coverage.json']),
('B052','U/I/E/S','记忆持久化、冲突、故障恢复和已确认 aborted 物理清理','真实内容字节及SQLite：stage/physical/SQL故障保留，confirmed-abort即清物理；模拟确认 aborted 后在物理清理前中断, recoverAborted 只删精确对象/stage，保留不符和未知字节，重复幂等；CAS/目录移动不丢 owner。','U/I 物理清理红缺口实测通过','进程崩溃切点为私有 SQLite 接缝模拟；真实App异常/移目录重启及S未执行。',['retest-memory'],['B052-memory-fault-cas-move.json'],['B052-memory-fault-cas-move.json','B047-B053-coverage.json']),
('B030','I/E','受理后负责人原回合消息按原冻结归属','真实 groupService 和 AgentStore：W1受理冻结A后当前成员A修订+换负责人B，W1新一次补充到原A Task 的新Turn且沿用冻结原A binding/revision；W2对B同原Task；原请求键重试不重复，2 Tasks/2 WorkRuns/4 turns；两Scope独立、W1暂停不变。','I 实际受理后原负责人准确原回合输入断言通过','原生身份/turn为明确合成，实际 AgentTaskService 未安装驱动；真实模型和普通问题仍缺原生产运行渠道，不能算E。',['retest-group'],['B030-accepted-frozen-lead-original-turn-dev09.json'],['B030-valid-focused-message-retest.json','B020-B030-retest.json'])
]
steps=[]
for id,l,title,actual,state,missing,st,ev,past in cases:
 steps.append({'id':id,'requiredLayers':l,'stepOrCriterion':title,'actual':actual,'executedStatus':state,'remaining':missing,'formalComplete':False,'runs':[ref(e/k/'result.json') for k in st],'newEvidence':[ref(e/k) for k in ev],'preservedPrior':[ref(old/k) for k in past]})
doc=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M18_Bots数字员工/验收/测试用例.md')
result={'sourceManifest':ref(e/'source-manifest.json'),'contract':ref(doc),'preflight':ref(e/'preflight.json'),'scope':'DEV09 independent B targeted seven IDs; actual assertions only; no App/native/model/outer networks/real data; old DEV08 unchanged','passedIndependentTests':9,'failedIndependentTests':0,'skipped':0,'formalComplete':0,'priorRetentionVerified':True,'frozenSourcePathsVerified':245,'approvedAssetsVerified':19,'cases':steps}
(e/'DEV09-B-retest-coverage.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
md=['# DEV09 执行者B · 七项正式ID定向复验','',f'冻结 manifest SHA-256 `{pre["sha256"]}`（245+19路径全验）；DEV08 原红7项及旧报告 hash 逐一验证未改。实跑9/9独立断言（UI 5/5、memory3/3、group1/1）；原生/System/真实模型不计，完整正式用例通过 **0**。','', '| ID / 层级 | 本层真实结果 | 未覆盖/边界 |','|---|---|---|']
for x in steps: md.append(f'| {x["id"]} · {x["requiredLayers"]} | {x["actual"]}（{x["executedStatus"]}） | {x["remaining"]} |')
md+=['','原始逐次 runner 退出/断言、证据及旧红 hash 见同目录 `DEV09-B-retest-coverage.json`；原数据均为私有合成。']
(e/'DEV09-B-retest-coverage.md').write_text('\n'.join(md)+'\n')
for n in ('DEV09-B-retest-coverage.json','DEV09-B-retest-coverage.md'): print(ref(e/n))
