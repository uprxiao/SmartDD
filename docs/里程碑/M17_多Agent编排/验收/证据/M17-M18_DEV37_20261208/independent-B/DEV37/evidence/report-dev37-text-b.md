# DEV37 B 独立验证：有界项目文本候选、原 Git/M14 收据与 UNKNOWN

冻结 DEV37 342 路径 SHA 前后无差，旧 DEV36a 339 路径也逐项复核。同一独立旧红/新绿 fixture 的源码字节一致。本组无真实供应商/模型、UI、日常项目或外部网络，不改共享生产源码、Git 或正式账。

## 实跑

| 组 | 通过 | 失败 | 过滤 | 退出 |
|---|---:|---:|---:|---:|
| DEV37 默认 sandbox 生产原 native checkout 预检 | 0 | 1 | 2 | 1 |
| DEV37 独立软件组 | 4 | 0 | 2 | 0 |
| DEV37 独立真实 OS Git 组（批准的精确私有 runner） | 2 | 0 | 4 | 0 |
| DEV36a 原 UNKNOWN | 0 | 1 | 0 | 1 |
| DEV37 同断言 UNKNOWN | 1 | 0 | 0 | 0 |

新源码独立实跑 7/7 通过。默认运行环境红与实际旧产品红均保留：默认嵌套 Darwin sandbox 安装固定无操作探针真实 exit71，非产品红；经批准完整跑原实际产品 sandbox-exec，不修改其规则、不请求实际网络。旧已关联 UNKNOWN 重复 settle/query/reconcile 的节点 version 真 5→7→9→11；新同断言 4→4→4→4，原 receipt1、issued3、delegation1、受控 turn3、gate BLOCKED 均不变。

## 本轮证据

- 正常拒绝8项：只读授权、其他合法但未授普通路径、旧 byte SHA 不符、no-op、重复路径、grant 和封存节点 scope 不同、实际错误来源、撤权；0 新 intent/候选/工作区。预检后 benign local Git config 漂移在第一次物理写前拒。后一项为直接 primitive 环境故障控制，无持久 ledger intent 断言。
- 已记原 intent 但无物理回执的中断：原 key UNKNOWN，不生成实际候选；已有物理根/checkout authority 收据但未 checkout/commit 的另一真实中断，原候选仍 base、原 UNKNOWN、3次只读观察不重写。0 完成/0 M14 workspace/provenance。
- 两次实际本机 OS-confined Git 候选，每个两个惰性文本文件，固定原 base、当前原项目 later HEAD/已暂存、未暂存、未跟踪数据及原 main/index/config/文件字节原样。预期新增 Git branch/object/worktree 注册于本轮合成 repo，绝非修改真实用户代码。
- 实际原 Darwin checkout policy 安装且 checkout 成功，policy 禁 network、限制写入实际候选与 checkout-authority；不向网络发测试请求。独立同私有根 excluded sibling 固定 benign Git checkout exit128，“Operation not permitted”，原 sentinel/文件树不动；没有尝试逃逸或任意命令。该证明只适用原 checkout 阶段，不宣称其他 Git 操作也是相同 OS 沙箱。
- 真候选 commit 父、路径、blob、新旧字节 SHA、实际干净、两物理根，原 M14 workspace/intent/commit provenance 与实际已登记原 member/child/attempt/turn 绑定。相同原 key（含编辑顺序变动）只读同收据，实际 create1、重复后没有新增 refs、Git file 或 DB 事件；新 key/文本、新冻结 grant 版本、物理候选字节/权威缺失拒，恢复原字节/物理身份后可读同原。
- 实际 checkout+commit 后故障丢回执，M14 0→1 仅经原物理观察补登记、0 重复 create，再读无变化。旧原 turn UNKNOWN 后不凭 Git 回执伪造 native history，过期原 actor 禁效果。旧 M14 原 native-cwd artifact verifier 对新私有 carrier 仍正确拒绝；此 primitive/ledger 尚未接生产 Native 实际项目写入、作者自测/提交契约。

## 正式合同映射（新增完整正式用例通过 0）

- A021：真实软件路径范围和独立冻结候选；实际前/后两合格角色同路径有序依赖、原 ACL/编排仍缺。
- A027：原阻塞不变。仅宿主受限惰性文本候选，不是作者实际红测试、自测、原生 tool/command/exit、两个真实执行器。禁止以宿主创建替代原正式作者。
- A039：实际单一候选父/commit/provenance、原恢复；原完整 V1→V2 复审/集成/冲突/真实 S 缺。
- A062：仅相邻 R09 原 UNKNOWN 安全语义及旧 actor 不续发；没有实际 native history/thread/binding 恢复证据。
- A071：原合同是 Registry/附属方法包/effective native ID/同名旧缓存。本次 Git 配置及物理字节漂移不代原包验证，所以无新的 A071 原正式步骤通过。

## 证据与释放

8 个私有 SQLite fixture 均正常关闭，完整性/FK 全绿，immutable 只读核验前后 SHA 不变。独立重核两实际 native 候选 Git 父/HEAD/blob/文件字节、原项目/索引及 M14 原凭证；4 个实际 worker PID 经准确存在性检查 ESRCH，全部 runner 原句柄已取退出。物理合成 Git/数据库保留独立私有根，不入公共归档；只归档白名单注明的源码夹具、日志、证据摘录与 hash。
