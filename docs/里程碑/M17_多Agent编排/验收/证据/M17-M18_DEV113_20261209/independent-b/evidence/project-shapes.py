"""Read-only projection of our new, offline official JSON schemas. No account/config log."""
import collections, hashlib, json, pathlib, re, sys

p=pathlib.Path(sys.argv[1]).resolve()
repo=pathlib.Path(sys.argv[2]).resolve()
source=pathlib.Path(sys.argv[3]).resolve()
schema=p/'schema-experimental'
out=p/'evidence'
def sha(f): return hashlib.sha256(f.read_bytes()).hexdigest()
def read(name): return json.loads((schema/name).read_text())
def shape(d):
 return {'required': sorted(d.get('required',[])), 'properties': sorted(d.get('properties',{}))}
def definition(name,n): return read(name)['definitions'][n]
def exact_mode(f,n,key,mode):
 d=definition(f,n)
 rows=[v for v in d.get('oneOf',[]) if v.get('properties',{}).get(key,{}).get('enum')==[mode]]
 assert len(rows)==1,(f,n,mode)
 return shape(rows[0])

refs=[
 'ClientRequest.json','ServerRequest.json','ServerNotification.json','v1/InitializeParams.json',
 'DynamicToolCallParams.json','DynamicToolCallResponse.json',
 'v2/ThreadStartParams.json','v2/ThreadStartResponse.json',
 'v2/ThreadResumeParams.json','v2/ThreadResumeResponse.json',
 'v2/ThreadReadResponse.json','v2/TurnStartParams.json',
 'v2/TurnStartResponse.json','v2/ThreadSettingsUpdateParams.json',
 'v2/ThreadSettingsUpdateResponse.json','v2/PermissionProfileListParams.json',
 'v2/PermissionProfileListResponse.json','v2/ConfigReadParams.json',
 'v2/ConfigReadResponse.json','v2/ConfigRequirementsReadResponse.json',
 'PermissionsRequestApprovalResponse.json','v2/ListMcpServerStatusResponse.json'
]
schemas={f:{'sha256':sha(schema/f),**shape(read(f))} for f in refs}
def method_present(name, method):
 for v in read(name).get('oneOf',[]):
  m=v.get('properties',{}).get('method',{})
  if m.get('const')==method or method in m.get('enum',[]): return True
 return False
assert method_present('ClientRequest.json','permissionProfile/list')
assert method_present('ClientRequest.json','thread/settings/update')
assert method_present('ServerRequest.json','item/tool/call')
assert method_present('ServerNotification.json','thread/settings/updated')
thread_cfg={}
for f,sandbox in [('v2/ThreadStartParams.json','sandbox'),('v2/ThreadResumeParams.json','sandbox'),('v2/TurnStartParams.json','sandboxPolicy')]:
 d=read(f)['properties']
 assert {'permissions',sandbox}<=set(d)
 desc=d['permissions']['description']
 assert 'Cannot be combined with' in desc and sandbox in desc
 assert d['permissions']['type']==['string','null']
 thread_cfg[f]={'namedPermissionType':d['permissions']['type'],'exclusiveLegacyField':sandbox,'dynamicToolsField':'dynamicTools' in d}
assert thread_cfg['v2/ThreadStartParams.json']['dynamicToolsField']
assert not thread_cfg['v2/ThreadResumeParams.json']['dynamicToolsField']
thread_echo={}
for f in ['v2/ThreadStartResponse.json','v2/ThreadResumeResponse.json','v2/ThreadReadResponse.json']:
 d=definition(f,'Thread')
 assert 'dynamicTools' not in d['properties']
 thread_echo[f]={'hasTypedDynamicToolRegistry':False,'threadProperties':sorted(d['properties'])}
active=shape(definition('v2/ThreadStartResponse.json','ActivePermissionProfile'))
summary=shape(definition('v2/PermissionProfileListResponse.json','PermissionProfileSummary'))
assert active=={'required':['id'],'properties':['extends','id']}
assert summary=={'required':['allowed','id'],'properties':['allowed','description','id']}
cfg=definition('v2/ConfigReadResponse.json','Config')
assert 'permissions' not in cfg['properties'] and 'default_permissions' not in cfg['properties']
assert cfg['additionalProperties'] is True
req=definition('v2/ConfigRequirementsReadResponse.json','ConfigRequirements')
wanted_req=['allowedPermissionProfiles','defaultPermissions','featureRequirements','allowBrowserAndComputerUse','allowAppshots','allowLoginShell','allowManagedHooksOnly','allowRemoteControl','allowedWebSearchModes']
assert set(wanted_req)<=set(req['properties'])
grants=shape(definition('PermissionsRequestApprovalResponse.json','AdditionalFileSystemPermissions'))
entry=shape(definition('PermissionsRequestApprovalResponse.json','FileSystemSandboxEntry'))
access=definition('PermissionsRequestApprovalResponse.json','FileSystemAccessMode')['enum']
assert set(access)=={'read','write','deny'}
readonly=exact_mode('v2/TurnStartParams.json','SandboxPolicy','type','readOnly')
assert readonly['properties']==['networkAccess','type']
tool_shape=shape(read('DynamicToolCallParams.json'))
assert tool_shape['required']==['arguments','callId','threadId','tool','turnId']
assert tool_shape['properties']==['arguments','callId','namespace','threadId','tool','turnId']
dtr=shape(read('DynamicToolCallResponse.json'))
assert set(dtr['required'])=={'contentItems','success'}
init=read('v1/InitializeParams.json')
initcap=definition('v1/InitializeParams.json','InitializeCapabilities')['properties']['experimentalApi']
assert initcap['type']=='boolean' and initcap['default'] is False
assert 'experimental API methods and fields' in initcap['description']
dt=definition('v2/ThreadStartParams.json','DynamicToolSpec')
dt_variants=[shape(v) for v in dt['oneOf']]
assert len(dt_variants)==2
thread_settings=shape(definition('ServerNotification.json','ThreadSettings'))
assert 'activePermissionProfile' in thread_settings['properties']
assert 'sandboxPolicy' in thread_settings['properties']
assert 'dynamicTools' not in read('v2/ThreadSettingsUpdateParams.json')['properties']
shapes={
 'scope':'Offline generated public protocol shapes; no app-server session, account, thread, turn, native permission installation, provider, model, tool call, private business data or external service. No effective ACL claim.',
 'version':'0.173.0',
 'experimentalSchemaCount':len(list(schema.rglob('*.json'))),
 'schemaFiles':schemas,
 'selectedProfileFields':thread_cfg,
 'activePermissionProfile':active, 'permissionProfileListSummary':summary,
 'legacyReadOnlyPolicy':readonly,
 'configRead': {'typedConfigPropertiesOnly':sorted(cfg['properties']),'explicitNamedProfileRulesInTypedConfig':False,'additionalProperties':True,'webSearchDisabledModeDeclared':'disabled' in definition('v2/ConfigReadResponse.json','WebSearchMode')['enum']},
 'configRequirementsFields':sorted(wanted_req),
 'additionalPermissionApprovalShape':{'fileSystem':grants,'entry':entry,'accessModeEnum':access,'notInitialNamedEffectivePolicy':True},
 'initializeExperimentalCapability':{'fields':shape(init),'experimentalApiType':'boolean','default':False,'purpose':'opt into receiving experimental API methods and fields, not a tool grant'},
 'dynamicToolSpecVariants':dt_variants,
 'dynamicToolCall':{'method':'item/tool/call','params':tool_shape,'result':dtr,'argumentSchema':'host must independently validate exact approved operation'},
 'dynamicToolResumption':{'typedThreadEchoes':thread_echo,'resumeRequestHasDynamicTools':False,'threadSettingsUpdateHasDynamicTools':False,'conclusion':'do not infer persistence or same tool registry from resume ack'},
 'threadSettingsNotification': {'method':'thread/settings/updated','params':shape(definition('ServerNotification.json','ThreadSettingsUpdatedNotification')),'settings':thread_settings},
 'limits':['Profile id and allowed selectable metadata are not effective ACL. Legacy readOnly lacks exact readable path entries. Additional granted permission entries are not initial named profile policy proof. Dynamic tools and MCP status are not complete native tool ACL. Effective native closure and actual method read/use require separate real authorized evidence.']
}
(out/'schema-projection.json').write_text(json.dumps(shapes,ensure_ascii=False,indent=2)+'\n')

names='apps browser_annotation_api browser_use browser_use_external browser_use_full_cdp_access computer_use hooks image_generation plugins shell_snapshot shell_tool unified_exec unified_exec_tty multi_agent'.split()
def readflags(f):
 r={}
 for l in f.read_text().splitlines():
  v=l.split()
  if len(v)>2 and v[0] in names:
   r[v[0]]={'stage':' '.join(v[1:-1]),'effective':{'true':True,'false':False}[v[-1]],'exactRow':l}
 assert set(r)==set(names)
 return r
fa=out/'features-list.raw.txt';fb=out/'features-disabled.raw.txt'
a=readflags(fa); b=readflags(fb)
assert all(v['effective'] for v in a.values())
still_true=sorted(k for k,v in b.items() if v['effective'])
search_names={'dynamic_tools','multi_agent_v2_dynamic_tools','code_mode_tool_search','tool_search','tool_search_always_defer_mcp_tools'}
search_rows={}
for line in fa.read_text().splitlines():
 v=line.split()
 if len(v)>2 and v[0] in search_names:
  search_rows[v[0]]={'stage':' '.join(v[1:-1]),'effective':{'true':True,'false':False}[v[-1]],'exactRow':line}
assert set(search_rows)==search_names-{'dynamic_tools'}
assert search_rows['multi_agent_v2_dynamic_tools']['stage']=='under development'
assert search_rows['code_mode_tool_search']['stage']=='under development'
assert search_rows['tool_search']['stage']=='removed'
assert still_true==['unified_exec'],still_true
flags={
 'scope':'Official local CLI effective flag listing and restrictive-option parser observation only. No app-server, credentials, native thread, model or tools. Not evidence of actual tool absence or OS ACL.',
 'defaultCommand':'features list',
 'restrictiveCommandOptions':['features','list']+sum((['--disable',n] for n in names),[])+['-c','web_search="disabled"'],
 'version':'0.173.0','namesCount':len(names),
 'checks':[{'feature':n,'default':a[n],'explicitDisable':b[n]} for n in names],
 'explicitFalseCount':len(names)-len(still_true),'stillTrueAfterExplicitDisable':still_true,
 'allExplicitFalse':False,'strictEntireClosureCheck':'RED: unified_exec remained effective true',
 'rawOutputSHA256':[sha(fa),sha(fb)],'exitCodes':[0,0],
 'stderrBytes': [(out/'features-list.stderr.txt').stat().st_size,(out/'features-disabled.stderr.txt').stat().st_size],
 'webSearchConfig':'disabled accepted by CLI parser; feature listing gives no effective web_search value; runtime not verified',
 'dynamicAndSearchFeatureProjection':{'dynamic_toolsPresent':False,'selectRows':search_rows,'interpretation':'no proven standalone dynamic tool feature flag; do not enable unrelated under-development multi-agent/code mode or rely on removed options'},
 'caution':'multi_agent is deprecated; explicit false does not establish absence of subagent tools. No reliance on removed flags. No further attempts to control unified_exec.'
}
(out/'feature-disable-projection.json').write_text(json.dumps(flags,ensure_ascii=False,indent=2)+'\n')

root=repo/'docs/里程碑/M17_多Agent编排'
contract=root/'验收/测试用例.md'; ledger=root/'验收/执行与缺陷记录.md'
def rows(f):
 d={}
 for line in f.read_text().splitlines():
  m=re.match(r'^\| M17-(A\d{3}) ',line)
  if m:
   assert m[1] not in d
   d[m[1]]=[i.strip() for i in line.split('|')]
 return d
L=rows(ledger); T=rows(contract)
assert set(L)==set(T) and len(L)==108
rem={k:v for k,v in L.items() if v[3] in ('部分','阻塞')}
stat=collections.Counter(v[3] for v in L.values())
layers=collections.Counter(T[k][3] for k in rem)
ui_only=[k for k in rem if T[k][3]=='U/I']
assert ui_only==['A021','A038','A043','A073']
screen={'ledgerPath':str(ledger.relative_to(repo)),'ledgerSHA256':sha(ledger),
 'contractPath':str(contract.relative_to(repo)),'contractSHA256':sha(contract),
 'uniqueM17CaseCount':108,'statusCounts':dict(stat),'remainingLayerCounts':dict(layers),
 'remainingCases':[{'id':'M17-'+k,'status':v[3],'layers':T[k][3]} for k,v in rem.items()],
 'UIOnly': [{'id':'M17-'+k,'fixture':T[k][4],'remaining':L[k][5]} for k in ui_only],
 'manualScreen':'Read all remaining ledger gap fields, plus original four U/I-only and closest A034/A064/A072/A085/A097/A103/A107; no missing complete contract demonstrated.'}
(out/'ledger-screen.json').write_text(json.dumps(screen,ensure_ascii=False,indent=2)+'\n')

manifest=source.parent/'DEV112-source-manifest.json'
sm=json.loads(manifest.read_text())
expected={r['path']:r['sha256'] for r in sm['overlay']}
paths=[
 'src/main/core/agent/drivers/codex-app-server.ts',
 'src/main/core/agent/codex-managed-mcp-catalog.ts',
 'src/main/core/agent/permissions.ts',
 'src/main/core/agent/managed-launch.ts',
 'src/main/core/bots/native-profile-probe.ts',
 'src/main/core/bots/native-profile-qualification.ts',
 'src/main/core/bots/native-qualification.ts',
 'src/main/core/bots/native-document-work.ts'
]
source_rows=[]
for name in paths:
 h=sha(source/name); exp=expected.get(name)
 assert h==exp,(name,h,exp)
 source_rows.append({'path':name,'sha256':h,'matchesManifest':True})
old=root/'验收/证据/M17-M18_DEV100_20261209/A065-metering-review/current-offline-schema/selected-schema-evidence.json'
old_j=json.loads(old.read_text())
wrapper=pathlib.Path('/Users/liubu/.local/bin/codex')
binary=pathlib.Path('/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
assert sha(wrapper)==old_j['wrapperSHA256']==(out/'codex-wrapper.sha256').read_text().strip()
archive=[]
for name in ['M17-M18_DEV12_20261208','M17-M18_DEV28_20261208','M17-M18_DEV111_20261209','M17-M18_DEV112_20261209']:
 f=root/'验收/证据'/name/'README.md'
 archive.append({'path':str(f.relative_to(repo)),'sha256':sha(f)})
srcproof={'basis':'Final frozen DEV112 selected source paths match final manifest (not the developing DEV113 source). Historical safe README references only.',
 'frozenManifestSHA256':sha(manifest),'sourcePaths':source_rows,
 'currentOfficialWrapperSHA256':sha(wrapper),'installedOfficialArm64BinarySHA256':sha(binary),
 'DEV100SelectedSchemaReceipt':{'path':str(old.relative_to(repo)),'sha256':sha(old),'sameWrapperSHA256':True},
 'safeHistoricalReadmes':archive}
(out/'source-continuity.json').write_text(json.dumps(srcproof,ensure_ascii=False,indent=2)+'\n')

directories={}
for n in ('home','codex-home','fixture','tmp'):
 d=p/n; s=d.stat()
 assert s.st_mode&0o777==0o700 and s.st_uid==p.stat().st_uid
 files=sum(x.is_file() for x in d.rglob('*')); links=sum(x.is_symlink() for x in d.rglob('*'))
 assert files==links==0,(n,files,links)
 directories[n]={'mode':'0700','device':s.st_dev,'inode':s.st_ino,'regularFiles':files,'symlinks':links}
receipt={'scope':'Official local help/version/schema generation, features list. Synchronous CLI only. No app-server runtime listener, generated thread or turn, native tool execution, account/status, provider/network request intended or issued by driver, no user config or production mutation.',
 'privateRoot':str(p),'privateMode':'0700','directories':directories,'firstVersionAttempt':{'exit':127,'reason':'minimal PATH lacked node, preserved stderr; corrected only to known local executable directory for offline official command'},
 'correctedVersion':(out/'version.txt').read_text().strip(),'versionExit':0,'generateExperimentalSchemaExit':0,
 'generateHelpHasExperimentalOption':'--experimental' in (out/'generate-schema-help.txt').read_text(),
 'knownCLIProcesses':'all observed shell commands completed; no App/CLI service, socket, DB, turn or resource created by this driver',
 'installedPublicWrapperSHA256':sha(wrapper),'installedPublicBinarySHA256':sha(binary),
 'archiveScope':'Projection and selected safe receipt only. No full raw schema trees, account/config, runtime logs, home or installed binary.'
}
(out/'schema-generation-receipt.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
print('safe projections written',shapes['experimentalSchemaCount'],flags['explicitFalseCount'],still_true,stat)
