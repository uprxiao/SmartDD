from pathlib import Path
import json,hashlib,shutil,sys,datetime
T=Path('/private/tmp/willyou-dev116-native-batch.iBtfBR'); R=Path('/private/tmp/willyou-bot-development.g3HVpS'); C=T/'qualification-carrier'; repo=Path(sys.argv[1]).resolve(); V=repo/'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV116_20261209';assert not V.exists();V.mkdir();sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest(); maps=[]
def copy(src,dst):
 src=Path(src); p=V/dst;assert src.is_file() and not src.is_symlink() and not p.exists() and '..' not in p.relative_to(V).parts,(src,p); p.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,p);assert sha(src)==sha(p)
def wl(base,whitelist,archivePrefix,entriesKey='entries'):
 j=json.loads(whitelist.read_text()); entries=j[entriesKey];
 for e in entries:
  f=base/e['path'];assert f.is_file() and f.resolve().is_relative_to(base.resolve()) and f.stat().st_size==e['bytes'] and sha(f)==e['sha256']; dst=Path(archivePrefix)/e['path'];
  if dst.suffix=='.log':
   n=dst.with_name(dst.name+'.txt');maps.append({'originalArchivePath':str(dst.relative_to(archivePrefix)),'repoEvidencePath':str(n),'sha256':e['sha256'],'bytes':e['bytes'],'reason':'repository .gitignore excludes *.log; unchanged byte content'});dst=n
  copy(f,dst)
 copy(whitelist,Path(archivePrefix)/'safe-whitelist.json')
a=C/'archive/safe-whitelist.json';assert sha(a)=='4dd907fd09c87ab63806feadbbfd09930624dca9bf5f909f37bfc4cb10193f6d';wl(C,a,'qualification-carrier');
for n in ['archive-sha256.txt','archive-verify.txt']:
 if (C/'archive'/n).is_file():copy(C/'archive'/n,Path('qualification-carrier/archive')/n)
for n in ['approved-probe-contract.json','qualification-app-relay.mjs']:copy(C/n,Path('qualification-carrier')/n)
copy(T/'launch-live-app-relay.py','qualification-carrier/launch-live-app-relay.py');copy(T/'source-continuity.json','source/dev113-real-app-source-continuity.json');copy(T/'production-owned.json','source/production-owned.json');
for n in ['DEV116-source-manifest.json','DEV116-package-overlay.json']:copy(R/n,Path('source')/n)
# Actual OS secure storage result. Public local nonsecret credential was stored only
# by real OS encryption. No secret values, auth DB, raw key or system HOME is copied.
S=T/'app-storage';
for n in ['source-audit.json','storage-driver.mjs','closed-storage-audit.json']:copy(S/n,Path('app-storage')/n)
for n in ['result.json','actual-synthetic-token-stored.png']:copy(S/'fresh-real-os-home/evidence'/n,Path('app-storage/actual')/n)
# Real production service local preflight; preserve missing private TS config red separately.
for name in ['preflight-qualification','preflight-qualification-v2']:
 b=T/name; p=Path('qualification-carrier/runs')/name
 for n in ['relay-state.json','driver.exit','relay.exit','driver-safe-result.json','profile-witness.json','launch-witness.json']:
  if (b/n).is_file():copy(b/n,p/n)
 v=json.loads((b/'vitest.json').read_text()); safe={k:v[k] for k in v if k.startswith('num') or k=='success'};safe['failureStages']=[{'file':x['name'].split('/')[-1],'message':str(x.get('message',''))[:250]} for x in v.get('testResults',[]) if x.get('status')=='failed'];(V/p/'vitest-safe-summary.json').write_text(json.dumps(safe,ensure_ascii=False,indent=2)+'\n')
# Real actual App UI and state. Fresh local preflight is deliberately not a qualified supplier.
A=T/'app-qualification';
for n in ['app-qualification-driver.mjs','geometry.mjs','reload-stability.mjs','app-preflight-equivalence.json','closed-app-audit.py','wrong-sign-projection.mjs']:copy(A/n,Path('app-qualification')/n)
for name in ['preflight-app-qualification','live-app-qualification']:
 b=T/name; p=Path('app-qualification/runs')/name; j=json.loads((b/'evidence/result.json').read_text()); s=json.loads((b/'relay-state.json').read_text());assert s['closed'] and not s['inFlight'] and j['originalTerminalObserved'] and j['exit']['normal']
 for n in ['relay-state.json','driver.exit','relay.exit','app-witness.json','profile-witness.json','closed-app-audit-safe.json']:copy(b/n,p/n)
 copy(b/'evidence/result.json',p/'result.json')
 for sh in j['screenshots']:
  n=sh['path'];assert sha(b/'evidence'/n)==sh['sha256'];copy(b/'evidence'/n,p/n)
 if name=='live-app-qualification':copy(b/'wrong-sign-projection.json',p/'wrong-sign-projection.json')
# Production actual red/green, source and physical candidate verifications.
for n in ['native-probe-contract-red.json','native-probe-contract-red.exit','native-probe-contract-green.json','native-probe-contract-green-local.json','native-probe-contract-green-local.exit','native-probe-typecheck.exit','native-probe-typecheck.log.txt']:copy(T/n,Path('unit')/n)
reg=R/'DEV116-regression';
for n in ['paths.txt','summary.json','result.json','exit']:copy(reg/n,Path('regression')/n)
build=R/'DEV116-build';
for n in ['verify-package.cjs','verify-package.first-red.cjs','verify-package-first-red.json','packaged-hashes.json','exit','verify-package.exit']:copy(build/n,Path('build')/n)
smoke=json.loads((build/'output.txt').read_text().strip().splitlines()[-1]);(V/'build/build-log-summary.json').write_text(json.dumps({'actualBuildLogSha256':sha(build/'output.txt'),'actualBuildLogBytes':(build/'output.txt').stat().st_size,'actualSmoke':smoke,'packageScope':'independent unsigned mac-arm64; no install or release'},ensure_ascii=False,indent=2)+'\n')
if maps:(V/'archive-path-map.json').write_text(json.dumps({'schema':1,'entries':maps},ensure_ascii=False,indent=2)+'\n')
copy(T/'archive-dev116.py','archive-dev116.py');print('initial safe evidence files',len(list(x for x in V.rglob('*') if x.is_file())))
