import Database from 'better-sqlite3';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {HostState,reconcileRelations} from './host-state.mjs';
test('pause durable across reopen, new launch only after continue, unknown original not reserved again',()=>{
 const root=mkdtempSync(join(tmpdir(),'d22-state-'));
 try{const path=join(root,'state.sqlite');let db=new Database(path);let h=new HostState(db,{mode:'fixture'});h.operation('start','confirmed');
 assert(h.reserve('a','T1',3));h.started('a','r1','native1');assert(h.reserve('b','T2',3));h.operation('pause','restart seam');db.close();
 db=new Database(path);h=new HostState(db);assert(!h.reserve('c','T3',3));h.terminal('a','unknown');
 h.operation('continue','simulated user');assert(!h.reserve('a','T1',3));assert(h.reserve('b','T2',3));assert(h.reserve('new-a','T1',3));assert(!h.reserve('d','T4',3));assert.equal(h.snapshot().native.length,3);db.close();}
 finally{rmSync(root,{recursive:true,force:true});}
});
test('tools use receipt, final text and command strings never involved; changed input conflicts',()=>{
 const db=new Database(':memory:'),h=new HostState(db,{mode:'fixture'});let mutations=0;
 assert.equal(h.receipt('turn','submit',{commit:'a'},()=>++mutations),1);
 assert.equal(h.receipt('turn','submit',{commit:'a'},()=>++mutations),1);
 assert.throws(()=>h.receipt('turn','submit',{commit:'b'},()=>++mutations),/CONFLICT/);assert.equal(mutations,1);
 h.recordMethod('t','turn','actual text',{contentSent:true});h.recordMethod('t','turn','actual text',{contentSent:true});assert.throws(()=>h.recordMethod('t','turn','changed',{}),/drift/);db.close();
});
test('terminal relation reconcile atomic and only verified integrated exact current outcome, no false failure overwrite',()=>{
 const db=new Database(':memory:');db.exec('CREATE TABLE agent_delegations(delegation_id,child_task_id,delivery_state)');
 db.prepare('INSERT INTO agent_delegations VALUES(?,?,?)').run('r1','a','queued_for_parent');
 db.prepare('INSERT INTO agent_delegations VALUES(?,?,?)').run('r2','b','failed');
 const both=[{taskId:'a',integrated:true,verified:true,sha:'a'},{taskId:'b',integrated:true,verified:true,sha:'b'}];
 assert.throws(()=>reconcileRelations(db,both),/NOT_CURRENT/);
 assert.equal(db.prepare("SELECT delivery_state FROM agent_delegations WHERE delegation_id='r1'").get().delivery_state,'queued_for_parent');
 db.prepare("UPDATE agent_delegations SET delivery_state='delivered' WHERE delegation_id='r2'").run();
 assert.throws(()=>reconcileRelations(db,[...both.slice(0,1),{...both[1],verified:false}]),/NOT_CURRENT/);
 assert.equal(reconcileRelations(db,both).length,2);
 assert.deepEqual(db.prepare('SELECT delivery_state FROM agent_delegations').all().map(x=>x.delivery_state),['delivered','delivered']);
 db.close();
});
