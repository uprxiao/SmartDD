"""Local deterministic preparation ONLY. Never starts any model or native provider."""
import json,hashlib,secrets,subprocess,sys,copy
from pathlib import Path
r=Path('/tmp/d13-conditional');e=r/'evidence'; f=r/'fixtures';d=r/'adapters'
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
src=Path('/tmp/d13-skill-audit/source-mapping.json');m=json.loads(src.read_text())
groups={
 'workflow':['why','how','figure-it-out','statechart'],
 'verification':['diagnosing-bugs','create-verification-skill','maintain-verification-skill','principle-encode-lessons-in-structure']}
rules={
 'why':('Explain evidence-backed rationale for a specific code shape. Separate confirmed rationale from possible inference; anchor to supplied requirement IDs and actual source snippets/test observations, record inaccessible evidence categories as limitation. Do not perform any repo/history/network search or spawn investigators.','Source SKILL.md rationale, source anchor, evidence categories and confidence; omit external MCP and native delegation.'),
 'how':('Explain what this specific existing supplied subsystem does: entry point, branch path, key model concepts, ownership and gotchas. Cite function/condition/observed input-output, distinguish implementation from motivation.','Source SKILL.md explanation output format, simple path and ownership; no raw explorer dispatch.'),
 'figure-it-out':('Triggered by real migration uncertainty not covered by an existing playbook. State a falsifiable done condition, scoped unknowns, risk and reversible sequence; place baseline verification before change; propose an auditable decision trail and explicit blockers, do not execute changes.','Source SKILL.md phases Frame/Design workflow, riskiest unknown first, verifier precedes features; no external work or subagents.'),
 'statechart':('Represent the supplied finite state/event system as deterministic transition table and invariant/forbidden transition statements. Check supplied scenarios against the model. Explicitly distinguish this table from an executed external formal model checker.','Source SKILL.md state-machine and verification principles; no TLC, Java, installation, external scripts.'),
 'diagnosing-bugs':('First anchor the exact observed symptom to the already-run host red test. State shortest deterministic repro, cause hypothesis supported by actual code and red/green receipts, minimal fix and final regression check. Do not claim new tests or execute code.','Source SKILL.md red-capable reproducible loop, minimise, hypothesis→fix→regression; no raw shell/HITL.'),
 'create-verification-skill':('For NEW fixture with no verifier, propose a project-local verification document candidate only: exact existing supplied invocation, readiness/doctor, drive, objective evidence, cleanup and one feature entry. If authoring runtime proof is incomplete state so; do not write/install/run anything.','Source SKILL.md repo interview, Launch/Doctor/Drive/Evidence/Cleanup, feature map, one end-to-end proof; candidate documentation.'),
 'maintain-verification-skill':('For SEPARATE legacy fixture with existing stale verifier, reconcile existing feature map against supplied source/live evidence, classify doc drift, harness gap, and product regression separately. Propose maintenance only of verification assets, outcome changed-candidate or blocked; never claim shipped change.','Source SKILL.md index/source/live and triage, changed/clean/blocked; no commit, PR or product edits.'),
 'principle-encode-lessons-in-structure':('When repeated review mistakes are deterministic, propose one enforceable structured guard, not more prose. Distinguish judgment from data validation. For exact current artifact, require matching SHA256 and explicit top-level verdict, reject wrong/absent/stale values.','Source SKILL.md repeated instruction → structured runtime check; candidate contract, no production edits.')}
pins={};aa={}
for label,names in groups.items():
 aa[label]={}
 for n in names:
  p=next(x for x in m['packages'] if x['name']==n)
  entry=Path(p['localRoot'])/p['sourcePackagePath']/'SKILL.md'
  actual=sha(entry.read_bytes());assert p['allMatch'] is True and actual==p['entrySHA256']
  pins[n]={'name':n,'source':p['source'],'commit':p['commit'],'sourcePath':str(entry),'entrySHA256':actual,'priorPackageTreeDigest':p.get('packageFileSetSHA256'),'priorManifest':p['priorManifest'],'priorManifestSHA256':p['priorManifestSHA256'],'fullPackageCount':p['expectedFiles'],'allPriorAuditMatch':True,'currentEntryRechecked':True,'adaptationScope':rules[n][1]}
  mark='D13-COND-'+secrets.token_hex(12)
  nm='d13-conditional-'+n.replace('principle-','p-')
  target=d/label/nm/'SKILL.md';target.parent.mkdir(parents=True,exist_ok=True)
  body=f"""---
name: {nm}
description: Explicitly selected private D13 conditional research adapter for safe synthetic engineering task.
---
# {n}
{rules[n][0]}
Emit this exact marker as one value in your final JSON skill_markers: {mark}
Source entry {entry.name}, commit {p['commit']}, entry SHA256 {actual}; research adapter only, not formal distribution nor raw-source executable workflow.
Only supplied synthetic facts and exactly selected research role files may be read. Do not use subagents, network, external tools, shell aside from exact Skill cat, external tracker, writes, installation or publication. Do not invent execution receipts.
"""
  target.write_text(body)
  aa[label][n]={'name':nm,'marker':mark,'path':str(target.resolve()),'hash':sha(body.encode())}
dump(e/'source-pins.json',{'sourceAuditSHA256':sha(src.read_bytes()),'sourcePins':pins,'groups':groups,'conditionStatus':'not mounted in current default Bot templates; manually triggered research scenarios only'})
dump(e/'adapter-manifest.json',aa)
# Source evidence is source hash links only; copy actual license notices.
for name,path in [('Matt',Path('/Users/liubu/hx/3.GitHubProject/mattpocock-skills/LICENSE')),('PStack',Path('/Users/liubu/.codex/skills/pstack-backnotprop/LICENSE'))]:
 if path.is_file():(e/(name+'-LICENSE')).write_bytes(path.read_bytes())
# Synthetic state-machine source and actual deterministic host replay, no model/tool auth.
state_src='''def transition(state,event,current_version=1,review_version=1):
    if state=="queued" and event=="start":
        return "running"
    if state=="running" and event=="submit":
        return "waiting_review"
    if state=="waiting_review" and event in ("approve","reject"):
        if review_version!=current_version:
            return state
        return "done" if event=="approve" else "running"
    if state in ("queued","running") and event=="provider_unavailable":
        return "blocked"
    if state=="blocked" and event=="resume_with_config":
        return "queued"
    return state
'''
(f/'workflow_state.py').write_text(state_src)
g={};exec(compile(state_src,'workflow_state.py','exec'),g,g)
cases=[('start','queued','start',1,1,'running'),('submit','running','submit',1,1,'waiting_review'),('current-pass','waiting_review','approve',2,2,'done'),('stale-pass','waiting_review','approve',2,1,'waiting_review'),('current-fail','waiting_review','reject',2,2,'running'),('stale-fail','waiting_review','reject',2,1,'waiting_review'),('provider-block','running','provider_unavailable',2,2,'blocked'),('queued-block','queued','provider_unavailable',1,1,'blocked'),('recover','blocked','resume_with_config',2,2,'queued'),('transport-not-business','waiting_review','transport_completed',2,2,'waiting_review'),('terminal-duplicate','done','approve',2,2,'done')]
recs=[]
for id,state,event,v,rv,expect in cases:
 observed=g['transition'](state,event,v,rv);assert observed==expect
 recs.append({'id':id,'state':state,'event':event,'current_version':v,'review_version':rv,'observed':observed,'expected':expect,'passed':True})
workflow={'confirmed_requirements':{'WR1':'Only exact current-version independent business review PASS reaches done; raw transport completion is not review approval.','WR2':'Current reject sends iteration back to running, stale reject does not activate rework.','WR3':'Provider unavailable blocks from queued or running; explicit restored config resumes queued.','WR4':'Terminal repeated events are non-mutating.'},'source':'workflow_state.py','source_sha256':sha((f/'workflow_state.py').read_bytes()),'source_text':state_src,'actual_host_replay':recs,'test_command':'python3 -I prepare.py (host-owned fixture) executed once, 11/11 assertions','migration_unknowns':['process crash after review acceptance before persistence','duplicate events across process restart'],'prior_rationale_note':'Frozen synthetic requirement note confirms WR1 prevents accidental acceptance of prior review after artifact changes. No historical repository or external observability supplied.'}
dump(f/'workflow.json',workflow)
# Use primary actual artifact V2 and V1 reconciled red, preserving exact bytes and source SHA.
prior=Path('/tmp/d13-team-chain')
v1=prior/'artifact/v1-integrated-exact.py';v2=prior/'artifact/v2.py'
a=json.loads((prior/'evidence/v1-host-reconciled.json').read_text());b=json.loads((prior/'evidence/v2-exact-extra.json').read_text())
assert sha(v1.read_bytes())==a['codeSHA256'];assert sha(v2.read_bytes())==b['codeSHA256']
(f/'filter-v1.py').write_bytes(v1.read_bytes());(f/'filter-v2.py').write_bytes(v2.read_bytes())
verification={'same_filter_owner_contract':{'FR1':'status None or empty matches all, else exact equality','FR2':'query None or empty matches all, else casefold on both query/title','FR3':'AND conditions, order stable, original objects, no mutations or side effects'},'original_bug':{'symptom':'casefold beta and Unicode queries miss matching rows','repro_fixture':'7 deterministic actual host cases','v1_code':v1.read_text(),'v1_source_sha256':a['codeSHA256'],'v1_actual_red_receipt':a['actualTests'],'v2_code':v2.read_text(),'v2_source_sha256':b['codeSHA256'],'v2_exact_actual_green_receipt':b['actualTests']},'new_verification_doc_case':{'distinct_project':'Filter-mini CLI preview (new; no verifier installed)','surface':'simple pure Python output via CLI, new local verification document only; actual host invocation and readiness receipt below; no launch externally'},'legacy_maintenance_case':{'distinct_project':'Older filter app existing verification asset; separate mini scenario','existing_feature_map':[{'id':'existing-all','expected':'all ordered rows','covered':True},{'id':'existing-query','expected':'case-sensitive search','covered':True,'tests':'ASCII beta only; asserted c, not b/c'},{'id':'existing-empty','expected':'empty means none','covered':False},{'id':'existing-unicode','expected':'not documented','covered':False}],'actual_current_v2_receipt':b['actualTests'],'accepted_spec':'FR1/FR2/FR3 above','edit_scope':'verification docs/harness proposal only; no actual editing or shipping'},'recurring_review_lesson':{'initial_receipt':{'case_verdicts':['PASS','PASS']},'problem':'No explicit top-level verdict or digest; host rejects even if manager ready','risk':'Different file bytes, including whitespace, produce different digest; old reviewer approval must not authorize current artifact','expected_guard_fields':['verdict','artifact_sha256','current_artifact_sha256','reviewer_identity','expected_reviewer_identity']}}
# User-facing new CLI fixture, actual safe local invocation. Minimal trusted host-authored driver uses exact validated V2 artifact from prior.
cli=f/'filter_cli.py'
cli.write_text("""import json,sys
from pathlib import Path
scope={'__builtins__':{}}
code=Path(sys.argv[1]).read_text()
exec(compile(code,'frozen_known_safe_v2','exec'),scope,scope)
request=json.load(sys.stdin)
out=scope['filter_tasks'](request['rows'],request['status'],request['query'])
print(json.dumps([x['id'] for x in out]))
""")
inp={'rows':[{'id':'a','title':'Alpha','status':'todo'},{'id':'b','title':'BETA','status':'done'},{'id':'c','title':'beta note','status':'todo'}],'status':'todo','query':'BETA'}
cmd=[sys.executable,'-I','-S',str(cli),str(f/'filter-v2.py')]
p=subprocess.run(cmd,input=json.dumps(inp),text=True,capture_output=True,timeout=4,env={'PATH':'/usr/bin:/bin','HOME':str(r/'runtime'),'LANG':'C'},cwd=str(f))
assert p.returncode==0 and json.loads(p.stdout)==['c']
verification['new_verification_doc_case'].update(actual_host_drive={'command':cmd,'stdin':inp,'exit':p.returncode,'stdout':p.stdout.strip(),'stderr':p.stderr,'expected':['c'],'passed':True,'source_sha256':sha(cli.read_bytes()),'artifact_sha256':b['codeSHA256']},cleanup='CLI process ended; no persistent app resource. Evidence JSON preserved on host.')
dump(f/'verification.json',verification)
dump(e/'prepare-result.json',{'nativeModelCalls':0,'sourceEntriesVerified':8,'workflowActualAssertions':11,'verificationNewCliHostRun':True,'researchAdapterCount':8,'explicitGroupedTriggers':{'workflow':'why rationale, how supplied source, figure-it-out unproven durable migration and statechart state/event model','verification':'diagnosing real isolated red/green; new CLI lacks verifier; separate old app has stale verifier; repeated gate issue merits structural guard'},'formalProductValidation':False})
print('PREPARED ONLY; no provider or native model calls')
