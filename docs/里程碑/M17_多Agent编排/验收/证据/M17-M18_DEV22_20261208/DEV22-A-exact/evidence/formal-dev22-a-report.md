# DEV22 A 组独立后继复验

- 冻结 manifest SHA `6a92778df8171104a690911de387370afe3f90b2fb9d8fe217d1b7a5d5d08fe2`：295+19 运行前后全一致；18 路径 delta（13 production/5 tests），独立 private fixture 未改冻结源码。
- **128/128 selected、0 失败**。原 DEV21 真产品红保留，同字节旧 append `b21bccbf8d526a5613cb4c35f04d3342d33a8ead481c80a9a483d5edb21cd153` 两判据均绿；名称排除不是固定跳过。

## old-exact-replay
实际 exit 0；vitest SHA `90002266be40e2ea5c6f0b30ab2984546f41a7cf6c5dab5632d1a7b2458c9a54`；原命令/日志保留。
- `src/main/core/bots/plan-service-dev22-a-replay.test.ts` {'passed': 2, 'skipped': 64}

## sealed-md-and-renderer
实际 exit 0；vitest SHA `d428eae4ed4112395916f2460068e83ab437bab6599848cf9c37a3b94eb83c45`；原命令/日志保留。
- `src/renderer/core/navigation.test.ts` {'passed': 1}
- `src/renderer/features/bots/bots-workspace.test.tsx` {'passed': 15}
- `src/renderer/features/agent-tasks/message-attachment-preview.test.tsx` {'passed': 4}
- `src/renderer/features/agent-tasks/workspace-panels-store.test.ts` {'passed': 1}
- `src/renderer/features/agent-tasks/workspace-panels.test.tsx` {'passed': 6}
- `src/main/core/files/attachment-routing-acceptance.test.ts` {'passed': 7}
- `src/main/core/files/controller.test.ts` {'passed': 7}

## ordinary-diff-git
实际 exit 0；vitest SHA `d209a791ee9611f203658b49f0d92d8b87c3c4bc1d9fa09f99989f9d37804b65`；原命令/日志保留。
- `src/main/core/agent/git-workspaces.test.ts` {'passed': 8}
- `src/main/core/agent/turn-diffs.test.ts` {'passed': 11}

## artifact-plan-main
实际 exit 0；vitest SHA `52f1d725a7a3438723eccfc818a4891a6fe5385bdf816ba13f4779121e9f1912`；原命令/日志保留。
- `src/main/core/bots/plan-service.test.ts` {'passed': 64}

## extra
实际 exit 0；vitest SHA `a8c11fe8f12292f91dae57603f4eb7f0e019aa1acc6d064340451e4852a3d5fc`；原命令/日志保留。
- `src/main/core/bots/plan-service-dev22-a-extra.test.ts` {'passed': 2, 'skipped': 66}

## 旧原断言：红→绿与正向重复
- DEV21 原普通后续 attributes 令旧 V1 误成二进制；DEV22 保留同 V1 原 before/after 和 text +1/-1。完全同旧追加字节，旧原红不动。
- 126 实际改动 100+26，中文正常路径，实际 worker 返回后原物理私有工作树缺失→无回传，恢复后合法新读取相同；HEAD/index/SQLite 不改。

## 新独立局部实际合同（2/2）
- 原 sealed after 自带 binary 属性仍为 binary，不受后来本仓正常 info 属性、diff 展示配置影响；文本原 before/after 同。整个原私有 Git refs/index/config/objects+工作树实际文件字节集合前后 SHA 同 `d6d1db6d35482fc80bdfef95de4f58e298cb61879440c6654484b3eeb83f2e47`；成功/拒绝读取后 scratch 空。
- 实际 Work/Artifact SQLite + 封存 V1/V2 物理 Markdown → 实际 file RPC 主进程 controller（合成准入 frame）→ 实际 FileService broker。独立原件 V1 2553 bytes/V2 2585 bytes，精确各SHA与文本；普通同名真实文件保持；readonly 保存/根浏览拒，缺失/归档时原授权拒，恢复后旧 grant 不复活，新合法 lease 获取同原版。
- 非UTF8 ambiguous names 只读源码 fatal decode，不新增异常字节文件；正常中文已真实运行。没有系统ACL扩大或声称全面系统隔离。

## 正式层级
B034 仅此新 U/I 子合同与实际本地 Git/文件权限；最终打包App E 列未测。A081/A082 仅精确历史 diff 和封存原件子项；全部浏览器/PTY/真实native与S仍待。不得冒整例 PASS。

## 资源
所有5个 runner 退出0，专属短TMP检查仅runner缓存并删除，私有原证保留；从未打开GUI或日常库/真实账户、模型、网络，公共源码/验收账不改。
