# DEV32 A · 真实 Opus 5.5 生产探针独立复验

**1/1 通过，原实际单次探针 exit=0。** 以 DEV31 已冻结 305+19 为底，仅叠加本轮5个精确生产文件；刷新发生在任何供应商请求之前。Node 初次、刷新版、私有夹具后全部0，web0。生产文件/公共账未改。

- 按已批准的独立 Model Hub 路由、实际本机 Claude 2.1.334（可执行 SHA 99400f510692e6ff7ce1a5b816c2e88ad5ac8f67e4aac6dfca57d3ac6f6a127d），真实 `resolveProfileLaunch(governed:true)` 及 `materializeAgentPlan` 一次，私有物理 HOME/State。只在内存比较凭据，不记录值。无 daily Profile、外部工具、Codex/Gemini/DeepSeek fallback。
- 真实4个有界普通合成资料页、7完成回合；全部实际原生 `system/init` 恰好允许三个指定宿主工具，permission mode= dontAsk，原生助手模型唯一 claude-opus-5-5，high。生产 relay 两代累计转发20+5=25，零 guard reject / reject；7个已完成回合的 lastStatus 均200。不是逐个25 HTTP响应全日志或实际账单说明。
- **自动原生压缩**：第四普通任务同原回合，403473→56955；同实际边界之后重读当前合同和材料，旧effect拒绝，实际提交。
- **手动原生压缩**：122198→2240，之后新原合同验算正确。
- 关闭并正常重开同一原生 session，generation2 当前合同真实验算。4实际提交 delta=-2,-1,0,+1；12真实SQLite已提交读/输入/before-effect回执与生产返回的摘要序列**逐一完全匹配，由独立观察器按 generation+session+turn 精确核对**。sameTurnReread/staleEffectDenied/restoredSession 全true。
- 两原 CLI PID 20561、26646 均正常 code0/signal null，精确 pid 已不存在；唯一原 probe MCP 脚本无残留进程，短TMP已移除。无 retry、unknown 请求或任何新模型调用。

## 证据边界与改进

本轮未见实际产品红。实际恢复后 nativeTurnId 的本地序号可能重启；本轮独立报告已核每一实际回执的 generation+session+turn 全元组，原生产 gate 同样使用完整身份。建议最终 proof 的末尾回执关联也保留 generation，而非仅 nativeTurnId。不是本轮真实错误、权限绕过或攻击复现。

本证只覆盖特定实际独立 Opus 路由、私有合成宿主工具限定、原真实压缩和恢复能力；私有 fixture profile 的物理根和指纹不可转授日常 App 或其他身份，不证明真实 Skills/raw shell/Git/OS ACL／完整受管 Work。没有重复运行。证据白名单不包含原生状态、HOME、认证数据或用户日常历史。

原结果 `observation.json` SHA ea5d3048afcb9dc3e6b5174f1314715aca0cc3e3f5eb84fdeee857fd0f78f5e3。生产原返回 `native-probe-returned-evidence.json` SHA ef3590d267fb05556ede74636a0d0c220f8e3eb8a341b3c55aacd145d9d1cd9f。
