# DEV113-A 执行方式（私有源/只读生产）
- 原生产 source/private copy 18关键文件 SHA在 source.sha256；DEV112 baseline核对在 dev112-baseline-check.json。复制 src/scripts/licenses/native/drizzle、必要 package/tsconfig/vitest；依赖符号链接原 node_modules，只读用已安装依赖。首次漏 plugins、再次漏 resources，分别实际补复制这两个源码/静态资源目录；保留原红，不修改原测试。
- 真实 test worker 仅 Electron-as-Node，由 scripts/run-tests.mjs 设置，env -i 不继承账户环境。HOME/USERPROFILE/TMPDIR/WILLYOU_TEST_CACHE_DIR/编译缓存全部限定私有 root；测试自身创建受限 /private/tmp 临时 broker/kernel fixture，正规清理。无实际供应商 CLI/App、真实网络、真实账号访问。
- 精确私有目录（运行前确认仍为本轮专用）：/private/tmp/wy113a.1Vn5n5/repo 。现有测试命令（每次不同 output 保留历史）：

    R=/private/tmp/wy113a.1Vn5n5
    cd "$R/repo"
    env -i HOME="$R/home" USERPROFILE="$R/home" TMPDIR="$R/tmp" CLANG_MODULE_CACHE_PATH="$R/cache/clang" WILLYOU_TEST_CACHE_DIR="$R/cache/vite" PATH=/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 CI=1 /Users/liubu/.local/bin/node scripts/run-tests.mjs src/main/core/applications/__tests__/agent-bridge-processes.test.ts -t 'derives the real peer PID|automatically binds a real child bridge during CLI handoff' --maxWorkers=1 --reporter=json --outputFile="$R/archive/existing-physical-v4-local-approved.json"

- 原环境第三次确切 Unix listen EPERM，限定两项现有合法本机物理测试和新私有受控只读测试的 require_escalated 审批后实际执行 v4；没有添加放宽系统/浏览器/应用权限参数，不使用命令绕过未获权限。新 fixture 文件从 archive 原样复制到**私有源码副本**同路径 src/main/core/applications/__tests__/bridge-list-only-boundary.review.test.ts，生产无此文件。不重新执行真实旧 test或原未知：

    env -i HOME="$R/home" USERPROFILE="$R/home" TMPDIR="$R/tmp" CLANG_MODULE_CACHE_PATH="$R/cache/clang" WILLYOU_TEST_CACHE_DIR="$R/cache/vite" PATH=/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin LANG=en_US.UTF-8 CI=1 DEV113_SAFE_RESULT="$R/archive/old-list-observed.json" /Users/liubu/.local/bin/node scripts/run-tests.mjs src/main/core/applications/__tests__/bridge-list-only-boundary.review.test.ts --maxWorkers=1 --reporter=json --outputFile="$R/archive/old-list-boundary-red.json"

- 真实结果 existing exit0 (2/2, 7 targeted filter skip), new controlled boundary exit1 (仅完成全部老行为/关闭核证后新严格三项 expected-contract equality fail)。二者不同性质，不能累加正式计数。post-check额外 ps 受工具 EPERM，未越界重跑。源码及归档哈希核对仍有效，公开生产未动。

