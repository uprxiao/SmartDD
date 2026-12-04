#!/usr/bin/env python3
"""Only local bounded source bytes and saved R11 facts; no network, no skill execution."""
import argparse,hashlib,json,os,re,stat,subprocess,sys
from pathlib import Path
from collections import Counter
import yaml

def sha(b): return hashlib.sha256(b).hexdigest()
def oid(b): return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
def git(root,*a): return subprocess.check_output(['/usr/bin/git','-C',str(root),*a],stderr=subprocess.PIPE)
def load(path): return json.loads(path.read_text())
def within(p,root): return p==root or root in p.parents

def main():
 p=argparse.ArgumentParser()
 p.add_argument('--matt',type=Path,required=True); p.add_argument('--pstack',type=Path,required=True)
 p.add_argument('--frozen',type=Path,required=True); p.add_argument('--r11',type=Path,required=True); p.add_argument('--r9',type=Path,required=True)
 p.add_argument('--choices',type=Path,required=True); p.add_argument('--out',type=Path,required=True)
 a=p.parse_args(); assert a.matt==a.matt.resolve() and a.pstack==a.pstack.resolve()
 pins={'matt':'fe3b143d813e0d9f0b22531e4e4c5f239745d643','pstack':'25abb38559ddbabec563646224d09eff9a250eca'}
 r11=load(a.r11); r9=load(a.r9)
 previous={x['source']:x for x in r11['results']}
 assert all(x['actualCommit']==pins[k] and x['publicCommitVerified'] for k,x in previous.items())
 assert git(a.matt,'rev-parse','HEAD').decode().strip()==pins['matt']
 assert not git(a.matt,'status','--porcelain','--untracked-files=all').strip()
 mirror=load(a.pstack/'CODEX_INSTALLATION.json'); assert mirror['commit']==pins['pstack']
 frozen=[]
 for line in (a.frozen/'SHA256.txt').read_text().splitlines():
  h,n=line.split(None,1); n=n.strip().lstrip('*'); actual=sha((a.frozen/n).read_bytes()); assert h==actual; frozen.append({'path':n,'sha256':h})
 choices=load(a.choices)
 result={'scope':'R14 local package complete-byte/hash/read-only audit; independent public coverage reused only for exact matching previous R11 paths and package sets; no network/runtime/install','frozen':frozen,'r11SHA256':sha(a.r11.read_bytes()),'r9SHA256':sha(a.r9.read_bytes()),'sources':{},'packages':[],'warnings':[]}
 for source,root in [('matt',a.matt),('pstack',a.pstack)]:
  prev=previous[source]; old={x['path']:x for x in prev['files']}; oldpk={x['package']:x for x in prev['packages']}
  f=root/'LICENSE'; b=f.read_bytes(); licenseMatch=old.get('LICENSE',{}).get('publicReadSHA256')==sha(b)
  assert licenseMatch and b'MIT License' in b and b'Copyright' in b
  result['sources'][source]={'commit':pins[source],'actualLocalGitPinned':source=='matt','metadataMirrorBytesSHA256':sha((root/'CODEX_INSTALLATION.json').read_bytes()) if source=='pstack' else None,'declaredVersion':mirror['upstream_version'] if source=='pstack' else None,'priorPublicCommitVerified':True,'priorPublicRootTreeOid':prev['publicTreeOid'],'license':{'path':'LICENSE','sha256':sha(b),'bytes':len(b),'priorActualPublicByteMatch':licenseMatch,'textLabel':'MIT License','preserveCopyrightAndPermissionText':True},'priorPublicBoundedPackageCount':len(oldpk),'priorPublicBoundedFileCount':len(old)}
  for group,names in choices[source].items():
   for name in names:
    if source=='matt':
     matches=[root/'skills'/cat/name for cat in ('engineering','productivity','in-progress','misc') if (root/'skills'/cat/name/'SKILL.md').is_file()]
    else: matches=[root/'skills'/name] if (root/'skills'/name/'SKILL.md').is_file() else []
    assert len(matches)==1,(source,name,matches)
    pkg=matches[0]; assert not pkg.is_symlink() and within(pkg.resolve(),root)
    ppath=pkg.relative_to(root).as_posix()
    md=(pkg/'SKILL.md').read_bytes()
    m=re.match(br'\A---\r?\n(.*?)\r?\n---(?:\r?\n|$)',md,re.S); assert m,(source,name)
    front=yaml.safe_load(m.group(1)); assert front['name']==name
    files=[]; relrefs=[]; notices=[]
    tracked={}
    if source=='matt':
     for entry in git(root,'ls-tree','-r','-z',pins[source],'--',ppath).split(b'\0'):
      if entry:
       meta,path=entry.split(b'\t',1); mode,typ,gitOid=meta.decode().split(); tracked[path.decode()]={'mode':mode,'type':typ,'oid':gitOid}
    for base,dirs,fs in os.walk(pkg,followlinks=False):
     dirs.sort();fs.sort()
     for d in dirs: assert not (Path(base)/d).is_symlink(),(source,name,d)
     for n in fs:
      f=Path(base)/n; st=f.lstat(); assert stat.S_ISREG(st.st_mode) and within(f.resolve(),pkg)
      rel=f.relative_to(root).as_posix(); z=f.read_bytes(); h=sha(z); exe=bool(st.st_mode & 0o111)
      file={'path':rel,'packageRelative':f.relative_to(pkg).as_posix(),'bytes':len(z),'sha256':h,'gitBlobSHA1':oid(z),'executable':exe,'r11ActualPublicByteAndModeMatch':None}
      oldentry=old.get(rel)
      if oldentry:
       file['r11ActualPublicByteAndModeMatch']=(oldentry['publicActualBlobRead'] and oldentry['publicReadSHA256']==h and oldentry['publicTreeEntry']['oid']==oid(z) and oldentry['publicTreeEntry']['mode']==('100755' if exe else '100644'))
       assert file['r11ActualPublicByteAndModeMatch'],rel
      if tracked:
       file['currentLocalExactPinnedCommitMatch']=(tracked.get(rel)=={'mode':'100755' if exe else '100644','type':'blob','oid':oid(z)}); assert file['currentLocalExactPinnedCommitMatch'],rel
      if re.match(r'^(license|licence|notice|copying|copyright)([._-]|$)',f.name,re.I): notices.append(rel)
      files.append(file)
      # Bounded static links only from package authored markdown (excluding fixture test corpus).
      if f.suffix=='.md' and '/scripts/test/corpus/' not in rel:
       for lineno,line in enumerate(z.decode('utf-8').splitlines(),1):
        for match in re.finditer(r'\]\(([^)]+)\)',line):
         target=match.group(1).strip().split(' "',1)[0].strip('<>'); kind='external-or-anchor' if re.match(r'^(https?://|mailto:|#)',target) else 'local'
         info={'file':f.relative_to(pkg).as_posix(),'line':lineno,'target':target,'kind':kind}
         if kind=='local':
          dest=(f.parent/target.split('#',1)[0]).resolve(); inside=within(dest,pkg)
          info.update({'withinPackage':inside,'exists':dest.exists() if within(dest,root) else None})
         relrefs.append(info)
    if tracked: assert set(tracked)=={x['path'] for x in files}
    agen=pkg/'agents/openai.yaml'; agentmeta=yaml.safe_load(agen.read_bytes()) if agen.exists() else None
    root_notices=[]
    for ancestor in [pkg.parent,*pkg.parent.parents]:
     if not within(ancestor,root): break
     for f in ancestor.iterdir():
      if f.is_file() and not f.is_symlink() and re.match(r'^(license|licence|notice|copying|copyright)([._-]|$)',f.name,re.I):root_notices.append(f.relative_to(root).as_posix())
    package={'source':source,'group':group,'name':name,'path':ppath,'entry':ppath+'/SKILL.md','entryFrontmatterExactUTF8':m.group(0).decode(),'entryFrontmatterSHA256':sha(m.group(0)),'frontmatter':front,'agentMetadata':agentmeta,'nativeExplicitOnly':front.get('disable-model-invocation') is True or (agentmeta or {}).get('policy',{}).get('allow_implicit_invocation') is False,'files':files,'linkOccurrences':relrefs,'packageOrAncestorLicenseNoticePaths':sorted(set(notices+root_notices)),'fileCount':len(files),'totalBytes':sum(x['bytes'] for x in files),'packageTreeSHA256':sha(json.dumps([{k:f[k] for k in ['packageRelative','bytes','sha256','executable']} for f in files],sort_keys=True,separators=(',',':')).encode()),'r11PriorPublicCoverage': 'exact-complete-package' if ppath in oldpk and oldpk[ppath]['exactFileSetMatches'] and oldpk[ppath]['publicFileCount']==len(files) and all(f['r11ActualPublicByteAndModeMatch'] for f in files) else 'partial-file-match' if any(f['r11ActualPublicByteAndModeMatch'] for f in files) else 'not-in-R11-actual-bounded-read'}
    result['packages'].append(package)
 counts=Counter(item['group'] for item in result['packages']); assert counts=={'core':13,'support':10,'reference':5},counts
 result['counts']={'packagesByGroup':dict(counts),'packages':len(result['packages']),'files':sum(x['fileCount'] for x in result['packages']),'bytes':sum(x['totalBytes'] for x in result['packages']),'explicitOnlyPackages':sum(x['nativeExplicitOnly'] for x in result['packages']),'r11PackageCoverageByGroup':{g:dict(Counter(x['r11PriorPublicCoverage'] for x in result['packages'] if x['group']==g)) for g in counts},'publicPreviouslyMatchedPackageFiles':sum(f['r11ActualPublicByteAndModeMatch'] is True for x in result['packages'] for f in x['files']),'localUnresolvedMarkdownLinks':[{'package':x['name'],**l} for x in result['packages'] for l in x['linkOccurrences'] if l['kind']=='local' and l['exists'] is False]}
 result['sourceCleanAfter']=not git(a.matt,'status','--porcelain','--untracked-files=all').strip(); assert result['sourceCleanAfter']
 a.out.write_text(json.dumps(result,ensure_ascii=False,sort_keys=True,indent=2)+'\n')
 print(json.dumps(result['counts'],ensure_ascii=False,sort_keys=True,indent=2))
if __name__=='__main__':main()
