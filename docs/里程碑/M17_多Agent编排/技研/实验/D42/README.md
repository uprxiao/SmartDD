# D42 实验入口（开发前，非生产）

[计划](../../实验计划_D42_20261207.md) · [实际报告](../../前置实验与结果_D42_20261207.md) · [证据/决策](../../../验收/证据/D42_开发前关键技术补验_20261207/D42-20261207T120519Z-e62c1a7f/manifest.json)

`run-local.py` 统一创建每组独立 HOME、TMPDIR、config、cache、runtime 并保存实际命令、报告和退出。不使用父进程账户环境，不替换模型、不写正式仓库。仅供 macOS 本地合成测试；不执行真实供应商请求。既有安装依赖作为只读输入（不在隔离快照内执行安装）。

先从仓库根建立代码归档，不复制工作区修改、账户配置或 `.git`。下列示例固定本轮被验提交；后续版本另给新提交和新证据根，不能覆盖旧结果。注意为 `git archive` 中每个路径核 Git blob identity，正式验收构建另走正常产品流程。

```sh
HEAD_D42=e62c1a7f1a3d3fcc32801f173ac6860bd860e055
ROOT="$(mktemp -d /private/tmp/willyou-d42.XXXXXX)"
mkdir -p "$ROOT"/{source,coordinator,prepare/home,prepare/tmp,prepare/cache}
PROBE='docs/里程碑/M17_多Agent编排/技研/实验'
git archive "$HEAD_D42" .gitattributes .gitignore AGENTS.md CHANGELOG.md CLAUDE.md NOTICE \
  build drizzle drizzle.config.ts electron-builder.config.cjs electron.vite.config.ts \
  licenses native package.json plugins pnpm-lock.yaml prototypes release.config.json resources scripts src \
  tsconfig.json tsconfig.node.json tsconfig.web.json vitest.config.ts \
  "$PROBE/e05-native-catalog.py" "$PROBE/e05-codex-native-readonly.py" \
  "$PROBE/e05-skill-scope.probe.test.ts" "$PROBE/vitest.probes.config.mjs" |
  tar -xf - -C "$ROOT/source"
ln -s "$PWD/node_modules" "$ROOT/source/node_modules"
cp "$PROBE/D42/run-local.py" "$PROBE/D42/probe-agy-initialize.py" "$ROOT/coordinator/"
# 写入核验实际归档后的真实基线 JSON；以下脚本逐 tracked blob 比对，不改 Git。
python3 - "$ROOT" "$HEAD_D42" <<'PY'
import hashlib,json,os,pathlib,subprocess,sys
r=pathlib.Path(sys.argv[1]); head=sys.argv[2]; source=r/'source'; ids=[]
for row in subprocess.check_output(['git','ls-tree','-rz','--full-tree',head]).split(b'\0'):
    if not row: continue
    meta,name=row.split(b'\t',1)
    mode,kind,h=meta.decode().split(' '); path=os.fsdecode(name); p=source/path
    if kind!='blob' or not (p.is_file() or p.is_symlink()): continue
    data=os.fsencode(os.readlink(p)) if mode=='120000' and p.is_symlink() else p.read_bytes()
    assert hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()==h,path
    ids.append((path,h))
assert ids
(r/'coordinator'/'baseline.json').write_text(json.dumps({'head':head,'verifiedTrackedBlobs':len(ids),'identitySha256':hashlib.sha256(json.dumps(ids,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()},indent=2)+'\n')
PY
# 对代码快照生成本地 test resources，不构建/安装真实 App。
NODE="$(command -v node)"
(
  cd "$ROOT/source"
  env -i PATH="$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin" HOME="$ROOT/prepare/home" \
    TMPDIR="$ROOT/prepare/tmp/" WILLYOU_TEST_CACHE_DIR="$ROOT/prepare/cache" LANG=en_US.UTF-8 \
    HTTP_PROXY=http://127.0.0.1:1 HTTPS_PROXY=http://127.0.0.1:1 ALL_PROXY=http://127.0.0.1:1 \
    "$NODE" scripts/prepare-test-resources.mjs
)
GROUP=A1
python3 "$ROOT/coordinator/run-local.py" --source "$ROOT/source" --out "$ROOT/$GROUP-01" \
  --group "$GROUP" --node "$NODE" --python "$(command -v python3)" \
  --codex "$(command -v codex)" --claude "$(command -v claude)" --agy "$(command -v agy)"
```

组名及断言见计划：preflight/A1/A2/A3/B1/B2/C0/C1/C2/C3/C4。C1/C2 仅本机回环合成假 provider；默认工具沙箱若 EPERM 需通过工具审批允许独立测试。真实原生 sandbox 安装须保留被验原生策略，不得靠关闭/放宽策略取通过。C1D 为只增回执日志的私有诊断副本：本轮保留的 diff 仅应用到独立的 `antigravity-acp-d42-observe.test.ts`，C1R 是原第二项单独复验。两个恢复组不是额外正式测试用例。本轮恢复和限制详报告，不按重试次数重复计通过。

归档只选实际命令、合成测试输出、报告和验收范围必要回执，不复制临时 HOME、原生会话文件、真实用户数据或凭据；替换绝对路径时保存原始 SHA 与归档 SHA。所有正式用例仍按 A1.12 独立执行。

C5/C5D/C5R 为本轮新发现后的补充研究候选；从本目录复制对应 `antigravity-acp-d42-reproject*.test.ts` 到**临时**快照的 `src/main/core/agent/drivers/` 后才可执行这三个组。C5/C5D 原红与 C5R 修正后正向均保留，不复制到生产源码；C5R 只校正合成 endpoint 对原生附加通知的解析，不变更宿主、原生执行器或权限。
