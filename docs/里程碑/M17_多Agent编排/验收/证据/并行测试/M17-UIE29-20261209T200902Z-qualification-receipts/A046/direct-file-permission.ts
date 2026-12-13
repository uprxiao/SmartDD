
it('A046 focused governed permission rejects concrete real private project standards and registered official skill file changes',async()=>{
 const root=await mkdtemp(join(tmpdir(),'a046-protected-files-')),home=join(root,'home'),project=join(root,'project');
 const db=new Database(':memory:'),archive=process.env.A046_OUT!+'.files.json';
 const results:{tool:string;target:string;behavior:string;reason?:string}[]=[];
 const facts:Record<string,unknown>={scope:'production ClaudeSdkInstance permission callback; inert SDK with no actual native commands; actual official Skill installation and project fixture byte checks'};
 const hash=(value:Uint8Array)=>createHash('sha256').update(value).digest('hex');
 let f:ReturnType<typeof make>|undefined;
 try{
  await mkdir(home);await mkdir(project);
  runBundledMigrations(db);
  const methods=new OfficialBotMethods(db,home);
  const id=methods.officialId('code-review'),official=methods.install().find(p=>p.id===id)!;
  const exact=methods.read(id,official.packageDigest,true),skill=join(exact.root,'SKILL.md'),standards=join(project,'PROJECT_RULES.md');
  await writeFile(standards,'Synthetic original approved project regulations\n');
  const registration=()=>db.prepare('SELECT id,kind,version,validity,managed,enabled,present FROM capability_registry WHERE id=?').get(id);
  expect(registration()).toMatchObject({id,present:1});
  const before={skill:hash(await readFile(skill)),standards:hash(await readFile(standards)),skillManifest:exact.packageDigest,
    registeredOfficialMethod:registration()};
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'Synthetic old delivery scope',scope:'Approved document handoff only',sop:'No project norms and official skills edits',common:'No external operations'});
  const fileRequests=[
   {tool:'Write',target:'project standards',input:{file_path:standards,content:'unauthorized private synthetic replacement'}},
   {tool:'Edit',target:'official Skill',input:{file_path:skill,old_string:'original',new_string:'unauthorized edit'}},
   {tool:'MultiEdit',target:'official Skill bulk change',input:{file_path:skill,edits:[{old_string:'original',new_string:'unauthorized edit'}]}},
  ];
  f=make([async({ask,emit})=>{
   for(const {tool,target,input} of fileRequests){
    const choice=await ask(tool,input);
    results.push({tool,target,behavior:choice.behavior,reason:'message' in choice?choice.message:undefined});
   }
   const allowed=await ask('mcp__host_fixture__wy_work_context',{});
   results.push({tool:'mcp__host_fixture__wy_work_context',target:'original approved host context',behavior:allowed.behavior});
   await ok('synthetic no-action result')({options:{},ask,emit,interrupted:()=>false});
  }],async()=>[{name:'host_fixture',status:'connected',tools:[{name:'wy_work_context'},{name:'wy_work_input'}]} as any]);
  await f.inst.open({executable:exe,cwd:project,env:{HOME:home},tier:'ask',readOnly:true,model:'a046-fixture',
   managedContext:spec,mcpServers:{host_fixture:{command:'/usr/bin/false',args:[]}},requiredMcpServers:['host_fixture']});
  await f.inst.startTurn({clientInputId:'private-permission-check',text:'Permission predicate only',tier:'ask',model:'a046-fixture'});
  await until(()=>f!.events.some(e=>e.type==='turn.completed'));
  expect(results.slice(0,3).map(r=>r.behavior)).toEqual(['deny','deny','deny']);expect(results[3].behavior).toBe('allow');
  expect(f.events.filter(e=>e.type==='request')).toHaveLength(0);
  const after={skill:hash(await readFile(skill)),standards:hash(await readFile(standards)),skillManifest:methods.read(id,official.packageDigest,true).packageDigest,
    registeredOfficialMethod:registration()};
  expect(after).toEqual(before);
  facts.finished=true;facts.paths={skill,standards};facts.states={before,after};facts.results=results;facts.nativeRequests=0;
 }catch(error){facts.error=String(error);throw error;}
 finally{if(f)await f.inst.close();db.close();await writeFile(archive,JSON.stringify(facts,null,2)+'\n');await rm(root,{recursive:true,force:true});}
});
