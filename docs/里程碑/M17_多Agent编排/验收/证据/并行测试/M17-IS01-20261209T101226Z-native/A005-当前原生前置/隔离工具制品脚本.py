from pathlib import Path
from urllib.parse import quote,urlsplit
from urllib.request import urlopen
import base64,hashlib,json,os,shutil,subprocess,tarfile

root=Path(__file__).resolve().parent
assert root.parent==Path('/private/tmp') and root.name.startswith('willyou-claude-2.1.334-') and root.stat().st_mode&0o077==0
package='@anthropic-ai/claude-code-darwin-arm64';version='2.1.334'
metadata='https://registry.npmjs.org/'+quote(package,safe='')+'/'+version
with urlopen(metadata,timeout=20) as r:
    data=json.load(r)
assert data['name']==package and data['version']==version
dist=data['dist']; url=dist['tarball']
parsed=urlsplit(url)
assert parsed.scheme=='https' and parsed.hostname=='registry.npmjs.org' and not parsed.username and not parsed.query
assert parsed.path.endswith('/claude-code-darwin-arm64-2.1.334.tgz')
array=dist['integrity'].split('-',1);assert array[0]=='sha512'
archive=root/'tool.tgz'
with urlopen(url,timeout=120) as r, archive.open('xb') as out:
    shutil.copyfileobj(r,out)
with archive.open('rb') as f:
    assert base64.b64encode(hashlib.file_digest(f,'sha512').digest()).decode()==array[1]
with tarfile.open(archive) as t:
    files=[m for m in t.getmembers() if m.isfile() and Path(m.name).name in ('claude','claude.bin')]
    assert len(files)==1,[(m.name,m.size) for m in t.getmembers()[:12]]
    item=files[0]
    assert item.name.startswith('package/') and item.size>10**7
    cli=root/'claude'
    with t.extractfile(item) as src, cli.open('xb') as out:
        shutil.copyfileobj(src,out)
cli.chmod(0o700)
home=root/'version-home';home.mkdir(mode=0o700)
env={'HOME':str(home),'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC':'1'}
v=subprocess.check_output([str(cli),'--version'],cwd=home,env=env,text=True,timeout=10).strip()
assert v.split()[0]==version
with cli.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
receipt={'package':package,'version':version,'archiveIntegrity':dist['integrity'],'archiveUrl':url,
         'member':item.name,'executableBytes':cli.stat().st_size,'executableSha256':digest,
         'actualVersion':v,'installationPath':str(cli),'systemInstallationChanged':False}
(root/'install-result.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt))
