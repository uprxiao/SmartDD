import {afterAll,afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {createHash} from 'node:crypto';
import {mkdtempSync,realpathSync,mkdirSync,writeFileSync,readFileSync,rmSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FileService} from './file-service';
import {FileRootsService} from './roots';
import {FileRecoveryStore} from './recovery-store';
import {NativeFileBroker} from './native-broker';
import {fileOpenSchema,type FileDocument,type FileOpenRequest} from '@shared/files';
vi.mock('electron',()=>({BrowserWindow:{},dialog:{},shell:{}}));
const observations:unknown[]=[],sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
let base:string,files:FileService,broker:NativeFileBroker;
describe.skipIf(!process.env.SMARTDD_FILES_NATIVE_PATH)('Local attachment presentation authority',()=>{
 beforeEach(()=>{base=realpathSync(mkdtempSync(join(tmpdir(),'willyou-attachment-routing-')));mkdirSync(join(base,'root'));mkdirSync(join(base,'recovery'));broker=new NativeFileBroker(process.env.SMARTDD_FILES_NATIVE_PATH!);const resolver={sources:()=>[{kind:'project-directory' as const,id:'root',projectId:'attachments',path:join(base,'root'),label:'Synthetic attachments'}]};files=new FileService(new FileRootsService(resolver,broker),broker,new FileRecoveryStore(broker,join(base,'recovery'),resolver))});
 afterEach(async()=>{files.closeOwner('attachments');await files.watcher.dispose();broker.dispose();rmSync(base,{recursive:true,force:true})});
 it('opens a message attachment as one read-only document without issuing a browsable root', async () => {
   const owner = 'attachments', root = join(base, 'root');
   writeFileSync(join(root, 'note.md'), '# Attachment only');
   writeFileSync(join(root, 'sibling.txt'), 'SYNTHETIC_SIBLING');
   const document = await files.openTaskAttachment(owner, 'task-1', { root, relativePath: 'note.md', mimeType: 'text/markdown' });
   expect(document).toMatchObject({ sourceReadOnly: true, writable: false, attachment: { textKind: 'markdown' } });
   const read = await files.read(owner, document.ref);
   expect(Buffer.from(read.base64, 'base64').toString()).toBe('# Attachment only');
   const { lease, generation } = document.ref;
   await expect(files.list(owner, { lease, generation, relativePath: '' })).rejects.toMatchObject({ code: 'UNTRUSTED' });
   await expect(files.open(owner, { lease, generation, relativePath: 'sibling.txt' })).rejects.toMatchObject({ code: 'UNTRUSTED' });
   await expect(files.related(owner, document.ref, 'sibling.txt')).rejects.toMatchObject({ code: 'UNTRUSTED' });
   await expect(files.read('other owner', document.ref)).rejects.toMatchObject({ code: 'UNTRUSTED' });
   files.closeDocument(owner, document.ref);
   await expect(files.read(owner, document.ref)).rejects.toMatchObject({ code: 'UNTRUSTED' });
 });
 it('B034/A081: exact sealed attachment uses the existing native single-document preview, denies write, sibling, tamper and revoked authorization',async()=>{
   const owner='attachments',sealedRoot=join(base,'sealed');mkdirSync(sealedRoot);
   const physical=join(sealedRoot,'object-1'),bytes=Buffer.from('# Frozen original\n');writeFileSync(physical,bytes);
   writeFileSync(join(sealedRoot,'object-2'),'another sealed version');let permitted=true;
   const source={scope:{kind:'project' as const,projectId:'attachments'},root:sealedRoot,relativePath:'object-1',mimeType:'text/markdown',name:'同名 spec.md',hash:sha(bytes),bytes:bytes.length,authorize:()=>{if(!permitted)throw Error('原附件已撤权');}};
   const doc=await files.openBotRequirementAttachment(owner,source);
   expect(doc).toMatchObject({name:source.name,writable:false,sourceReadOnly:true,attachment:{textKind:'markdown'},revision:{hash:source.hash,size:source.bytes}});
   expect(Buffer.from((await files.read(owner,doc.ref)).base64,'base64')).toEqual(bytes);
   expect(Buffer.from(await files.chunk(owner,doc.ref,0,bytes.length,source.hash),'base64')).toEqual(bytes);
   await expect(files.list(owner,{lease:doc.ref.lease,generation:doc.ref.generation,relativePath:''})).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.open(owner,{lease:doc.ref.lease,generation:doc.ref.generation,relativePath:'object-2'})).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.related(owner,doc.ref,'object-2')).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.read('other owner',doc.ref)).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.actions.applications(owner,{kind:'document',ref:doc.ref})).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.terminalSource(owner,{kind:'document',ref:doc.ref})).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.markdownRemoteImage(owner,doc.ref,{id:'00000000-0000-4000-8000-000000000002',href:'https://example.invalid/image.png'})).rejects.toMatchObject({code:'PERMISSION'});
   expect(()=>files.texSource(owner,doc.ref)).toThrow('不编译');
   await expect(files.checkpoint(owner,{ref:doc.ref,draftId:'00000000-0000-4000-8000-000000000001',bufferVersion:1,baseHash:source.hash,base64:Buffer.from('do not write').toString('base64'),encoding:'utf-8',bom:false})).rejects.toMatchObject({code:'PERMISSION'});
   expect(readFileSync(physical)).toEqual(bytes);
   permitted=false;await expect(files.read(owner,doc.ref)).rejects.toThrow('撤权');
   permitted=true;await expect(files.read(owner,doc.ref)).rejects.toMatchObject({code:'UNTRUSTED'});
   files.closeDocument(owner,doc.ref);
   const second=await files.openBotRequirementAttachment(owner,source);
   writeFileSync(physical,Buffer.alloc(bytes.length,65));
   await expect(files.refresh(owner,second.ref)).rejects.toMatchObject({code:'CHANGED'});
   await expect(files.read(owner,second.ref)).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.openBotRequirementAttachment(owner,source)).rejects.toMatchObject({code:'CHANGED'});
   files.closeDocument(owner,second.ref);
   writeFileSync(physical,bytes);
   const replaced=await files.openBotRequirementAttachment(owner,source);
   const replacement=join(sealedRoot,'same-bytes-new-inode');writeFileSync(replacement,bytes);renameSync(replacement,physical);
   await expect(files.refresh(owner,replaced.ref)).rejects.toMatchObject({code:'CHANGED'});
   await expect(files.read(owner,replaced.ref)).rejects.toMatchObject({code:'UNTRUSTED'});
   files.closeDocument(owner,replaced.ref);
   const missing=await files.openBotRequirementAttachment(owner,source);
   rmSync(physical);await expect(files.refresh(owner,missing.ref)).rejects.toMatchObject({code:'MISSING'});
   writeFileSync(physical,bytes);await expect(files.read(owner,missing.ref)).rejects.toMatchObject({code:'UNTRUSTED'});
   files.closeDocument(owner,missing.ref);
 });
 it('B034: sealed artifact Markdown uses the same actual native read-only file model, never a browsable private root',async()=>{
   const owner='attachments',root=join(base,'sealed-artifacts');mkdirSync(root);
   const old=Buffer.from('# Historical artifact V1\n'),current=Buffer.from('# Current artifact V2\n');
   writeFileSync(join(root,'old'),old);writeFileSync(join(root,'current'),current);
   let permitted=true;
   const source={scope:{kind:'project' as const,projectId:'attachments'},root,relativePath:'old',name:'v0001.md',mimeType:'text/markdown',hash:sha(old),bytes:old.length,authorize:()=>{if(!permitted)throw Error('原成果授权已失效');}};
   const doc=await files.openBotArtifactDocument(owner,source);
   expect(doc).toMatchObject({name:'v0001.md',sourceReadOnly:true,writable:false,revision:{hash:source.hash},attachment:{textKind:'markdown'}});
   expect(Buffer.from((await files.read(owner,doc.ref)).base64,'base64')).toEqual(old);
   await expect(files.related(owner,doc.ref,'current')).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.open(owner,{lease:doc.ref.lease,generation:doc.ref.generation,relativePath:'current'})).rejects.toMatchObject({code:'UNTRUSTED'});
   await expect(files.checkpoint(owner,{ref:doc.ref,draftId:'00000000-0000-4000-8000-000000000001',bufferVersion:1,baseHash:source.hash,base64:current.toString('base64'),encoding:'utf-8',bom:false})).rejects.toMatchObject({code:'PERMISSION'});
   permitted=false;await expect(files.read(owner,doc.ref)).rejects.toThrow('授权已失效');
   permitted=true;await expect(files.read(owner,doc.ref)).rejects.toMatchObject({code:'UNTRUSTED'});
   files.closeDocument(owner,doc.ref);
   const newer=await files.openBotArtifactDocument(owner,{...source,relativePath:'current',name:'v0002.md',hash:sha(current),bytes:current.length});
   expect(Buffer.from((await files.read(owner,newer.ref)).base64,'base64')).toEqual(current);
   expect(readFileSync(join(root,'old'))).toEqual(old);expect(readFileSync(join(root,'current'))).toEqual(current);
   files.closeDocument(owner,newer.ref);
 });
 it('keeps linked resources outside the single-file scope of an HTML message attachment', async () => {
   const owner = 'attachments', root = join(base, 'root');
   writeFileSync(join(root, 'report.html'), '<link rel="stylesheet" href="sibling.css"><p>Report</p>');
   writeFileSync(join(root, 'sibling.css'), 'p { color: navy; }');
   const document = await files.openTaskAttachment(owner, 'task-1', { root, relativePath: 'report.html', mimeType: 'text/html' });
   const source = files.htmlSource(owner, document.ref);
   const signal = new AbortController().signal;
   const original = await source.read(source.path, 1024, signal);
   expect(Buffer.from(original.bytes).toString()).toContain('<p>Report</p>');
   await expect(source.read('sibling.css', 1024, signal)).rejects.toMatchObject({ code: 'UNTRUSTED' });
 });
 it('derives readonly text presentation from suffix before MIME and retains it over read/refresh',async()=>{
  const root=(await files.openScope('attachments',{kind:'project',projectId:'attachments'})).roots[0];
  const fixtures=[
   ['plain','text/html','html'],['md','text/markdown','markdown'],['alias','text/x-markdown','markdown'],['application-md','application/markdown','markdown'],['application-alias',' Application/X-Markdown; charset=UTF-8 ','markdown'],['text','text/plain','text'],
   ['unknown.ext','text/html',null],['unknown-application.ext','application/markdown',null],['source.mdx','text/markdown',null],['known.md','text/html','markdown'],['known.html','text/plain','html'],
  ] as const;
  for(const[name,mimeType,textKind]of fixtures){const path=join(base,'root',name),bytes=Buffer.from('# SYNTHETIC_中文🙂\r\n'),before=sha(bytes);writeFileSync(path,bytes);
   const document=await files.open('attachments',{lease:root.lease,generation:root.generation,relativePath:name,readOnly:true,attachment:{mimeType}} as FileOpenRequest);expect(document.writable).toBe(false);expect((document as FileDocument&{attachment:unknown}).attachment).toEqual({mimeType,textKind});
   expect((await files.read('attachments',document.ref)).document).toMatchObject({writable:false,attachment:{mimeType,textKind}});expect(await files.refresh('attachments',document.ref)).toMatchObject({writable:false,attachment:{mimeType,textKind}});
   await expect(files.checkpoint('attachments',{ref:document.ref,draftId:'00000000-0000-4000-8000-000000000001',bufferVersion:1,baseHash:document.revision.hash,base64:Buffer.from('do not write').toString('base64'),encoding:'utf-8',bom:false})).rejects.toMatchObject({code:'PERMISSION'});
   expect(sha(readFileSync(path))).toBe(before);observations.push({name,mimeType,textKind,readonly:true,sourceSha256:before});files.closeDocument('attachments',document.ref);
  }
 });
 it('rejects MIME hints without readonly narrowing and never forces binary data into text HTML',async()=>{
  const root=(await files.openScope('attachments',{kind:'project',projectId:'attachments'})).roots[0];writeFileSync(join(base,'root','binary'),Buffer.from([0,1,2,3]));
  expect(fileOpenSchema.safeParse({lease:root.lease,generation:root.generation,relativePath:'binary',attachment:{mimeType:'text/html'}}).success).toBe(false);
  const document=await files.open('attachments',{lease:root.lease,generation:root.generation,relativePath:'binary',readOnly:true,attachment:{mimeType:'text/html'}} as FileOpenRequest);expect(document.content?.kind).toBe('binary');expect((document as FileDocument&{attachment:{textKind:unknown}}).attachment.textKind).toBeNull();expect((files.htmlSource('attachments',document.ref) as {attachmentHtml?:boolean}).attachmentHtml).not.toBe(true);
 });
 it('permits only a main-derived extensionless HTML attachment mapping and keeps related files readonly without inheriting MIME',async()=>{
  writeFileSync(join(base,'root','page'),'<h1>HTML_ATTACHMENT</h1>');writeFileSync(join(base,'root','target'),'<h1>TARGET_IS_TEXT</h1>');const root=(await files.openScope('attachments',{kind:'project',projectId:'attachments'})).roots[0];
  const attachment=await files.open('attachments',{lease:root.lease,generation:root.generation,relativePath:'page',readOnly:true,attachment:{mimeType:'text/html'}} as FileOpenRequest);expect((files.htmlSource('attachments',attachment.ref) as {attachmentHtml?:boolean}).attachmentHtml).toBe(true);
  const related=await files.related('attachments',attachment.ref,'target');expect(related.writable).toBe(false);expect((related as FileDocument&{attachment:unknown}).attachment).toEqual({textKind:null});expect((files.htmlSource('attachments',related.ref) as {attachmentHtml?:boolean}).attachmentHtml).not.toBe(true);
  const ordinary=await files.open('attachments',{lease:root.lease,generation:root.generation,relativePath:'page'});expect((ordinary as FileDocument&{attachment?:unknown}).attachment).toBeUndefined();expect((files.htmlSource('attachments',ordinary.ref) as {attachmentHtml?:boolean}).attachmentHtml).not.toBe(true);
 });
});
afterAll(()=>{if(process.env.SMARTDD_ATTACHMENT_ROUTING_EVIDENCE)writeFileSync(process.env.SMARTDD_ATTACHMENT_ROUTING_EVIDENCE,JSON.stringify({at:new Date().toISOString(),layer:'I real FileService/native; not App/HTML UI or complete F04/F07/F21/G12 acceptance',observations},null,2)+'\n')});
