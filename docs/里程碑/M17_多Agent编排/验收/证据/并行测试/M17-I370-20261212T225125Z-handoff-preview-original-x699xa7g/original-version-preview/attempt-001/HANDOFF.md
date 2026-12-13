# M17-I370 · A085 原件只读预览离线复核

IE363 真实 V1、V2、独立 Z 的物理匹配和原审记录已用三份固定回执核对。原真实 UI 在等待整件预览时超时，回执没有实时 DOM 或 CodeMirror 快照，无法认定当时哪个等待条件没满足。原驱动在虚拟化页面的 `.fw-content.innerText` 搜索标记，还使用 CodeMirror 6.43.14 没有的 `.cmView.view`。新观察读取已挂载的整件 EditorState，并核版本标题、选项、完整 UTF-8 摘要与长度、模型和 DOM 的只读状态。只有当前预览的文件准备和装载错误会阻止取证。V1 历史收据和 V2 当前门使用生产的 `data-state` 精确筛选。正常页面通过按钮和键盘依次观察 V2、V1、V2、Z，每次预览关闭并校验选择保留后继续。

当前 IE363 存在 B1 未发的原结果通知。该交付没有满足只读冷开前置。冷开入口保留对所有待发 Agent 授权、含 `queued_for_parent` 的未交付委派、等待受理和目录队列的拒绝。**本轮停止在离线交接，未执行冷开，也未把 UI 或 A085 记为通过。**

## 已执行的私有控制

在本目录执行，脚本使用独立空 HOME、TMPDIR 和缓存。固定的 A76 三个包哈希和签名记录已核实。

```sh
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$PWD/home" TMPDIR="$PWD/tmp" XDG_CACHE_HOME="$PWD/cache" LANG=C node self-test.mjs
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$PWD/home" TMPDIR="$PWD/tmp" XDG_CACHE_HOME="$PWD/cache" LANG=C node guard-test.mjs
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$PWD/home" TMPDIR="$PWD/tmp" XDG_CACHE_HOME="$PWD/cache" LANG=C node /private/tmp/willyou-ordered-base-build.4czt_dhr/source/scripts/lib/check-cdp-expressions.mjs owner-a76-history.mjs preview.mjs geometry.mjs
```

- 预览控制 12/12，在 A76 冻结依赖的真实 CodeMirror 实例验证末尾离屏标记、装载状态、分离旧版和现行判决。重放使用真实 V2 标题、字节数、摘要以及原超时句，实际原件未重读。一个独立的对照文档即使字节数相同，也不能匹配真实 V2 摘要。
- 闭库和实际私有 SQLite 控制 21/21，其中包含 Work 显示已交付且没有活跃运行时，B1 的 `queued_for_parent` 依然阻止冷开。另有身份、旧包、旧目录、越界、SQLite 边车及写历史判决等反向。
- `node --check`、壳层语法、仓库的 CDP 表达式静态检查均过。仓库检查识别到 0 个直接字面量。两个测试脚本另外编译了 2 个独立预览函数和 4 个实际 owner 动态函数。

## 未来原件条件满足时的接续

只有协调者核准了原测试 Work 的真实已交付、原 ChildProcess 正常退出 0、精确闭库 SHA 和无待发后，才可制作用于只读观察的独立业务投影。禁止直接提供原 userData、原登录与配置目录。入口接受经协调者签封的投影，**本组未创建真实投影**。

投影根形如 `/private/tmp/willyou-handoff-preview-original.x699xa7g/preview.<tag>`，含 `seed.json`、空 `home`、`cli-home`、`temp`、`cache`、`evidence`、本轮合成 `project` 和 `userData/smartdd.db` 及 Work 作用域的 `userData/bot-work-content/objects`。投影只保留业务和已关闭的业务关联，维持原项目、团队、Work、Run、任务、角色、原收据及内容对象。用于实际生产审核门读取的技术/业务报告、真实终态、原交付的完整业务取证亦须保留，不能只建三条展示记录。包含精确原文内容文件和业务元数据，不能复制配置、凭据、原启动目录、账户与日志。投影配置表只能为空。源和投影要使用不同 inode，文件必须在各自根上且不可为符号链接或硬链接。项目目录物理位置须在投影内。包变更时须重新绑定及复核源和包，不能继续沿用当前 A76 守卫。

`seed.json` 预期形状：

```json
{
  "kind": "approved-delivered-business-only-projection",
  "source": {
    "closureSha256": "<协调者核准的 IE363 正常退出回执 SHA-256>",
    "databaseSha256": "<协调者核准的原闭库 SHA-256>",
    "sourceInode": 123691438
  },
  "scope": {
    "projectId": "7b232b94-34ff-4785-8db8-c5c5c8bbfd32",
    "teamId": "227b456b-31b7-4a87-9799-b6ecf398f5af",
    "workId": "92cc568b-4004-4601-85a5-e8f9f51fe23e",
    "runId": "f8cca10d-397d-467a-ba3a-028475f9c71b"
  },
  "projectDir": "<本次新投影绝对路径>/project",
  "teamName": "<原团队真实名称>",
  "workTitle": "M17-A085 模拟值班交接的首版与修订版",
  "projectedDbSha256": "<投影闭库 SHA-256>"
}
```

安全接续由协调者独占 App。先使用 `--preflight`，核准通过后仅改为 `--live`。参数顺序为新投影根、原正常退出回执 SHA、原闭库 SHA、投影 `seed.json` SHA。

```sh
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$PWD/home" TMPDIR="$PWD/tmp" XDG_CACHE_HOME="$PWD/cache" LANG=C node owner-a76-history.mjs --preflight "$preview_root" "$normal_closure_sha" "$closed_database_sha" "$seed_sha"
```

若原 Work 仍有待发，不运行该命令。I370 未以 A76 实包执行本入口，闭库验证及投影预检仅有合成控制与原输入固定证明。正式 UI 补证和原权限负向分别计证。
