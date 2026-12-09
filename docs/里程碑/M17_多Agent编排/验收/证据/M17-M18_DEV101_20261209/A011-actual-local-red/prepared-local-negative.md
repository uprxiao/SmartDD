# A011/B006 一次性本机负向真实 App 候选（尚未执行）

本轮是原资格诊断的一层 E 补证，不是原 A011 四步或 B006 整例。原真实供应商、受管 Work 准入、高权限、角色/技能申请、正向资格和计费均不在此轮。

- 唯一物理根 `/private/tmp/willyou-a011-dev101-local-negative-uy8ZF8aQ`；新空 HOME/userData/TMP，本轮合成非 Git 项目标记，不调用旧根。真实 DEV101 372路径、包/原生 helper/已安装 Claude 2.1.334 逐哈希。新团队/单角色仅前置，真实服务保存固定公共本机 Magpie `secret_ref=null`（公开本地字面量 `magpie`；没有真实钥匙）。
- 一次原连接测试：`POST 127.0.0.1:3425/v1/messages`，现有 `wy_ping` 确切合成 SSE；一次原真实 UI 确认的资格首请求：`POST .../v1/messages?beta=true`，同当前源实际生成暖机合成清单、固定角色与三工具声明，返回定长固定 HTTP400 合成错误（不会执行这些工具）。上游客户端、转发、真实账户、任意工具调用、其他业务均不存在。其他 URL/请求/超限/错误原身份/未知 SDK shape 全部安全拒，禁止重发。未知或首400前保护拒为红；首400已知后只允许读取原资格结果，SDK后续主动尝试仍拒、保留有限谓词和时序，不算第三个授权请求。
- 实际 App 前置由本轮新合法产品服务建立。真实 UI：项目 Bots→团队→精确成员→模型与 Skills→验证原生能力→确认实际调用并验证（一次）。不以 RPC 代被验动作。只读匹配原唯一 request、`failed`、`proofDigest=null`、无证据、原 UI 安全文字「已配置传输端返回 HTTP 400（仅响应状态，具体错误原因未核）」；固定合成 raw sentinel 不得入账/显示；12业务/secret计数为0。无新 Work/Task/业务 Run。关闭前锁 relay，原 App 正常退出、原 listener 关闭，不重开。
- 未知 SDK 的额外字段或变化的 system 模板可能安全拒，不能因此猜实际供应商原因、弱化判据或重试原请求。本轮 fixed 400 若未到达，不认作产品 HTTP400 E。无原 raw system/body/真实密钥收集；只固定谓词、字节长度、哈希、受控次数，原返回状态和正统资格账。
- 预检实测：manifest 372、6包 smoke；39合成分类/envelope，36结构、owned scope与原归档 UI/reload/退出护栏，12动态 JS编译、公共 CDP 0 fail、3主进程合法 label/15 ownership cleanup；无 App/监听/CLI。不假设端口：本次精确 3425 lsof exit1/no output，运行前还必须由执行者复核；若其他实例占用绝不关闭。

## 协调者明确分配后的单次调用（本准备没有执行）

```sh
P='/private/tmp/willyou-a011-dev101-local-negative-uy8ZF8aQ'
I='DEV101-A011-B006-local-negative-uy8ZF8aQ'
N='/Users/liubu/.local/bin/node'
LP='/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin'
# 先在唯一所有流程执行者的工具句柄中运行并记录 PID；拒绝/端口冲突停止。
/usr/bin/env -i PATH="$LP" HOME="$P/home" TMPDIR="$P/ui-tmp" LANG=en_US.UTF-8 TZ=Asia/Singapore WY_A011_LOCAL_APPROVED="$I" "$N" "$P/relay/run-local-fixture.mjs" --execute-once
# 另一受控工具句柄，在 listenerReady && locked-precondition && 0 traffic 且实际唯一监听属于上面PID，仍空根时运行一次：
/usr/bin/env -i PATH="$LP" HOME="$P/home" TMPDIR="$P/ui-tmp" LANG=en_US.UTF-8 TZ=Asia/Singapore WY_A011_LOCAL_APPROVED="$I" "$N" "$P/driver/run-a011-e.mjs" --execute-once
```

不能将第一条背景行由不明 shell 接管；实际协调者管理自己的 original relay/main handles，记录物理 PID/birth，核仅127.0.0.1、正常退出和无holder/sidecar。若 UI 保护停在任意阶段，程序尽力只关闭该句柄；不能宣称正常闭库直至独立核验。保留任何红证；不再动本原请求。
