# 独立安全存储边界源码复核（DEV109）

2026-12-09，与 DEV108 精确现行源码及其隔离包一致。不读取、复制、重设或导出钥匙串内容。由独立审阅 Agent 复核实现路径，协调者确认现行合同不变。

- 当前 src/main/safe-storage-cipher.ts 使用 Electron safeStorage.isEncryptionAvailable()/encryptString()/decryptString()；src/main/secrets.ts 加密后才在 SQLite 写入，安全存储不可用时明确拒绝，不落明文。
- 本机 Electron 42.11.14 类型确有 isAsyncEncryptionAvailable、encryptStringAsync、decryptStringAsync。公开 [Electron safeStorage 契约](https://www.electronjs.org/docs/latest/api/safe-storage) 说明 macOS 操作需要真实钥匙串，可能阻塞等待用户；异步并非替代授权。按[代码签名说明](https://www.electronjs.org/docs/latest/tutorial/code-signing)，不同 ad-hoc 构建可能重复提示。当前人的真实截图证明本轮根因是**找不到安全存储使用的钥匙串**，不是仅许可弹窗。
- src/main/core/ai/provider-service.ts::save/connect → src/main/core/ai/agent-service.ts::saveProvider → SecretsStore.set 位于同步 SQLite 事务。不能在同一同步事务直接 await；若另行迁移，应在事务外准备、在具体事务内重新核对原行/修订/secretRef/原操作，取消、删除、新编辑或关闭后不得提交迟到的结果。
- runtimeConnection 与 capture 还服务原生启动、Antigravity 目录、定时 Profile、MCP 投影及 Bot 草稿；后两类同步调用具有原状态/启动身份约束。agent-transfer.ts 原明确获准导出和整个多 Provider 原子导入、agent-migration.ts 老 ai:<profile> 密文引用及原 AiProfileService 同步读取需要一起处理。没有经验证的 async 新密文→旧 sync 读取兼容保证，不能迁移写而遗留读方；不能全局影响原数据库/SSH/应用等秘密。此不是本轮可安全替换的小修，而是真实系统资格之外的独立技术专项。
- Apple [Keychain preference domains](https://developer.apple.com/documentation/security/secpreferencesdomain?language=objc)、[default keychain](https://developer.apple.com/documentation/security/seckeychainsetdefault%28_%3A%29?changes=_1) 和 [macOS keychain contexts](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains?changes=latest_ma_8) 区分用户/系统安全上下文，默认钥匙串是用户偏好。仅有独立 HOME 并不证明可安全改变同 UID 的系统钥匙串默认或搜索列表。因此禁止点击“还原为默认”、修改任何日常 keychain/ACL/默认列表、复制日常密钥或使用 plaintext/mock-keychain 替代原 S/E。为真正验证，必须事先拥有确切隔离、正常登录且具独立安全存储的 macOS 测试安全上下文（或另一经证同等隔离的安全方案），不得假设已有。
- 此轮不改生产代码、不迁移密文、不接触日常实例、不变更安全策略、无模型发行。继续不依赖该前置的场景及独立真实订阅登录前置。
