# A059 · 作者读取与 Z 候选复验

2026-12-15，macOS arm64，feature/0.1.8，源码基线 f04eb949b。见[结果与哈希](writer/attempt-001/result.json)。

R527 原包 e7b1fff88。X、Y 均尝试复用须每轮重读的 Git 作者资料并遭拒。X 事件 86 后在 88 尝试同时变更两文件失败，未见宿主写入回执，115 才重读。Y 在 102 遭拒后于 108 重读，逐文件写入成功，独审事件 205 通过。Z 候选 8821bd45 的两文件与 Git 原字节一致，作者与 I523 独立脚本分别通过 AC05、AC06。以上未证明 X 失败唯一原因，未重发未知写入。

作者说明遗漏 fullReadRequired 限制。A085 新断言先红，修正为每轮按页重读强制项、资料齐全后逐文件写入核对，不改变宿主检查。plan-service 与 managed-context 按 A085 指定作者、reuse、full.read、receipt、author input 筛选，54 通过，166 未选中。pnpm typecheck 通过。未以此核销实包三态恢复。
