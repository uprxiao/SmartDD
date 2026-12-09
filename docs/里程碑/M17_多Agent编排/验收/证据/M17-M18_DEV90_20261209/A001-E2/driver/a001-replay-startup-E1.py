"""Pure retained E1 actual metadata regression. No SQLite open or App/native."""
from pathlib import Path
import collections,hashlib,json,sys
from a001_inert_contract import verify_inert_metadata,expected_inert_id
P=Path('/private/tmp/willyou-a001-dev87.jfv2hg');D=P/'driver';E=P/'evidence'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
old=E/'prior-E1-startup-readonly-reference.json';assert sha(old)=='089c9490cc16b3d0ef8a0c44af62bca9c18d5a952d5f7749f15e9556d45c8e82'
x=json.loads(old.read_text());ref=json.loads((D/'a001-known-local-startup.json').read_text());actual=x['startupRawNonsecret'];rows=x['actualInertRows'];assert len(rows)==1
r=rows[0];oldpath=Path(r['source_path']);oldproject=Path(r['project_root'])
tests=[]
def ok(name,fn):fn();tests.append({'name':name,'passed':True})
def reject(row,path,project):
 try:verify_inert_metadata(row,path,project)
 except AssertionError:return
 raise AssertionError('unsafe or unknown metadata was accepted')
ok('prior E1 exact preserved actual inert row now passes actual shared watcher predicate',lambda:verify_inert_metadata(r,oldpath,oldproject))
newpath=P/'project-b/.agents/skills/a001-benign-note/SKILL.md';newproject=P/'project-b'
n={**r,'id':expected_inert_id(newpath,newproject),'source_path':str(newpath),'project_root':str(newproject)}
ok('predict stable actual current physical identity from frozen source formula',lambda:verify_inert_metadata(n,newpath,newproject))
for name,change in [('old unsupported empty issue',{'issues':'[]'}),('wrong metadata issue',{'issues':'["project_git_unverified"]'}),('managed without user',{'managed':1}),('auto approval',{'auto_approve':1}),('wrong runner',{'runner':'antigravity'}),('foreign source scope',{'source_scope':'user'}),('old or wrong identity',{'id':r['id']}),('different original source path',{'source_path':str(oldpath)}),('unexpected enabled state',{'enabled':0})]:
 ok('reject '+name,lambda change=change:reject({**n,**change},newpath,newproject))
assert all(x['startupCounts'][k]==v for k,v in ref['expectedFirstReadyMetadataCountsForTwoProjects'].items())
tests.append({'name':'actual E1 all exact expected ready metadata counts match frozen prior two-project catalogue','passed':True})
resources=actual['capability_resources'];assert {z['resource_id'] for z in resources}==set(ref['approvedLocalResourceIds'])
norm=lambda v:sorted(json.dumps(z,sort_keys=True) for z in v)
assert norm([{k:z[k] for k in ('kind','path_scope','relative_path','state','integrity')} for z in resources])==norm(ref['expectedRelativeResources'])
tests.append({'name':'E1 exact local 21 resource identities, paths, states and integrity match','passed':True})
leases=actual['capability_resource_leases'];assert len(leases)==38 and all(z['state']=='released' and z['ended_at'] and z['pid']==57625 and z['process_started_at']=='darwin-proc-v1:1796755933:91875' for z in leases)
pattern=collections.Counter((z['resource_id'],z['owner_kind']) for z in leases);expected=collections.Counter({(z['resourceId'],z['ownerKind']):z['count'] for z in ref['firstBootReleasedLeasePattern']});assert pattern==expected
tests.append({'name':'E1 exact known 38 startup lease resource and actual owner release','passed':True})
assert norm([{k:z[k] for k in ('app_id','added','enabled','revision')} for z in actual['application_catalog_state']])==norm(ref['exactExpectedCatalogState'])
assert len(actual['plugin_installations'])==1 and actual['plugin_installations'][0]['app_id']=='zentao' and actual['plugin_installations'][0]['installed']==1 and actual['plugin_installations'][0]['enabled']==0
assert len(actual['app_settings'])==1 and actual['app_settings'][0]['key']=='schedule-system-notify' and actual['app_settings'][0]['value']=='true'
assert len(actual['business_host_epochs'])==2 and actual['business_host_epochs'][1]['owner_pid']==57625
ops=actual['capability_resource_operations'];assert len(ops)==23 and all(z['kind'] in ('application-activation','database-migration','install-agent-adapter','install-application-package','install-legacy-runtime','install-runtime','install-standard-skill') and z['state']=='committed' and z['error_code'] is None and z['owner_store_id']==ops[0]['owner_store_id'] for z in ops)
tests.append({'name':'E1 same known normal application/plugin settings, original epoch, operations','passed':True})
assert len(x['normalPrivateLinks'])==5
assert all(k.startswith('userData/.claude/skills/') and v=='userData/.agents/skills/'+Path(k).name for k,v in x['normalPrivateLinks'].items())
tests.append({'name':'E1 exactly five internal scheduled builtin compatibility links, no foreign link','passed':True})
assert sha(P/'source/src/main/core/capabilities/capability-registry.ts')=='1537d8cd29dbb15af18e26b7315c4c5f45c83a4ddffcac964457d8f11bb8d192'
tests.append({'name':'unchanged actual non-Git source identity and production observer, no production fix','passed':True})
out=E/'a001-E1-replay-pure-preflight.json';assert not out.exists();out.write_text(json.dumps({'passed':True,'tests':tests,'retainedE1AuditSHA256':x['closedAuditSHA'],'priorDataReferenceSHA256':sha(old),'actualObserverSharedHelperSHA256':sha(D/'a001_inert_contract.py'),'actualRuntimeAuditSHA256':sha(D/'audit-a001-actual.py'),'newExpectedInertStableId':n['id'],'noDatabaseOpen':True,'noAppOrNativeStart':True},indent=2)+'\n')
print('PASS',len(tests),sha(out),n['id'])
