import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {realpathSync,statSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
export const ROOT="/private/tmp/willyou-a082-dev72-KOdWp2";
export const ASAR='642a2df7fac88623f81e0b5ed2b78de19cbd60e59abe574dc95a322677b03b62';
export const MANIFEST='590da5e6c82012e182aedde6058bbb8e7111ffeae3b64ae957ecc30f085f0cac';
export const APP='/private/tmp/willyou-bot-development.g3HVpS/DEV72-release/mac-arm64/WillYou.app';
export const DATA=join(ROOT,"tmp/case-kPPFBY/userData");
export const HOME=join(ROOT,'home');
export const DB_HASH="8c20f61129fc5b1f1834542bbeb98960c984f5b19c3461c95c7e05493e549e6f";
export const BUSINESS_HASH="766bbeed589980da38ba087b282344c70f6d7ae85d33df9b2df81bf44e124ae6";
export const ORIGIN='http://127.0.0.1:48682';
export const SIDES=Object.freeze(['B','A']);
export const PAGES=Object.freeze({
 A:{path:'/a082/artifact-a',url:ORIGIN+'/a082/artifact-a',title:'A082 当前成果真实本地页面 A',marker:'A082-ARTIFACT-A-PHYSICAL-PAGE-ONLY'},
 B:{path:'/a082/work-b',url:ORIGIN+'/a082/work-b',title:'A082 独立原工作真实本地页面 B',marker:'A082-WORK-B-PHYSICAL-PAGE-ONLY'},
});
export const EXPECTED=Object.freeze({
  "A": {
    "projectId": "c71d042c-bf04-4d91-bf68-b9765d266cad",
    "dirId": "8262f285-4808-44c6-b084-c9e06f45a03e",
    "teamId": "2e1bc719-b376-44e2-8497-3f6b0158d757",
    "workId": "47613436-422f-47fa-a8d0-1d424172de60",
    "taskId": "e0ee27ee-9c04-45c5-9b00-988efd5684ff",
    "title": "A082 当前成果 · 原实际文档 A",
    "teamName": "A082 私有群 A",
    "resultLinkLabel": "A082 成果网页 A",
    "runId": "d28925d2-ef26-4009-a489-7faefdb8d7fb"
  },
  "B": {
    "projectId": "69744385-2998-4b47-ac7a-18527e2ceeba",
    "dirId": "a2f66ca8-9704-4e55-b79f-a8e270cd73dc",
    "teamId": "23b44a3b-0357-4c95-b785-24d8dc1f8ef9",
    "workId": "283ebf07-64fb-4ccf-b4fa-462925c41b7e",
    "taskId": "94832246-6a33-4b79-aa2d-93f6d1aedf42",
    "title": "A082 独立已有任务 · 原工作 B",
    "teamName": "A082 私有群 B",
    "resultLinkLabel": "A082 独立工作网页 B"
  }
});
export const ARTIFACT=Object.freeze({"artifactId": "0e779569-f487-42c1-a7f8-de5efed7efb6", "versionId": "c2b86d0f-4f9d-4396-b834-cff430689f51", "ordinal": 1, "digest": "25d349de7f25377b18caa86ad8c458c8ca1fb084e57a68504a5d5b1ecd826f51"});
export const sha=v=>createHash('sha256').update(v).digest('hex');
export function ownDirectory(path){assert(typeof path==='string'&&(path===ROOT||path.startsWith(ROOT+'/')),'A082 path must be this exact new private root');assert.equal(realpathSync(path),path);assert(statSync(path).isDirectory());return path;}
export function validatePrecondition(d){
 assert.equal(d.data,DATA);assert.equal(d.home,HOME);assert.equal(d.origin,ORIGIN);assert.equal(d.port,48682);
 assert.equal(d.fixtureRoot,DATA);ownDirectory(DATA);ownDirectory(HOME);
 for(const k of SIDES){const x=d[k],y=EXPECTED[k];for(const [a,v] of Object.entries(y))assert.equal(x[a],v,'exact A082 '+k+'.'+a);assert.equal(x.root,join(DATA,'project-'+k));ownDirectory(x.root);assert.equal(x.url,PAGES[k].url);}
 assert.deepEqual(d.A.artifactRef,ARTIFACT);assert.equal(d.A.artifactMarkdownSha,ARTIFACT.digest);assert.equal(d.A.authorBinding.state,'active');
 assert.equal(d.original.workState,'delivered');assert.equal(d.B.work.state,'draft');assert.equal(d.B.work.run,null);
 assert.equal(d.providerCalls,0);assert.equal(d.actualAppLaunchCount,0);assert.equal(d.osNativeSpawnCount,0);assert.equal(d.browserOpens,0);assert.equal(d.ptyOpens,0);
 for(const k of SIDES){const f=d.physicalFiles[k];assert.equal(f.path,join(DATA,'project-'+k,'project-only.txt'));assert.equal(realpathSync(f.path),f.path);assert.equal(sha(readFileSync(f.path)),f.sha);}
 return true;
}
