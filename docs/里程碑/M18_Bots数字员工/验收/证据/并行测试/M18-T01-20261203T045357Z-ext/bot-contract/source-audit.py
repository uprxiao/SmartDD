#!/usr/bin/env python3
"""Read-only line-digest/whole-file anchors from current first-party source and pinned local upstream Git objects."""
import hashlib,json,pathlib,subprocess,sys
repo=pathlib.Path(sys.argv[1])
orca=pathlib.Path(sys.argv[2])
out=pathlib.Path(sys.argv[3])
def sha(b):return hashlib.sha256(b).hexdigest()
def anchor(raw,ranges):
    ls=raw.splitlines(keepends=True)
    return [{"from":a,"to":b,"sha256":sha(b"".join(ls[a-1:b]))} for a,b in ranges if 1<=a<=b<=len(ls)]
plans=[
("M14","src/main/core/agent/agent-task-service.ts",[(223,248),(322,359),(546,568),(1059,1088)],"现有创建、可信宿主输入、定时同库接受与 stop。Bot 不是新的 task driver。"),
("M14","src/main/core/agent/agent-store.ts",[(420,439),(871,892)],"同 task+clientInputId 去重；existing 分支不比较正文摘要。M17 业务意图摘要另校验。孤儿恢复 unknown 不能作重发证据。"),
("M14","src/main/core/agent/agent-run-service.ts",[(531,575),(755,789)],"真实 native 执行与恢复接口；不由 Bot 私自调用新 driver 或声明完成。"),
("M14","src/main/core/agent/task-coordination.ts",[(1,13)],"实际协调挂接合同存在但不是通用 WorkflowRun，依 M17 统一资源设计扩展。"),
("M13","src/main/core/capabilities/capability-registry.ts",[(162,175)],"registry.selected(projectRoot)实际按项目，不已实现 Bot 专属/节点隔离。"),
("M13","src/main/core/capabilities/skill-projection.ts",[(16,65)],"现有投影以运行 cwd 等选择 Skill；Bot 不从全部仓库或记忆隐式增权。"),
("M13","src/main/core/capabilities/capability-service.ts",[(27,41),(183,213)],"现有 runtime capability prepare；需要 M17 角色/节点实际受控快照。"),
("M16","src/main/core/schedules/store.ts",[(75,108),(110,114)],"occurrence 领取、唯一 key、revision、同库 accept 与归属记录。不能让 Bot 另建定时执行器。"),
("M16","src/main/core/schedules/service.ts",[(361,382),(457,474)],"实际 profile/项目核验及 acceptScheduledOccurrence；状态从持久运行真实状态 reconcile。"),
("DB","src/main/db/migrations.ts",[(23,32),(58,108)],"实际 bundled migration ledger、预检、整批 transaction、回执失败 rollback。"),
("DB","src/main/db/managed-client.ts",[(20,45),(46,70)],"维护门、旧持有者、协调迁移及重开；候选 runner 测试不等于实际 maintenance/packaged App。"),
("DB","src/main/db/migration-coordinator.ts",[(13,28),(60,67)],"migration operation/receipt 与同事务提交。"),
("DB","drizzle/0037_agent_workspace.sql",[(110,125)],"agent_turns UNIQUE(task_id,client_input_id)；source_kind 仅有 user/delegation/notification/system；未来 Bot origin 不冒充 user。"),
("M17 R0.5","docs/里程碑/M17_多Agent编排/历史/需求_R0.5_20261203.md",[(17,32)],"已经确认的 R01/R02/R03/R04/R05/R09/R10/R11/R12/R17，启动归属独立于模式。"),
("M17 T0.18","docs/里程碑/M17_多Agent编排/技研/技术方案.md",[(17,25),(39,43),(88,89)],"规划候选 WorkflowDefinition/Revision/Team/Role/Member/WorkflowRun/Attempt；非已存在产品 API。"),
("M18 F40","docs/F40_Bots数字员工.md",[(9,33),(39,52)],"前期候选 Bot 长期身份/记忆、可选模板、复用 M17 和 M14/M13/M16；详细方案待正式评审。"),
]
files=[]
for layer,p,rs,note in plans:
    f=repo/p
    # Parent may already archive/change the living T0.18 while performing its work. Pin historical version when available.
    if layer=="M17 T0.18":
        hist=f.parent/"历史"/"技术方案_T0.18_20261203.md"
        if hist.exists():
            f=hist;p=str(f.relative_to(repo))
    raw=f.read_bytes()
    files.append({"layer":layer,"path":p,"sha256":sha(raw),"lines":len(raw.splitlines()),"anchors":anchor(raw,rs),"observation":note})
pinned=subprocess.check_output(["git","-C",str(orca),"rev-parse","1a23c997a27^{commit}"],text=True).strip()
assert pinned=="1a23c997a27964bbf5d9e5db3db02d7454938343"
upstream=[
("src/shared/bots/bot-record-schemas.ts",[(143,154),(191,195)],"Bot durable identity/host/local stable folder/project Skills; no assumption actual WillYou same schema."),
("src/shared/bots/bot-templates.ts",[(67,89),(99,113)],"template catalog and selection separated."),
("src/main/bots/bot-template-create.ts",[(24,49),(61,84)],"owner seed, template applied at creation, source template; upstream default agent must not be copied."),
("src/main/bots/bot-home.ts",[(150,166),(196,207),(209,245)],"SOUL/MEMORY/home files and owned home assertions."),
("src/main/bots/bot-preamble.ts",[(18,24),(54,58),(82,83),(136,142)],"memory not live task facts, no secret storage; own Skills and context notes. Don't run upstream tool commands."),
("src/main/bots/bot-package-apply.ts",[(46,81)],"file/schedule apply uses paused schedules and delete-on-failure; WillYou needs own journal and no automatic deletion of durable data."),
("src/main/bots/bot-group-runtime.ts",[(55,77),(173,199)],"group runtime is independent reference for later, not M17 graph or M18 initial scope."),
]
refs=[]
for p,rs,note in upstream:
    raw=subprocess.check_output(["git","-C",str(orca),"show",f"{pinned}:{p}"])
    oid=subprocess.check_output(["git","-C",str(orca),"rev-parse",f"{pinned}:{p}"],text=True).strip()
    assert hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()==oid
    refs.append({"path":p,"gitBlob":oid,"sha256":sha(raw),"lines":len(raw.splitlines()),"anchors":anchor(raw,rs),"observation":note})
result={"projectHead":subprocess.check_output(["git","-C",str(repo),"rev-parse","HEAD"],text=True).strip(),"branch":subprocess.check_output(["git","-C",str(repo),"branch","--show-current"],text=True).strip(),"files":files,"orcaPinned":pinned,"orcaCurrentHead":subprocess.check_output(["git","-C",str(orca),"rev-parse","HEAD"],text=True).strip(),"orcaPinnedObjects":refs,"limits":["read-only exact local Git objects, no shell/third-party bot or agent execution","no production WorkflowRun/Bot service or schema presently; current services are reuse points; candidate tests only","first-party docs R0.5/ T0.18 frozen historical if available; parent may independently update review docs","no credentials/user DB read"]}
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
