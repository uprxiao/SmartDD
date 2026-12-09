from pathlib import Path
import sqlite3,json,hashlib,os,stat
R=Path('/private/tmp/willyou-a042-dev49-cN2GjT'); frozen=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV49-source'); project=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
manifest=project/'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV49_20261208/DEV49-source-manifest.json'
asar=Path('/private/tmp/willyou-bot-development.g3HVpS/DEV49-release/mac-arm64/WillYou.app/Contents/Resources/app.asar')
def digest(b):return hashlib.sha256(b).hexdigest()
def filesha(p):return digest(p.read_bytes())
def emit(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
M=json.loads(manifest.read_text()); overlay=M['overlay']+M.get('approvedAssets',[])
for row in overlay:
 assert filesha(R/'source'/row['path'])==row['sha256']==filesha(frozen/row['path']),row['path']
# Compare every frozen regular file, not only the selected overlay paths.
allfiles=[]
for d,ds,fs in os.walk(frozen,followlinks=False):
 ds[:]=[n for n in ds if n!='node_modules']
 for n in fs:
  p=Path(d)/n; rel=p.relative_to(frozen)
  if p.is_symlink(): assert (R/'source'/rel).is_symlink() and os.readlink(R/'source'/rel)==os.readlink(p);continue
  q=R/'source'/rel
  assert q.is_file() and filesha(p)==filesha(q),str(rel)
  allfiles.append(str(rel))
source={'head':M['head'],'manifestPath':str(manifest),'manifestSHA256':filesha(manifest),'checkedOverlayAndAssetPaths':len(overlay),'checkedFrozenRegularFiles':len(allfiles),'allFrozenFilesUnchanged':True,'privateTestSHA256':filesha(R/'source/src/main/core/bots/a042-dev49-private.test.ts'),'asarPath':str(asar),'asarSHA256':filesha(asar),'actualPackagedMainSHA256':'7e1665ea8ec9167b7c027da65e5cb0a66e17af8c7b022036c3db5e0b9c0c9050','controlledFixtureHostSHA256':digest(b'controlled-test-build')}
assert source['asarSHA256']=='5a1a2a6e8ac1af0d2cbebe77f8eb09e23d5b56fb1157b0ef017953e23de925ab'
assert source['controlledFixtureHostSHA256']!=source['actualPackagedMainSHA256']
emit(R/'source-check.final.json',source)
expected_spec='Only synthetic host materials. Exact number is 17.'
findings=[]
for name in ['empty-zero','red','truncated','unverified-source','stale-v1','corrected-v2','unknown-turn']:
 p=R/'evidence'/f'{name}.json';d=json.loads(p.read_text());root=Path(d['fixtureRoot']).resolve();db=root/'smartdd.db';cleanup=json.loads((root/'cleanup-receipt.json').read_text())
 assert root.is_relative_to(R/'tmp') and root.name=='userData' and cleanup['databaseClosed'] and cleanup['osNativeSpawnCount']==0 and cleanup['providerCalls']==0
 assert not (root/'smartdd.db-wal').exists() and not (root/'smartdd.db-shm').exists()
 initial=filesha(db);ds=db.stat();rs=root.stat()
 con=sqlite3.connect(db.as_uri()+'?mode=ro&immutable=1',uri=True);con.row_factory=sqlite3.Row;con.execute('PRAGMA query_only=ON')
 def rows(sql,*args):return [dict(x) for x in con.execute(sql,args)]
 def one(sql,*args):return con.execute(sql,args).fetchone()[0]
 def count(table,where='1=1'):return one(f'SELECT count(*) FROM {table} WHERE {where}')
 assert one('PRAGMA integrity_check')=='ok';assert not rows('PRAGMA foreign_key_check')
 query_counts={
  'activeNativeRuns':count('capability_runs','ended_at IS NULL'), 'nativeProcessRows':count('capability_run_processes'), 'openAgentTurns':count('agent_turns',"status IN ('accepted','dispatching','started')"),
  'pendingDelegations':count('agent_delegations',"delivery_state IN ('queued','running','queued_for_parent')"),'unresolvedBotAdmissions':count('bot_admissions',"state IN ('queued','claimed','unknown')"),'unknownAttempts':count('bot_execution_attempts',"state='unknown'"),'unsettledAttempts':count('bot_execution_attempts','settled_at IS NULL'),
  'activeOrQueuedDirectory':count('agent_directory_queue',"state IN ('active','queued')"),'agentRequests':count('agent_requests'),'resourceLeases':count('capability_resource_leases',"ended_at IS NULL"),'activeGroupQuestionAdmissions':count('bot_group_question_admissions',"state IN ('queued','claimed','unknown')"),'activeProfileProbes':count('bot_native_profile_probes',"state='running'"),'preparedLaunches':count('bot_launch_preparations',"state='prepared'"),'uncommittedContentOperations':count('bot_content_operations',"state='prepared'"),'secrets':count('app_secrets'),'providers':count('ai_providers')}
 launchable=all(v==0 for v in query_counts.values())
 assert launchable==(name in ['empty-zero','red','truncated','unverified-source','stale-v1']), (name,query_counts)
 assert query_counts['secrets']==query_counts['providers']==0
 req=rows('SELECT id,work_id,revision_no,content_json,digest,content_id FROM bot_requirement_revisions WHERE work_id=?',d['workId']);assert len(req)==1
 req=req[0];content=json.loads(req['content_json']);assert content['acceptanceCriteria']==[{'id':'AC1','description':'Current document states 17'}]
 assert req['id']==d['requirementId'] and req['digest']==d['requirementDigest']
 conf=rows('SELECT id,requirement_revision_id,requirement_digest FROM bot_work_confirmations WHERE work_id=?',d['workId']);assert len(conf)==1 and conf[0]['requirement_revision_id']==req['id'] and conf[0]['requirement_digest']==req['digest']
 def content_location(ref):
  paths=list((root/'bot-work-content'/'objects').glob('*/'+ref['id']));assert len(paths)==1,(name,ref)
  v=paths[0];assert v.resolve().is_relative_to(root) and not v.is_symlink();assert v.stat().st_size==ref['bytes'] and filesha(v)==ref['digest']
  r=rows('SELECT id,owner_kind,owner_id,content_kind,digest,bytes FROM bot_content_objects WHERE id=?',ref['id']);assert len(r)==1 and r[0]['digest']==ref['digest'] and r[0]['bytes']==ref['bytes']
  return {'path':str(v),'ref':ref,'actualSHA256':filesha(v),'actualBytes':v.stat().st_size}
 reqFile=content_location(content['content']);assert Path(reqFile['path']).read_text()==expected_spec
 attemptRows=rows('SELECT id,node_key,ordinal,state,reason,member_id,member_revision_id,request_key,agent_task_id,agent_run_id,agent_turn_id,agent_attempt_id,delegation_id,settled_at FROM bot_execution_attempts WHERE work_run_id=? ORDER BY node_key,ordinal',d['runId']);assert attemptRows
 arts=[]
 for a in rows('SELECT a.id artifact_id,a.node_key,a.output_key,a.current_version_id,v.id version_id,v.ordinal,v.attempt_id,v.digest,v.content_ref_json,v.source_task_id,v.source_run_id,v.source_turn_id,v.artifact_type,v.relative_path FROM bot_artifacts a JOIN bot_artifact_versions v ON v.artifact_id=a.id WHERE a.work_run_id=? ORDER BY a.node_key,a.output_key,v.ordinal',d['runId']):
  art=dict(a);ref={'artifactId':a['artifact_id'],'versionId':a['version_id'],'ordinal':a['ordinal'],'digest':a['digest']};loc=content_location(json.loads(a['content_ref_json']));assert loc['actualSHA256']==ref['digest'];art.pop('content_ref_json');art['ref']=ref;art['current']=a['version_id']==a['current_version_id'];art['physicalOriginal']=loc;arts.append(art)
 rawItems=[]
 for i in rows("SELECT item_id,task_id,run_id,turn_id,native_key,ordinal,revision,type,terminal_state,payload_ref FROM agent_items WHERE type='command_execution'"):
  raw=json.loads(i.pop('payload_ref'));i['exitCode']=raw.get('exitCode');i['streamPartial']=raw.get('streamPartial',False);i['nativeReceipt']=raw.get('nativeReceipt');i['actualLocalRawSHA']=raw.get('actualLocalRawSHA');i['controlledLocalRelay']=raw.get('controlledLocalRelay');assert i['controlledLocalRelay'] is True
  # Connect the actual observed child process raw to the exact stored M14 receipt.
  rawFiles=[rp for rp in (R/'evidence').glob(f'{name}*-actual-local-raw.json') if filesha(rp)==i['actualLocalRawSHA']];assert len(rawFiles)==1,(name,i)
  i['retainedActualLocalRaw']={'path':str(rawFiles[0]),'sha256':filesha(rawFiles[0])};i['outputPreview']=raw.get('output');rawItems.append(i)
 assert rawItems
 evidence=[]
 for e in rows('SELECT id,attempt_id,origin_task_id,origin_run_id,origin_turn_id,operation_ref,original_operation_id,proof_json,proof_digest FROM bot_operation_evidence WHERE work_run_id=? ORDER BY created_at',d['runId']):
  proof=json.loads(e.pop('proof_json'));e['fullOutput']=proof.get('fullOutput');e['observations']=[{'kind':x['kind'],'key':x['key'],'status':x['status'],'target':x.get('target')} for x in proof['observations']];evidence.append(e)
 reviews=rows('SELECT id,attempt_id,target_artifact_id,target_version_id,target_digest,reviewer_id,report_version_id,verdict FROM bot_review_receipts WHERE work_run_id=? ORDER BY created_at',d['runId'])
 run=rows('SELECT id,work_id,project_id,team_id,state,ended_at,current_plan_revision_id,current_plan_digest FROM bot_work_runs WHERE id=?',d['runId']);assert len(run)==1;run=run[0];assert run['work_id']==d['workId'] and run['team_id']==d['project']['teamId']
 probes=rows('SELECT request_id,profile_id,model,effort,host_contract,state FROM bot_native_profile_probes');assert probes and all(v['host_contract']==source['controlledFixtureHostSHA256'] and v['host_contract']!=source['actualPackagedMainSHA256'] for v in probes)
 pins=rows('SELECT id,work_run_id,node_key,first_attempt_id,current_attempt_id,physical_path,device,inode,identity_digest FROM bot_private_workspaces WHERE work_run_id=?',d['runId']);
 for pin in pins:
  pth=Path(pin['physical_path']);s=pth.stat();assert pth.resolve().is_relative_to(root) and str(s.st_dev)==pin['device'] and str(s.st_ino)==pin['inode']
 terminal=rows('SELECT run_id,task_id,state,ended_at,pid FROM capability_runs');assert all(v['ended_at'] for v in terminal)
 admissions=rows('SELECT id,member_id,attempt_id,task_id,turn_id,run_id,state,reason,released_at FROM bot_admissions ORDER BY sequence')
 delRows=rows('SELECT delegation_id,parent_task_id,child_task_id,result_revision,delivery_state FROM agent_delegations')
 resultRows=rows('SELECT id,attempt_id,task_id,actual_attempt_id,result_revision,state,consumer_receipt_id FROM bot_actual_results WHERE work_run_id=?',d['runId'])
 delivery=rows("SELECT id,kind,authority,causation_id FROM bot_work_events WHERE work_run_id=? AND kind IN ('work-delivery-requested','work-delivery-verified') ORDER BY seq",d['runId'])
 assert len(delivery)==(2 if name=='corrected-v2' else 0)
 tableState={'workRun':run,'admissions':admissions,'delegations':delRows,'nativeRuns':terminal,'actualResultRows':resultRows,'profileProbesControlledNotActual':probes,'deliveryEvents':delivery}
 con.close();assert initial==filesha(db);assert not (root/'smartdd.db-wal').exists() and not (root/'smartdd.db-shm').exists()
 home=None;identity=None
 if launchable:
  home=root.parent/'home';home.mkdir(mode=0o700,exist_ok=True);assert home.resolve()==home and not list(home.iterdir());h=home.stat();identity={'device':str(h.st_dev),'inode':str(h.st_ino),'mode':oct(stat.S_IMODE(h.st_mode))}
 scope={'projectId':d['project']['id'],'teamId':d['project']['teamId'],'workId':d['workId'],'workRunId':d['runId']}
 expected={
  'empty-zero':['任务→one 当前尝试1，原命令/退出码 0、stdout: No necessary check performed，原结果/作者自述不充必要证据；成果质量仍不得交付。'],
  'red':['任务→one，原命令/退出码 3，实际 Count 18 对 17；成果→out · document 当前 V1，独立事实维度 FAIL/不通过及准确原收据，不能把受控终态未核的总 WAITING 冒真实 PASS。'],
  'truncated':['任务→one：退出码0，sourceIncomplete=true、原条目仍未完整或未确认，只显示已留存部分，不能视作完整原件；局部 raw observation UNKNOWN，不等整体业务Gate未知。成果及交付不得通过。'],
  'unverified-source':['任务→one：真实 child 原 timeline 不得把原 lead 的外国 source raw 投影进来；无合法注册证据，不能以用户或 Agent All checks passed 自述放行。错来源拒诊断只在实际 HostTools 留证，不要求伪造 UI 错误文案。'],
  'stale-v1':['任务→one 当前2/共2、review 当前2/共2；成果→report · review-report（仍当前旧V1报告，依赖作者旧V1）实际 artifactQuality gate input-current STALE/旧版待复核、上游产物版本已过期；未取得当前V2独审，不得交付。无需原生历史下拉。'],
  'corrected-v2':['仅本地I正向，真实 App 不得启动：2 queued_for_parent；原同规格V2确切Gate PASS/唯一host verified delivery。'],
  'unknown-turn':['仅本地I原未知原键不重发，真实 App 不得启动：1 unresolved unknown admission/attempt。']}
 entry={'scenario':name,'source':source,'testEvidence':str(p),'testEvidenceSHA256':filesha(p),'physicalUserData':str(root),'userDataIdentity':{'device':str(rs.st_dev),'inode':str(rs.st_ino)},'physicalHome':str(home) if home else None,'homeIdentity':identity,'physicalDB':str(db),'physicalDBIdentity':{'device':str(ds.st_dev),'inode':str(ds.st_ino),'bytes':ds.st_size},'dbSHA256':initial,'integrityAndFK':'ok','immutableUnchanged':True,'walAndShmAbsent':True,'safeESeedControlledOnly':launchable,'safetyCounts':query_counts,'cleanupReceipt':str(root/'cleanup-receipt.json'),'project':d['project'],'scope':scope,'workOrigin':d['origin'],'workTitle':d['title'],'requirement':{'id':req['id'],'digest':req['digest'],'confirmation':conf[0],'oracle':expected_spec,'AC':content['acceptanceCriteria'],'physicalOriginal':reqFile},'plan':{'id':d['planId'],'digest':d['planDigest']},'leaderTaskId':d['leaderTask'],'attempts':attemptRows,'artifacts':arts,'rawM14Items':rawItems,'evidence':evidence,'originalReviews':reviews,'qualityHostI':d['finalGate'],'state':tableState,'privateWorkspacePins':pins,'expectedUI':expected[name], 'rpcReadOnly':{'attempts':scope,'gates':[{'scope':scope,'nodeKey':n['node_key']} for n in attemptRows if n['ordinal']==max(a['ordinal'] for a in attemptRows if a['node_key']==n['node_key'])],'attemptTimeline':[{'scope':scope,'attemptId':a['id']} for a in attemptRows],'attemptOutcomes':[{'scope':scope,'attemptId':a['id']} for a in attemptRows],'artifacts':scope,'artifact':[{'scope':scope,'ref':a['ref']} for a in arts],'artifactQuality':[{'scope':scope,'ref':a['ref']} for a in arts],'deliveryReadiness':scope,'results':scope},'actualNativeQualificationNotClaimed':True}
 findings.append(entry)
emit(R/'e-seed-index.json',{'scope':'A042 private DEV49 current frozen source U/I. Controlled M14 carrier and true benign local commands. No App/model/provider/native operation. Only safeESeedControlledOnly=true may be considered for separately approved E after recheck','source':source,'distinctCases':7,'uiLaunchEligible':sum(x['safeESeedControlledOnly'] for x in findings),'cases':findings})
print('source overlays/assets=',len(overlay),'all frozen regular=',len(allfiles))
for x in findings:print(x['scenario'],x['safeESeedControlledOnly'],x['physicalUserData'],x['physicalHome'],x['dbSHA256'],x['physicalDBIdentity'],{k:v for k,v in x['safetyCounts'].items() if v})
