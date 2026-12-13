import { z } from 'zod';
import { randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import { join } from 'node:path';
import { ApplicationError } from '@shared/applications';
import { BRIDGE_LIMITS, boundedJson, bridgeCallSchema, bridgeRequestSchema, type BridgeBootstrap, type BridgeRequest, type BridgeResponse } from '@shared/application-bridge';
import { digest } from './manifest';
import { assertOwnedCapabilityRun,type CapabilityRunRegistry,type OwnedCapabilityRun,type OwnedRunProcess } from './run-registry';
import type { ApplicationToolService } from './tool-service';
import { AGENT_HOST_OPERATIONS } from './agent-host-tools';
import { codexHostBridgeLauncherSource } from './codex-host-bridge-launcher';
// Host-only extension: the immutable M13 MCP runtime already relays discovered names.
// Keep its shipped bytes and pins unchanged; authenticated admissions know wy_*.
const brokerRequestSchema = z.discriminatedUnion('method', [
  bridgeRequestSchema.options[0], bridgeRequestSchema.options[1], bridgeRequestSchema.options[2],
  bridgeRequestSchema.options[3].extend({ call: bridgeCallSchema.extend({ operation: z.union([bridgeCallSchema.shape.operation, z.enum(AGENT_HOST_OPERATIONS)]) }) }),
  bridgeRequestSchema.options[4],
  z.object({schema:z.literal(1),id:z.uuid(),method:z.literal('bridge/bootstrap'),runId:z.uuid(),launchId:z.uuid(),
    hostGeneration:z.uuid(),secret:z.string().regex(/^[a-f0-9]{64}$/)}).strict(),
]);
type CodexBootstrapRequest=Extract<z.infer<typeof brokerRequestSchema>,{method:'bridge/bootstrap'}>;
interface Ticket { runId: string;bridge: OwnedRunProcess;path: string;dev: number;ino: number;expiresAt: number;authorize?:()=>void;claiming?:boolean;expiry?:ReturnType<typeof setTimeout> }
interface BridgeReservation {
  bootstrapPath: string;
  bridge: OwnedRunProcess;
  issue(): void;
  cancel(): Promise<void>;
}
interface Binding { runId: string;bridgeId: string;digest: string;expiresAt: number;revoked: boolean;ready:boolean;authorize?:()=>void }
interface CodexLaunch {
  run:OwnedCapabilityRun;serverName:string;launchId:string;launcherPath:string;bootstrapPath:string;authorize():void;retire():void;
}
type FileIdentity={dev:number;ino:number};
function verifyCodexFile(path:string,contents:string,identity?:FileIdentity):FileIdentity{
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const file=fstatSync(fd),current=lstatSync(path);
    if(!file.isFile()||file.nlink!==1||file.uid!==process.getuid?.()||(file.mode&0o777)!==0o600||
      current.isSymbolicLink()||file.dev!==current.dev||file.ino!==current.ino||
      identity&&(file.dev!==identity.dev||file.ino!==identity.ino)||
      file.size!==Buffer.byteLength(contents)||readFileSync(fd,'utf8')!==contents)
      throw new ApplicationError('RESOURCE_STATE_CHANGED','Codex 原工具桥启动文件已变化');
    return {dev:file.dev,ino:file.ino};
  }finally{closeSync(fd);}
}
interface Peer { socket: Socket;binding?: Binding;bootstrapRequested?:true;buffer: Buffer;controllers: Map<string,AbortController>;inFlight: number }
const errorResponse = (id: string,error: unknown): BridgeResponse => ({ schema: 1,id,status: 'error',error: { code: error instanceof ApplicationError ? error.code : 'CAPABILITY_UNAVAILABLE',message: error instanceof ApplicationError ? error.message : '本机应用通道不可用',layer: 'bridge',retryable: false,attemptCount: 0,retryExhausted: false,effectState: 'not-started',nextAction: '查看应用能力状态；不要自动重发外部写操作' } });
/** Per-host Unix endpoint; only one-time host-issued tickets can bind a connection to a run. */
export class PrivateApplicationBroker {
  readonly hostGeneration = randomUUID();
  private server?: Server;
  private directory = '';
  private socketIdentity?: { dev: number;ino: number };
  private readonly tickets = new Map<string,Ticket>();
  private readonly codexLaunches = new Map<string,CodexLaunch>();
  private readonly codexProjections = new Map<string,CodexLaunch>();
  private codexLauncher?:{path:string;identity:FileIdentity};
  private readonly bindings = new Map<string,Binding>();
  private readonly peers = new Set<Peer>();
  private closed = false;
  private readonly handshakeWaiters=new Set<{runId:string;bridgeId:string;finish:(value:boolean)=>void}>();
  private readonly expiredReservations=new Set<Promise<void>>();
  constructor(private readonly runs: CapabilityRunRegistry,private readonly tools: Pick<ApplicationToolService, 'list' | 'call' | 'clearMemory'>,private readonly options: { now?: () => number;tokenTtlMs?: number;ticketTtlMs?: number;authenticated?:(runId:string,bridgeId:string)=>Promise<void>;disconnected?:(runId:string,bridgeId:string)=>void;rejectedReplacement?:(runId:string,bridgeId:string)=>void;rejectedPeer?:(socket:Socket,runId:string,bridge:OwnedRunProcess)=>Promise<void>;attachPeer?:(socket:Socket,runId:string,bridge:OwnedRunProcess)=>Promise<void>;provisionPeer?:(socket:Socket,runId:string,reserve:()=>Promise<OwnedRunProcess>)=>Promise<OwnedRunProcess> } = {}) {}
  private clock(): number { return this.options.now?.() ?? Date.now(); }
  get endpoint(): string { if (!this.server || this.closed) throw new ApplicationError('CAPABILITY_UNAVAILABLE','本机应用通道尚未启动'); return join(this.directory,'broker.sock'); }
  async start(): Promise<void> {
    if (this.closed) throw new ApplicationError('CANCELED','本次应用通道已关闭');
    if (this.server) throw new ApplicationError('RESOURCE_BUSY','本次应用通道已启动');
    if (process.platform !== 'darwin') throw new ApplicationError('HOST_INCOMPATIBLE','此版本尚未验证当前平台的私有应用通道');
    this.directory = mkdtempSync('/tmp/wy-' + process.getuid!() + '-'); chmodSync(this.directory,0o700);
    const endpoint = join(this.directory,'broker.sock'); if (Buffer.byteLength(endpoint) >= 100) throw new ApplicationError('INVALID_INPUT','本机应用通道路径超过平台预算');
    const server = createServer(socket => this.accept(socket)); server.maxConnections = 64; this.server = server;
    try { await new Promise<void>((resolve,reject) => { server.once('error',reject); server.listen(endpoint,() => { server.off('error',reject); resolve(); }); }); chmodSync(endpoint,0o600); const stat = lstatSync(endpoint); this.socketIdentity = { dev: stat.dev,ino: stat.ino }; server.on('error',() => { for (const peer of this.peers) peer.socket.destroy(); }); }
    catch { await this.close(); throw new ApplicationError('CAPABILITY_UNAVAILABLE','无法建立本次私有应用通道'); }
  }
  async prepare(run: OwnedCapabilityRun,serverName: string,authorize?:()=>void): Promise<BridgeReservation> {
    const reservation = await this.reserve(run, serverName, authorize);
    try { reservation.issue(); return reservation; }
    catch (error) { await reservation.cancel().catch(() => undefined); throw error; }
  }
  /** Reserve the path for native configuration before issuing a usable one-time ticket. */
  async reserve(run: OwnedCapabilityRun,serverName: string,authorize?:()=>void): Promise<BridgeReservation> {
    authorize?.();
    const bridge = await run.reserveBridge();
    try { return this.bindTicket(run,serverName,bridge,authorize); }
    catch (error) { await bridge.cancelBeforeLaunch().catch(() => undefined); throw error; }
  }
  private bridgeEntry(runId:string,serverName:string){
    const context = this.runs.bridgePreparation(runId);
    const source=context.snapshot.mcp.find(m => m.kind === 'applications' && m.serverName === serverName);
    if(!source)throw new ApplicationError('SCOPE_DENIED','此服务名不属于原会话应用桥');
    return join(this.runs.store.root,'runtime',source.runtimeHash,'mcp-bridge.cjs');
  }
  private bindTicket(run:OwnedCapabilityRun,serverName:string,bridge:OwnedRunProcess,authorize?:()=>void,attested=false):BridgeReservation {
    const endpoint = this.endpoint;
    const assertPrepared = () => {
      // The owned run handle, not caller-supplied project/package fields, authorizes preparation.
      authorize?.();
      this.bridgeEntry(run.runId,serverName);
    };
    assertPrepared();
    const path = join(this.directory,bridge.processId + '.json');
    let ticketKey: string | undefined;
    let canceled = false;
    return {
      bootstrapPath: path,
      bridge,
      issue: () => {
        if (canceled || ticketKey !== undefined || this.closed) throw new ApplicationError('CANCELED', '工具桥启动票据已取消或已签发');
        assertPrepared();
        const secret = randomBytes(32).toString('hex'), key = digest(secret);
        const expiresAt = this.clock() + Math.min(60000,Math.max(1,this.options.ticketTtlMs ?? 30000));
        const bootstrap: BridgeBootstrap = { schema: 1,endpoint,runId: run.runId,bridgeId: bridge.processId,secret,hostGeneration: this.hostGeneration,expiresAt };
        writeFileSync(path,JSON.stringify(bootstrap) + '\n',{ flag: 'wx',mode: 0o600 }); const stat = lstatSync(path);
        const ticket:Ticket={runId:run.runId,bridge,path,expiresAt,authorize,dev:stat.dev,ino:stat.ino};
        ticketKey = key;
        this.tickets.set(key,ticket);
        ticket.expiry=setTimeout(()=>{
          if(this.tickets.get(key)!==ticket)return;
          this.tickets.delete(key);const unread=this.cleanupTicket(ticket);this.finishHandshake(run.runId,bridge.processId,false);if(unread)this.releaseUnclaimed(ticket);
          if(attested)try{this.options.rejectedReplacement?.(run.runId,bridge.processId);}catch{/* Keep the receipt protected until observed exit. */}
          // Only a never-armed reservation can be released; unknown native children retain protection.
          const cleanup=bridge.cancelBeforeLaunch().catch(()=>undefined);this.expiredReservations.add(cleanup);void cleanup.finally(()=>this.expiredReservations.delete(cleanup));
        },Math.max(1,expiresAt-this.clock()));ticket.expiry.unref();
      },
      cancel: async () => {
        canceled = true;
        // This host closure owns exactly one instance; never revoke another replacement.
        this.finishHandshake(run.runId,bridge.processId,false);
        if (ticketKey !== undefined) {
          const ticket = this.tickets.get(ticketKey);
          if(ticket?.bridge===bridge){this.tickets.delete(ticketKey);this.cleanupTicket(ticket);}
        }
        for(const peer of this.peers)if(peer.binding?.runId===run.runId&&peer.binding.bridgeId===bridge.processId){this.revokePeer(peer);peer.socket.destroy();}
        // An armed/unknown fork cannot be declared exited merely because its ticket is revoked.
        await bridge.cancelBeforeLaunch();
      },
    };
  }
  /** Codex starts several real MCP children per thread. The run descriptor
   * can request tickets, but each ticket and broker credential belongs to
   * one kernel-authenticated child of this CLI. */
  reserveCodexHost(run:OwnedCapabilityRun,serverName:string,assertCurrent:()=>void){
    assertOwnedCapabilityRun(this.runs,run);
    if(!this.options.provisionPeer||!this.options.attachPeer)
      throw new ApplicationError('HOST_INCOMPATIBLE','当前宿主无法为原生桥逐进程签发票据');
    if(this.codexProjections.has(run.runId))
      throw new ApplicationError('RESOURCE_STATE_CHANGED','当前 Codex 运行已有专用工具桥投影');
    assertCurrent();
    const endpoint=this.endpoint,entry=this.bridgeEntry(run.runId,serverName),launchId=randomUUID(),secret=randomBytes(32).toString('hex');
    const key=digest(secret),launcher=join(this.directory,'codex-bridge.cjs'),descriptor=join(this.directory,launchId+'.codex.json');
    const descriptorText=JSON.stringify({schema:1,endpoint,entry,runId:run.runId,launchId,hostGeneration:this.hostGeneration,secret})+'\n';
    if(!this.codexLauncher){
      writeFileSync(launcher,codexHostBridgeLauncherSource,{flag:'wx',mode:0o600});
      this.codexLauncher={path:launcher,identity:verifyCodexFile(launcher,codexHostBridgeLauncherSource)};
    }
    const launcherIdentity=this.codexLauncher.identity;
    let issued=false,retired=false;
    let descriptorIdentity:FileIdentity|undefined;
    const authorize=()=>{
      if(this.closed||retired||run.signal.aborted||this.bridgeEntry(run.runId,serverName)!==entry)
        throw new ApplicationError('SCOPE_DENIED','Codex 原工具桥启动范围已经撤销');
      assertCurrent();verifyCodexFile(launcher,codexHostBridgeLauncherSource,launcherIdentity);
      if(issued){if(this.codexLaunches.get(key)!==launch)throw new ApplicationError('SCOPE_DENIED','Codex 原工具桥启动登记已经撤销');verifyCodexFile(descriptor,descriptorText,descriptorIdentity);}
    };
    const retire=()=>{
      retired=true;
      run.signal.removeEventListener('abort',retire);
      if(this.codexProjections.get(run.runId)===launch)this.codexProjections.delete(run.runId);
      if(this.codexLaunches.get(key)!==launch)return;
      this.codexLaunches.delete(key);
      try{verifyCodexFile(descriptor,descriptorText,descriptorIdentity);unlinkSync(descriptor);}catch{/* No longer the original file. */}
    };
    const launch:CodexLaunch={run,serverName,launchId,launcherPath:launcher,bootstrapPath:descriptor,authorize,retire};
    authorize();
    this.codexProjections.set(run.runId,launch);
    run.signal.addEventListener('abort',retire,{once:true});
    return {launcherPath:launcher,bootstrapPath:descriptor,assertCurrent:authorize,issue:()=>{
      authorize();
      if(issued)throw new ApplicationError('RESOURCE_STATE_CHANGED','Codex 原工具桥已登记');
      writeFileSync(descriptor,descriptorText,{flag:'wx',mode:0o600});
      descriptorIdentity=verifyCodexFile(descriptor,descriptorText);
      this.codexLaunches.set(key,launch);issued=true;
    }};
  }
  verifyCodexHostProjection(runId:string,serverName:string,args:readonly string[]):boolean{
    const launch=this.codexProjections.get(runId);
    if(!launch||launch.serverName!==serverName||args.length!==2||
      args[0]!==launch.launcherPath||args[1]!==launch.bootstrapPath)return false;
    try{launch.authorize();return true;}catch{return false;}
  }
  private async provisionCodexPeer(peer:Peer,request:CodexBootstrapRequest):Promise<BridgeResponse>{
    const launch=this.codexLaunches.get(digest(request.secret)),provision=this.options.provisionPeer;
    if(peer.binding||peer.bootstrapRequested||!provision||!launch||request.runId!==launch.run.runId||
      request.launchId!==launch.launchId||request.hostGeneration!==this.hostGeneration)
      throw new ApplicationError('AUTH_REQUIRED','Codex 原工具桥启动登记不可核');
    peer.bootstrapRequested=true;
    launch.authorize();
    const bridge=await provision(peer.socket,launch.run.runId,()=>launch.run.reserveBridge());
    try{
      if(peer.socket.destroyed)throw new ApplicationError('CANCELED','Codex 原工具桥已经关闭');
      const ticket=this.bindTicket(launch.run,launch.serverName,bridge,launch.authorize,true);
      ticket.issue();
      return {schema:1,id:request.id,status:'ok',value:{bootstrapPath:ticket.bootstrapPath}};
    }catch(error){
      try{this.options.rejectedReplacement?.(launch.run.runId,bridge.processId);}catch{/* No ticket was granted. */}
      throw error;
    }
  }
  waitForAuthentication(runId:string,bridgeId:string,signal:AbortSignal):Promise<boolean> {
    if(this.closed||signal.aborted)return Promise.resolve(false);
    for(const peer of this.peers)if(peer.binding?.runId===runId&&peer.binding.bridgeId===bridgeId&&!peer.socket.destroyed)try{this.checkBinding(peer,peer.binding);return Promise.resolve(true);}catch{/* Not an authenticated instance. */}
    if(![...this.tickets.values()].some(ticket=>ticket.runId===runId&&ticket.bridge.processId===bridgeId))return Promise.resolve(false);
    return new Promise(resolve=>{
      const aborted=()=>waiter.finish(false);
      const waiter={runId,bridgeId,finish:(value:boolean)=>{this.handshakeWaiters.delete(waiter);signal.removeEventListener('abort',aborted);resolve(value);}};
      this.handshakeWaiters.add(waiter);signal.addEventListener('abort',aborted,{once:true});
      if(signal.aborted)aborted();
    });
  }
  private finishHandshake(runId:string,bridgeId:string,value:boolean):void {
    for(const waiter of this.handshakeWaiters)if(waiter.runId===runId&&waiter.bridgeId===bridgeId)waiter.finish(value);
  }
  /** Take the bootstrap back atomically. True only when our original file was still unread: no bridge can ever use it. */
  private cleanupTicket(ticket: Ticket): boolean {
    clearTimeout(ticket.expiry);
    const claimed = ticket.path + '.revoked-' + randomBytes(8).toString('hex');
    try { renameSync(ticket.path,claimed); } catch { return false; /* consumed by its bridge or no longer ours */ }
    try { const stat = lstatSync(claimed); const ours = !stat.isSymbolicLink() && stat.isFile() && stat.dev === ticket.dev && stat.ino === ticket.ino; unlinkSync(claimed); return ours; } catch { return false; }
  }
  /** An unread bootstrap means no bridge joined; let the run end once its Agent process exits. */
  private releaseUnclaimed(ticket: Ticket): void { const work = ticket.bridge.releaseUnclaimed?.().catch(() => undefined); if (!work) return; this.expiredReservations.add(work); void work.finally(() => this.expiredReservations.delete(work)); }
  private accept(socket: Socket): void {
    const peer: Peer = { socket,buffer: Buffer.alloc(0),controllers: new Map(),inFlight: 0 }; this.peers.add(peer); socket.setTimeout(10000,() => socket.destroy()); socket.on('error',() => undefined);
    socket.on('close',() => { this.peers.delete(peer); this.revokePeer(peer); if(peer.binding&&!this.closed)try{this.options.disconnected?.(peer.binding.runId,peer.binding.bridgeId);}catch{/* Observer errors cannot revive a closed transport. */} });
    socket.on('data',chunk => {
      peer.buffer = Buffer.concat([peer.buffer,chunk]);
      while (peer.buffer.length) {
        const end = peer.buffer.indexOf(10); if (end < 0) { if (peer.buffer.length > BRIDGE_LIMITS.requestBytes) { this.recordDenial(peer,'unknown',errorResponse(randomUUID(),new ApplicationError('TOO_LARGE','通道输入超过预算'))); socket.destroy(); } return; }
        if (end > BRIDGE_LIMITS.requestBytes || peer.inFlight >= 32) { this.recordDenial(peer,'unknown',errorResponse(randomUUID(),new ApplicationError(end > BRIDGE_LIMITS.requestBytes?'TOO_LARGE':'RESOURCE_BUSY','通道输入超过预算'))); socket.destroy(); return; }
        const bytes = peer.buffer.subarray(0,end); peer.buffer = peer.buffer.subarray(end + 1); peer.inFlight++;
        void this.receive(peer,bytes).then(response => this.send(peer,response),() => socket.destroy()).finally(() => { peer.inFlight--; });
      }
    });
  }
  private send(peer: Peer,response: BridgeResponse): void {
    if (peer.socket.destroyed || this.closed) return;
    let data = JSON.stringify(response); if (Buffer.byteLength(data) > BRIDGE_LIMITS.responseBytes) data = JSON.stringify(errorResponse(response.id,new ApplicationError('TOO_LARGE','通道响应超过预算，请使用分页或有界资源')));
    if (peer.socket.writableLength + Buffer.byteLength(data) > 4 * BRIDGE_LIMITS.responseBytes) { peer.socket.destroy(); return; } peer.socket.write(data + '\n');
  }
  private authenticate(peer: Peer,token: string): Binding {
    const binding = this.bindings.get(digest(token));
    if (this.closed || !binding || peer.binding !== binding || binding.revoked || binding.expiresAt <= this.clock()) { this.revokePeer(peer); throw new ApplicationError('AUTH_REQUIRED','本次运行凭证已失效'); }
    this.checkBinding(peer,binding); return binding;
  }
  private checkBinding(peer: Peer,binding: Binding): void {
    if (this.closed || binding.revoked || peer.binding !== binding || this.bindings.get(binding.digest) !== binding || binding.expiresAt <= this.clock()) throw new ApplicationError('AUTH_REQUIRED','本次运行凭证已失效');
    if(!binding.ready)throw new ApplicationError('AUTH_REQUIRED','桥认证尚未完成');
    try{binding.authorize?.();}catch(error){this.revokePeer(peer);throw error;}
    this.runs.assertBridge(binding.runId,binding.bridgeId);
  }
  private recordDenial(peer:Peer,method:string,response:BridgeResponse):BridgeResponse {
    if(response.status!=='error')return response;
    // Only fixed protocol classifications and server-owned identities cross this boundary.
    // Never persist caller IDs, token digests, provider error text or arguments.
    const codes=['INVALID_INPUT','AUTH_REQUIRED','SCOPE_DENIED','TOO_LARGE','RESOURCE_BUSY','RESOURCE_STATE_CHANGED','CAPABILITY_UNAVAILABLE'];
    const code=codes.includes(response.error.code)?response.error.code:'CAPABILITY_UNAVAILABLE';
    const binding=peer.binding?.ready?peer.binding:undefined,auditId=randomUUID();
    try{
      this.runs.store.sqlite.prepare('INSERT INTO capability_broker_denials(audit_id,host_generation,run_id,bridge_id,method,error_code,observed_at) VALUES(?,?,?,?,?,?,?)').run(auditId,this.hostGeneration,binding?.runId??null,binding?.bridgeId??null,method,code,new Date(this.clock()).toISOString());
      response.auditId=auditId;
    }catch{response.auditUnavailable=true;}
    return response;
  }
  private async listTools(id: string, runId: string): Promise<BridgeResponse> {
    const value = await this.tools.list(runId);
    const response = { schema: 1, id, status: 'ok', value } as const;
    if (boundedJson(response)) return response;
    // MCP output schemas are optional discovery metadata. The tool service
    // still validates each browser tool result against its stored contract.
    const tools = value.tools.map(tool => {
      if (!tool.name.startsWith('smartdd_browser_')) return tool;
      const { outputSchema: _outputSchema, ...entry } = tool;
      return entry;
    });
    const compact = { ...response, value: { ...value, tools } };
    if (!boundedJson(compact)) throw new ApplicationError('TOO_LARGE', '工具目录超过应用通道的结构预算');
    return compact;
  }
  private async receive(peer: Peer,bytes: Buffer): Promise<BridgeResponse> {
    let id: string = randomUUID(), method='unknown';
    try {
      let input: unknown;
      try { input = JSON.parse(bytes.toString('utf8')); }
      catch { throw new ApplicationError('INVALID_INPUT','通道JSON格式无效'); }
      if (input && typeof input === 'object' && 'id' in input && typeof input.id === 'string' && /^[a-f0-9-]{36}$/.test(input.id)) id = input.id;
      if(input&&typeof input==='object'&&'method' in input&&typeof input.method==='string'){
        if(input.method==='bridge/bootstrap')method='exchange';
        else if(['exchange','renew','tools/list','tools/call','cancel'].includes(input.method))method=input.method;
      }
      if (!boundedJson(input)) throw new ApplicationError('INVALID_INPUT','通道JSON结构超过预算');
      const parsed = brokerRequestSchema.safeParse(input); if (!parsed.success) throw new ApplicationError('INVALID_INPUT','通道请求包含未允许字段或格式无效');
      const request = parsed.data; id = request.id;
      if (request.method === 'bridge/bootstrap') return await this.provisionCodexPeer(peer,request);
      if (request.method === 'exchange') return await this.exchange(peer,request);
      const binding = this.authenticate(peer,request.token);
      if (request.method === 'renew') { this.bindings.delete(binding.digest); const token = randomBytes(32).toString('hex'); binding.digest = digest(token); binding.expiresAt = this.clock() + Math.min(900000,Math.max(1,this.options.tokenTtlMs ?? 900000)); this.bindings.set(binding.digest,binding); return { schema: 1,id,status: 'ok',value: { token,expiresAt: binding.expiresAt,hostGeneration: this.hostGeneration } }; }
      if (request.method === 'cancel') { const current = peer.controllers.get(request.targetId); current?.abort(); return { schema: 1,id,status: 'ok',value: { cancellationRequested: !!current } }; }
      const controller = peer.controllers.get(id) ?? new AbortController(); peer.controllers.set(id,controller);
      try {
        const response: BridgeResponse = request.method === 'tools/list' ? await this.listTools(id,binding.runId) : await this.tools.call(binding.runId,id,request.call,controller.signal);
        try { this.checkBinding(peer,binding); }
        catch (error) { const denied = errorResponse(id,error); if (denied.status === 'error' && response.operationId) { denied.operationId = response.operationId; denied.error.effectState = response.status === 'error' ? response.error.effectState : response.effectState ?? 'unknown'; denied.error.nextAction = '查看此operationId关联的已有业务记录，不要重复提交'; } return this.recordDenial(peer,method,denied); }
        return response.status==='error'&&['AUTH_REQUIRED','SCOPE_DENIED','INVALID_INPUT'].includes(response.error.code)?this.recordDenial(peer,method,response):response;
      } finally { peer.controllers.delete(id); }
    } catch (error) { return this.recordDenial(peer,method,errorResponse(id,error)); }
  }
  private async exchange(peer: Peer,request: Extract<BridgeRequest,{ method: 'exchange' }>): Promise<BridgeResponse> {
    if (peer.binding) throw new ApplicationError('AUTH_REQUIRED','此连接已消费过启动票据');
    const hash = digest(request.secret), ticket = this.tickets.get(hash);
    if (!ticket || ticket.runId !== request.runId || ticket.bridge.processId !== request.bridgeId || ticket.expiresAt <= this.clock()) { if (ticket && ticket.expiresAt <= this.clock()) { this.tickets.delete(hash); this.cleanupTicket(ticket); this.finishHandshake(ticket.runId,ticket.bridge.processId,false); } throw new ApplicationError('AUTH_REQUIRED','一次性运行票据无效或已消费'); }
    if(ticket.claiming)throw new ApplicationError('AUTH_REQUIRED','此启动票据正在核验');ticket.claiming=true;let policyDenied=false;const authorize=()=>{try{ticket.authorize?.();}catch(error){policyDenied=true;throw error;}};
    try{authorize();await this.options.attachPeer?.(peer.socket,ticket.runId,ticket.bridge);authorize();if(this.closed||peer.socket.destroyed||this.tickets.get(hash)!==ticket||ticket.expiresAt<=this.clock())throw new ApplicationError('AUTH_REQUIRED','启动核验期间票据已撤销或失效');this.runs.assertBridge(ticket.runId,ticket.bridge.processId);this.tickets.delete(hash);this.cleanupTicket(ticket);}catch(error){if(policyDenied)try{await this.options.rejectedPeer?.(peer.socket,ticket.runId,ticket.bridge);}catch{/* Unknown identity retains its startup reservation, never authority. */}if(policyDenied){this.tickets.delete(hash);this.cleanupTicket(ticket);this.finishHandshake(ticket.runId,ticket.bridge.processId,false);}if(policyDenied||this.closed||this.tickets.get(hash)!==ticket||ticket.expiresAt<=this.clock())try{this.options.rejectedReplacement?.(ticket.runId,ticket.bridge.processId);}catch{/* A rejected handshake never gains authorization. */}throw error;}finally{ticket.claiming=false;}
    const token = randomBytes(32).toString('hex'), binding: Binding = { runId: ticket.runId,bridgeId: ticket.bridge.processId,digest: digest(token),expiresAt: this.clock() + Math.min(900000,Math.max(1,this.options.tokenTtlMs ?? 900000)),revoked: false,ready:false,authorize:ticket.authorize };
    peer.binding = binding; this.bindings.set(binding.digest,binding); peer.socket.setTimeout(0);
    if(this.options.attachPeer&&this.options.authenticated)try{await this.options.authenticated(ticket.runId,ticket.bridge.processId);}catch{/* Missing diagnostic evidence does not grant authority or block the Agent. */}
    binding.ready=true;
    try{this.checkBinding(peer,binding);}catch(error){this.revokePeer(peer);this.finishHandshake(ticket.runId,ticket.bridge.processId,false);try{this.options.rejectedReplacement?.(ticket.runId,ticket.bridge.processId);}catch{/* Never revive rejected credentials. */}throw error;}
    this.finishHandshake(ticket.runId,ticket.bridge.processId,true);
    return { schema: 1,id: request.id,status: 'ok',value: { token,expiresAt: binding.expiresAt,hostGeneration: this.hostGeneration } };
  }
  hasAuthenticated(runId:string):boolean{for(const peer of this.peers)if(peer.binding?.runId===runId&&!peer.socket.destroyed)try{this.checkBinding(peer,peer.binding);return true;}catch{/* stale is not connected */}return false;}
  private revokePeer(peer: Peer): void { if (peer.binding) { peer.binding.revoked = true; this.bindings.delete(peer.binding.digest); } for (const controller of peer.controllers.values()) controller.abort(); }
  revokeRun(runId: string): void { this.codexProjections.get(runId)?.retire(); for(const waiter of this.handshakeWaiters)if(waiter.runId===runId)waiter.finish(false); for (const peer of this.peers) if (peer.binding?.runId === runId) { this.revokePeer(peer); peer.socket.destroy(); } for (const [hash,ticket] of this.tickets) if (ticket.runId === runId) { this.tickets.delete(hash); if (this.cleanupTicket(ticket)) this.releaseUnclaimed(ticket); } this.tools.clearMemory(runId); }
  async close(): Promise<void> {
    if (this.closed) return; this.closed = true;
    for(const launch of this.codexProjections.values())launch.retire();
    for(const waiter of this.handshakeWaiters)waiter.finish(false);
    for (const peer of this.peers) { this.revokePeer(peer); peer.socket.destroy(); } for (const ticket of this.tickets.values()) this.cleanupTicket(ticket); this.tickets.clear(); this.bindings.clear();
    if (this.server) { const server = this.server; this.server = undefined; await new Promise<void>(resolve => { try { server.close(() => resolve()); } catch { resolve(); } }); }
    try { const path = join(this.directory,'broker.sock'), stat = lstatSync(path); if (this.socketIdentity && stat.dev === this.socketIdentity.dev && stat.ino === this.socketIdentity.ino && stat.isSocket()) unlinkSync(path); } catch { /* Node normally unlinks its listening socket. */ }
    await Promise.allSettled([...this.expiredReservations]);
    try { const launcher=this.codexLauncher;if(launcher){verifyCodexFile(launcher.path,codexHostBridgeLauncherSource,launcher.identity);unlinkSync(launcher.path);} }catch{/* No current launcher to remove. */}
    if (this.directory) try { rmdirSync(this.directory); } catch { /* Never recursively delete unknown contents. */ }
  }
}
