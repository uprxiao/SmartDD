from pathlib import Path
old=Path('/private/tmp/willyou-revision-verification.405m9wj2/owner-a76.mjs')
s=old.read_text()
s=s.replace("import {project,prepare} from './seed.mjs';","import {verifyRetained,retainedRuntime,retainedUserData,retainedDatabase,retainedOwnerPath,retainedFixture,databaseSha,databaseIdentity} from './retained.mjs';")
a=s.index("const [,,phase,tag]");b=s.index("const sha=",a)
s=s[:a]+"const [,,phase]=process.argv;\nassert(process.argv.length===3&&['--offline','--cold-live'].includes(phase));\n"+s[b:]
s=s.replace("  dataIdentity=identity(dbFile);","  dataIdentity=identity(retainedDatabase(dbFile));\n  assert.deepEqual(dataIdentity,databaseIdentity);\n  assert.notEqual(owner.pid,retained.previousOwner.pid);\n  assert.notEqual(owner.startedAt,retained.previousOwner.startedAt);")
s=s.replace("identity(ownPrivate(dbFile,true))","identity(retainedDatabase(dbFile))")
s=s.replace("HOME:runtime}});","HOME:root}});")
a=s.index("async function qualify(){");b=s.index("async function spontaneous(",a)
s=s[:a]+Path("resume-body.inc").read_text()+"\n"+s[b:]
a=s.index("if(phase==='--offline'){");s=s[:a]+Path("resume-end.inc").read_text()
s=s.replace("sealedArtifact(runtime,bound,v)","sealedArtifact(runtime,bound,v,p=>retainedOwnerPath(p,retainedRuntime,false))")
s=s.replace("i340-current-pack-owner","i359-current-pack-owner").replace("i340-quit-only-bound-instance","i359-quit-only-bound-instance")
s=s.replace("let result,model;","let result;")
s=s.replace("const {source,app:appPath","const {source,app:appPath")
s=s.replace("verifyEmptyUserData,ownPrivate","ownPrivate")
s=s.replace("requirements,labels,roleKeys,nodes,workTitle,rolesForPrompt,knownControlPlan,checkActualPlan,specDigest","nodes,workTitle,knownControlPlan,checkActualPlan")
Path("owner-a76-v3.mjs").write_text(s)
