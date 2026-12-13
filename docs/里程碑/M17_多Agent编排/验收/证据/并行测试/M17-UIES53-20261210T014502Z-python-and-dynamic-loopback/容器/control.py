import errno,fcntl,json,os,platform,select,socket,struct,sys,threading
from pathlib import Path

def server():
    sock=socket.socket()
    sock.bind(('127.0.0.1',0))
    sock.listen()
    sock.settimeout(1)
    return sock

def identity():
    ifaces=socket.if_nameindex()
    routes=Path('/proc/net/route').read_text().splitlines()[1:]
    assert not any(row.strip() for row in routes),routes
    with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as status_socket:
        addresses=[]
        for index,name in ifaces:
            packet=struct.pack('16s24x',name.encode())
            flags=struct.unpack_from('H',fcntl.ioctl(status_socket,0x8913,packet),16)[0]
            try:
                address=socket.inet_ntoa(fcntl.ioctl(status_socket,0x8915,packet)[20:24])
            except OSError as error:
                assert error.errno==errno.EADDRNOTAVAIL,(name,error)
                address=None
            addresses.append({'index':index,'name':name,'flagsHex':hex(flags),'linkUp':bool(flags&1),'IPv4':address})
    assert [x['name'] for x in addresses if x['linkUp']]==['lo'],addresses
    assert all(x['IPv4']==('127.0.0.1' if x['name']=='lo' else None) for x in addresses),addresses
    v6_addresses=[line.split() for line in Path('/proc/net/if_inet6').read_text().splitlines() if line.strip()]
    v6_routes=[line.split() for line in Path('/proc/net/ipv6_route').read_text().splitlines() if line.strip()]
    assert all(row[-1]=='lo' and row[0]=='0'*31+'1' for row in v6_addresses),v6_addresses
    assert all(row[-1]=='lo' for row in v6_routes),v6_routes
    mount={}
    for line in Path('/proc/self/mountinfo').read_text().splitlines():
        x=line.split()
        if x[4] in ('/','/scratch','/control'):
            mount[x[4]]=x[5].split(',')[0]
    assert mount=={'/':'ro','/control':'ro','/scratch':'rw'},mount
    status={}
    for line in Path('/proc/self/status').read_text().splitlines():
        key,value=line.split(':',1)
        if key.startswith('Cap') or key=='NoNewPrivs':
            status[key]=value.strip()
    assert status['NoNewPrivs']=='1' and all(int(v,16)==0 for k,v in status.items() if k.startswith('Cap'))
    assert os.getuid()==65534 and platform.machine()=='aarch64' and platform.python_version()=='3.12.8'
    return {'pid':os.getpid(),'machine':platform.machine(),'python':platform.python_version(),
            'networkNamespace':os.readlink('/proc/self/ns/net'),'interfaces':addresses,'routes':routes,
            'ipv6Addresses':v6_addresses,'ipv6Routes':v6_routes,
            'uid':os.getuid(),'mount':mount,'security':status}

def sentry(container):
    who=identity() if container else {'pid':os.getpid()}
    with server() as sock:
        print(json.dumps({'who':who,'port':sock.getsockname()[1]}),flush=True)
        accepted=0
        while True:
            ready,_,_=select.select([sys.stdin,sock],[],[],5)
            if sock in ready:
                with sock.accept()[0]:accepted+=1
            if sys.stdin in ready:
                assert sys.stdin.readline().strip()=='stop'
                break
    print(json.dumps({'accepted':accepted,'pid':os.getpid()}),flush=True)

def connect(port,message=None):
    with socket.socket() as sock:
        sock.settimeout(.6)
        try:
            sock.connect(('127.0.0.1',port))
            if message:
                sock.sendall(message)
                return {'ok':True,'reply':sock.recv(16).decode()}
            return {'ok':True}
        except OSError as error:return {'ok':False,'errno':error.errno}

def client(host_port,sib_port):
    who=identity()
    refused={str(port):connect(port) for port in {host_port,sib_port}}
    assert all(result=={'ok':False,'errno':errno.ECONNREFUSED} for result in refused.values())
    with server() as local:
        port=local.getsockname()[1]
        assert port not in {host_port,sib_port}
        observed=[]
        def echo():
            with local.accept()[0] as conn:
                conn.settimeout(.6)
                payload=conn.recv(16)
                observed.append(payload.decode())
                if payload==b'private':conn.sendall(b'ACK')
        thread=threading.Thread(target=echo,daemon=True)
        thread.start()
        positive=connect(port,b'private')
        thread.join(timeout=2)
        assert positive=={'ok':True,'reply':'ACK'} and not thread.is_alive() and observed==['private']
    closed=connect(port)
    assert closed=={'ok':False,'errno':errno.ECONNREFUSED}
    scratch=Path('/scratch/private-control')
    with scratch.open('x') as out:out.write('isolated')
    assert scratch.read_text()=='isolated'
    scratch.unlink()
    print(json.dumps({'who':who,'crossLoopbackProbes':refused,'own':{'port':port,'requestedPort':0,'result':positive,'afterClose':closed},
                      'scratchVerified':True}),flush=True)

mode=sys.argv[1]
if mode=='host':sentry(False)
elif mode=='sibling':sentry(True)
elif mode=='client':client(int(sys.argv[2]),int(sys.argv[3]))
else:raise AssertionError(mode)
