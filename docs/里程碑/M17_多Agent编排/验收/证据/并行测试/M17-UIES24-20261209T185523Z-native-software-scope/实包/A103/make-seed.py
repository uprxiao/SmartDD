from pathlib import Path

root = Path(__file__).resolve().parent
base = (root / 'input.original.ts').read_text()
base = base[:base.index("it('A025 actual host")]
base = base.replace("import {projectSnapshotReadPolicyId}", "import {projectSnapshotReadPolicyId,projectTextWorktreePolicyId}")
base = base.replace("if(rootBase&&context.task.result?.state==='pass')rmSync(rootBase,{recursive:true,force:true});", "if(rootBase&&context.task.result?.state==='pass')console.log('Preserved original isolated seed path:',rootBase);")
base = base.replace("rootBase=realpathSync(mkdtempSync(join(tmpdir(),'willyou-a025-a041-integration-fixture-')));", "rootBase=realpathSync(process.env.WILLYOU_A103_ROOT!);")
base = base.replace("join(root,'project-A'),otherDir=join(root,'project-B')", "join(rootBase,'project-A'),otherDir=join(rootBase,'project-B')")
base = base.replace("describeManagedTransport}","describeManagedTransport}")
tail = (root/'seed-tail.ts').read_text()
(root/'source/src/main/core/bots/a103-app-seed.private.test.ts').write_text(base + "\n" + tail)
