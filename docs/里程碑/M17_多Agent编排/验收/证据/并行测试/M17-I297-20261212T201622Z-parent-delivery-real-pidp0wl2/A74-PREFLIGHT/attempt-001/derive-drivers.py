from pathlib import Path
import hashlib,json

old=Path('/private/tmp/willyou-frozen-review-a72.4fe5285k')
root=Path('/private/tmp/willyou-parent-delivery-real.pidp0wl2')
bundle='/private/tmp/willyou-parent-delivery-build.7jq79w9_'
assert Path(__file__).resolve().parent==root and root.resolve()==root
seal=json.loads((old/'same-name-guard-hashes.json').read_text())
names=['same-name-live.mjs','owner-same-name.mjs','setup-same-name.mjs','check-same-name.mjs','closed-review.mjs',
       'review-ui-adapter.mjs','review-proof.mjs','workflow-progress.mjs','geometry.mjs','seed-fixtures.mjs',
       'verify-offline.mjs','verify-progress.mjs']
transfer={}
for name in names:
    path=old/name
    assert path.resolve()==path
    bytes=path.read_bytes()
    digest=hashlib.sha256(bytes).hexdigest()
    if name in seal:
        assert digest==seal[name],name
    transfer[name]=digest
    text=bytes.decode()
    text=text.replace("./a029-b037-live.mjs","./same-name-live.mjs")
    if name=='same-name-live.mjs':
        text=text.replace("export const root="+repr(str(old))+";","export { root,bundle } from './fixed-roots.mjs';")
        start=text.index("export const bundle=")
        end=text.index('const proofRoot=',start)
        text=text[:start]+"export const build=Object.freeze(pinnedBuild);\n"+text[end:]
        text=text.replace("import assert from 'node:assert/strict';","import assert from 'node:assert/strict';\nimport { pinnedBuild } from './package-pins.mjs';\nimport { root,bundle } from './fixed-roots.mjs';")
        assert 'A72' not in text and str(old) not in text
    if name=='owner-same-name.mjs':
        text=text.replace('A72 actual private document frozen reviewer','A74 fresh actual same-name document frozen reviewer')
        text=text.replace('same A72 actual reader qualification','same A74 actual reader qualification')
        text=text.replace("exact-a72-owned-app-normal-close","exact-a74-owned-app-normal-close")
        text=text.replace('actual-a72-review-stop-state','actual-a74-review-stop-state')
        text=text.replace("'/private/tmp/willyou-a028-cycles.b7l5759h']",repr(str(old))+", '/private/tmp/willyou-a028-cycles.b7l5759h']")
        text=text.replace("execFileSync('/usr/bin/codesign'","execFileSync('/usr/bin/codesign'")
    if name=='seed-fixtures.mjs':
        text=text.replace("from './same-name-live.mjs'","from './fixed-roots.mjs'")
        text=text.replace("import { createHash }","import { createHash, randomUUID }")
        text=text.replace("const projects={};","const projects={};\nconst physicalFixtureNonce=randomUUID();")
        text=text.replace("for(const [name,text] of Object.entries(files)) writeFileSync(join(path,name),text,", "for(const [name,text] of Object.entries(files)) writeFileSync(join(path,name),text+'本轮隔离夹具 '+physicalFixtureNonce+' '+group+'\\n',")
        text=text.replace("git('init','--quiet','--initial-branch=main')","git('init','--quiet','--template=','--initial-branch=main')")
        text=text.replace("{projects,synthetic:true,","{projects,physicalFixtureNonce,synthetic:true,")
    if name=='verify-offline.mjs':
        text=text.replace("from '/private/tmp/willyou-a72-shared-path.pgywsnq7/geometry.mjs'","from './geometry.mjs'")
        text=text.replace('/private/tmp/willyou-a72-shared-path.pgywsnq7',str(old))
        text=text.replace("assert.notEqual(f.projects.P1.specSha256,f.projects.P2.specSha256);",
          """assert.notEqual(f.projects.P1.specSha256,f.projects.P2.specSha256);
assert.match(f.physicalFixtureNonce,/^[a-f0-9-]{36}$/);
for(const [key,p] of Object.entries(f.projects)) {
  assert(readFileSync(p.spec,'utf8').includes(f.physicalFixtureNonce+' '+key));
  assert(!p.path.startsWith('/private/tmp/willyou-frozen-review-a72.'));
}""")
        text=text.replace("name:'本轮实际复核范围'","name:'本轮实际复核范围'")
    (root/name).write_text(text)
(root/'prior-driver-input-seal.json').write_text(json.dumps({'source':str(old),'sourceFileHashes':transfer,'copiedBusinessOrAppData':False},indent=2)+'\n')
