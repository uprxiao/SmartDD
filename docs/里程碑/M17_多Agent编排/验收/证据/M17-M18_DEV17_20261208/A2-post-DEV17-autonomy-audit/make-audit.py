from pathlib import Path
import json,re,hashlib,collections
R=Path('/private/tmp/willyou-bot-development.g3HVpS')
D=R/'A2-post-DEV17-autonomy-audit'
BASE=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M17_多Agent编排/验收')
rows=json.loads((D/'rows.json').read_text())
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
groups={
'P0_LOCAL_APP': ('优先：合同本身允许本地无模型，真App剩余；并非已过','A015 A079 B015 B018 B032 B033 B034'),
'P1_LOCAL_APP_SYSTEM': ('次优：本地真App+实际物理/S，现有授权和真实scope足则可完成','A081 A082 B052'),
'P1_LOCAL_HOST_CONDITIONAL': ('本地实际host/进程可补；全例另有前置或手动恢复，不能提前计整例','A063 A087'),
'P2_REAL_OLD_BUILD_CONDITIONAL':('需可追溯实际旧构建/旧历史，再做真实升级；不得用日常DB或合成替代两Build','A083 B063 B068'),
'P2_QUALIFICATION_OR_STATE_CONDITIONAL':('真App操作可推进；真实合资格模型/accepted/实际在途/原收据等仍是完成前置','A014 A016 A017 A080 B006 B016 B022 B023 B024 B031 B067'),
'LOCAL_HOST_PARTIAL_ONLY': ('可独立补本地Git/物理host/数据/I/S，但现行合同仍明确需真实native或授权层','A025 A033 A039 A047 A053 A055 A060 A061 A071 A107 B036 B045 B046 B062'),
'LOCAL_APP_PARTIAL_ONLY': ('已有局部U/I/E或可继续本地界面；完整合同仍需要真实native/AI/供应商/授权/真实业务','A001 A004 A006 A007 A008 A009 A010 A019 A022 A028 A040 A042 A045 A048 A050 A051 A052 A054 A056 A057 A058 A059 A064 A065 A066 A068 A075 A076 A084 A085 A086 A092 A093 A096 A097 A099 A102 A104 A105 A106 B001 B007 B010 B011 B013 B019 B020 B025 B027 B028 B029 B030 B039 B040 B041 B042 B044 B047 B049 B050 B051 B053 B061 B064 B070 B072 B074 B075 B078 B080'),
'PURE_UI_NATIVE_REQUIRED': ('原层级仅U/I，但实际native、专业语义或真实provider证据属于该I本身；新增合成不补整例','A021 A032 A036 A038 A043 A067 A073'),
'REAL_USER_OR_AUTH_REQUIRED': ('本人或真实有权决策/外部授权/预算或真实专业过程必要；当前不要求本人','A034 A035 A046 A069 B003 B043 B065'),
'PRODUCT_REVIEW_PENDING': ('真实项目无Task owner正向接线待评审；不造Task/不借他人权限；其余E/S亦未全','B035'),
'LEDGER_BLOCKED': ('原账明确阻塞：所列实际原生负责人/执行器/ACL前置缺，不能由本地宿主夹具替代','A018 A027 A041'),
'NATIVE_OR_PROFESSIONAL_REQUIRED': ('原账明确实际native/provider/专业原始执行、真实S/E或原生权限，排除无模型完成','')
}
membership={}
for group,(desc,ids) in groups.items():
 for i in ids.split():
  assert i not in membership, (i,group,membership.get(i))
  membership[i]=group
entries={
'A015': ('纯本地候选；F4 控钟过期全部五入口与无 Run 等已实证，剩从 UI 原来源历史查 exact 原键、expired 原因与不复活；只用独立实际 DB 生成过期记录，不构造已接受或原生任务。',
 ['DEV08-A-formal/qualification-and-clock/plan-service.test.ts','DEV08-A-formal/qualification-and-clock/work-launch.test.ts','DEV08-A-formal/formal-dev08-a-results.json','DEV07-app-driver-fixed.mjs']),
'A079':('原合同前置明示“不真实连接外部系统”；实际 Host 未登记受管操作 inert 负例、外部0已有。剩真实 App 查唯一官方团队/项目入口、工具配置与旧普通任务既有合法入口，只核可见可达，不连接外部、不作请求。',
['DEV09-A-next/phase1-initial-fixture.ts','DEV09-A-next/formal-dev09-a-next-results.json','DEV07-app-driver-fixed.mjs','DEV17-E-root/B004-exact-webp-driver.mjs']),
'B015':('原C1没有模型运行前置。真实打包App取消/no-op；两独立窗口同expected revision并操作CAS；受控合法物化/事务失败、重开且原有效历史不变。故障注入须单独取证、不可冒未改变包环境。',
['DEV07-B-formal/evidence/B015-ui-noop-conflict.json','DEV07-B-formal/evidence/B015-instance.json','DEV07-B-formal/evidence/coverage-final.json','DEV07-app-driver-fixed.mjs','DEV15-E-root/B002-final-driver.mjs']),
'B018':('原步骤3是“撤销升级权限或使B失效”的OR。合法使用独立无效B而非扩大/撤销真实系统权；真两窗口 v2预览→v3/当前配置漂移→旧确认冲突；无效B阻断、当前指针无变化。已有U/I，缺真正E。',
['DEV07-B-formal/evidence/B018-ui-stale.json','DEV07-B-formal/evidence/B018-guards.json','DEV07-app-driver-fixed.mjs','DEV15-E-root/B002-final-driver.mjs']),
'B032':('已有真四配对和计算样式，余原支持的右键全菜单/各组清单、组收起/恢复、实际拖放前后核文件/UI态。仅真实 Electron 交互，若某拖放必须系统则按已有S授权，不借用renderer替代。',
['DEV12-E-B/files-final-targeted-driver.mjs','DEV12-E-B/files-targeted-driver.mjs','DEV12-E-B/DEV12-E-B-coverage.json']),
'B033':('真正不同 worktree、同名且不同hash；由原Task按钮和群消息实际打开精确lease/内容，关闭再原消息重开、查真实计数不派发/停止。已有两项目/alternate root真实E不是实际worktree全链。',
['DEV11a-app-driver.mjs','DEV12-app-driver-2.mjs','DEV12-E-B/files-final-targeted-driver.mjs','DEV12-E-B/DEV12-E-B-coverage.json','DEV17-source/src/main/core/bots/plan-service.test.ts']),
'B034':('回原物理绑定测试库，不复制gate。真实V1/V2内容、只读和跨项目已实证；需原完整diff/附件与原链接撤权/不存在来源的实际UI动作、回V2，保持物理hash/历史和lease；禁止使用日常文件。',
['DEV14a-E-root/B034-history-driver.mjs','DEV14a-E-root/B034-history-final/result.json','DEV12-E-B/history-targeted-driver.mjs','DEV12-E-B/DEV12-E-B-coverage.json']),
'A081':('可和 B032/033/034 共安排实际App；两个合法独立Work真实文件、历史版本、实际FileWorkspacePanel、重新选择与真实授权撤回/不可用。仅已授予私有scope内；需要实际原生lease或后台任务时若无真已拥有状态则仍部分。',
['DEV09-A-next/phase1-initial-fixture.ts','DEV09-A-next/formal-dev09-a-next-results.json','DEV12-E-B/files-final-targeted-driver.mjs','DEV14a-E-root/B034-history-driver.mjs']),
'A082':('前置明确私有loopback、真实Git、独立PTY，不要求供应商。原BrowserWorkspace actual page/title/owner、Work diff真实版本、原终端真实cwd/PID/退出及另目标不变。需实际Work scope授权；本沙箱普通loopback/AF_UNIX受限，只由已有获准协调者路径做，不绕过。',
['DEV09-A-next/phase1-initial-fixture.ts','DEV09-A-next/formal-dev09-a-next-results.json','DEV14a-E-B/B035-driver.mjs','DEV14a-E-B/B035-expired-targeted-driver.mjs','DEV12-app-driver-2.mjs']),
'B052':('只用独立物理库，真实两编辑页同版本CAS（已有合成RPC真组件I，不冒真E）；实际stage/物化/事务故障与重开同宿主、项目合法根物理移动；稳定ID/未知保留、exact hash与journal/S。不能把SQLite断点模拟冒进程中断。',
['DEV08-B-formal/evidence/B052-two-editors-cas-ui.json','DEV08-B-formal/evidence/B052-memory-fault-cas-move.json','DEV09-B-formal/evidence/DEV09-B-retest-coverage.json','DEV17-source/src/main/core/bots/memory-service.test.ts']),
'A063':('实际两个scope隔离宿主与SQLite peer，不只是两个连接；旧真实owner=liveness物理证据，second候选拒写/拒重复；只停止本轮已授权精确旧子进程和组，另测试子进程不影响；新gate/原恢复/手动继续。若实际业务资源只能靠真实native构造，则停在物理锁部分。',
['DEV09-A-formal/recovery/plan-service.test.ts','DEV09-A-formal/formal-dev09-a-results.json','DEV17-source/src/main/db/managed-client.test.ts','DEV17-source/src/main/db/database-access-gate.test.ts','DEV15-A-B002-precondition/precondition-fixture.ts']),
'A087':('本组可补的最小独立物理stage-only：不用重复已绿的落盘未登记/commit rollback/同键重放/实际缺失。实际生产 BotContentStore 私有文件SQLite，在预声明窗口中断真实本轮子进程并重开核journal/文件/hash/无注册资格；保留未知，不能借此称其他所有断点、真实App手动继续/native author完整。',
['DEV09-A-next/phase2-content-initial-fixture.ts','DEV09-A-next/formal-dev09-a-next-results.json','DEV17-source/src/main/core/bots/content-store.ts','DEV17-source/src/main/core/bots/plan-service.test.ts']),
'A083':('需真实可追溯旧快照与真实旧/新构建相同原运行谱系；已有0043/0040实际生产schema私有夹具不是旧真实用户备份。若有独立旧包可真实生成原普通Task/历史、M16 accepted/unknown/原worktree才可复验；不能借日常库或仅改数据库标签冒旧应用。',
['DEV09-A-next/formal-dev09-a-next-results.json','DEV17-source/src/main/db/managed-client.test.ts','DEV17-source/src/main/db/database-access-gate.test.ts']),
'B063':('原要求受权复制旧真实库含 tasks/skills/schedule/项目，不读取日常库。若当前有实际独立旧包和它真实产生的旧库，可完成新包迁移、配置后重开/失败恢复/旧客户端保护；现合成生产形状 0052→0053仅旧/新schema I。',
['DEV09-A-next/formal-dev09-a-next-results.json','DEV17-source/src/main/db/managed-client.test.ts','DEV17-source/src/main/db/database-access-gate.test.ts','DEV15-A-B002-precondition/precondition-fixture.ts']),
'B068':('必须两个真实应用构建、经审manifest v1/v2、用户自建/复制/修改、两实例、冻结工作与独立记忆，选版后重启幂等及受控失败。旧九岗是否存在不强造。只有实际旧隔离Build可独立生成原状态才继续，与当前相同版本内metadata夹具严格区分。',
['DEV07-B-formal/evidence/B068-upgrade-success.json','DEV07-B-formal/evidence/B068-seed-recovery.json','DEV07-B-formal/evidence/B068-seed-failure-observation.json','DEV07-app-driver-fixed.mjs']),
'A014':('U/I withdraw/accept/CAS已绿。实际App有权撤回与重启历史可补E；但B先真正accept、C同时真实withdraw/accept需真实合法可用资格与accepted。未核前只做A的撤回，不计整例。',
['DEV07-A-fixes-formal/formal-a-fixes-results.json','DEV07-app-driver-fixed.mjs']),
'A016':('U/I key与漂移/unknown已证。实际UI修正→reprepare、查原键不重发；accepted恢复仍依赖真实有效accept/原Run，不能造accepted fixture当实际原生。',
['DEV08-A-formal/formal-dev08-a-results.json','DEV07-app-driver-fixed.mjs']),
'A017':('真App重新开、真实原来源三态历史与scope撤权。accepted和真实授权/继续必须拥有，没有不得造；可补prepared/rejected历史E。',
['DEV07-A-fixes-formal/formal-a-fixes-results.json','DEV07-app-driver-fixed.mjs']),
'A080':('可补真实App四板块/历史导航、真实持久化版本；原需真实生成角色/成果/测试回执，受控I历史不能冒真实专业，不计整例。与 B027-B029/B080 既有driver配合。',
['DEV09-A-next/phase1-initial-fixture.ts','DEV09-A-next/formal-dev09-a-next-results.json','DEV08-B-formal/evidence/B027-four-tabs-actual.json','DEV08-B-formal/evidence/B029-exact-grouped-history-retest.json']),
'B006':('协调者另已领B006 E，避免重入。原C4需实际可用Profile/模型/effort及两个合法方法包、一个不可用项；B002合法配置引用不等于可用资格。需已有真实合法选择与完整非官方包即可本地，不触发真实模型/授权扩大；否则还是部分。',
['DEV07-B-formal/evidence/B006-service.json','DEV07-B-formal/evidence/B006-ui.json','DEV15-A-B002-precondition/evidence/B002-precondition-handoff.json','DEV15-E-root/B002-final-driver.mjs']),
'B016':('真界面具体A2/隐式默认及历史；实际已批准成员能力、两Work真实可选择资格及失效必须实际。可只补A保存/A2不变/目录/配置；不得合成qualification充完整。',
['DEV07-B-formal/evidence/B016-B017-B019-versions.json','DEV07-B-formal/evidence/B016-ui-direct-edit.json','DEV07-app-driver-fixed.mjs']),
'B022':('真界面唯一确认、seen版本与原key；但原唯一实际accepted Run/后续需要合资格真实准备，不以持久合成身份替代。仅补真拒绝/确认界面E。',
['DEV08-B-formal/evidence/B022-confirm-version-launch.json','DEV08-B-formal/evidence/B022-A006-accepted-scope-ui.json','DEV07-app-driver-fixed.mjs']),
'B023':('真负例UI可补；必要方法缺项、真实配置漂移已I部分、原接受回执unknown需 actual accepted/仍同key服务，不能把synthetic证明冒production accepted。',
['DEV08-B-formal/evidence/B023-original-unknown-receipt.json','DEV08-B-formal/evidence/B023-preflight-drift-ui.json','DEV07-app-driver-fixed.mjs']),
'B024':('真撤回未接受负例可补；原native合规受理后的停止/系统资源及真安全收尾缺，不能造运行中Task。',
['DEV08-B-formal/evidence/B024-cancel-withdraw-race.json','DEV08-B-formal/evidence/B020-B030-retest.json','DEV07-app-driver-fixed.mjs']),
'B031':('原任务/群四主题尺寸、栏按钮/终端部分E已证；实际已获权Browser末标签/关闭可无模型，其他真正活动Bot不停止仍需存在真实工作活动。不能用一个假在途状态结整条。',
['DEV11a-app-driver.mjs','DEV12-app-driver-2.mjs','DEV14a-E-B/B035-driver.mjs','DEV09-B-formal/evidence/B031-B036-expanded-layout-route.json']),
'B067':('配置两团队真实角色关系、保存和跨项目/自审负例可补；原必须实际发起要求复核Work、冻结真实合资格成员/规则、实际动态门，真实资格未有不能闭。',
['DEV07-B-formal/evidence/B067-runtime-plan.json','DEV07-B-formal/evidence/B067-ui-defaults.json','DEV07-app-driver-fixed.mjs']),
'B035':('实际真实合法Task A/B独立页、关闭、重开、归档过期阻断已有。草案无Task正向真实owner接线仍待产品评审；原合同明确无owner阻塞不算通过，禁止虚构执行任务。余直接错owner/pageRef及E/S仍可局部推进。',
['DEV14a-E-B/B035-driver.mjs','DEV14a-E-B/B035-expired-targeted-driver.mjs','DEV14a-E-B/coverage.json'])
}
def link_records(s):
 result=[]
 for tag,relative in re.findall(r'\[([^\]]+)\]\(([^)]+)\)',s):
  if relative.startswith(('http:','https:')):
   result.append({'label':tag,'relative':relative,'present':None,'note':'未访问外网'})
  else:
   file=BASE/relative.split('#')[0]
   result.append({'label':tag,'relative':relative,'present':file.is_file(),'actualPath':str(file)})
 return result
def file_record(rel):
 file=R/rel; return {'relative':rel,'present':file.is_file(),'sha256':sha(file) if file.is_file() else None,
   'type':'driver-source' if rel.endswith('.mjs') else 'fixture-source' if rel.endswith(('.ts','.py')) else 'existing-evidence'}
status_count=collections.Counter(x['status'] for x in rows.values())
assert len(rows)==187 and status_count=={'通过（原基线）':14,'部分':170,'阻塞':3},status_count
excluded=sorted(x['id'] for x in rows.values() if x['status']=='通过（原基线）')
out=[]
for key,x in rows.items():
 if x['status']=='通过（原基线）': continue
 i=key.split('-')[1]
 group=membership.get(i,'NATIVE_OR_PROFESSIONAL_REQUIRED')
 desc=groups[group][0]
 if i in entries:
  recommendation,files=entries[i]
 elif group=='PURE_UI_NATIVE_REQUIRED':
  recommendation='严格原I合同仍缺真实执行，不能以新synthetic或仅SQLite green结案。见下列原用例缺项原文。';files=[]
 elif group=='LEDGER_BLOCKED':
  recommendation='继续保留原明确阻塞；不启动真实模型或扩大权限。';files=[]
 elif group in ['LOCAL_HOST_PARTIAL_ONLY','LOCAL_APP_PARTIAL_ONLY']:
  recommendation='可复用已列原证推进真本地U/I、物理安全或UI范围；当前原合同还依赖原账具体真实native/E/S缺项，不是可直接完整闭环项。';files=[]
 elif group=='REAL_USER_OR_AUTH_REQUIRED':
  recommendation='当前不向本人另索取或扩大权限；原有局部证不等于有权真实决策/专业链。';files=[]
 else:
  recommendation='排除仅本地完整闭环：原账具体真实native/provider、专业或准许/S/E前置尚缺。';files=[]
 out.append({'id':key,'originalLayer':x['requiredLayers'],'ledgerStatus':x['status'],'disposition':group,'description':desc,'suggestion':recommendation,'actual':x['actual'],'actualMissing':x['remaining'],'originalContract':x['contract'],'ledgerEvidence':link_records(x['links']),'directEntry':[file_record(p) for p in files]})
assert len(out)==173
assert {x['id'].split('-')[1] for x in out}>=membership.keys()
counts=collections.Counter(x['disposition'] for x in out)
group_order=list(groups)
out=sorted(out,key=lambda x:(group_order.index(x['disposition']),x['id']))
for x in out:
 for f in x['directEntry']:
  if not f['present']: print('missing direct candidate',x['id'],f['relative'])
audit={'scope':'逐条审核而非执行/通过；唯一基线为实际冻结的现行联合账快照；不修改公共账，未操作UI，不启动真实模型/日常实例/外部连接；候选须再以正式原层级取证。','snapshot':{f:sha(D/f) for f in ['ledger.md','m17-contract.md','m18-contract.md','rows.json']},'counts':dict(status_count),'remaining':len(out),'dispositionCounts':dict(counts),'excludedAlreadyPass':excluded,'entryNote':'ledgerEvidence仅为原证/入口，路径存在不代表可以直接运行或当前已PASS。directEntry标注具体可复用源码或证据；旧构建/授权/物理数据库gate实际路径必须另核。','results':out}
(D/'autonomy-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
def cell(t): return t.replace('|','\\|').replace('\n','<br>')
md=['# A2.0 联合正式账：173未闭项逐条离线自主性审核','',audit['scope'],'','快照：']
for f,h in audit['snapshot'].items():md.append(f'- `{f}` SHA256 `{h}`')
md+=['','187=14 既有整例通过＋170部分＋3阻塞；**现阶段新增整例通过 0。** 7个 P0 是建议真App闭环，不表示已通过；P1须真实条件。','']
for group,(desc,_) in groups.items():
 if counts[group]:
  md.append(f'- **{group}={counts[group]}**：{desc}；'+', '.join(x['id'] for x in out if x['disposition']==group))
md+=['','## 优先逐条实际判据与现有具体入口','']
for x in out:
 if x['id'].split('-')[1] not in entries: continue
 md.extend([f'### {x["id"]} · {x["originalLayer"]} · {x["disposition"]}', '',x['suggestion'],'','原前置：'+x['originalContract']['pre'],'原步骤：'+x['originalContract']['steps'],'原预期：'+x['originalContract']['expect'],'','实际剩余：'+x['actualMissing'],'','可复用本地入口：'])
 for f in x['directEntry']:
  md.append(f'- `R/{f["relative"]}` ({f["type"]}, exists={str(f["present"]).lower()})'+(f' SHA256 `{f["sha256"]}`' if f['present'] else ''))
 md.append('')
md+=['','## 所有173条（原实际缺项，不减合同）','','未附具体执行脚本的行仅引用原证；不得把证据文件存在误认作可直接执行的真原生路径。完整原前置/步骤/预期、原实际、原证及入口检查见同目录JSON。','','| ID | 原要求层级 | 原状态 | 筛选归类 | 原账实际缺项 | 原证入口（相对联合账） |','|---|---|---|---|---|---|']
for x in out:
 e='; '.join(z['relative']+(' [存在]' if z['present'] else ' [未核到]') for z in x['ledgerEvidence'])
 md.append('| '+ ' | '.join(cell(t) for t in [x['id'],x['originalLayer'],x['ledgerStatus'],x['disposition'],x['actualMissing'],e])+' |')
md+=['','P0/P1优先建议不是正式通过结论：实际pack/version、合法身份和物理来源、目标UI动作、独立真实S仍要逐原步骤取证。选择的A087补验只覆盖原未证的stage-only物理断点，其他原层级单列。']
(D/'autonomy-audit.md').write_text('\n'.join(md)+'\n')
print('counts',dict(counts),'remaining',len(out),'exact ledger evidence',sum(len(x['ledgerEvidence']) for x in out),'missing',sum(f['present']==False for x in out for f in x['ledgerEvidence']))
for name in ('autonomy-audit.json','autonomy-audit.md'): print(sha(D/name),D/name)
