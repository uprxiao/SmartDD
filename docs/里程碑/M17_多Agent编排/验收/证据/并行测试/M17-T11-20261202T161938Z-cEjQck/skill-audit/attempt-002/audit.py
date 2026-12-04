#!/usr/bin/env python3
"""Read-only M17 nine-Skill source/package/static dependency audit.
No third-party instruction, helper, model, network, install, or user-data access.
Output only metadata, hashes, edge names, and line-based classification.
"""
import argparse, hashlib, json, os, re, stat, subprocess, sys, tempfile
from pathlib import Path
from urllib.parse import urlsplit, unquote
from collections import Counter
SHA=lambda b:hashlib.sha256(b).hexdigest()
def file_sha(p):return SHA(p.read_bytes())
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def load(p):return json.loads(p.read_text())
def safe_file(p,root):
    if p.is_symlink() or not p.is_file() or not p.resolve(strict=True).is_relative_to(root):raise ValueError('non-regular or out-of-scope file '+str(p))
    return p.read_bytes()
ENV={'PATH':'/usr/bin:/bin','HOME':'/private/tmp','GIT_CONFIG_GLOBAL':'/dev/null','GIT_CONFIG_NOSYSTEM':'1','GIT_OPTIONAL_LOCKS':'0','GIT_TERMINAL_PROMPT':'0','LANG':'C'}
def git(root,*args):
    r=subprocess.run(['/usr/bin/git','-C',str(root),*args],env=ENV,capture_output=True,timeout=20)
    if r.returncode!=0:raise ValueError('local read-only git '+str(args[0])+' failed ('+str(r.returncode)+')')
    return r.stdout
def enumerate_regular(root):
    files=[];special=[]
    for parent,dirs,names in os.walk(root,followlinks=False):
        for d in list(sorted(dirs)):
            p=Path(parent)/d
            if p.is_symlink():special.append({'path':p.relative_to(root).as_posix(),'type':'symlink-dir'});dirs.remove(d)
        for n in sorted(names):
            p=Path(parent)/n
            if p.is_symlink() or not stat.S_ISREG(p.lstat().st_mode):
                special.append({'path':p.relative_to(root).as_posix(),'type':'symlink-or-special'})
            else:files.append(p)
    return sorted(files),special
def classify_link(target,source,package):
    raw=target.strip()
    if raw.startswith('<') and raw.endswith('>'):raw=raw[1:-1]
    split=urlsplit(raw)
    # Never fetch a URL or dereference a target outside the declared package.
    if split.scheme or split.netloc:return {'kind':'external-uri','scheme':split.scheme or 'protocol-relative','host':split.hostname,'targetDigest':SHA(raw.encode())}
    path=unquote(split.path)
    if not path:return {'kind':'same-document-anchor','anchorPresent':bool(split.fragment)}
    if path.startswith('/') or path.startswith('~'):return {'kind':'absolute-or-user-path-reference','targetDigest':SHA(raw.encode())}
    candidate=source.parent/path
    normalized=candidate.resolve(strict=False)
    if not normalized.is_relative_to(package):return {'kind':'package-escape','targetDigest':SHA(raw.encode())}
    cur=package
    # Do not treat a symlink (even one resolving within the package) as a verified package resource.
    relative=os.path.relpath(candidate,package)
    for comp in Path(relative).parts:
        cur=cur/comp
        if cur.is_symlink():return {'kind':'symlink-reference','targetDigest':SHA(raw.encode())}
    return {'kind':'package-file' if candidate.is_file() else 'package-directory' if candidate.is_dir() else 'missing-relative','target':normalized.relative_to(package).as_posix(),'anchorPresent':bool(split.fragment)}
LINK=re.compile(r'!?\[[^\]\n]+\]\(\s*(<[^>\n]+>|[^\s)]+)(?:\s+["\'][^\n]*?["\'])?\s*\)')
LINK_DEF=re.compile(r'^\s*\[[^\]\n]+\]:\s*(<[^>\n]+>|[^\s]+)')
def links_of(text,source,package):
    links=[];fence=None
    for n,line in enumerate(text.splitlines(),1):
        mark=re.match(r"^\s{0,3}(`{3,}|~{3,})",line)
        if mark:
            span=mark[1]
            if not fence:fence=(span[0],len(span))
            elif span[0]==fence[0] and len(span)>=fence[1]:fence=None
            continue
        for m in [*LINK.finditer(line),*LINK_DEF.finditer(line)]:
            target=m.group(1)
            if fence:
                # Example Markdown embedded in fenced blocks is data/template, not a
                # package dereference. Record digest+context and do not resolve it.
                raw=target.strip('<>');parsed=urlsplit(raw)
                x={'kind':'fenced-example-reference','targetDigest':SHA(raw.encode()),'safeRelativeName':raw if not parsed.scheme and not raw.startswith('/') and not raw.startswith('~') else None}
            else:x=classify_link(target,source,package)
            links.append({'file':source.relative_to(package).as_posix(),'line':n,'context':'fenced-example' if fence else 'prose',**x})
    return links
def scanner_selfcheck(out):
    with tempfile.TemporaryDirectory(prefix='synthetic-parser-',dir=out) as d:
        root=Path(d)/'package';root.mkdir();sub=root/'refs';sub.mkdir();(sub/'doc.md').write_text('synthetic');(root/'SKILL.md').write_text('synthetic')
        outside=Path(d)/'outside.md';outside.write_text('synthetic');(root/'alias.md').symlink_to(outside)
        text="[existing](refs/doc.md)\n[directory](refs/)\n[missing](missing.md)\n[escape](../outside.md)\n[alias](alias.md)\n[external](https://example.invalid/x)\n[anchor](#heading)\n[definition]: refs/doc.md\n```md\n[example](src/example.md)\n```\n"
        x=links_of(text,root/'SKILL.md',root);kinds=[y['kind'] for y in x]
        assert kinds==['package-file','package-directory','missing-relative','package-escape','package-escape','external-uri','same-document-anchor','package-file','fenced-example-reference'],kinds
        return {'cases':kinds,'outsideContentNotRead':True,'temporarySyntheticFilesRemoved':True}
def front(text):
    lines=text.splitlines();keys={}
    if lines and lines[0]=='---':
        for l in lines[1:]:
            if l=='---':break
            m=re.match(r'^([a-zA-Z_-]+):\s*(.*)$',l)
            if m and m[1] in {'name','disable-model-invocation'}:keys[m[1]]=m[2].strip().strip('"\'')
    return keys
def licenses(package,root,head=None):
    results=[];p=package
    while True:
        for f in sorted(p.iterdir()):
            if not re.fullmatch(r'(?i)(license|notice|copying|copyright)([._-][a-z0-9._-]+)?',f.name):continue
            if f.is_symlink():results.append({'path':f.relative_to(root).as_posix(),'kind':'unverified-symlink'});continue
            if not f.is_file():continue
            b=safe_file(f,root);t=b.decode('utf-8',errors='replace').lower();rel=f.relative_to(root).as_posix()
            x={'path':rel,'sha256':SHA(b),'bytes':len(b),'mitTitle':'mit license' in t[:300],'copyrightLine':'copyright' in t,'permissionGrant':'permission is hereby granted' in t,'noticeCondition':'copyright notice' in t and 'permission notice' in t,'warrantyDisclaimer':'without warranty' in t}
            if head:x['commitBytesMatch']=SHA(git(root,'show',head+':'+rel))==x['sha256']
            results.append(x)
        if p==root:break
        p=p.parent
        if not p.is_relative_to(root):raise ValueError('license path escaped source')
    return results
def package_audit(root,relative,head,prior_hashes=None):
    f=root/relative
    b=safe_file(f,root);package=f.parent
    if package.is_symlink() or package.resolve()!=package:raise ValueError('package root not canonical')
    files,special=enumerate_regular(package);rows=[];all_links=[];texts={}
    for x in files:
        q=x.relative_to(package).as_posix();rel=x.relative_to(root).as_posix();data=safe_file(x,package)
        rec={'path':q,'bytes':len(data),'sha256':SHA(data),'executable':bool(x.stat().st_mode&0o111)}
        if head:rec['commitBytesMatch']=SHA(git(root,'show',head+':'+rel))==rec['sha256']
        try:
            t=data.decode('utf-8');rec['utf8']=True;rec['lines']=len(t.splitlines());texts[q]=t
            if x.suffix.lower()=='.md':all_links.extend(links_of(t,x,package))
        except UnicodeDecodeError:rec['utf8']=False
        rows.append(rec)
    filemap={x['path']:x['sha256'] for x in rows}
    expected=None
    if head:
        expected=sorted(Path(x).relative_to(package.relative_to(root)).as_posix() for x in git(root,'ls-tree','-r','--name-only',head,'--',package.relative_to(root).as_posix()).decode().splitlines())
    fm=front(texts['SKILL.md']);yaml_policy=None
    if 'agents/openai.yaml' in texts:
        mm=re.search(r'^\s*allow_implicit_invocation:\s*(true|false)\s*$',texts['agents/openai.yaml'],re.M);yaml_policy=mm[1] if mm else None
    ls=licenses(package,root,head)
    result={'rootRelativePackage':package.relative_to(root).as_posix(),'entrySha':SHA(b),'manifest':rows,'specialEntries':special,'declaredFrontmatter':fm,'openaiAllowImplicitInvocation':yaml_policy,'allMarkdownLinks':all_links,'localPackageLinksClosed':all(x['kind'] not in {'missing-relative','package-escape','symlink-reference','absolute-or-user-path-reference'} for x in all_links),'licenseAndNoticeChain':ls,'separatePackageNoticeFound':any(x['path'].startswith(package.relative_to(root).as_posix()+'/') and Path(x['path']).name.lower().startswith('notice') for x in ls),'fileSetMatchesCommit':expected==sorted(filemap) if head else None,'allFilesMatchR5FrozenHashes':prior_hashes==filemap if prior_hashes is not None else None}
    return result,texts
def verify_manual(name,meta,texts):
    anchors=[]
    for f in meta['facts']:
        lines=texts[f['file']].splitlines();line=f['line']
        if not 1<=line<=len(lines) or f['needle'].lower() not in lines[line-1].lower():raise ValueError(f'anchor mismatch [{name}/{f["file"]}:{line}:{f["needle"]}]')
        anchors.append({**f,'sourceLineSHA256':SHA(lines[line-1].encode())})
    return {**meta,'facts':anchors}
# Exact source names from R5 inventory, and one additional known path resolved from the frozen Matt tree.
EDGES=[
('grill-with-docs','SKILL.md',7,'grilling','matt','required-runtime'),
('grill-with-docs','SKILL.md',7,'domain-modeling','matt','required-runtime'),
('to-spec','SKILL.md',9,'setup-matt-pocock-skills','matt','conditional-configuration'),
('to-tickets','SKILL.md',11,'setup-matt-pocock-skills','matt','conditional-configuration'),
('code-review','SKILL.md',13,'setup-matt-pocock-skills','matt','conditional-configuration'),
('implement','SKILL.md',11,'tdd','both','conditional-bare-name-conflict'),
('implement','SKILL.md',17,'code-review','matt','required-cross-role'),
('retro','SKILL.md',11,'writing-for-agents','matt','required-runtime'),
('create-verification-skill','SKILL.md',44,'maintain-verification-skill','pstack','optional-maintenance')]
TRANSITIVE=[
('matt','tdd','SKILL.md',26,'codebase-design','matt','conditional-reference'),
('matt','tdd','SKILL.md',38,'code-review','matt','review-reference'),
('matt','setup-matt-pocock-skills','SKILL.md',29,'triage','matt','optional-presence-check'),
('pstack','maintain-verification-skill','SKILL.md',9,'create-verification-skill','pstack','generator-reference-cycle'),
('matt','triage','SKILL.md',43,'setup-matt-pocock-skills','matt','conditional-configuration-cycle'),
('matt','triage','SKILL.md',76,'grilling','matt','conditional-interview'),
('matt','triage','SKILL.md',76,'domain-modeling','matt','conditional-interview')]
REF_FACTS=[
('matt','grilling','SKILL.md',28,'sub-agent','background child actual user decisions'),('matt','grilling','SKILL.md',30,'user confirms','human final confirmation before actions'),
('matt','domain-modeling','SKILL.md',62,'GLOSSARY-FORMAT.md','glossary write plus local format'),('matt','domain-modeling','SKILL.md',74,'ADR-FORMAT.md','local ADR template and decision constraints'),
('matt','setup-matt-pocock-skills','SKILL.md',23,'git remote','reads repo-specific tracker configuration'),('matt','setup-matt-pocock-skills','SKILL.md',51,'git remote add','may configure remote/repo and check remote via CLI'),('matt','setup-matt-pocock-skills','SKILL.md',72,'edit before writing','human reviews configuration draft'),('matt','setup-matt-pocock-skills','SKILL.md',106,'label create','external label creation when applicable'),
('matt','tdd','SKILL.md',22,'confirm them with the user','human test-seam confirmation, not same-name PStack contract'),
('pstack','tdd','SKILL.md',11,'impractical','focuses on cheap local regression bug paths; differs from Matt semantics'),
('matt','writing-for-agents','SKILL.md',8,'SKILL-MECHANICS.md','same-package skill mechanics reference'),
('pstack','maintain-verification-skill','SKILL.md',29,'subagent','parallel source read per feature'),('pstack','maintain-verification-skill','SKILL.md',33,'Live pass','drive each feature, use actual identity and cleanup'),('pstack','maintain-verification-skill','SKILL.md',37,'PR','may publish PR of proven corrections'),
('matt','triage','SKILL.md',72,'Wait for direction','maintainer decision before execution'),
('matt','triage','SKILL.md',90,'Confirm','external workflow state/comment/close requires maintainer action')]
def main():
    a=argparse.ArgumentParser()
    for key in ('out','r5-inventory','r5-pack','meta','frozen-input'):a.add_argument('--'+key,type=Path,required=True)
    a=a.parse_args();out=a.out.resolve();assert str(out).startswith('/private/tmp/m17-') and out.exists() and not (out/'result.json').exists()
    scanner=scanner_selfcheck(out);inv=load(a.r5_inventory);pack=load(a.r5_pack);manual=load(a.meta)
    if pack['sourceAuditSHA256']!=file_sha(a.r5_inventory):raise ValueError('R5 inventory-to-pack receipt mismatch')
    R5=next(x for x in pack['checks'] if x['id']=='K01')['facts']['records'];frozen=[(p['source'],p['name']) for p in R5]
    entries={(r['source'],r['candidate']):r for r in inv['entries'] if r.get('path')}
    roots={k:Path(inv['sources'][k]['root']).resolve(strict=True) for k in ('matt','pstack')}
    heads={'matt':git(roots['matt'],'rev-parse','HEAD').decode().strip(),'pstack':None}
    if heads['matt']!=inv['sources']['matt']['commit']:raise ValueError('Matt HEAD drift')
    meta_bytes=safe_file(roots['pstack']/'CODEX_INSTALLATION.json',roots['pstack']);meta=json.loads(meta_bytes)
    if SHA(meta_bytes)!=inv['sources']['pstack']['installationMetadataSHA']:raise ValueError('PStack mirror metadata drift')
    if meta.get('commit')!=inv['sources']['pstack']['declaredCommit']:raise ValueError('PStack mirror declared commit drift')
    roots_info={k:{'sourceRoot':str(v),'sourceKind':inv['sources'][k]['kind'],'commitVerifiedLocally':k=='matt','head':heads[k],'mirrorDeclaredCommit':meta.get('commit') if k=='pstack' else None,'mirrorDeclaredVersion':meta.get('upstream_version') if k=='pstack' else None,'mirrorInstallMetadataSha':SHA(meta_bytes) if k=='pstack' else None,'mirrorGitMetadataExists':(v/'.git').exists() if k=='pstack' else None,'rootLicenseMatchesR5':file_sha(v/'LICENSE')==inv['sources'][k]['rootLicense']['sha256']} for k,v in roots.items()}
    assert all(x['rootLicenseMatchesR5'] for x in roots_info.values())
    # Verify that local docs are exactly the frozen input set; only reading that supplied directory.
    inputs=[]
    for l in (a.frozen_input/'SHA256.txt').read_text().splitlines():
        h,n=l.split(None,1);p=a.frozen_input/n.strip();cur=file_sha(p)
        if cur!=h:raise ValueError('frozen doc drift '+p.name)
        inputs.append({'name':p.name,'sha256':cur})
    packages={};all_text={};reference_pkgs={}
    for rec in R5:
        src,name=rec['source'],rec['name'];r=entries[src,name]
        x,text=package_audit(roots[src],r['path'],heads[src],rec['fileHashes'])
        if x['entrySha']!=r['sha256'] or x['declaredFrontmatter']['name']!=name:raise ValueError('entry drift '+name)
        if x['specialEntries'] or not x['allFilesMatchR5FrozenHashes'] or not x['localPackageLinksClosed']:raise ValueError('candidate package boundary '+name)
        if src=='matt' and (not x['fileSetMatchesCommit'] or not all(y['commitBytesMatch'] for y in x['manifest'])):raise ValueError('Matt pinned pack drift '+name)
        x['source']=src;x['classification']=verify_manual(name,manual[name],text)
        packages[name]=x;all_text[src,name]=text
    sel=set(frozen)
    # Bounded named dependency lookup: R5 inventory paths; extra setup only via read-only frozen Git tree.
    setup_path='skills/engineering/setup-matt-pocock-skills/SKILL.md'
    if not git(roots['matt'],'ls-tree','-r','--name-only',heads['matt'],'--',setup_path).decode().strip()==setup_path:raise ValueError('setup path not in frozen tree')
    entries['matt','setup-matt-pocock-skills']={'path':setup_path}
    def resolve_ref(src,name):
        key=(src,name)
        if key in sel:return {'source':src,'name':name,'selected':True,'declaredName':packages[name]['declaredFrontmatter']['name'],'path':entries[key]['path'],'entrySha':packages[name]['entrySha']}
        if key not in entries:return {'source':src,'name':name,'selected':False,'status':'not-found-in-known-source-inventory'}
        k=src+':'+name
        if k not in reference_pkgs:
            old=entries[key];packx,text=package_audit(roots[src],old['path'],heads[src]);packx['source']=src;packx['relatedReferenceOnly']=True
            if old.get('sha256') and packx['entrySha']!=old['sha256']:raise ValueError('named reference drift '+k)
            reference_pkgs[k]=packx;all_text[key]=text
        x=reference_pkgs[k];return {'source':src,'name':name,'selected':False,'path':entries[key]['path'],'declaredName':x['declaredFrontmatter'].get('name'),'entrySha':x['entrySha'],'status':'local source available, outside nine; not approved'}
    edges=[]
    for name,file,line,target,dest,kind in EDGES:
        src=packages[name]['source'];actual=all_text[src,name][file].splitlines()[line-1];assert target in actual
        refs=[resolve_ref(s,target) for s in (('matt','pstack') if dest=='both' else (dest,))]
        edges.append({'from':src+':'+name,'file':file,'line':line,'lineSha':SHA(actual.encode()),'namedTarget':target,'kind':kind,'resolution':refs,'selectedDependencyClosedForNine':len(refs)==1 and refs[0]['selected']})
    trans=[]
    for src,name,file,line,target,dest,kind in TRANSITIVE:
        actual=all_text[src,name][file].splitlines()[line-1];assert target in actual
        trans.append({'from':src+':'+name,'file':file,'line':line,'lineSha':SHA(actual.encode()),'namedTarget':target,'kind':kind,'resolution':resolve_ref(dest,target)})
    ref_facts=[]
    for src,name,file,line,needle,detail in REF_FACTS:
        actual=all_text[src,name][file].splitlines()[line-1];assert needle.lower() in actual.lower(),(src,name,file,line,needle)
        ref_facts.append({'from':src+':'+name,'file':file,'line':line,'needle':needle,'lineSha':SHA(actual.encode()),'category':detail})
    # Capture immutable before/after hash inventory; no content leaves process.
    checked=[]
    for label,pkg in [*packages.items(),*reference_pkgs.items()]:
        src=pkg['source'];base=roots[src]/pkg['rootRelativePackage']
        present,special=enumerate_regular(base)
        now={x.relative_to(base).as_posix():file_sha(x) for x in present}
        assert not special and now=={x['path']:x['sha256'] for x in pkg['manifest']},label
        for ls in pkg['licenseAndNoticeChain']:
            if 'sha256' in ls:assert file_sha(roots[src]/ls['path'])==ls['sha256']
        checked.append(label)
    assert git(roots['matt'],'rev-parse','HEAD').decode().strip()==heads['matt']
    assert file_sha(roots['pstack']/'CODEX_INSTALLATION.json')==SHA(meta_bytes)
    source_count=len(inv['entries']);found=sum(bool(e.get('sha256') or e.get('found')) for e in inv['entries'])
    counts={'selectedPackages':len(packages),'selectedFiles':sum(len(x['manifest']) for x in packages.values()),'relativeLinkOccurrences':sum(len(x['allMarkdownLinks']) for x in packages.values()),'referenceOnlyFencedExamples':sum(y['kind']=='fenced-example-reference' for x in reference_pkgs.values() for y in x['allMarkdownLinks']),'referenceOnlyExternalLinks':sum(y['kind']=='external-uri' for x in reference_pkgs.values() for y in x['allMarkdownLinks']),'selectedManualAnchors':sum(len(x['classification']['facts']) for x in packages.values()),'referenceManualAnchors':len(ref_facts),'explicitOnlyFrontmatter':sum(x['declaredFrontmatter'].get('disable-model-invocation')=='true' for x in packages.values()),'explicitOnlyOpenaiYaml':sum(x['openaiAllowImplicitInvocation']=='false' for x in packages.values()),'referenceOnlyPackages':len(reference_pkgs),'referenceOnlyFiles':sum(len(x['manifest']) for x in reference_pkgs.values()),'namedDependencyEdges':len(edges),'outOfNineOrAmbiguousEdges':sum(not x['selectedDependencyClosedForNine'] for x in edges),'fileTypes':dict(Counter(Path(f['path']).suffix for x in packages.values() for f in x['manifest'])),'advice':dict(Counter(x['classification']['advice'] for x in packages.values()))}
    result={'scope':'Read-only static audit of nine unselected research candidates and bounded named reference resources. No execution, remote fetch, install, data read outside known source. No legal or runtime authorization conclusion.','frozenInputs':inputs,'r5Receipt':{'inventorySha':file_sha(a.r5_inventory),'packResultSha':file_sha(a.r5_pack),'priorInventoryEntries':source_count,'priorFound':found,'priorDuplicateDeclaredNames':list(inv['duplicateDeclaredNames']),'priorInventoryNotRerun':True},'sources':roots_info,'selected':packages,'directNamedDependencies':edges,'referenceOnlyPackages':reference_pkgs,'referenceOnlyTransitiveEdges':trans,'referenceOnlyEffectAnchors':ref_facts,'counts':counts,'scannerSelfcheck':scanner,'sourceUnchangedAfterInspection':checked,'limitations':['Markdown syntactic edges only; line-anchored manual dynamic/resource classifications cover actual nine texts, not all possible runtime paths.','No caller context/user-specific tracker/session/paths or remote documents inspected. Optional/upstream name refs remain unresolved for actual native runtime and selection.','MIT license text/hash evidence, not legal guarantee; source and any later changes/support dependencies need final notice/redistribution review.','PStack is a local installed mirror; no independent upstream commit verification.','No third-party skill instructions, scripts, generated helpers or native/model invocation.'] }
    dump(out/'result.json',result)
    dump(out/'cleanup.json',{'sourceWritesPerformed':False,'sourcePackagesComparedBeforeAfter':len(checked),'sourceFilesComparedBeforeAfter':counts['selectedFiles']+counts['referenceOnlyFiles'],'thirdPartyInstructionsExecuted':False,'networkPerformed':False,'nativeOrModelStarted':False,'skillFilesCopied':False,'onlyOutputMetadataWritten':True})
    print(json.dumps(counts,ensure_ascii=False,sort_keys=True))
if __name__=='__main__':
    try:main()
    except Exception as e: print(type(e).__name__+': '+str(e),file=sys.stderr);raise SystemExit(1)
