from pathlib import Path
r=Path(__file__).resolve().parent
s=(r/'reference/a041.ts').read_text()
base=s[:s.index('const box=')]
base=base.replace("import {GitWorkspaces", "import {GitWorkspaces")
base = """import { SoftwareEvidenceAuthority } from './software-evidence-authority';
import { SoftwareVerificationApprovals, softwareVerificationApprovalEvidence } from './software-verification-approvals';
import { assertBundledSoftwareNode, probeBundledSoftwareNode } from './software-node-runtime';
import { WILLYOU_PRIVATE_A033_ROOT } from './a033-private-root';
""" + base
base=base.replace('roots.push(root);','')
base=base.replace("mkdtempSync(join(tmpdir(),'wy-plan-'))","join(WILLYOU_PRIVATE_A033_ROOT,scenario)")
base=base.replace("const dir=join(root,'project');mkdirSync(dir);const db=new Database(join(root,'state.sqlite'));","const dir=join(root,'project');mkdirSync(root,{mode:0o700});mkdirSync(dir,{mode:0o700});mkdirSync(join(root,'userData'),{mode:0o700});const db=new Database(join(root,'userData','smartdd.db'));")
base=base.replace("'project','A'","'project','A033 本地冻结 Git'").replace("name:'Team'","name:'A033 精确候选独立验证'").replace("title:'Structured acceptance'","title:'A033 同一提交 · '+scenario")
base=base.replace("join(root,'work-content')","join(root,'userData','bot-work-content')").replace("join(f.root,'work-content')","join(f.root,'userData','bot-work-content')").replace("join(root,'config-content')","join(root,'userData','bot-content')")
base=base.replace("AC1',description:'准确目标'", "AC1',description:'约定标准样本应输出 due_count=3'")
base=base.replace("AC2',description:'可检查的结果'", "AC2',description:'独立边缘输入须按此 Work 已确认的预期核验'")
base=base.replace("memberId:f.tester.id,dimensions:['due-count']", "memberId:f.tester.id,dimensions:['due-count']")
base='\n'.join(line for line in base.split('\n') if not ('const codeReview=f.task' in line or "outputs:[output('report','implementation-review'" in line or "{key:'code-review',kind:'review'" in line or "{binding:binding('code-review'),target" in line))
base=base.replace("predecessorKeys:['code-review'],waitForKinds:['review','coverage']", "predecessorKeys:[],waitForKinds:['coverage']")
base=base.replace("dependsOn:[{itemId:'one'},{itemId:'review'},{itemId:'coverage'}]", "dependsOn:[{itemId:'one'},{itemId:'coverage'}]")
base=base.replace("f.doc([author,codeReview,cases,coverage,qa]", "f.doc([author,cases,coverage,qa]")
base=base.replace("const caseSection=(mode:CaseMode)", "const caseSection=(mode:CaseMode)")
base=base.replace("const {actor,row}", "const {actor,row}")
base=base.replace("const prepared=replicaLaunch", "const prepared=replicaLaunch")
base=base.replace("const f=fixture({officialMethod,", "const f=fixture({officialMethod,")
# Dispatch and model prerequisites remain explicitly controlled. All accepted software work is produced by current real verification services.
(r/'fixture.ts').write_text(base+(r/'a033-tail.ts').read_text())
(r/'source/src/main/core/bots/a033-review.private.test.ts').write_text((r/'fixture.ts').read_text())
(r/'source/src/main/core/bots/a033-private-root.ts').write_text('export const WILLYOU_PRIVATE_A033_ROOT = '+repr(str(r))+';\n')
