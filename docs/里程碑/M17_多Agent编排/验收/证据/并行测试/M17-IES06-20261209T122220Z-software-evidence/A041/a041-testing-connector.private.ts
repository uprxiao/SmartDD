import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {SoftwareEvidenceAuthority} from './software-evidence-authority';
import {SoftwareVerificationApprovals,softwareVerificationApprovalEvidence} from './software-verification-approvals';
import {runApprovedNodeVerification} from './software-test-runner';
import type {ConstructorParametersOfFixture} from './a041-role-gates.private.test';

export const bridge = {
  approvals: ({db,actors,plans}: ConstructorParametersOfFixture['fixture']) => new SoftwareVerificationApprovals({db,actors,plans}),
  approvalEvidence: softwareVerificationApprovalEvidence,
  diagnose: async(root:string,candidate:Parameters<typeof runApprovedNodeVerification>[1],recipe:unknown)=>{
    await mkdir(root,{mode:0o700});
    return runApprovedNodeVerification(root,candidate,recipe,new AbortController().signal);
  },
  connect: (f: ConstructorParametersOfFixture['connection']) => new SoftwareEvidenceAuthority({
    attempts:f.attempts,artifacts:f.repo,approvals:f.approvals as SoftwareVerificationApprovals,quality:f.quality,
    git:f.gitAuthority,root:join(f.root,'software-validation-private-root'),
  }),
};
