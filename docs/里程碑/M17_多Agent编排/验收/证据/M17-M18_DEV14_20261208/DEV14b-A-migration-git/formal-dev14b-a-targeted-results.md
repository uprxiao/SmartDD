# DEV14b · 独立旧迁移/Git 回归 A

## 报告边界（原始记录并存）
- DEV14a 原有 223 项中 219 绿、4 原红；3 原迁移列表预期未含实际新增 0053（fixture），1 原 Git proof 默认 5s超时。
- DEV14b manifest 5ef921a132fc0afa24fe7e0ec0760aa81c4978f92d9686a234bad038929005b2，271 overlay+19 approved assets全部核。原5文件唯一差异为8次固定 0053 尾追加；其余原断言/生产未改。全4325冻结源路径与私有源一致，另加1个私有补验测试，不修改公共账/源码。
- 本轮7项 exact：5 PASS，2在私有 SMTP listener EPERM 前置受阻（0产品断言红）；4 原红均原判据通过。另2 SQLite补验 PASS，不替代 mail exact 两项。

## 原判据逐项
| 证据 | 现状 |
|---|---|
| 原 B064、0050、0046 | exact PASS，实际 SQLite 旧数据、回滚/约束/重复迁移完整断言执行 |
| 原 F38 schedule | exact PASS，正式计划和独立 run receipts across reopen/replay |
| 原 M14 Git proof | exact PASS @3876.252ms，同默认5000ms、单worker，无更改。原满载5784.379ms超时；仅证时限/环境敏感，无产品断言失败 |
| 两原 mail migrations | exact setup BLOCKED; 本地 listen EPERM，beforeEach两次10000ms超时，body未执行 |
| 两独立 SQLite mail supplement | 2/2 PASS，真实 migration list 0019/0020→0053及合成旧冻结行/verifiable provenance/FK CHECK，真实0 send；非原mail integration |

## 原件
- git-original-default5s {'passed': 1} · stdout b3fa579933cd4c0fa546f32ff0b40a7a249c5395f904f907b1713a905e2602d3 · vitest d2099a55650db3719520589974849ee9b33332be8e370fe1c5a0c2417a7f6499 · exact fixture {'src/main/core/bots/plan-service.test.ts': '4693ad4f13c309c8b1f3ef804a39e843ce65234806764c859f32ec502288f2a5'}
- migrations-nonmail-exact {'passed': 4} · stdout f8dc2b1f71798448091578ba70d3abbfbad0cf85d69650eefe98ee17a100162f · vitest a2b9da16735b2440f4e1570c8883ed93c04e6d5c103776fdb735b2043dad3d6a · exact fixture {'src/main/core/bots/work-launch.test.ts': '58e7476bed8d283c126c87ca0629c9f1fbddebfbbfbafec23f7902832184f042', 'src/main/core/bots/configuration-service.test.ts': 'a8390be1679d83353b61aa7a0f78d1c38fbe642da6a494686855c2893f9e1926', 'src/main/core/bots/memory-service.test.ts': '07ff0fd4d9118bc69d212a9fbd5912dbfc45eaf8da5d92254cf7ab08cae8656d', 'src/main/core/schedules/workbench-store.test.ts': '20ed6e8e42cbd5749ccb898ce341270db787cff469719c0c0e9e2e84b2141352'}
- migrations-mail-exact {'failed': 2} · stdout 99bf70c9f6a5ea1f53492f0cfdc0a224d7b27708b44cc901cbc8a7498bc15f4e · vitest d3329f063687031c1d83c31f0ceadfbf6a21b7a1ae4417bb6e679f5ceb8dfb0e · exact fixture {'src/main/core/applications/__tests__/mail-send-data.test.ts': '42afdc5c7d769dc7713cf3c0153abe6ac1f1cd962f869fc5fe7c6a58a954f649'}
- migrations-mail-sqlite-supplement {'passed': 2} · stdout 0ad4cd2045053416f6dc0fa411bdff5b4b6bda779f0ba34e80060bc66b33fb59 · vitest a474e086fb828c05d9c0e324e2a81770dcf80b3abfcf49315a478163b2c140b4 · exact fixture {'src/main/core/applications/__tests__/dev14b-a-mail-migration-supplement.test.ts': '681ad5e13d0cd4858548f08f36ead1adde0e749c0e1b746aeafe8c7f67038a62'}

## DEV13 大回归
父 session1591 仅观测中，2026-12-07T18:52:49.775867+00:00 未见最终 vitest.json/exit；当前完整 dot 状态行仅计 {'·': 1186, 'x': 3, '-': 1}，不能作为最终数、逐条归因或宣称通过。我未终止或操作父 runner。父 job 终结后另做实际失败分类。

## 资源
所有本人的子进程 wait 完成，未启动真实 App/外网/账号。短 tmp 已移除，自己 xcrun cache移入私有证据；原日志/配置/SHA/错误保存。当前主机 ps 权限不扩大。
