#!/usr/bin/env python3
"""Independent B064 E2 already-known selection and exact static discovery late rows. No reopen App."""
import ast,contextlib,hashlib,json,pathlib,sqlite3,subprocess
D=pathlib.Path('/private/tmp/willyou-b064-dev87-E.yPVGay');U=D/'userData';E=D/'evidence';R=D/'actual-e';A=pathlib.Path(__file__).resolve().parent;db=U/'smartdd.db'
assert all(x.resolve()==x for x in (D,U,E,R,A,db))
j=lambda p:json.loads(p.read_text());h=lambda b:hashlib.sha256(b).hexdigest();dig=lambda p:h(p.read_bytes());compact=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
seed=j(E/'actual-seed.json');prior=j(E/'independent-closed-E-seed.json');r=j(R/'root-result.json')
assert dig(E/'actual-seed.json')=='b6b6c9208332485f888b1908bce500cc185680d8203e6b24f40261d26c0eb3d9' and dig(E/'independent-closed-E-seed.json')=='dd1e6f292e28db01cf7ef7dd2b4c8deee2bf6a22ffd4b06fe009ed0d44849bb2' and dig(R/'root-result.json')=='5bc7f4a26ceaefa5168177f0c73b9c8d09fc297838ed3e610dcd2671eb709fb4'
assert len(r['steps'])==2 and [x['state']for x in r['steps']]==['observed-pass','observed-fail']
assert 'otherRegistryConfigurationSHA256' not in r['steps'][1].get('error','') or 'Expected "actual"' in r['steps'][1]['error']
assert r['actualExternalSuppliers']==r['actualToolOutputs']==0 and not r['rendererErrors'] and not (R/'local-fixed-trace.json').exists()
assert r['owner']['pid']==71581 and r['owner']['birth']=='darwin-proc-v1:1796756675:148931' and r['normalExit']=={'pid':71581,'code':0,'signal':None} and r['postHolder']['code']==1
b=r['startup'];after=[x for x in r['audits'] if 'a'in x][-1]['a'];orig=b['originalSkill'];selected=after['originalSkill']
assert b['registryCount']==28 and after['registryCount']==33 and b['otherRegistryConfigurationSHA256']['count']==27 and after['otherRegistryConfigurationSHA256']['count']==32
assert orig['id']==selected['id'] and orig['source_path']==selected['source_path']==seed['skill']['sourcePath'] and orig['managed']==0 and selected['managed']==1
assert set(k for k in orig if orig[k]!=selected[k])=={'managed','scanned_at'}
clicks=[x for x in r['inputs']if x.get('kind')=='actual guarded UI' and x.get('spec',{}).get('text')=='纳管']
assert len(clicks)==1 and clicks[0]['pressed'] and clicks[0]['released']
assert not [x for x in r['inputs']if 'ordinary ' in x.get('label','') or x.get('spec',{}).get('text')=='取消纳管']
assert after['tasks']==[] and after['turns']==[] and after['placements']==[] and after['actualOwnedProjection']['exists'] is False
gates=[pathlib.Path(x['path'])for x in prior['exactDataFiles']];assert not any(pathlib.Path(str(g)+s).exists()for g in gates for s in ('-wal','-shm','-journal'))
def cmd(a):
 z=subprocess.run(a,capture_output=True,text=True,timeout=10);return {'code':z.returncode,'stdout':z.stdout,'stderr':z.stderr}
empty={'code':1,'stdout':'','stderr':''};hold=lambda:cmd(['/usr/sbin/lsof','-nP','-t','--',*map(str,gates)])
assert hold()==empty
dbHash=dig(db);mtime=db.stat().st_mtime_ns
ids=[{'pid':r['owner']['pid'],'startedAt':r['owner']['birth']},{'pid':seed['owner']['pid'],'startedAt':seed['owner']['startedAt']}]
obs=json.loads(subprocess.check_output([str(E/'willyou-process-identity'),'--observe-owned-identities']+[a for z in ids for a in (str(z['pid']),z['startedAt'])],timeout=5));assert obs['schema']==6 and all(a==dict(b,state='stopped')for a,b in zip(obs['entries'],ids)) and len(obs['entries'])==2
sets={}
for n in ast.parse((D/'driver/audit-b064.py').read_text()).body:
 if isinstance(n,ast.Assign) and len(n.targets)==1 and isinstance(n.targets[0],ast.Name) and n.targets[0].id in ('startup','ordinary'):sets[n.targets[0].id]=ast.literal_eval(n.value)
def norm(v):
 if isinstance(v,bytes):return {'type':'Buffer','data':list(v)}
 if isinstance(v,float) and v.is_integer():return int(v)
 return v
def sig(rows):return {'count':len(rows),'sha256':h(compact(sorted([compact({k:norm(x)for k,x in v.items()})for v in rows],key=lambda x:x.encode('utf-16be'))).encode())}
with contextlib.closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');q=lambda sql,args=():[dict(x)for x in c.execute(sql,args)]
 n=lambda t:q('SELECT count(*) n FROM "'+t+'"')[0]['n'];assert n('app_secrets')==0
 names=[x['name']for x in q("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")];assert len(names)==170 and set(names)==set(seed['allTables'])
 hashes={t:sig(q('SELECT * FROM "'+t+'"'))for t in names};delta={t for t in names if hashes[t]!=seed['allTables'][t]}
 assert delta<=sets['startup'],sorted(delta-sets['startup']);assert all(hashes[t]==seed['allTables'][t]for t in names if t not in sets['startup'])
 full=q('SELECT * FROM capability_registry ORDER BY id');actualOwn=[x for x in full if x['id']==orig['id']];assert len(actualOwn)==1 and {k:v for k,v in actualOwn[0].items() if k!='scanned_at'}=={k:v for k,v in selected.items() if k!='scanned_at'}
 other=[{k:v for k,v in x.items()if k!='scanned_at'}for x in full if x['id']!=orig['id']];assert sig(other)==after['otherRegistryConfigurationSHA256']
 late=[x for x in other if x['discovered_at']>orig['scanned_at']];old=[x for x in other if x not in late]
 reconstructed=sig(old);exactOtherBefore=reconstructed==b['otherRegistryConfigurationSHA256']
 prefs=q('SELECT id,auto_manage,builtin_disabled FROM capability_registry_preferences');assert len(prefs)==1 and prefs[0]['auto_manage']==0
 # Preserve exact original data, normal native discovery metadata, nothing is run.
 zeros={t:n(t)for t in seed['counts']};assert zeros==seed['counts'] and not any(zeros.values())
 assert n('capability_skill_placements')==n('schedule_notification_events')==n('schedule_occurrences')==n('schedule_manual_requests')==0
 assert q('SELECT * FROM schedule_plans')==seed['rawScope']['schedule_plans'] and not seed['schedule']['enabled'] and seed['schedule']['nextDue'] is None
 assert q('SELECT id,preset,secret_ref FROM ai_providers')==[{'id':seed['provider']['id'],'preset':'magpie','secret_ref':None}]
 assert q('PRAGMA integrity_check')==[{'integrity_check':'ok'}] and not q('PRAGMA foreign_key_check')
 # Read only explicitly discovered late plain Skill source metadata and bytes in this fresh owned root.
 lateFiles=[]
 for z in late:
  f=pathlib.Path(z['source_path']);owned=D in f.resolve().parents and f.is_file()
  lateFiles.append({'id':z['id'],'name':z['name'],'kind':z['kind'],'runner':z['runner'],'sourceScope':z['source_scope'],'sourceLabel':z['source_label'],'sourcePath':z['source_path'],'managed':z['managed'],'enabled':z['enabled'],'autoApprove':z['auto_approve'],'discoveredAt':z['discovered_at'],'ownSourceHashed':owned,'sourceSHA256':dig(f) if owned else None,'metadataOnlyNoMethodInvocation':True})
 # Safe startup inventories: no raw secrets or executable files.
 pkg=q('SELECT package_hash,app_id,version,relative_path FROM capability_packages');res=q('SELECT resource_id,kind,content_hash,relative_path,state FROM capability_resources')
assert hold()==empty and dig(db)==dbHash and db.stat().st_mtime_ns==mtime and not any(pathlib.Path(str(g)+s).exists()for g in gates for s in ('-wal','-shm','-journal'))
for f in prior['originalUserDataFiles']:
 p=U/f['path'];a=p.stat();assert p.resolve()==p and a.st_nlink==1 and dig(p)==f['sha256'] and (str(a.st_dev),str(a.st_ino),a.st_size)==(f['dev'],f['ino'],f['bytes'])
for f in (seed['skill']['sourceOriginal'],seed['originalDocument']):
 x=pathlib.Path(f['physical']['path']);a=x.stat();assert x.resolve()==x and dig(x)==f['sha256'] and (str(a.st_dev),str(a.st_ino),a.st_size)==(f['physical']['dev'],f['physical']['ino'],int(f['physical']['bytes']))
out={'classification':'Original B064 E2 actual known local inert Skill management succeeded; external observer failed after legal static discovery. No ordinary native/start/listener. Existing selection remains known; no repeated selection needed.','root':str(D),'originalRootResultSHA256':dig(R/'root-result.json'),'normalExit':r['normalExit'],'exactStoppedBirths':obs['entries'],'dbSHABeforeAndAfter':dbHash,'immutableUnchangedNoHolderNoWAL':True,'all170Tables':{'actualDelta':sorted(delta),'allSignatures':hashes,'allOtherThanKnownStartupProtected':True},'originalActualSkillBefore':orig,'sameActualSkillSelected':actualOwn[0],'singleActualUIManageClick':clicks[0],'actualManagedScreenshot':{'path':str(R/'skill-managed-after-explicit-action.png'),'sha256':dig(R/'skill-managed-after-explicit-action.png')},'oldRegistrySignatureAtStartup':b['otherRegistryConfigurationSHA256'],'closedRegistrySignatureAfterActualSelection':after['otherRegistryConfigurationSHA256'],'lateRegistryRows':late,'lateExactSourceFacts':lateFiles,'original27ReconstructedByExcludingLateRows':reconstructed,'original27ExactlyReconstructed':exactOtherBefore,'registryAutoManageFalse':prefs,'otherOrdinaryAndBotZero':zeros,'allOriginal132FilesAndTwoContentsIdentical':True,'originalDisabledScheduleExactlyPreserved':True,'zeroScheduleNoticeOccurrenceManualRequest':True,'exactCapabilityPackageMetadata':pkg,'exactCapabilityResourceMetadata':res,'actualE2OriginalFailedNotComplete':True,'actualEntrySelectionKnownSuccessNotUnknown':True}
p=A/'B064-E2-known-selected-independent.json';p.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(str(p),dig(p),'late',len(late),'exact startup reconstruction',exactOtherBefore)
