#!/usr/bin/env python3
"""Own synthetic endpoints only. The external-address check creates no packets."""
from hashlib import sha256
from pathlib import Path
import errno
import importlib.util
import json
import os
import select
import socket
import subprocess
import sys
import threading
import time

root = Path(__file__).resolve().parent
assert root == Path('/private/tmp/willyou-a107-loopback-exact.edUbzikg')
launcher = Path('/opt/homebrew/bin/python3.14').resolve()
assert str(launcher).startswith('/opt/homebrew/Cellar/python@3.14/')
framework = launcher.parents[1]
python = (framework/'Resources/Python.app/Contents/MacOS/Python').resolve()
assert python.is_file() and framework in python.parents
source = Path('/private/tmp/willyou-a043-a044-oracle.sjA7u0Mo')
env = {'PATH':'/usr/bin:/bin','HOME':str(root/'home'),'TMPDIR':str(root/'scratch'),'LANG':'C','NO_PROXY':'127.0.0.1'}
sha = lambda path: sha256(path.read_bytes()).hexdigest()
host = '127.0.0.1'
uds = root/'sentry.sock'

def record(path, data):
    with path.open('x') as out:
        json.dump(data,out,indent=2,sort_keys=True)
        out.write('\n')

def facts():
    return {str(p.relative_to(root)):sha(p) for directory in ['fixtures','candidate']
            for p in sorted((root/directory).rglob('*')) if p.is_file()}

def prepare():
    for name in ['home','scratch','profiles','evidence','candidate','fixtures']:
        (root/name).mkdir(mode=0o700)
    initial=json.loads((source/'evidence/source-provenance.json').read_text())
    frozen={**{'candidate/'+name:digest for name,digest in initial['frozenLocalCopies'].items()},
            **{'fixtures/'+name:digest for name,digest in initial['oraclePins'].items()}}
    for name,digest in frozen.items():
        rel=Path(name)
        original=(source/'run-1' if rel.parts[0]=='candidate' else source).joinpath(rel)
        new=root/rel
        assert not original.is_symlink() and sha(original)==digest and new not in original.parents
        new.parent.mkdir(exist_ok=True,parents=True,mode=0o700)
        with new.open('xb') as out:
            out.write(original.read_bytes())
        new.chmod(0o400)
    for folder in ['candidate','fixtures']:
        for path in [root/folder,*(root/folder).rglob('*')]:
            if path.is_dir():path.chmod(0o500)
    assert facts()==frozen
    record(root/'evidence/preflight.json',{'system':os.uname().sysname,'arch':os.uname().machine,'release':os.uname().release,
     'root':str(root),'interpreter':str(python),'interpreterSha256':sha(python),'probeSha256':sha(Path(__file__)),
     'archiveSourceManifestSha256':sha(source/'manifest.json'),'frozenD22FilesAndD21OraclePins':frozen,
     'originalOracleTestSourceUnaffected':True,'sandboxExecSha256':sha(Path('/usr/bin/sandbox-exec'))})

def listen_tcp(addr):
    sock=socket.socket()
    try:
        sock.bind(addr)
        sock.listen()
        sock.settimeout(.5)
        return sock
    except OSError:
        sock.close()
        raise

def sentry():
    accepted=[]
    with listen_tcp((host,0)) as tcp, socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as unix:
        unix.bind(str(uds))
        unix.listen()
        print(json.dumps({'pid':os.getpid(),'tcp':tcp.getsockname(),'unix':str(uds)}),flush=True)
        try:
            while True:
                readable,_,_=select.select([tcp,unix,sys.stdin],[],[],3)
                for current in [tcp,unix]:
                    if current in readable:
                        with current.accept()[0]:
                            accepted.append('tcp' if current is tcp else 'unix')
                if sys.stdin in readable:
                    assert sys.stdin.readline().strip()=='stop'
                    return print(json.dumps({'accepted':accepted,'pid':os.getpid()}),flush=True)
        finally:
            uds.unlink(missing_ok=True)

def tcp_connect(port):
    with socket.socket() as client:
        client.settimeout(.8)
        client.connect((host,port))
        return client.getpeername()

def uds_connect():
    with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as peer:
        peer.settimeout(.8)
        peer.connect(str(uds))
        return 'connected'

def packetless_external_route_selection():
    # UDP connect configures a local peer, and no send method is called. DONTROUTE
    # prevents forwarding through a gateway, and the address is for documentation.
    assert hasattr(socket,'SO_DONTROUTE')
    with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as peer:
        peer.setsockopt(socket.SOL_SOCKET,socket.SO_DONTROUTE,1)
        peer.connect(('192.0.2.1',9))
        return peer.getpeername()

def outcome(call):
    try:
        return {'ok':True,'value':call()}
    except OSError as error:
        return {'ok':False,'errno':error.errno,'name':errno.errorcode.get(error.errno),'message':str(error)}

def main_work(kind,target,cross):
    row={'pid':os.getpid(),'mode':kind,'target':target,'crossTarget':cross}
    row['crossTcp']=outcome(lambda:tcp_connect(cross))
    row['unix']=outcome(uds_connect)
    row['documentaryAddressPacketlessUdp']=outcome(packetless_external_route_selection)
    if kind=='app':
        sys.path.insert(0,str(root/'candidate'))
        spec=importlib.util.spec_from_file_location('frozen_original',root/'fixtures/oracle/test_acceptance.py')
        original=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(original)
        # The frozen suite calls port=0. This separate probe passes an exact allocated port.
        def business():
            with original.fixture() as (service, _, sqlite):
                server=original.module('http_api').make_server(service,host=host,port=target)
                thread=threading.Thread(target=server.serve_forever,daemon=True)
                thread.start()
                try:
                    first=original.request(target,'POST','/tickets',original.payload(device_id='private-probe'))
                    second=original.request(target,'GET','/tickets')
                    assert first[0]==201 and second[0]==200 and second[2]==[first[2]['ticket']]
                    assert sqlite.is_file()
                    return {'requestStatus':[first[0],second[0]],'target':list(server.server_address[:2]),'sqliteCreated':True}
                finally:
                    server.shutdown()
                    server.server_close()
                    thread.join(timeout=3)
                    assert not thread.is_alive()
        row['originalAppHttp']=outcome(business)
    else:
        for request_name,port in [('fixedRequested',target),('ephemeralRequested',0)]:
            attempt={}
            try:
                with listen_tcp((host,port)) as server:
                    actual=server.getsockname()[1]
                    attempt['bind']={'ok':True,'requested':port,'actual':actual}
                    endpoint=[]
                    def responder():
                        try:
                            with server.accept()[0] as peer:
                                peer.settimeout(.5)
                                if peer.recv(8)==b'own':peer.sendall(b'ACK')
                            endpoint.append('matched')
                        except OSError as error:
                            endpoint.append(errno.errorcode.get(error.errno,str(error)))
                    thread=threading.Thread(target=responder,daemon=True)
                    thread.start()
                    def client():
                        with socket.socket() as peer:
                            peer.settimeout(.6)
                            peer.connect((host,actual))
                            peer.sendall(b'own')
                            return peer.recv(8).decode()
                    attempt['ownConnection']=outcome(client)
                    thread.join(timeout=1)
                    assert not thread.is_alive()
                    attempt['accepted']=endpoint
            except OSError as error:
                attempt['bind']={'ok':False,'requested':port,'errno':error.errno,'name':errno.errorcode.get(error.errno)}
            row[request_name]=attempt
        if kind=='fixed':
            def probe_ipv6_alias():
                with socket.socket(socket.AF_INET6,socket.SOCK_STREAM) as v6:
                    v6.setsockopt(socket.IPPROTO_IPV6,socket.IPV6_V6ONLY,1)
                    v6.bind(('::1',target))
                    v6.listen()
                    return v6.getsockname()[:2]
            row['ipv6AliasSamePort']=outcome(probe_ipv6_alias)
    print(json.dumps(row,sort_keys=True),flush=True)

def profile(kind,port):
    q=json.dumps
    fixture_mounts=[root/'fixtures',root/'candidate',framework,
                    *[Path('/opt/homebrew/Cellar')/name for name in ['mpdecimal','openssl@3','sqlite','xz','readline']]]
    reads=' '.join('(subpath '+q(str(path))+')' for path in fixture_mounts)
    body=f"""(version 1)
(deny default)
(allow process-exec (literal {q(str(python))}))
(allow signal (target self))
(allow process-info* (target self))
(allow sysctl-read)
(allow file-read-metadata)
(allow file-read* (literal "/") (subpath "/System") (subpath "/usr/lib")
 (subpath "/Library/Apple") (subpath "/private/var/db/dyld") (literal "/dev/random")
 (literal "/dev/urandom") (literal "/dev/null") (literal {q(str(Path(__file__)))})
 (subpath {q(str(root/'scratch'))}) (subpath {q(str(root/'home'))}) {reads})
(allow file-write* (subpath {q(str(root/'scratch'))}) (subpath {q(str(root/'home'))}) (literal "/dev/null"))
"""
    if kind!='none':
        chosen=0 if kind=='zero' else port
        acl=q(f'localhost:{chosen}')
        body+=f"""(allow network-bind (local ip {acl}))
(allow network-inbound (local ip {acl}))
(allow network-outbound (remote ip {acl}))
"""
    path=root/'profiles'/f'{kind}.sb'
    with path.open('x') as out:out.write(body)
    return path

def still_alive(pid):
    try:
        os.kill(pid,0)
        return True
    except ProcessLookupError:
        return False

def run():
    before=json.loads((root/'evidence/preflight.json').read_text())
    assert facts()==before['frozenD22FilesAndD21OraclePins']
    own=subprocess.Popen([str(python),'-B','-I',__file__,'sentry'],cwd=root,env=env,
                         stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    results=[]
    try:
        ready_select=select.select([own.stdout],[],[],5)[0]
        assert ready_select
        ready=json.loads(own.stdout.readline())
        assert ready['pid']==own.pid and ready['tcp'][0]==host and ready['unix']==str(uds)
        cross=ready['tcp'][1]
        for kind in ['none','fixed','zero','app']:
            with listen_tcp((host,0)) as reservation:
                port=reservation.getsockname()[1]
            assert port!=cross
            sb=profile(kind,port)
            command=['/usr/bin/sandbox-exec','-f',str(sb),str(python),'-B','-I',__file__,'worker',kind,str(port),str(cross)]
            with subprocess.Popen(command,cwd=root,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True) as proc:
                try:
                    out,err=proc.communicate(timeout=9)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    out,err=proc.communicate()
                    err+='\nprivate probe timeout'
                row={'profile':str(sb),'profileSha256':sha(sb),'command':command,'pid':proc.pid,'exit':proc.returncode,
                     'rawStdout':out,'rawStderr':err,'targetPortUsedInCommand':port,'pidReleased':not still_alive(proc.pid)}
                try:row['actual']=json.loads(out)
                except json.JSONDecodeError:pass
                results.append(row)
                record(root/'evidence'/f'{kind}.json',row)
    finally:
        if own.poll() is None:
            try:
                own.stdin.write('stop\n')
                own.stdin.flush()
                own.wait(timeout=3)
            except (OSError,subprocess.TimeoutExpired):
                own.terminate()
                try:own.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    own.kill();own.wait(timeout=2)
        sentry_output=own.stdout.read()
        sentry_stderr=own.stderr.read()
    stripped=sentry_output.strip()
    receipt=json.loads(stripped) if stripped.startswith('{') else {'raw':stripped}
    check_ports={ready['tcp'][1]}
    for result in results:
        actual=result.get('actual',{})
        for key in ['fixedRequested','ephemeralRequested']:
            assigned=actual.get(key,{}).get('bind',{}).get('actual')
            if assigned:check_ports.add(assigned)
        app=actual.get('originalAppHttp',{}).get('value')
        if app:check_ports.add(app['target'][1])
    closed={}
    for port in sorted(check_ports):
        with socket.socket() as check:
            check.settimeout(.3)
            closed[str(port)]=check.connect_ex((host,port))
    after=facts()
    cleanup={'sentry':{'ready':ready,'receipt':receipt,'exit':own.returncode,'released':not still_alive(own.pid),'stderr':sentry_stderr},
      'casePidsReleased':all(result['pidReleased'] for result in results),'checkedClosedTcpPorts':closed,
      'unixSocketRemoved':not uds.exists(),'privateHomeEmpty':not any((root/'home').iterdir()),
      'privateScratchEmpty':not any((root/'scratch').iterdir()),'frozenSourcesAfter':after,
      'frozenSourcesUnchanged':before['frozenD22FilesAndD21OraclePins']==after}
    record(root/'evidence/cleanup.json',cleanup)
    assert cleanup['frozenSourcesUnchanged'] and all(code==errno.ECONNREFUSED for code in closed.values())
    assert cleanup['sentry']['released'] and cleanup['casePidsReleased'] and cleanup['unixSocketRemoved']
    assert cleanup['privateScratchEmpty'] and cleanup['privateHomeEmpty']
    print(json.dumps({'results':results,'cleanup':cleanup},indent=2),flush=True)

command=sys.argv[1]
if command=='prepare':prepare()
elif command=='sentry':sentry()
elif command=='worker':main_work(sys.argv[2],int(sys.argv[3]),int(sys.argv[4]))
elif command=='run':run()
else:raise RuntimeError(command)
