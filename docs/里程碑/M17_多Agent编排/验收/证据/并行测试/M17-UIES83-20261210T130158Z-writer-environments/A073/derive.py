from pathlib import Path
import hashlib,json,shutil
root=Path(__file__).resolve().parent
src=root/'source'
variants=src/'resources/fixture-distribution/bot-methods'
variants.parent.mkdir(exist_ok=True)
if not variants.exists():
    shutil.copytree(src/'resources/bot-methods',variants)
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
manifest=variants/'manifest.json'
raw=json.loads((src/'resources/bot-methods/manifest.json').read_text())
method=next(t for t in raw['methods'] if t['key']=='code-review')
method['version']='1.1.0'
folder=variants/'code-review'
for name in ('CHECKS.md','NOTICE.json'):
    f=folder/name
    original=src/'resources/bot-methods/code-review'/name
    if name=='CHECKS.md':
        f.write_bytes(original.read_bytes()+('\nSynthetic A073 replacement attachment.\n'+('分段资料 🚩 · keep same bytes and require every page.\n'*1191)).encode())
    else:
        notice=json.loads(original.read_text())
        notice['version']='1.1.0'
        f.write_text(json.dumps(notice,ensure_ascii=False,indent=2)+'\n')
method['files']={name:sha(folder/name) for name in sorted(method['files'])}
method['packageDigest']=hashlib.sha256(json.dumps(method['files'],separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
manifest.write_text(json.dumps(raw,ensure_ascii=False,indent=2)+'\n')
bots=src/'src/main/core/bots'
normal=(bots/'official-methods.ts').read_text()
alternate=normal.replace('@root/resources/bot-methods/','@root/resources/fixture-distribution/bot-methods/')
assert alternate.count('resources/fixture-distribution/bot-methods/')==2
(bots/'official-methods-fixture-release.private.ts').write_text(alternate)
text=(root/'original-fixture.ts').read_text()
text=text[:text.index("it('A070/A073 original rework")]
text=text.replace("import {OfficialBotMethods} from './official-methods';", """import {OfficialBotMethods} from './official-methods';
import {OfficialBotMethods as ControlledCatalogUpgrade} from './official-methods-fixture-release.private';""")
before=" const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')}),methods=new OfficialBotMethods(db,root);methods.install();"
after=""" const store=new AgentStore(db,{artifactDir:join(root,'agent-artifacts')});
 let installedMethods=new OfficialBotMethods(db,root);installedMethods.install();
 const methods=new Proxy(installedMethods,{get(_target,key){
  const value=Reflect.get(installedMethods,key);
  return typeof value==='function'?value.bind(installedMethods):value;
 }});
 function publishControlledCatalogUpgrade(){
  const newMethods=new ControlledCatalogUpgrade(db,root);
  const result=newMethods.install();
  installedMethods=newMethods as unknown as OfficialBotMethods;
  return result;
 }"""
assert text.count(before)==1
text=text.replace(before,after)
text=text.replace('return {root,db,store,works,author,runs,tasks,carriers,projections,methods,knownMethods', 'return {root,db,store,works,author,runs,tasks,carriers,projections,methods,publishControlledCatalogUpgrade,knownMethods')
(bots/'a073-method-digest.private.test.ts').write_text(text+'\n'+(root/'version-case.ts').read_text())
