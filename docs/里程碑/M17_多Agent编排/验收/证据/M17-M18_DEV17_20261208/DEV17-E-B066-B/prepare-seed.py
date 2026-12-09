"""Read-only preflight; supply coordinator-confirmed SHA. Creates a private
driver only. This script never boots or installs the App."""
import argparse,hashlib,json,re,subprocess
from pathlib import Path
R=Path('/private/tmp/willyou-bot-development.g3HVpS');D=R/'DEV17-E-B066-B';S=R/'DEV17-source'
P=R/'DEV17-release/mac-arm64/WillYou.app/Contents/Resources/app.asar'
source_manifest=R/'DEV17-source-manifest.json'
expected_source='88423f30e65956dca9a6091ca29fc8d7b78670207b50a618d7be6af45a543bd2'
p=argparse.ArgumentParser();p.add_argument('--asar-sha',required=True);a=p.parse_args()
assert re.fullmatch('[0-9a-f]{64}',a.asar_sha)
sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
assert sha(source_manifest)==expected_source
m=json.loads(source_manifest.read_text());assert len(m['overlay'])==275 and len(m['approvedAssets'])==19
for k in ['overlay','approvedAssets']:
 for row in m[k]:assert sha(S/row['path'])==row['sha256'],row
assert P.is_file() and sha(P)==a.asar_sha,'exact final package hash mismatch; no driver launch'
exe=P.parent.parent/'MacOS/WillYou';assert exe.is_file()
template=D/'seed-driver.template.mjs';text=template.read_text();assert text.count('__EXPECTED_ASAR_SHA256__')==1
target=D/'seed-driver.mjs';assert not target.exists(),'preserve previous prepared driver; assign fresh path if build changed'
target.write_text(text.replace('__EXPECTED_ASAR_SHA256__',a.asar_sha))
node='/Users/liubu/.local/bin/node'
checks={}
for label,args in [('node-check',[node,'--check',str(target)]),('cdp-check',[node,str(S/'scripts/lib/check-cdp-expressions.mjs'),str(target)])]:
 result=subprocess.run(args,capture_output=True,text=True,check=False);(D/(label+'.txt')).write_text(result.stdout+result.stderr);checks[label]=result.returncode
 assert result.returncode==0,label
(D/'preflight.json').write_text(json.dumps({'manifest':expected_source,'asar':a.asar_sha,'actualExecutableSHA':sha(exe),'driverSHA':sha(target),'sourceDiffSHA':sha(D/'source-delta.json'),'checks':checks,'appLaunched':False,'counts':{k:len(m[k]) for k in ['overlay','approvedAssets']}},indent=2))
print('Private driver prepared only; no App launched. '+str(target))
