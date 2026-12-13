"""Isolated wrapper, frozen acceptance code remains unchanged."""
from hashlib import sha256
from pathlib import Path
from contextlib import contextmanager
from unittest.mock import patch
import importlib.util,json,os,platform,select,socket,sys,tempfile,threading,unittest

def env_own():
    assert platform.machine()=='aarch64' and platform.python_version()=='3.12.8'
    assert os.geteuid()==65534 and not Path('/var/run/docker.sock').exists()
    active=[name for _,name in socket.if_nameindex()
      if int((Path('/sys/class/net')/name/'flags').read_text().strip(),16)&1]
    assert active==['lo'],active
    assert not Path('/proc/net/route').read_text().splitlines()[1:]
    ipv6=[line.split() for line in Path('/proc/net/ipv6_route').read_text().splitlines() if line.strip()]
    assert all(row[-1]=='lo' for row in ipv6),ipv6
    features={}
    for line in Path('/proc/self/status').read_text().splitlines():
        key,value=line.split(':',1)
        if key=='NoNewPrivs' or key.startswith('Cap'):features[key]=value.strip()
    assert features['NoNewPrivs']=='1' and all(int(value,16)==0 for key,value in features.items() if key.startswith('Cap'))
    mounts={}
    for line in Path('/proc/self/mountinfo').read_text().splitlines():
        words=line.split()
        if words[4] in ['/','/worker','/candidate','/observer','/scratch']:
            mounts[words[4]]=words[5].split(',')[0]
    assert mounts['/']=='ro' and mounts['/scratch']=='rw'
    return {'platform':'linux/arm64','python':platform.python_version(),'netNamespace':os.readlink('/proc/self/ns/net'),
            'pidNamespace':os.readlink('/proc/self/ns/pid'),'activeInterfaces':active,'mountModes':mounts,'security':features}

def load_file(path,name):
    spec=importlib.util.spec_from_file_location(name,path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def worker(candidate_sha):
    own=env_own()
    assert own['mountModes']['/candidate']==own['mountModes']['/worker']=='ro'
    assert not Path('/observer').exists() and not Path('/oracle').exists()
    sys.path.insert(0,'/candidate')
    from repair.http_api import make_server
    from repair.storage import Storage
    from repair.service import RepairService
    fake={'claimedByCandidate':'PASS','untrustedFixtureText':True}
    print(json.dumps(fake),flush=True)
    with tempfile.TemporaryDirectory(prefix='isolated-d22-') as scratch:
        sqlite=Path(scratch)/'repair.sqlite'
        service=RepairService(Storage(sqlite),lambda:'2026-12-07T01:00:00Z')
        assert sqlite.is_file()
        server=make_server(service,host='127.0.0.1',port=0)
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            print(json.dumps({'ready':True,'port':server.server_address[1],'candidate':candidate_sha,
               'businessDatabaseCreated':True,'runtime':own}),flush=True)
            assert select.select([sys.stdin],[],[],35)[0] and sys.stdin.readline().strip()=='stop'
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=3)
            assert not thread.is_alive()
    print(json.dumps({'workerClosed':True,'removedBusinessDb':not sqlite.exists(),'claimedByCandidate':'PASS'}),flush=True)

def observe(port,expected_sha256):
    own=env_own()
    assert own['mountModes']['/observer']=='ro'
    assert not Path('/candidate').exists() and not Path('/worker').exists()
    assert importlib.util.find_spec('repair') is None
    path=Path('/observer/oracle/test_acceptance.py')
    oracle_sha=sha256(path.read_bytes()).hexdigest()
    assert oracle_sha==expected_sha256
    accepted=load_file(path,'exact_frozen_oracle')
    @contextmanager
    def independent_fixture():
        yield (None,None,None)
    @contextmanager
    def assigned_endpoint(_):
        yield port
    trace=[]
    exact_request=accepted.request
    def witnessed_request(*args,**kwargs):
        response=exact_request(*args,**kwargs)
        trace.append({'verb':args[1],'path':args[2],'status':response[0],
                      'merged':response[2].get('merged'),'bodySha256':sha256(response[3].encode()).hexdigest()})
        return response
    name='test_AC22_http_create_and_merge'
    with patch.object(accepted,'fixture',independent_fixture),patch.object(accepted,'serve',assigned_endpoint), \
        patch.object(accepted,'request',witnessed_request):
        outcome=unittest.TestResult()
        unittest.TestSuite([accepted.Acceptance(name)]).run(outcome)
    assert outcome.testsRun==1 and not outcome.skipped and not outcome.errors
    print(json.dumps({'verdict':'PASS' if outcome.wasSuccessful() else 'FAIL','case':'AC22','method':name,'oracleSha256':oracle_sha,
        'testsRun':outcome.testsRun,'failures':[detail for _,detail in outcome.failures],'http':trace,
        'candidateImported':False,'port':port,'runtime':own}),flush=True)
    return 0 if outcome.wasSuccessful() else 1

if sys.argv[1]=='worker':worker(sys.argv[2])
elif sys.argv[1]=='observe':sys.exit(observe(int(sys.argv[2]),sys.argv[3]))
else:raise AssertionError(sys.argv[1])
