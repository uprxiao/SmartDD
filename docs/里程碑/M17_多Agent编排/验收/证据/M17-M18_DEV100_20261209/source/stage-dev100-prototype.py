from pathlib import Path
import subprocess,hashlib,json
R=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());paths=(R/'DEV100-prototype-owned-paths.txt').read_text().splitlines();assert len(paths)==len(set(paths))==4 and all(Path(p).is_file() for p in paths)
def index():
 out=subprocess.check_output(['git','ls-files','--stage','-z']);return {x.split(b'\t',1)[1].decode():x.split(b'\t',1)[0].decode() for x in out.split(b'\0') if x}
pre=index();needs={p for p in paths if p not in pre or subprocess.check_output(['git','show',':'+p])!=Path(p).read_bytes()};assert needs==set(paths)
subprocess.run(['git','add','-A','--',*paths],check=True);post=index();delta={p for p in set(pre)|set(post) if pre.get(p)!=post.get(p)};assert delta==needs,(len(delta),needs-delta,delta-needs)
for p in paths: assert subprocess.check_output(['git','show',':'+p])==Path(p).read_bytes(),p
print(json.dumps({'exactOwnedPrototypeStaged':len(paths),'indexOtherUnchanged':True,'allOwnedIndexBytesExact':True},ensure_ascii=False))
