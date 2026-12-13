# M17-A043/A044/A107 Python 标准库闭包实测

本轮 macOS 26.6.1（25G76，Darwin 25.6.0／arm64）用 uv 0.10.4 离线列出了 3.13.12、3.12.12、3.10.19 三套当前机的 uv managed CPython。三套 `BUILD` 都是 `20260211`。选实测的 3.13.12 源为 `/Users/hx/.local/share/uv/python/cpython-3.13.12-macos-aarch64-none`。只复制实体树至本轮私有目录，排除原 `lib/python3.13/site-packages`。源与私有树的相对路径、文件模式及字节清单一致，共 1,752 个普通文件、48,978,043 字节。8 个符号链接均在同一树内。

执行 `relocated-runtime/bin/python3.13 -I -S -B tools/probe.py`，以新建目录为 cwd、私有 HOME/TMPDIR、环境清空。另执行一轮同时设置指向本轮陷阱目录的 PYTHONHOME / PYTHONPATH / PYTHONUSERBASE。两轮退出 0。通过 SQLite 内存查询 21、HTTP 200 与标准类、TLS 客户端上下文、AF_UNIX socketpair 和 unittest。没有连接外部。122 个实际观察到的 Python 文件模块均来自该私有 stdlib。三个本地扩展 _sqlite3、_ssl、_socket 均为 built-in。

dyld 实际的非系统镜像只有私有解释器和私有 libpython。解释器 LCrpath 为 `@executable_path/../lib`。uv 已装 libpython 的 LC_ID_DYLIB 仍嵌有原安装绝对路径，这是库自身安装名，实测没有从该绝对路径加载。新包必须以从确切上游归档解包后真实签名的最终字节、物理路径和实际 dyld 依赖核验，不能将 uv 的安装后副本用作官方下载资产。两个本地 Mach-O 为 ad-hoc/linker-signed，`codesign --verify --strict` 都成功，均没有 TeamIdentifier。

uv 自带元数据离线选定 20260211 的 macOS arm64 install-only stripped 归档，官方 [发行页面](https://github.com/astral-sh/python-build-standalone/releases/expanded_assets/20260211) 公布的 SHA-256 为 `fdf98aad59d6fb99a0fc42a0392956bd7f246793003c1789b798f20e38b8ae75`，显示 16.9 MB。本机四个常见 uv/PBS 安装及缓存根中，逐名与 16,000,000–18,200,000 字节范围的 gzip/zstd 文件头未查到可配对归档。私有环境的官方元数据 API 请求返回 DNS 失败，未得到精确归档大小。此轮未下载归档，未实际校对归档字节或解包后的重签。构建器 [许可证](https://github.com/astral-sh/python-build-standalone/blob/20260211/LICENSE) 为 MPL 2.0。CPython 的 PSF 条款可见本地 `LICENSE.txt`。[上游发行说明](https://github.com/astral-sh/python-build-standalone/blob/20260211/docs/running.rst) 要求另核依赖许可与归档中的许可材料。

此次为单机隔离可行性。尚待以官方归档的大小和 SHA 建立发行锁、核封包前后最终 CPython 和 stdlib 树以及系统依赖、接入产品可信运行器并按原合同复验。M17-A043/A044/A107 正式整条通过数不变。未写共享工作区或本机 uv 安装，未运行 GUI、模型或包安装。
