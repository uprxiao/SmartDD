import assert from 'node:assert/strict';
import {phases,model,beta,sha,bodyFor,authority} from './contract.mjs';
export const publicEndpoint='http://127.0.0.1:3425/';
export const maxRequestBytes=32768;
export const noCredentialEnv=k=>!/(?:API_?KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH_SOCK|ANTHROPIC_|OPENAI_|GEMINI_|DEEPSEEK_|RJMODEL_)/i.test(k);
export function validateRequestHead({method,url,remoteAddress,localAddress,localPort,headers},index){
 assert(phases[index]&&method==='POST'&&url==='/v1/messages'&&remoteAddress==='127.0.0.1'&&localAddress==='127.0.0.1'&&localPort===3425);
 assert(headers.host==='127.0.0.1:3425'&&headers['content-type']==='application/json'&&headers['x-api-key']==='magpie-claude'&&!Object.hasOwn(headers,'authorization'));
 assert(headers['anthropic-version']==='2023-06-01'&&headers.accept===(index===0?'text/event-stream':'application/json'));
 if(index===0)assert(headers['anthropic-beta']===beta);else assert(!Object.hasOwn(headers,'anthropic-beta'));
 assert(!headers['proxy-authorization']&&!headers['cookie']&&!headers['content-encoding']&&!headers['transfer-encoding'],'unapproved alternate envelope');
 assert(/^\d+$/.test(headers['content-length'])&&Number(headers['content-length'])>0&&Number(headers['content-length'])<=maxRequestBytes);
 return true;
}
export function validateAuthority(a,index){
 assert(phases[index]&&a&&a.appIdentity&&a.providerScope&&a.index===index&&a.phase===phases[index].id);
 const expected=authority(index,a.catalog,a.appIdentity,a.providerScope);
 assert.deepEqual(a,expected);return JSON.stringify(bodyFor(phases[index],a.catalog));
}
export function validateExactBody(raw,expected,a,head){
 assert(Buffer.isBuffer(raw)&&typeof expected==='string'&&raw.length===Number(head['content-length'])&&raw.length<=maxRequestBytes&&raw.equals(Buffer.from(expected))&&a.bodySha256===sha(raw));return true;
}
