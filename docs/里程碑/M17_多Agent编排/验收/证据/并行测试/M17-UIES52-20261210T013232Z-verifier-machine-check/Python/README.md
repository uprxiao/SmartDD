# M17 A043/A044/A107 当前机实际 Python 运行器证据

新隔离根独立执行。本机实际 Darwin arm64，macOS 26.6.1 (25G76)，当前可执行的 Xcode 27.2 (27B52)。实际两候选均使用解析至最终物理文件的路径启动。历史仓库 D21/D22 仅参考原 oracle 模块依赖，本轮不运行 28AC、不使用历史临时应用、日常 HOME 或凭据。

| 当前安装源 | 实际 Python | 实查基础依赖 | SHA 原证 |
|---|---|---|---|
| Xcode Framework | 3.9.6 | SQLite 3.51.0、LibreSSL 2.8.3、原 stdlib Framework、系统 dyld 的 libsqlite3/libssl/libcrypto | runs/xcode-physical.json |
| Homebrew Cellar | 3.14.8，formula revision 3.14.8_2 | SQLite 3.54.0、OpenSSL 4.0.3、原 stdlib Framework、另有 SQLite/OpenSSL/xz/zstd 的 Cellar dylib | runs/homebrew-physical.json |

## 6 个实际运行前置

两套运行器各用当前私有 cwd/HOME、真实 `-I -B` 的干净调用和受污染环境对照、另测 `-I -B -S`。每次 sqlite3/http/ssl/socket/unittest 及三原生扩展从所报告的 stdlib 加载。真实 SQLite 内存查询、HTTP 客户端与服务端类型、SSL 客户端上下文、同进程 AF_UNIX socketpair 与 unittest 通过。工作目录、用户 site、PYTHONPATH/PYTHONHOME 标记均未导入。无外部连接或监听，无新 pycache。

Homebrew 的普通 `-I -B` 实际加载自己的 sitecustomize，加入 /opt/homebrew/lib/python3.14/site-packages，并受现存 homebrew-vapoursynth.pth 影响增加 VapourSynth 81 site-packages。Xcode 的普通模式也保留 Framework 的 site-packages，现场有 distutils-precedence.pth。`-I -B -S` 的两方实际 sys.path 只留下规范 stdlib、lib-dynload 和一个当前不存在的 stdlib zip 路径。若用于封闭测试，需要把 zip 的缺失或原始摘要当成正式路径约束。

## 可锁定的本机文件及需要发行提供的内容

- 两候选启动文件和 Python 实际二次载入的 Resources/Python.app、框架 dylib、实际归属扩展均有物理路径、设备/Inode、模式、UID/GID、SHA-256、CDHash 和 otool 依赖。分别读扫 783、2518 个非 site 的标准库普通文件两次相同。各两条 config 动态库链接的实体同样有摘要。
- Xcode Framework 文件均由 root 持有且标准库文件当前 UID 模式可写数为 0。嵌入签名显示 TeamIdentifier 59GAB85EFG，而 strict 信任检查报告 CSSMERR_TP_NOT_TRUSTED。相同隔离环境下系统 /bin/ls 和 Xcode 自带 Git 同样报错。结果记录当前签名信任检查未通过及平台对照，不判断这些实体签名损坏。系统共享缓存的 SQLite 和 LibreSSL/TrustEvaluationAgent 随 OS build，单独 Python 或 stdlib 哈希锁不住。
- Homebrew 实际入口是 ad hoc，入口 strict 验证通过，真实加载的 Python.app 和 Python 框架主映像的 strict 检查存在资源错误。2518 个标准库文件均为当前 UID 所有且其模式允许 owner 写，otool 的 SQLite 和 OpenSSL 路径包含 /opt/homebrew/opt 的可变别名，实际 Cellar 目标另有当前实物 SHA。单锁 Python 入口不构成运行时信任闭包。
- 当前机可人工或测试预检固定真实物理运行器、框架、二次入口、全部 stdlib/扩展、第三方动态库与 OS 版本，核启动和复验间一致。完整发布仍需现行包内分发来源和版本、签名后的包/ABI/系统边界、每个相对文件的签名或哈希、固定启动参数和 sys.path、可搬迁依赖闭包及正式宿主白名单。此组完成本机资格证据，未让任一未完整信任候选进入现有 Node-only 生产允许列表。

首次脚本环境允许列表未考虑系统自动提供的 __CF_USER_TEXT_ENCODING，第二次探针对 importlib.util 使用隐式导入。两次首败逐份保全。修正观察脚本后 6/6 前置真实通过，未改解释器、安装、平台或其他用户文件。

复验命令为 `/bin/sh /private/tmp/willyou-python-runner-proof.RcIKZJ7e/tools/run.sh`，物理审计入口为 tools/inventory.mjs；均以本次隔离目录运行。原仓库、正式验收账与进度未修改。
