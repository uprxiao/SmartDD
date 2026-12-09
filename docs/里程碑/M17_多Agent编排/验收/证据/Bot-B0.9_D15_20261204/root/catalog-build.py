#!/usr/bin/env python3
'''D15 curated research-only method catalog. Local pinned source analysis, not an installation or source script executor.''' 
import json,pathlib,hashlib,re,shutil,os,stat
P=pathlib.Path; root=P('/tmp/d15-root');repo=P('/Users/liubu/hx/4.uprxiao/SmartDD'); e=root/'evidence'; lib=e/'candidate-packages';lib.mkdir(exist_ok=True)
sha=lambda b:hashlib.sha256(b).hexdigest()
source=json.loads((repo/'docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.9_D13_20261204/skill-audit/source-mapping.json').read_text())
# Purpose-designed multi-step adaptations of the frozen public methods. No tracker, agent dispatch,
# source execution, network, real repository edits or shell other than exact read of supplied fixture.
# Each includes separate examples/checks as a complete small research package, not a claim of upstream equivalence.
M={
'grilling':('Clarify the decisions that change observable outcomes.',[
 'Extract confirmed statements; distinguish missing decisions, conflicts, assumptions and optional enhancements.',
 'Follow dependencies: ask only questions necessary to disambiguate current acceptance, and give a clearly marked recommendation, not an invented answer.',
 'Wait for a confirmed answer before freezing a dependent decision. Preserve the earlier facts when the requirement changes.',
 'Return questions with why each matters, its affected interface or deliverable, and current scope; never claim the user approved a suggestion.'],
 'A capacity policy missing the meaning of cancellation: ask whether a canceled record reserves capacity; do not choose a rule silently.'),
'domain-modeling':('Make domain terms and behavior boundaries explicit.',[
 'Identify actors, entities, inputs, outputs and invariant relationships from the supplied facts.',
 'Define each overloaded term in observable language, not storage/implementation guesses.',
 'Work concrete cases at boundaries: missing/invalid/duplicate input, order, change and ownership.',
 'Record resolved vocabulary and material design tradeoffs separately; list unresolved decisions and avoid inventing terms as facts.'],
 'Separate request identifier from a row occurrence; whether a duplicate wins first valid or last valid is a business decision.'),
 'to-spec':('Synthesize an already confirmed local specification.',[
 'Write the problem, expected outcome and explicit scope in terms of the user-visible behavior.',
 'List confirmed rules with stable IDs, assumptions marked unknown, and exclusions; trace each to supplied evidence.',
 'Use the smallest existing public behavior seam. Describe measurable expected results, normal/edge/failure cases and independent evidence.',
 'Return the spec and proposed verification seams as a local artifact for review only; no publishing or hidden changes.'],
 'Requirement R02: duplicates are collapsed before ordering; verify with a concrete input and a literal expected output.'),
 'to-tickets':('Break an approved outcome into independently verifiable work.',[
 'Identify deliverables and dependencies from confirmed spec; each task owns a narrow complete observable behavior.',
 'Give each a stable ID, owner role, prerequisites, input revision and expected output/acceptance. Avoid tasks organized only by implementation layer.',
 'Check for cycles, missing dependencies, and truly independent parallel work; use staged changes only when the scope demands.',
 'Return local task data and explicit blockers. No tracker or external dispatch.'],
 'Allocate a task for normal request ordering and one for duplicate/invalid boundaries; each has its own measurable behavior.'),
 'research':('Synthesize supplied primary-source evidence, not guesses.',[
 'Form the concrete question and evidence required to compare options.',
 'Inspect only listed fixture source/receipt documents. Label observed facts, inference, alternatives and unknowns.',
 'For every material finding cite a supplied source identifier/measurement and its limitation; distinguish observed result from expected result.',
 'Compare options with decision criteria and return a local report/next verification needs. No external lookup.'],
 'If variant B is faster in a small fixture, cite counts and input sizes; do not claim better production performance.'),
 'architect':('Design a small explicit interface and choose a tradeoff.',[
 'Trace constraints, public invariants and data ownership; identify seams and boundaries before implementation.',
 'Compare two concrete structures by dependencies, simplicity, correctness and testability. Name the reason for choosing.',
 'Specify public inputs, outputs, error and ownership rules, and observable test seams; avoid speculative abstraction.',
 'Document dependency order and change/rollback limits; keep unresolved facts visible.'],
 'Choose a pure transformation over a global mutable cache for a deterministic small list fixture.'),
 'blast-radius':('Bound the impact and verification scope of a change.',[
 'List affected and unaffected public behavior using explicit inputs and output consumers.',
 'Examine the changed rule, dependencies, historical compatibility and failure modes; distinguish proved facts and assumptions.',
 'Choose targeted normal, boundary and unchanged regression checks before broader expensive tests.',
 'Report evidence and remaining risk; do not expand task rights or silently change unrelated behavior.'],
 'Changing a stable sort rule must preserve input objects and all unaffected filters.'),
 'implement':('Implement the confirmed ordinary local behavior, with explicit evidence boundaries.',[
 'Start from the agreed public input/output and actual current source; list the rules that must remain unchanged.',
 'Work in small behavior slices: select one public behavior, design a literal expected test, implement the minimum correct behavior, then review the next seam.',
 'Explicitly check boundary types, empty/invalid input, ordering, deduplication, error behavior and side effects where required by spec.',
 'Return a self-contained proposed artifact and test cases; report only real host execution if a receipt is provided. Do not commit, publish or invoke separate agents.'],
 'If IDs must be deduplicated after filtering, test when the first occurrence fails the filter; keep implementation aligned with the exact order of operations.'),
 'tdd':('Propose and use independent behavior-first red/green tests.',[
 'State the approved public interface and slice; write a behavior case with a known literal expected value independent of implementation.',
 'Ensure tests distinguish correct behavior from plausible wrong versions, including normal success and meaningful boundary/negative rules.',
 'For an existing defect use the supplied failing evidence; reason which prior behavior fails and why, then propose the smallest repair.',
 'Test through public behavior, no private internals; mock only external boundaries not controlled logic.',
 'Distinguish proposed red/green from observed host execution. A passing assertion that recomputes the implementation is not evidence.'],
 'Fixture: query AL should match Alpha and exclude beta; a wrong case-sensitive implementation returns empty. Expected value must be literal.'),
 'principle-fix-root-causes':('Correct the actual cause of an observed ordinary defect.',[
 'Identify the failing input, observed vs expected result, and what independent evidence establishes.',
 'Trace the ordinary behavior to the wrong decision/order/type rule; distinguish root cause from symptoms.',
 'Select the smallest fix that restores the public invariant for the entire affected input class; do not hide failures or weaken test expectations.',
 'Add a regression reproducing the cause and unchanged neighboring behavior; wait for actual host check before claiming fixed.'],
 'Wrong pagination before filtering: move pagination after filtering, and prove a later eligible row is returned.'),
 'code-review':('Review an immutable supplied artifact independently along two axes.',[
 'Pin the exact artifact/revision/digest and confirmed specification; keep standards separate from spec coverage.',
 'Compare each observable requirement with current artifact and supplied actual test evidence; identify a concrete issue or limit, not stylistic speculation.',
 'Check documented project standards, unnecessary duplication, naming and scope separately; heuristics are not hard failures unless contracted.',
 'Return typed PASS or FAIL, exact artifact revision/digest, findings with criterion/counterexample and severity. Do not edit the artifact or delegate review. Missing or incorrect evidence cannot become PASS.'],
 'A report with all tests passed but a missing mandatory behavior gets a spec finding; do not approve solely because a model says complete.'),
 'interrogate':('Challenge a proposed conclusion using one concrete counterexample.',[
 'Restate the disputed claim and its source; identify which assumption is needed.',
 'Find a minimal legal case from the supplied contract that distinguishes alternatives.',
 'Show observed or logical expected behavior without claiming unexecuted experiments; indicate the remaining question.',
 'Return a falsifiable test or explicit uncertainty. No new agents, commands or external actions.'],
 'A duplicate ID with earlier invalid row challenges a claim that deduplication before validation is equivalent.'),
 'principle-boundary-discipline':('Keep data and behavior contracts at the actual public boundary.',[
 'Define input shapes and allowed values; recognize type edge cases such as booleans versus integers, missing fields and sentinels.',
 'Specify normal, empty, invalid and error outputs; ownership and non-mutation are observable obligations.',
 'Do not expose internals or permit unrequested effects; preserve deterministic ordering and explicit error behavior.',
 'Give concrete tests at the public boundary and respect unchanged semantics.'],
 'An integer count contract explicitly excluding bool should not accept True because Python bool is a subclass of int.'),
 'principle-test-behavior-not-implementation':('Judge behavior independent of code structure.',[
 'Use approved public functions and literal expected results; tests must survive correct refactors.',
 'Cover distinct externally observable rules and plausible incorrect variants, including boundary and negative cases.',
 'Do not assert private helper names, intermediate variables or implementation steps unless they are observable requirements.',
 'Report actual verification independently and preserve original failed cases.'],
 'Verify the returned IDs and remaining budget rather than how the function uses its seen-set.'),
 'principle-prove-it-works':('Tie conclusions to observable evidence.',[
 'Define a concrete success condition before judging an output.',
 'Verify against actual supplied host receipts/results and exact artifact revision; absence of evidence is an unknown, not success.',
 'Distinguish design, proposed tests, actual executed tests and independent review.',
 'Report exact remaining limitations and refuse to label incomplete work delivered.'],
 'A proposed seven-test list is not seven tests passed; only host execution receipts can support that claim.'),
 'principle-sequence-verifiable-units':('Advance only through verifiable units and dependencies.',[
 'Partition a deliverable into units with clear acceptance and version identifiers.',
 'Verify predecessor artifacts and current prerequisites before dependent work; mark missing or stale inputs.',
 'Keep independent units separate; do not create fictitious dependencies or force serial work unnecessarily.',
 'Record actual completed, pending, failed or unknown outcome and next necessary work.'],
 'An independent review of V1 cannot approve V2; resolve the current version before integration.'),
 'prototype':('Create small local observable examples of the proposed interaction.',[
 'Clarify the user-visible flow and states from the agreed requirement.',
 'Describe example inputs, display outputs, error/empty/loading and transition behavior without inventing actual service responses.',
 'Use a compact illustrative mock that can be compared with the agreed behavior and revised independently of production.',
 'Mark all demonstration data as synthetic; return a local artifact only.'],
 'Show selected and empty states of a list and what should be disabled when no records match.'),
 'retro':('Summarize work based on actual receipts and propose improvements.',[
 'Compare the approved objective and current artifact to recorded actual attempts, failures, verification and review.',
 'Identify concrete sources of delay, confusion or repeated work with evidence; separate technical issues from product decisions.',
 'Recommend a small verifiable improvement, not an automatic instruction change.',
 'Return a local summary of outcomes, unresolved risks and proposed next steps; no publishing.'],
 'If a test passed only after fixing the test driver, record the original driver failure and the corrected evidence separately.'),
 'diagnosing-bugs':('Diagnose an ordinary feature behavior that contradicts a known contract.',[
 'Capture minimal safe fixture input, expected/observed behavior and current artifact version.',
 'Rank plausible ordinary causes and use supplied observations or host-run tests to distinguish them.',
 'Isolate cause, propose minimal correction and regression test; do not claim behavior unless verified.',
 'Preserve the initial failure and outcome. No arbitrary shell, external systems or security exploitation.'],
 'If an empty filter hides records, test the empty sentinel separately from missing records.'),
 'figure-it-out':('Make an auditable investigation plan for unclear ordinary behavior.',[
 'Clarify desired result, available primary evidence and highest-value unknowns.',
 'Order small verifiable probes by dependency and stop when sufficient evidence is available.',
 'Record actual observations, confidence and unresolved assumptions rather than treating a plan as execution.',
 'Summarize a constrained next step with expected inputs and completion condition.'],
 'Compare two simple list-normalization options with exact examples before choosing.'),
 'how':('Explain how the supplied local subsystem actually works.',[
 'Trace the stated entry point and relevant branch from the supplied artifact.',
 'Explain data flow, public contract and ownership; use observed input/output rather than motivation guesses.',
 'Cite specific source identifiers and note missing or unverified behavior.',
 'Return bounded explanation and a concise verification example.'],
 'Trace filtering before paging and name the public return value without inventing hidden storage.'),
 'why':('Explain motivation only when supported by evidence.',[
 'Separate known decision, measured observation and inferred motivation.',
 'Use supplied primary decision/source evidence to compare possible reasons.',
 'State alternative interpretations and what observation would decide between them.',
 'Return evidence-linked explanation, not an unsupported story or outside search.'],
 'Stable ordering may be a user-facing rule rather than a performance choice; cite the spec.'),
 'statechart':('Describe a small ordinary workflow using explicit state transitions.',[
 'Name stable states, events, ownership and legal transitions from the confirmed lifecycle.',
 'Check invariants: terminal states, duplicate events, stale revision and unknown observation remain distinct.',
 'Use a small transition table and independent input/output examples; do not infer impossible transitions.',
 'Mark every unexecuted formal claim as unverified. This adaptation contains no external solver/scripts/assets.'],
 'A submitted document can be reviewed, returned for edits, or approved; an old revision cannot approve the current document.'),
 'create-verification-skill':('Define a local reusable verification contract.',[
 'Identify observable target behavior and independent data/receipt sources.',
 'Specify setup, allowed local actions, assertions, failure evidence and cleanup boundaries.',
 'List prerequisites, known limitations and how to re-run without touching real data.',
 'Return proposed verification instructions only; no external execution or permanent installation.'],
 'Use a deterministic fixture for a list filter and a literal expected result.'),
 'maintain-verification-skill':('Keep an existing verification contract synchronized with approved behavior.',[
 'Compare the dated prior contract with the current approved requirement and actual observed results.',
 'Identify changed assertions and retain unchanged cases; record a reason for each revision.',
 'Keep historical failed evidence visible; do not silently delete or weaken tests.',
 'Return a candidate update and re-test plan with exact version/expected behavior.'],
 'When the approved label changes, update that owned assertion only and preserve other interactions.'),
 'principle-encode-lessons-in-structure':('Turn a verified recurring issue into a small checkable rule.',[
 'Identify repeated issue using observed receipts and actual impact.',
 'Choose a concrete check, type constraint or documented rule that prevents recurrence without expanding scope.',
 'Specify false-positive conditions, authority and one example failure/pass.',
 'Return a recommendation for human/host review, not automatic edits to shared instructions.'],
 'Require an artifact digest in an approval receipt to prevent an approval from being attached to a different revision.')
}
assert set(M)=={x['name'] for x in source['packages']}
# Source dependency inventory; explicitly reviewed source path/digests & source type; not running scripts.
rows=[]; allfiles=0; totalbytes=0
for x in source['packages']:
 name=x['name'];src=P(x['localRoot']);path=src/x['sourcePackagePath']; assert path.is_dir() and not path.is_symlink()
 files=sorted(p for p in path.rglob('*') if p.is_file());actual={str(p.relative_to(src)):p for p in files};expected={q['path']:q for q in x['fileChecks']};assert set(actual)==set(expected),(name,set(actual)^set(expected));
 for rel,p in actual.items():
  checked=expected[rel];assert not p.is_symlink() and sha(p.read_bytes())==checked['sha256Expected'],rel
  totalbytes+=p.stat().st_size
 allfiles+=len(files);lic=src/'LICENSE';licbytes=lic.read_bytes();assert b'MIT License' in licbytes
 goal,steps,example=M[name];conditional=name in source['methodsNotMounted'] or name=='principle-fix-root-causes'; n='d15-'+name;pkg=lib/n;pkg.mkdir(exist_ok=True)
 text='---\nname: '+n+'\ndescription: '+goal+'\n---\n# '+name+' | D15 research adaptation\n\n'+goal+'\n\n## Procedure\n\n'+'\n'.join(f'{i+1}. {s}' for i,s in enumerate(steps))+'\n\n## Applied checks\nRead the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task\'s contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.\n'
 marker='D15-SUPPORT-'+sha((name+':'+x['entrySHA256']).encode())[:16]; checks='# '+name+' | checks and example\n\n'+example+'\n\n- Confirm the task\'s exact inputs, scope and version before using this method.\n- Check each relevant observable acceptance criterion using independent expected results.\n- Separate proposed work from host-run verification and state uncertainty.\n- Preserve earlier evidence and do not change unrelated requirements.\n\nIf the caller requests method_evidence, return only this exact support receipt for this method: '+marker+' (it indicates reading this local support file, not proof of good work).\n'
 if name=='tdd':checks+='\n### Test quality checklist\n- Assert one or more externally visible properties with literal expectations.\n- Include normal, empty, malformed/duplicate, boundary and unaffected cases that actually matter.\n- For each case, note plausible wrong behavior that it catches.\n- Do not mock deterministic local logic.\n'
 if name=='principle-boundary-discipline':checks+='\n### Boundary checklist\n- Explicitly check types, sentinel values and order of validation/filter/aggregation/pagination.\n- Treat data ownership and mutation as observable properties.\n- Distinguish invalid parameters from invalid records.\n'
 (pkg/'SKILL.md').write_text(text);(pkg/'CHECKS.md').write_text(checks);(pkg/'LICENSE').write_bytes(licbytes)
 notice={'candidate':'D15 independently written task-scoped adaptation of frozen source concepts, not byte-identical or approved official distribution','source':x['source'],'sourceCommit':x['commit'],'sourcePath':x['sourcePackagePath'],'sourceEntrySHA256':x['entrySHA256'],'sourcePackageTreeSHA256':x['priorPackageTreeSHA256'],'sourceLicenseSHA256':sha(licbytes),'sourceFileCount':len(files),'sourceHasNonEntryFiles':len(files)>1,'excludedOriginalFiles':sorted(str(p.relative_to(path)) for p in files),'exclusionReason':'Original raw workflow, external actions, scripts, config and supporting assets are not run/copied; curated method text and reviewed local examples are used. Formal vendor/dependency/license review required for product bundling.'}
 (pkg/'NOTICE.json').write_text(json.dumps(notice,ensure_ascii=False,indent=2)+'\n')
 manifest={p.name:sha(p.read_bytes()) for p in sorted(pkg.iterdir()) if p.is_file()}; rows.append({'method':name,'stableId':'d15-'+name,'nativeName':n,'version':'0.1.0-research','path':str(pkg.relative_to(e)),'conditional':conditional,'conditionalReason':'observed ordinary defect only' if name=='principle-fix-root-causes' else 'explicit task need' if conditional else 'role or stage selected','sourceFileCount':len(files),'sourceSHA':x['entrySHA256'],'sourceCommit':x['commit'],'sourceLicenseSHA':sha(licbytes),'files':manifest,'packageDigest':sha(json.dumps(sorted(manifest.items()),separators=(',',':')).encode()),'supportMarker':marker,'sourceHasExecutableFiles':any(os.stat(p).st_mode & stat.S_IXUSR for p in files),'sourceSuffixes':sorted({p.suffix for p in files})})
# Self-authored research candidate for unresolved technical-writing, not a frozen third-party package.
name='technical-writing-candidate';n='d15-'+name;d=lib/n;d.mkdir(exist_ok=True);marker='D15-SUPPORT-'+sha(name.encode())[:16]
(d/'SKILL.md').write_text('---\nname: '+n+'\ndescription: Draft clear and accurate local documentation from frozen confirmed facts.\n---\n# Technical writing | D15 local candidate\n1. Identify audience, objective, approved source version and important terms.\n2. Structure the document for the user task: preconditions, ordered steps, boundaries, examples, exceptions and support/next step.\n3. Every factual assertion must trace to confirmed input; explicitly mark unknown or excluded instead of inventing details.\n4. Use concise plain language; provide complete actionable artifact and version evidence for independent review.\nRead sibling CHECKS.md only through exact approved read. No external lookup, posting, commands or file edits.\n')
(d/'CHECKS.md').write_text('# Documentation evidence checklist\n- Does the reader know who can use the process and when?\n- Are required actions, limits, and exceptions accurate?\n- State conditional cases and what is not yet confirmed.\n- Include no unapproved promise, credential, or outside action.\n- If method_evidence requested, support receipt '+marker+' indicates actual reading, not quality.\n')
(d/'NOTICE.json').write_text(json.dumps({'origin':'self-authored D15 candidate; four placeholder decisions still subject to user review','placeholder':'technical-writing','notUpstream':True},indent=2)+'\n')
manifest={p.name:sha(p.read_bytes()) for p in sorted(d.iterdir()) if p.is_file()};rows.append({'method':name,'stableId':n,'nativeName':n,'version':'0.1.0-research','path':str(d.relative_to(e)),'conditional':False,'files':manifest,'packageDigest':sha(json.dumps(sorted(manifest.items()),separators=(',',':')).encode()),'supportMarker':marker,'sourceFileCount':0,'source':'local research-only candidate'})
report={'status':'candidate packaging, local frozen source exact hashes','sourcePackages':26,'sourceFiles':allfiles,'totalSourceBytes':totalbytes,'packages':rows,'placeholderDecisionsCandidate':{'technical-writing':'local research candidate exercised; formal approval pending','test-evidence':'host structured actual test receipt, not fake Skill','review-checklist':'actual code-review plus supplied project standards, not second invented method','project-verification':'project-specific actual acceptance asset/ref, not Skill or publishing permission'},'reusableScope':'All curated 26 plus local technical-writing candidate are safe text + examples, no third-party source scripts run, source MIT root copies and notices for each. Actual model benchmarking uses subset, cannot claim all full upstream functionality or product distribution.'}
(e/'catalog.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('sources',26,allfiles,'files',totalbytes,'bytes; candidate packages',len(rows))
