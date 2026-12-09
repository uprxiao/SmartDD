#!/usr/bin/env python3
"""Exact actual owned ordinary S adapter qualification metadata; no execution or permission change."""
import contextlib,hashlib,json,pathlib,sqlite3,subprocess
A=pathlib.Path(__file__).resolve().parent;D=pathlib.Path('/private/tmp/willyou-b064-dev87-E.yPVGay');db=D/'userData/smartdd.db';S=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV87-source')
p=A/'B064-E2C-native-missing-independent.json';dig=lambda f:hashlib.sha256(f.read_bytes()).hexdigest();assert dig(p)=='dbfaae44a6ca43dbffba5fa0be0080e241989ebf35a271ea882fca473fc585c7'
x=json.loads(p.read_text());rid=x['originalRun']['run_id'];bid=x['originalNativeBinding']['binding_id'];assert not x['physicalSkillProjection']['placementRows'] and not x['actualFormatSelfCheckReceiptMetadata']
assert not any(db.with_name(db.name+s).exists()for s in ('-wal','-shm','-journal'))
before=dig(db);mtime=db.stat().st_mtime_ns;assert before==x['DBSHABeforeAndAfter']
def holder():
 z=subprocess.run(['/usr/sbin/lsof','-nP','-t','--',str(db)],capture_output=True,text=True,timeout=8);return (z.returncode,z.stdout,z.stderr)
assert holder()==(1,'','')
with contextlib.closing(sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True))as c:
 c.row_factory=sqlite3.Row;c.execute('PRAGMA query_only=ON');q=lambda sql,args=():[dict(r)for r in c.execute(sql,args)]
 actual=[]
 for r in q("SELECT agent_id,version,adapter_hash,resource_id,manifest_json FROM capability_agent_adapters WHERE agent_id='codex' ORDER BY version"):
  m=json.loads(r.pop('manifest_json'));meta=m['metadata']
  assert meta['agentId']==r['agent_id'] and meta['version']==r['version']
  r.update({'cliVersions':meta['cliVersions'],'platforms':meta['platforms'],'actual0173DeclaredLevels':(meta.get('levels')or{}).get('0.173.0',[]),'libraryDelivery':meta.get('skillDelivery'),'projectionFormatVersion':meta['projectionFormatVersion']});actual.append(r)
 assert actual and all('0.173.0' not in a['cliVersions'] and not a['actual0173DeclaredLevels'] for a in actual)
 lease=q("SELECT lease_id,resource_id,owner_kind,owner_id,state,ended_at FROM capability_resource_leases WHERE owner_kind='run' AND owner_id=?",(rid,));assert len(lease)==1 and lease[0]['state']=='released' and lease[0]['ended_at']
 selected=[r for r in actual if r['resource_id']==lease[0]['resource_id']];assert len(selected)==1 and selected[0]['libraryDelivery']=='library' and 'darwin-arm64' in selected[0]['platforms']
 related=q('SELECT lease_id,resource_id,content_hash,generation FROM capability_lease_resources WHERE lease_id=?',(lease[0]['lease_id'],));assert any(q['resource_id']==selected[0]['resource_id'] for q in related)
 assert not q("SELECT operation_id FROM capability_resource_operations WHERE kind='agent-format-self-check'")
 snapshots=[]
 for r in q('SELECT capability_session_id,revision,content_hash,snapshot_json FROM agent_capability_sessions WHERE binding_id=?',(bid,)):
  m=json.loads(r.pop('snapshot_json'));state=m.get('snapshot') or {};r['kind']=m.get('kind');r['businessSnapshotKeys']=sorted(state) if isinstance(state,dict) else [];r.update({k:state.get(k)for k in ('adapterHash','agentId','cliVersion','delivery','version','runId') if isinstance(state,dict)and k in state});snapshots.append(r)
assert holder()==(1,'','') and dig(db)==before and db.stat().st_mtime_ns==mtime
assert not any(db.with_name(db.name+s).exists()for s in ('-wal','-shm','-journal'))
files=['src/main/core/applications/task-capability-launcher.ts','src/main/core/applications/agent-adapter-registry.ts','src/main/core/agent/wiring.ts','src/main/core/capabilities/skill-adapters.ts','src/main/core/applications/capability-delivery-adapters.ts']
s=[(S/f).read_text()for f in files]
assert "if(this.support.adapters.levels(adapter.hash,version).includes('L0.mcp'))return 'verified';" in s[0] and "return 'browser';" in s[0]
assert "if(!meta.cliVersions.includes(cliVersion))return []" in s[1] and "meta.skillDelivery==='library'" in s[1] and "return 'best-effort'" in s[1]
assert "delivery === 'verified'" in s[2] and "(extensionsAllowed || skillAdapterForRun?.isolatedHome)" in s[2]
o={'classification':'Current real ordinary Codex 0.173.0 generic protocol ready but no declared/current registered verified L0.mcp adapter. Actual selected library adapter and exact own lease; safe existing browser/best-effort gate excludes ordinary managed Skill projection; no defect inferred and no change to delivery guard justified.','previousActualAuditSHA256':dig(p),'actualCurrentNativeVersion':'0.173.0','allActualCodexAdapters':actual,'actualLeasedLibraryAdapter':selected[0],'actualOriginalRunLease':lease[0],'actualOriginalLeaseResources':related,'actualBusinessSessionMetadata':snapshots,'actualHostFormatPromotionReceipts':0,'actualProbeSkillsAndMcpEnabled':True,'knownOriginalInertSelectionManagedTrue':True,'actualOrdinarySkillProjectionRows':0,'actualInertNativePayloadMentions':0,'sourceAttribution':[{'path':f,'sha256':dig(S/f)}for f in files],'sourceReason':'AgentAdapterRegistry.levels returns no current declaration without real self-check; versionSupport best-effort library; agentDelivery returns browser (not verified) on this candidate. Ordinary skillsAllowed requires extensionsAllowed verified or isolatedHome adapter (Codex lacks latter). Preserve exact existing gate.','noAnyPermissionExpansion':True,'exactClosedDBSHAUnchanged':before,'holdBeforeAndAfterAbsent':True,'actualB064RemainsPartial':True,'nextLegitimateOption':'Use only an actually installed/authorized supported declared native version or obtain official exact real qualification under its own approved process. Older independent M13 evidence remains historical; do not infer current qualifying native Skill delivery or reissue current interrupted S.'}
q=A/'B064-E2C-current-delivery-supplement.json';assert not q.exists();q.write_text(json.dumps(o,indent=2,ensure_ascii=False)+'\n');print(str(q),dig(q),selected[0],snapshots)
