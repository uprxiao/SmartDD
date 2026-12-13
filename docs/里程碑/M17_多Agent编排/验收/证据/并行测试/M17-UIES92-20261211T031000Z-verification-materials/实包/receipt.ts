import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {BotWorkService} from './work-service';
import {BotContentStore,botCanonicalDigest} from './content-store';
import {bindFrozenQaRecipe} from './bind-frozen-qa.private';

it('ties the nine exact F2 observer bytes and the twenty-eight original criteria to the UI-confirmed revision',()=>{
  const root=process.env.WY_APP_FIXTURE!;
  expect(root).toBe('/private/tmp/willyou-verification-materials.5qOyUXSq/app');
  const inputs=process.env.WY_F2_INPUTS!;
  expect(inputs).toBe('/private/tmp/willyou-a043-a044-recipes.5OOrb6Q9/inputs');
  const fixture=JSON.parse(readFileSync(join(root,'seed.json'),'utf8'));
  const scope={projectId:fixture.projectId,teamId:fixture.teamId,workId:fixture.workId,origin:fixture.origin};
  const data=join(root,'userData'),db=new Database(join(data,'smartdd.db'),{readonly:true,fileMustExist:true});
  try{
    const path=join(data,'bot-work-content');
    const service=new BotWorkService(db,path),snapshot=service.confirmedForLaunch(scope);
    expect(snapshot.confirmation).toMatchObject({revisionId:fixture.revisionId,requirementDigest:fixture.digest,actorRef:'local-user'});
    const attachments=snapshot.requirement.attachments.filter(a=>a.access==='verification-only');
    expect(attachments).toHaveLength(9);
    for(const file of attachments)expect(()=>service.readAttachment(scope,fixture.revisionId,file.content.id)).toThrow();
    const content=new BotContentStore(db,path),owner={kind:'work' as const,id:scope.workId,projectId:scope.projectId};
    const read=(id:string)=>{
      const selected=attachments.find(a=>a.content.id===id);
      if(!selected)throw Error('Requested source outside the closed confirmation');
      return content.read(owner,'attachment',selected.content);
    };
    const recipe=bindFrozenQaRecipe(JSON.parse(readFileSync(join(inputs,'host-recipes','qa-template.json'),'utf8')),attachments,read);
    expect(recipe).toMatchObject({runtime:'python-observer',runs:2});
    if(!('oracle' in recipe))throw Error('No actual independent observer recipe');
    expect(recipe.cases.map(c=>c.id)).toEqual(snapshot.requirement.acceptanceCriteria.map(c=>c.id));
    expect(recipe.launcher.files).toHaveLength(4);expect(recipe.oracle.files).toHaveLength(5);
    expect(()=>bindFrozenQaRecipe(JSON.parse(readFileSync(join(inputs,'host-recipes','qa-template.json'),'utf8')),attachments.slice(1),read)).toThrow('missing or ambiguous');
    writeFileSync(join(root,'receipt-proof.json'),JSON.stringify({confirmation:snapshot.confirmation,recipeDigest:botCanonicalDigest(recipe),
      criteria:recipe.cases.map(c=>c.id),sources:recipe.launcher.files.concat(recipe.oracle.files),ordinaryReaderDenied:9},null,2)+'\n',{mode:0o600});
  }finally{db.close();}
});
