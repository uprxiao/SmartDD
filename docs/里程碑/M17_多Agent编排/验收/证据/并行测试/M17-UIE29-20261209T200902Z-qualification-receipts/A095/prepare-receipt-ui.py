from hashlib import sha256
from pathlib import Path
import json, shutil, stat, sys, tempfile

round_root=Path(__file__).resolve().parent
old_fixture=Path('/private/tmp/willyou-a005-ui-solo.n9MqKpCo')
mode=sys.argv[1]
assert mode in ('original','fixed')
round_package=round_root if mode=='fixed' else Path('/private/tmp/willyou-a038-live-source-y0pNs3ym')
package=round_package/'package-verification.json'
pin=json.loads(package.read_bytes())
root=Path(tempfile.mkdtemp(prefix='willyou-a095-receipt-ui.',dir='/private/tmp'))
assert len(root.name.rsplit('.',1)[-1])==8
for name in ('userData','home','cli','tmp','project','evidence'):(root/name).mkdir(mode=0o700)
for original,name in [(old_fixture/'audit.py','audit.py'),(old_fixture/'evidence/local-cli-version.txt','evidence/local-cli-version.txt'),(old_fixture/'evidence/local-cli-path.txt','evidence/local-cli-path.txt'),(old_fixture/'geometry.mjs','geometry.mjs'),(old_fixture/'project/marker.txt','project/marker.txt'),(package,'package-verification.json'),(round_root/'receipt-ui-driver.mjs','driver.mjs')]:
    shutil.copyfile(original,root/name)
(root/'source').symlink_to(round_root/'source',target_is_directory=True)
exe=Path(pin['appPath'])/'Contents/MacOS/WillYou'
digest=lambda data:sha256(data).hexdigest()
assert digest((Path(pin['appPath'])/'Contents/Resources/app.asar').read_bytes())==pin['asarSha256']
(root/'pins.json').write_text(json.dumps({'asarSha256':pin['asarSha256'],'executableSha256':digest(exe.read_bytes())},indent=2)+'\n')
launch=root/'launch.sh'
import shlex
launch.write_text('#!/bin/sh\nset -eu\nexec '+shlex.quote(str(exe))+" '--proxy-server=http://127.0.0.1:1' '--proxy-bypass-list=127.0.0.1;localhost' '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' \"$@\"\n")
launch.chmod(stat.S_IRUSR|stat.S_IWUSR|stat.S_IXUSR)
(round_root/('receipt-ui-'+mode+'-current')).write_text(str(root)+'\n')
print(root)
