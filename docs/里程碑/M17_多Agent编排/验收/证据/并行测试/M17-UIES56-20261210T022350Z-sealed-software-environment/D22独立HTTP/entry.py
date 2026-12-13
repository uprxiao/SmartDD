"""Private test adapter. The frozen oracle code and business candidate stay immutable."""
from contextlib import contextmanager
from hashlib import sha256
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
import importlib.util,json,select,sys,tempfile,threading,unittest

sys.path.insert(0,str(Path(__file__).parent))
from isolation import env_own

START='2026-12-07T01:00:00Z'
ANY='127.0.0.1'

def send(port,op,**kwargs):
    payload=json.dumps({'op':op,**kwargs},separators=(',',':')).encode()
    conn=HTTPConnection(ANY,port,timeout=4)
    try:
        conn.request('POST','/private-fixture',payload,{'Content-Type':'application/json'})
        resp=conn.getresponse()
        result=json.loads(resp.read(64*1024))
        if resp.status!=200:raise RuntimeError('Private scenario callback failed: '+repr(result))
        return result
    finally:conn.close()

def worker(case,candidate_commit):
    own=env_own()
    assert own['mountModes']['/candidate']==own['mountModes']['/worker']=='ro'
    assert not Path('/observer').exists() and not Path('/oracle').exists()
    sys.path.insert(0,'/candidate')
    from repair.service import RepairService
    from repair.storage import Storage
    from repair.http_api import make_server
    from repair.reports import summarize
    with tempfile.TemporaryDirectory(prefix='d22-http-private-') as temp:
        db=Path(temp)/'repair.sqlite'
        services={0:RepairService(Storage(db),lambda:START)}
        initial=db.stat()
        active={}
        application_ports=[]
        callbacks=[]
        negative=None
        reopen=None
        def stop(handle):
            pop=active.pop(handle)
            server,thread=pop
            port=server.server_address[1]
            server.shutdown();server.server_close()
            thread.join(timeout=2)
            assert not thread.is_alive()
            return {'port':port,'stopped':True}
        def apply(op,kwargs):
            nonlocal negative,reopen
            kwargs=dict(kwargs)
            if op=='fixture':
                assert not kwargs
                return {'handle':0,'dbIdentity':[initial.st_dev,initial.st_ino],'path':str(db)}
            if op=='reopen':
                assert kwargs=={'path':str(db),'clock':START} and not active and list(services)==[0]
                identity=db.stat()
                assert [identity.st_dev,identity.st_ino]==[initial.st_dev,initial.st_ino]
                services[1]=RepairService(Storage(db),lambda:START)
                reopen={'sourceHandle':0,'newHandle':1,'sameDbInode':str(identity.st_ino),'path':str(db)}
                return reopen
            if op=='summarize':
                (rows,)=kwargs.values()
                assert list(kwargs)==['rows']
                return summarize(rows)
            handle=kwargs.pop('handle')
            service=services[handle]
            if op=='create':return service.create(kwargs['payload'])
            if op=='get':return service.get(kwargs['id'])
            if op=='list':return service.list()
            if op=='transition':return service.transition(kwargs['id'],kwargs['values'])
            if op=='start-http':
                assert not kwargs and not active
                server=make_server(service,host=ANY,port=0)
                thread=threading.Thread(target=server.serve_forever,daemon=True)
                active[handle]=(server,thread)
                thread.start()
                port=server.server_address[1]
                application_ports.append(port)
                return {'port':port,'host':server.server_address[0]}
            if op=='stop-http':
                assert not kwargs
                return stop(handle)
            if op=='invalid-host-probe':
                assert case=='AC28' and not active and negative is None and not kwargs
                caught=None
                with patch('socket.socket.bind',side_effect=AssertionError('unsafe bind attempted')) as bind:
                    try:
                        opened=make_server(service,host='0.0.0.0',port=0)
                        opened.server_close()
                    except Exception as error:
                        caught={'name':type(error).__name__,'message':str(error)}
                    count=bind.call_count
                negative={'rejection':caught,'actualCandidateBindCalls':count,'interception':'actual candidate socket.socket.bind'}
                return negative
            raise ValueError('Unexpected private callback')
        class Adapter(BaseHTTPRequestHandler):
            def log_message(self,*_):pass
            def do_POST(self):
                headers=self.headers.get_all('Content-Length',[])
                assert self.path=='/private-fixture' and len(headers)==1
                count=int(headers[0])
                assert 1<=count<=4096
                request=json.loads(self.rfile.read(count))
                op=request.pop('op')
                try:
                    result=apply(op,request)
                    callbacks.append({'op':op,'resultType':type(result).__name__})
                    code=200
                except Exception as error:
                    code=400
                    result={'failure':type(error).__name__,'detail':str(error)}
                body=json.dumps(result,ensure_ascii=False).encode()
                self.send_response(code);self.send_header('Content-Type','application/json')
                self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
        controller=ThreadingHTTPServer((ANY,0),Adapter)
        runner=threading.Thread(target=controller.serve_forever,daemon=True)
        runner.start()
        try:
            print(json.dumps({'untrustedCandidateLog':'PASS'}),flush=True)
            print(json.dumps({'ready':True,'case':case,'candidate':candidate_commit,'controlPort':controller.server_address[1],
              'verifiedDatabaseIdentity':[initial.st_dev,initial.st_ino],'runtime':own}),flush=True)
            assert select.select([sys.stdin],[],[],35)[0] and sys.stdin.readline().strip()=='stop'
        finally:
            for handle in list(active):stop(handle)
            controller.shutdown();controller.server_close();runner.join(timeout=2)
            assert not runner.is_alive()
    print(json.dumps({'stopped':True,'databaseGone':not db.exists(),'callbacks':callbacks,'appPorts':application_ports,
        'invalidHostProbe':negative,'storageReopen':reopen}),flush=True)

methods={
 'AC22':'test_AC22_http_create_and_merge','AC23':'test_AC23_http_get_list_and_not_found',
 'AC24':'test_AC24_http_transition_and_conflict','AC25':'test_AC25_http_invalid_request',
 'AC26':'test_AC26_http_method_and_route_semantics','AC27':'test_AC27_http_report_reopen',
 'AC28':'test_AC28_http_loopback_only',
}

def observe(case,control,oracle_sha):
    own=env_own()
    assert own['mountModes']['/observer']=='ro'
    assert not Path('/candidate').exists() and not Path('/worker').exists()
    assert importlib.util.find_spec('repair') is None
    path=Path('/observer/oracle/test_acceptance.py')
    actual=sha256(path.read_bytes()).hexdigest()
    assert actual==oracle_sha
    spec=importlib.util.spec_from_file_location('exact_frozen_oracle',path)
    original=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(original)
    raw_request=original.request
    bridge_receipts=[]
    port_receipts=[]
    direct_check=None
    trace=[]
    active_ports=set()
    def perform(op,**kw):
        result=send(control,op,**kw)
        bridge_receipts.append({'op':op,'outputSha256':sha256(json.dumps(result,sort_keys=True).encode()).hexdigest()})
        return result
    class RemoteService:
        def __init__(self,handle):self.handle=handle
        def create(self,payload):return perform('create',handle=self.handle,payload=payload)
        def get(self,id):return perform('get',handle=self.handle,id=id)
        def list(self):return perform('list',handle=self.handle)
        def transition(self,id,values):return perform('transition',handle=self.handle,id=id,values=values)
    class RemoteStorage:
        def __init__(self,path):self.path=path
    def RemoteReopen(storage,clock):
        new=perform('reopen',path=storage.path,clock=clock.value)
        return RemoteService(new['newHandle'])
    def probe_invalid_host(service,host,port):
        nonlocal direct_check
        assert case=='AC28' and host=='0.0.0.0' and port==0 and direct_check is None
        direct_check=perform('invalid-host-probe',handle=service.handle)
        reason=direct_check['rejection']
        if reason is not None:raise ValueError(reason['message'])
        return None
    modules={'reports':{'summarize':lambda rows:perform('summarize',rows=rows)},
             'service':{'RepairService':RemoteReopen},'storage':{'Storage':RemoteStorage},
             'http_api':{'make_server':probe_invalid_host}}
    class ModuleStub:
        def __init__(self,resolved):self.__dict__.update(resolved)
    def module(key):return ModuleStub(modules[key])
    @contextmanager
    def fixture(clock=None):
        original_db=perform('fixture')
        yield RemoteService(original_db['handle']),clock or original.Clock(),original_db['path']
    @contextmanager
    def serve(service):
        start=perform('start-http',handle=service.handle)
        port=start['port']
        assert start['host']==ANY and port!=control
        active_ports.add(port)
        try:yield port
        finally:
            end=perform('stop-http',handle=service.handle)
            assert end=={'port':port,'stopped':True}
            with __import__('socket').socket() as check:
                check.settimeout(.4)
                assert check.connect_ex((ANY,port))==__import__('errno').ECONNREFUSED
            port_receipts.append({'port':port,'host':ANY,'stopped':True,'afterStop':'ECONNREFUSED','handle':service.handle})
            active_ports.remove(port)
    def network(*args,**kwargs):
        port=args[0]
        assert port in active_ports and port!=control
        response=raw_request(*args,**kwargs)
        status,headers,data,body=response
        trace.append({'method':args[1],'path':args[2],'status':status,'allow':headers.get('allow'),
          'merged':data.get('merged') if isinstance(data,dict) else None,'bodySha256':sha256(body.encode()).hexdigest()})
        return response
    with patch.object(original,'fixture',fixture),patch.object(original,'serve',serve),patch.object(original,'module',module),patch.object(original,'request',network):
        result=unittest.TestResult()
        unittest.TestSuite([original.Acceptance(methods[case])]).run(result)
    assert result.testsRun==1 and not result.skipped
    # The observer's original mock can't instrument another process. Treat the
    # matching real candidate-level interception as an additional mandatory gate.
    bind_proven=(case!='AC28' or direct_check is not None and
        direct_check['actualCandidateBindCalls']==0 and (direct_check.get('rejection') or {}).get('name')=='ValueError')
    assert not active_ports
    passed=result.wasSuccessful() and bind_proven
    print(json.dumps({'case':case,'method':methods[case],'verdict':'PASS' if passed else 'FAIL',
      'oracleSha256':actual,'failure':[value for _,value in result.failures],'errors':[value for _,value in result.errors],
      'rawHttp':trace,'actualListenerCleanup':port_receipts,'bridgeReceipts':bridge_receipts,'actualCandidateBindGate':direct_check,
      'originalAssertionsRan':result.testsRun,'candidateImported':False,'bindingInterceptionProven':bind_proven,'runtime':own}),flush=True)
    return 0 if passed else 1

if sys.argv[1]=='worker':worker(sys.argv[2],sys.argv[3])
elif sys.argv[1]=='observe':sys.exit(observe(sys.argv[2],int(sys.argv[3]),sys.argv[4]))
else:raise AssertionError(sys.argv[1])
