# A039 受管 Git 工作树的私有根目录

旧实包创建的集成工作树是 0755。使用真实 Git 和 SQLite 复现同一问题，申请宿主只读角色能力时返回空。修复后受管工作树在 Git 写入前创建私有目录，完成后复查设备、inode 与权限。原项目、已存在的工作树和进程默认权限均未修改。扩大权限的负例仍拒绝。

受控 Profile 仅核目录与资格联动。相关六个文件回归通过，保留原跳过项，实际 Codex 集成须由新实包执行。

[实际结果](HOST-ONLY-GIT/attempt-001/result.json) · [清理回执](HOST-ONLY-GIT/attempt-001/cleanup.json) · [校验清单](HOST-ONLY-GIT/attempt-001/manifest.json)
