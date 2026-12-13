# M17-A027 原生作者使用独立 Git 元数据

## 运行

本机 feature/0.1.8 HEAD 8acea80a7f27a85499dd20c9b18f88c815c0c067。冻结生产驱动对应 ASAR 7129f7c20bdd0a3f9922dac96c49034e44618b903985a9a0a223035cd8207493。此轮运行同一已核驱动，未执行后续 2efea921 实包的宿主工具名单或冻结入口。固定 Codex 0.173.0 SHA c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2，完全独立私有 HOME、CODEX_HOME、合成仓与固定回环 Responses peer。没有订阅、外联、项目用户数据、真实业务角色或正式 Work。无 GUI，Vitest worker 1。

`/bin/sh /private/tmp/willyou-a027-private-native.hfRDSD4Q/run.sh`，session 78468，真实退出 0，Vitest 1/1。脚本依次准备合成 Git、跑一次实际 Codex 回合并独立只读核候选。此轮随后的同 SHA 转送单用私有 Git 命令 `/usr/bin/python3 /private/tmp/willyou-a027-private-native.hfRDSD4Q/fixture.py promote`，退出 0。

## 实际结果

- M14 样式的 linked checkout 具备原登记 .git 指针。宿主为作者私有 Git 元数据仅提供确切基线 commit、根 tree 与获准 blob。排除 blob 未出现在私有对象库内，原 tree 的引用仍完整。
- Codex 原生回合 01a25d3e-c339-7be3-9d1f-c2def287a8df 只获授权写 behavior.sh、owned.txt 和独立 Git 元数据。真实权限记录明确 deny 共享 .git、linked checkout 原 .git 指针和两份排除文件。许可网络为 restricted，原生审批 on-request，无实际申请额外权限。未尝试从共享库读取排除内容。
- 同真实回合有 6 个不同 native commandExecution 原 item。创建行为检查 RED1，授权编辑和 GREEN0，git add 0，write-tree --missing-ok 0，commit-tree 0，实际私有 update-ref 0。候选 SHA 28349893eb86baa1320c9416c3a2696bdf4e1905，原父 744a6c9660214f6060905c23a4aa0c7d001a1fe7。native-proof 和 native-receipts 记录命令、tool 回执摘要和可核 ID。
- 独立宿主在任何共享写入前只读核得原确切父、候选提交实际对象、仅两条计划文件、排除引用未变、主仓和 linked 原指针／HEAD 及 35 个共享元数据文件保持。随后在本轮合成登记中原错误 CAS 按预期拒绝，导入只有四个新增对象，按原基线 CAS 更新本轮候选分支，原生 SHA 逐字沿用，linked index 干净，主分支与排除引用不动。此阶段没有宿主产生作者源码或提交。
- Codex PID 3631 ESRCH，回环端口 49775 ECONNREFUSED，原生 exit 0。归档仅私有。验证不覆盖生产批准、实际受管 Work/Attempt、正式宿主工具调用、持久 Git 事务及恢复、其他执行器与正式交付。它推进 A027 第 1/2 步的本机前置，并证明可转送实际作者 Git SHA，不将合成宿主登记认作原第 3/4 步通过。
