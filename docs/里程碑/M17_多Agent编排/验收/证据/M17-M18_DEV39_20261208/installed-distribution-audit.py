from pathlib import Path
import hashlib,json,sqlite3,stat,re,uuid
root=Path(Path('/private/tmp/willyou-dev38-plan-ui-root').read_text().strip());common=Path(Path('/private/tmp/willyou-bot-development-current-root').read_text().strip());source=common/'DEV38-source';out=Path(__file__).parent
assert root.name.startswith('willyou-dev38-plan-ui.') and root.resolve()==root
f=json.loads((root/'fixture.json').read_text());actual=json.loads((root/'actual/result.json').read_text());assert actual['sameBusinessRows'] and actual['exit']['normal']['code']==0 and actual['exit']['pid']==41613 and (root/'final-resource-release.txt').read_text().strip()=='ps_exit=1 lsof_exit=1'
data=root/'userData';db=data/'smartdd.db';assert str(data)==f['userData'] and str(data.stat().st_ino)==f['dataIdentity']['ino'] and str(db.stat().st_ino)==f['dbIdentity']['ino'];assert not (data/'smartdd.db-wal').exists() and not (data/'smartdd.db-shm').exists()
sha=lambda b:hashlib.sha256(b).hexdigest()
def canon(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode('utf8')
def seed(kind,key):
 b=bytearray(hashlib.sha256(('willyou.bot-seed/v1\0'+kind+'\0'+key).encode()).digest()[:16]);b[6]=(b[6]&15)|80;b[8]=(b[8]&63)|128;return str(uuid.UUID(bytes=bytes(b)))
assert sha((common/'DEV38-source-manifest.json').read_bytes())=='4e721f0f2b970091df51fb4ce3b6feb4145be560bd118c6c7310c7acccc5a36d'
a=source/'resources/bot-methods';manifest=json.loads((a/'manifest.json').read_text());assert len(manifest['methods'])==27
c=sqlite3.connect('file:'+str(db)+'?mode=ro&immutable=1',uri=True);c.row_factory=sqlite3.Row
reg={x['id']:dict(x) for x in c.execute("SELECT id,name,source_scope,source_path,source_label,version,validity,managed,enabled,auto_approve,project_root,present,kind,runner FROM capability_registry WHERE source_scope='bot-method'")};assert len(reg)==27
methods=[]
for m in manifest['methods']:
 key=m['key'];ident=seed('official-method',key);row=reg[ident];p=data/'bot-methods'/key/m['packageDigest'];src=a/key
 assert p.is_dir() and p.resolve()==p and not p.is_symlink()
 files={n:sha((p/n).read_bytes()) for n in sorted(m['files'])};assert files==m['files'] and sha(canon(files))==m['packageDigest'];assert sorted(x.name for x in p.iterdir())==sorted(files)
 assert all((src/n).is_file() and sha((src/n).read_bytes())==v and (p/n).resolve()==p/n and (p/n).stat().st_nlink==1 for n,v in files.items())
 if m['sourceCommit']:assert 'LICENSE' in files and m['license']=='MIT'
 assert row['name']==key and row['source_path']==str(p/'SKILL.md') and row['version']==m['version'] and row['source_scope']=='bot-method' and row['kind']=='skill' and row['project_root'] is None and row['auto_approve']==0 and row['validity']=='valid' and row['managed']==row['enabled']==row['present']==1
 methods.append(dict(key=key,registryId=ident,version=m['version'],packageDigest=m['packageDigest'],fileCount=len(files),files=files,license=m['license'],sourceCommit=m['sourceCommit'],autoApprove=0,registrySource='bot-method'))
assert set(reg)=={x['registryId'] for x in methods}
rolemanifest=json.loads((source/'src/main/core/bots/official-role-sources.json').read_text());rolebase=source/'docs/里程碑/M18_Bots数字员工/技研/D41-E_六岗配置候选';assert len(rolemanifest['files'])==19
for rel,expected in rolemanifest['files'].items():assert sha((rolebase/rel).read_bytes())==expected
# Parse the approved independent R0.3 matrix, not production default rows.
labels={'manager':'经理','product':'产品','primary-architect':'主架构','independent-architect':'独立架构','developer':'研发','qa':'QA'}
rolekeys={'manager':'lead','product':'product','primary-architect':'architect','independent-architect':'spec','developer':'developer','qa':'tester'}
expectedModels={'manager':('codex','gpt-6.1-sol','high'),'product':('antigravity','gemini-4-neon','medium'),'primary-architect':('codex','gpt-6.1-sol','high'),'independent-architect':('claude','claude-opus-5-5','high'),'developer':('codex','gpt-6.2-sol','high'),'qa':('codex','gpt-6.1-sol','high')}
approvedMatrix=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M18_Bots数字员工/技研/D41-E_六岗配置候选/README.md');assert approvedMatrix.is_file();lines=approvedMatrix.read_text().splitlines();matrix={}
for key,label in labels.items():
 matches=[ln for ln in lines if ln.startswith('| '+label+' |') and 'grilling' in ln or ln.startswith('| '+label+' |') and re.search(r'`[^`]+`',ln) and not re.search(r'\| (high|medium) \|',ln)]
 # Matrix rows 68–73 each have only policy text and exact backtick method IDs; choose the one for which all IDs are in frozen method manifest.
 matches=[ln for ln in matches if re.findall(r'`([^`]+)`',ln) and set(re.findall(r'`([^`]+)`',ln)) <= {m['key'] for m in methods}];assert len(matches)==1,(label,len(matches));matrix[key]=re.findall(r'`([^`]+)`',matches[0]);assert len(matrix[key])==len(set(matrix[key]))
roles=[];roleRows=list(c.execute("SELECT t.id,t.origin_json,t.state,r.id AS revisionId,r.revision_no,r.config_json,r.digest FROM bot_templates t JOIN bot_template_revisions r ON r.id=t.current_revision_id WHERE json_extract(t.origin_json,'$.kind')='official'"));assert len(roleRows)==6
sopSuffix='\n\n## 共通执行规则（R0.3 冻结原文）\n\n'.encode()+ (rolebase/'common.md').read_bytes()
for r in roleRows:
 origin=json.loads(r['origin_json']);key=origin['seedKey'].split('/')[-1];cfg=json.loads(r['config_json']);assert key in labels and origin['seedKey']=='ai-software-development/'+key and r['id']==seed('template',origin['seedKey']) and r['state']=='active'
 assert cfg['roleKeys']==[rolekeys[key]]
 # Role type and recommended driver/model/effort must be exactly approved targets and not a bound account.
 model=cfg['model'];assert model['kind']=='recommendation' and set(model)=={'kind','driver','model','effort'} and (model['driver'],model['model'],model['effort'])==expectedModels[key],(key,model)
 expectedIds={seed('official-method',k) for k in matrix[key]};assert {x['capabilityId'] for x in cfg['skills']}==expectedIds and len(cfg['skills'])==len(expectedIds) and all(x['kind']=='catalog' for x in cfg['skills'])
 parts={};owner={'kind':'template','id':r['id'],'projectId':None};ownerHash=sha(canon(owner))
 for part,sourceName in [('soul','SOUL'),('scope','Scope'),('sop','SOP')]:
  ref=cfg[part];v=c.execute('SELECT owner_kind,owner_id,project_id,content_kind,digest,bytes FROM bot_content_objects WHERE id=?',(ref['id'],)).fetchone();assert tuple(v)==('template',r['id'],None,part,ref['digest'],ref['bytes']);p=data/'bot-content'/'objects'/ownerHash/ref['id'];assert p.is_file() and p.resolve()==p
  raw=(rolebase/'roles'/key/(sourceName+'.md')).read_bytes()+(sopSuffix if part=='sop' else b'');assert len(raw)==ref['bytes'] and sha(raw)==ref['digest'] and p.read_bytes()==raw
  parts[part]={'sha256':ref['digest'],'bytes':ref['bytes']}
 roles.append({'seed':key,'id':r['id'],'revisionId':r['revisionId'],'model':model,'methods':sorted(matrix[key]),'parts':parts})
assert {r['seed'] for r in roles}==set(labels)
team=list(c.execute("SELECT t.id,t.origin_json,t.state,r.id AS revisionId,r.config_json FROM bot_team_templates t JOIN bot_team_template_revisions r ON r.id=t.current_revision_id WHERE json_extract(t.origin_json,'$.kind')='official'"));assert len(team)==1 and team[0]['id']==seed('team-template','ai-software-development');tc=json.loads(team[0]['config_json']);assert tc['name']=='AI 软件研发团队' and len(tc['slots'])==6 and {x['templateId'] for x in tc['slots']}=={r['id'] for r in roles}
slot=lambda k:seed('official-slot','ai-software-development/'+k)
assert tc['leadSlotId']==slot('manager') and {x['slotId']:x['templateId'] for x in tc['slots']}=={slot(r['seed']):r['id'] for r in roles} and {x['templateId']:x['templateRevisionId'] for x in tc['slots']}=={r['id']:r['revisionId'] for r in roles}
defaults=tc['officialDefaults'];assert defaults['memberReviews']==[{'authorSlotId':slot('primary-architect'),'reviewerSlotId':slot('independent-architect'),'reviewerLabel':'独立架构师'}]
checks={x['kind']:x for x in defaults['checks']};assert set(checks)=={'review','coverage','test'}
assert checks['review']['reviewerSlotId']==slot('independent-architect') and checks['review']['template']=='implementation' and checks['review']['condition']=='non-ordinary-bug' and checks['review']['dimensions']==['技术/工程','业务/规格'] and checks['review']['independentOf']==['author','tester']
assert checks['coverage']['reviewerSlotId']==slot('product') and checks['coverage']['template']=='test-cases' and checks['coverage']['condition']=='always' and checks['coverage']['dimensions']==['业务覆盖','验收预期'] and checks['coverage']['independentOf']==['author']
assert checks['test']['reviewerSlotId']==slot('qa') and checks['test']['template']=='implementation' and checks['test']['condition']=='always' and checks['test']['waitForKinds']==['review','coverage'] and checks['test']['independentOf']==['author','reviewer']
# No supplier account or actual Work was created by opening the current app fixture.
counts={k:c.execute('SELECT count(*) FROM '+k).fetchone()[0] for k in ['ai_providers','app_secrets','bot_native_profile_probes','bot_work_runs','bot_execution_attempts','bot_review_receipts']};assert all(v==0 for v in counts.values());c.close()
report={'scope':'read-only actual DEV38 isolated physical package installation; synthetic candidate fixture, no real provider/model/native or daily app','approvedMatrixSha256':sha(approvedMatrix.read_bytes()),'sourceManifestSha256':'4e721f0f2b970091df51fb4ce3b6feb4145be560bd118c6c7310c7acccc5a36d','asarSha256':actual['asarSha256'],'actualAppResultSha256':sha((root/'actual/result.json').read_bytes()),'methods':methods,'roles':roles,'team':{'id':team[0]['id'],'revisionId':team[0]['revisionId'],'slots':tc['slots'],'leadSlotId':tc['leadSlotId'],'officialTeamCount':len(team),'officialDefaults':defaults},'providerAndExecutionCounts':counts,'formalBoundary':'current installation/config and exact package files; no additional complete formal case/native qualification'}
(out/'installed-distribution-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('actual installed',len(roles),'roles,',len(methods),'methods,',sum(m['fileCount'] for m in methods),'method files,',len(team),'team; no new provider/account/run')
