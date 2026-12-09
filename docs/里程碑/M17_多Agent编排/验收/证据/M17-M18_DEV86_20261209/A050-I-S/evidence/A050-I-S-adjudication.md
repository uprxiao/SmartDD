# M17-A050 原合同行为验收——真实本地 I / S 证据，E 待协调者记录

原 A2.0 行 109：R06/R21/R26/R33；P-F/P-W；正式要求 I/E/S。F5 允许独立已授权路径/受控登记 ordinary owner，要求真实出生、活动、退出及物理 drain。本条没有 A049 的原生 model/PID/turn 并行判据，也不是 A072 的真实模型 ACL 专项。不得反过来把本地受控 carrier 冒作外部模型或真实 ACL。仅本轮独立物理根，已正常闭库并永不重开。

当前证据：DEV80 冻结真实 363 源、实际 native PID identity helper。DEV86 源连续性见 [A050-source-continuity.json](A050-source-continuity.json)（SHA 71533c5f24705c8b7d449f26f5c9ceaca1f3108061d0b1d70abb16be110510bb）：两份 363 逐路径哈希实核，357 相同、6改；13资源/权限/调度相关路径另逐SHA相同（含基线文件）。唯一相关用户可见变化由本轮 E 验，DEV86 main 字节已变，不伪称同包。

## 严格按原四步

| 原步骤 / 判据 | 实际证据与结论 |
|---|---|
| 1. 真实 O 写活动并查物理 owner | **本地 I/S PASS**。真实普通 Task cae2efaa-85be-453a-a87b-057e9ad11613、实际 M14 Run 8fb74c6a-c7b0-4200-8c6b-b4f003532f71，原实际 SQLite DirectoryQueue cdfc3bb9-3dbf-475d-842d-2ac795511a18 active/write/order1。独立普通 Node 文件写 carrier PID5924，darwin-proc-v1:1796749488:852309，真实进程组及实际 file bytes 增长，native_id=null、无真实外部模型。原普通写活动确实发生，不是仅合成 active 行。 |
| 2. A 同路径/真实等价路径独占；Q 请求不冲突域 | **本地 I/S PASS（本条资源队列）**。本轮自建实体 direct 和合法私有 alias 识别同一真实 dev:ino 16777231:436889323；真实生产 M14 authority 核原 A 615b7424-fd5b-4b7d-b57b-93eca7f888aa queued 原因 actual-other-native-owner，原 Turn accepted、0 native/Run/budget/queue claim；重复读取全170表无变化，O仍实际写。独立 Q 4a4cca47-0146-45e0-9723-9dedceee7d9a 确实通过生产 admission，真实 M14 实际队列 4de6a3fb-3a1d-4461-bf1f-b57c1f2df335 claimed、原预算预留、独立 inode:436889324；不是候选探测或全局锁。Q 证的是实际原资源准入/预算推进，不冒外部 native 活动。 |
| 3. O 收尾/真实排空前观察 A/Q 并尝试新冲突 O2 | **本地 I/S PASS**。O 在真实写窗口内，A原请求仍严格等待、原 Q claim 不变；实际新普通 Task 5566a7a8-9e4e-425d-96c8-dde190b512fc 的队列 a063511b-702c-456d-a4a9-0422c69f7bcb order3，canAcquire=false，真 0 相应 process/Run/发行。原 O/Q 未抢占、未关闭。 |
| 4. O 排空后按可领取队列追踪 A及后续 | **本地 I/S PASS**。O 以本人测试程序的正常完成信号退出 code0，3 ticks/87 bytes，真实 PID birth stopped 且整个原组空，原 Run stopped 后才 actual queue release。新 A 原 admission 同键仍按更早 O2 而 original-m14-directory-queue-wait，留 actual A queue b23f9fc1-6575-4bff-b8ad-ca2800742ef5 order4，0提前预算。O2 order3 正常领取、独立真实 PID5936 birth darwin-proc-v1:1796749489:260478 写91bytes；期间同原 A 返回 actual-other-native-owner，保持同实际队列。O2 正常退出 code0/组空/原 Run stopped 和 release 后才同原 A/原 Task/Turn/sequence 真实 claim 原队列 id，Q 保持独立 claimed。最后只作者测试受控未发行 A/Q 走生产原 terminal、预算取消及资源释放（并非跳过实际在途）。 |

## 边界与独立物理收尾

实际原六个阶段 6/6；worker 首次实际完整运行 exit0。真实 O/O2 自有进程物理组均为空，三精确 PID birth 已停；原具体 DB/gate 和自有文件由独立审计无 holder，0 WAL/SHM，真实关闭完整性 OK/FK=0。最终原 activeNative=0, activeQueue=0, activeAdmissions=0, provider=0, credentials=0, actualNativeIssue=0, realQualification=0。关闭 SHA 见原独立审计。

E 需实际打包界面，另新独立 seed 的相同业务情形在实际 O 写窗口中真实留下 A 等待和独立 Q claim，已知 O/Q 安全正常清场后才可开隔离 App 只读看原持久化等待与原 Q 不显示冲突；**E 只记录历史等待/提示、原读回执和不抢占按钮，不冒当前 O仍跑或完整 native/ACL**。主进程源码正版 DEV86 与局地 I/S owner/resource/FIFO 契约连续。E 验收由协调者实际记录；本子任务不启动 App，不因 fixture 或纯预检宣称 E PASS。原 I/S 与 E 应组合按原四步、原期望评判，不添加或缩掉额外判据。

原旧证（均只读原记录，不打开其数据库）：
- DEV09 `证据/M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json#/cases/6`，SHA f4e258cd0812d93b2919f43bc47135b3935e09aa5371c4bb6f7cb6c154a8595f；受控 same root/alias、Q/slot，原无实际 PID。
- DEV12 `证据/M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json#/formalCases/7`，SHA 7a0905fe2c0db406f17921e09c88f4a5cc9e9c02155743fd314f2fbfc68592f4；真实 ordinary/DirectoryQueue 有序，原仍无实际普通 O/Q 物理运行。
- DEV13 `证据/M17-M18_DEV13_20261208/DEV13-A-fifo-narrow-2/formal-dev13-a-fifo-results.json#/formalCases/1`，SHA 6e44ef18c72d578e0fe1c6e620b9d0bb801f06327a6a7fe8510b098617727d2c；实际 FIFO/原较早普通 owner，原未跑 E 与实际物理 O。其现行非重复缺项由本轮 I/S 补齐。

## 最少可归档原件白名单

- `actual-result.json` SHA `54cad39b121137287140805d25f6bbbad64e5bbaadae381649fbc83ed98c9259`
- `actual-stages.json` SHA `c44c14443e6cfffa0c60ce49c9c6f6654851128d86afb8eba15ffa28ec86c8f2`
- `independent-closed-audit.json` SHA `a6d820987644e8ae73d206a8d9cfc8924e904f4fa2707de0060739b02b399344`
- `physical-close.json` SHA `4dac70fae4c43769602930b4fe3dfd011f509e9b14b7fe7cc949dae6a5418520`
- `worker-closed.json` SHA `61b5cf5102496e9b5780c011ef01c5f55082ad85789e156342417faaebc154a7`
- `O-active.json` SHA `17ae8b27be944a7d088ae5bcd63c80d45adaddba165591fb60b675f78d494cf0`
- `O-normal-drained.json` SHA `ae1c6dd9c710f4b5015a8d536035a5c2779dc3d61154d2e06cf047e800bc8d59`
- `O2-active.json` SHA `1aa2c5868b5c1d73273b7dfa016ca202e21dcd17f9a56ab63db1a95b8616a60f`
- `O2-normal-drained.json` SHA `1573cb26bff0322e1b2bbc3570c101d4a98942164a743efc64af33b9403b0ad9`
- `source-confirmed.json` SHA `0536d5648fc9f9d2239b9982d34343e545664d6789d18c401844288c5119599e`
- `types-first-red.out` SHA `34510537b0161f92a5b654d8aa327ffc1c63f39d0fcbf8eead50a9825e9db6af`
- `worker-types-first-red.ts` SHA `9427a988b006d66699176278f899cd32b56ea69193f7c5a792ea8c1f6be32785`
- `A050-source-continuity.json` SHA `71533c5f24705c8b7d449f26f5c9ceaca1f3108061d0b1d70abb16be110510bb`

原静态红（非实际运行红）在 types-first-red.out/worker-types-first-red.ts 原样：本轮自建脚本 actualO2 字段误拼，先修纯类型再第一次实际绿。没有任何删旧证、循环持续抢占、再发未知或模拟原生资格。
