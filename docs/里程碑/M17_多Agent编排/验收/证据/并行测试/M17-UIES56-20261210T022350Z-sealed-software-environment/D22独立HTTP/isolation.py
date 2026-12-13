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
