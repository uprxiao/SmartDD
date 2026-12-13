import hashlib
import importlib.util
import json
import os
import pathlib
import sys
import sysconfig
import time

required = ('sqlite3','http','http.client','http.server','ssl','socket','unittest')
extensions = ('_sqlite3','_ssl','_socket')
modules = {}
errors = {}
for name in required+extensions:
    try:
        m=importlib.import_module(name)
        path=m.__spec__.origin
        modules[name]={'origin':path,'realpath':os.path.realpath(path) if path and os.path.isabs(path) else path,
                       'cached':getattr(m,'__cached__',None)}
    except Exception as exc:
        errors[name]={'class':type(exc).__name__,'message':str(exc)}

flags={name:getattr(sys.flags,name,None) for name in
       ('isolated','dont_write_bytecode','no_user_site','ignore_environment','safe_path','no_site')}
expected_env=['HOME','LANG','LC_ALL','PATH','TMPDIR','__CF_USER_TEXT_ENCODING']
trap_present=['PYTHONHOME','PYTHONPATH','PYTHONUSERBASE']
stdlib=os.path.realpath(sysconfig.get_path('stdlib'))
expected_stdlib=os.path.join(os.path.dirname(os.path.dirname(os.path.realpath(sys.executable))), "lib", "python3.13")
assert stdlib == expected_stdlib, (stdlib, expected_stdlib)
assert flags["no_site"] == flags["safe_path"] == 1
platstdlib=os.path.realpath(sysconfig.get_path('platstdlib'))
assert flags['isolated']==flags['dont_write_bytecode']==flags['ignore_environment']==flags['no_user_site']==1
assert set(os.environ).issubset(expected_env+trap_present)
for p in sys.path:
    assert p not in ('',os.getcwd(),str(pathlib.Path(__file__).parent))
    assert not os.path.realpath(p).startswith(os.environ['HOME']+'/')
    assert not os.path.realpath(p).startswith(os.path.realpath(os.environ['TMPDIR'])+'/')
trap=importlib.util.find_spec('willyou_isolation_marker')
assert trap is None
smoke={}
if not errors:
    import sqlite3,http.client,http.server,ssl,socket,unittest
    with sqlite3.connect(':memory:') as db:
        sqlite=db.execute('select 3 * 7').fetchone()[0]
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    assert ctx.verify_mode==ssl.CERT_REQUIRED and ctx.check_hostname
    a,b=socket.socketpair()
    with a,b:
        a.sendall(b'local only')
        local=b.recv(64)
    class Exact(unittest.TestCase):
        def runTest(self):
            self.assertEqual(sqlite,21)
            self.assertEqual(local,b'local only')
            self.assertEqual(http.client.responses[200],'OK')
            self.assertTrue(issubclass(http.server.ThreadingHTTPServer,http.server.HTTPServer))
    smoke_result=Exact().run()
    assert smoke_result.wasSuccessful() and smoke_result.testsRun==1
    smoke={'sqliteRuntime':sqlite3.sqlite_version,'sqliteInMemory':True,'httpStandardTypes':True,
           'sslLibrary':ssl.OPENSSL_VERSION,'sslClientContext':True,'socketPairLocal':True,'unittestPassed':True,'networkConnectAttempts':0}
paths=[{'text':p,'realpath':os.path.realpath(p),'exists':os.path.exists(p)} for p in sys.path]
loaded={}
for name,m in sorted(sys.modules.items()):
    if name=='__main__' or m is None: continue
    p=getattr(m,'__file__',None)
    if p and os.path.isabs(p): loaded[name]=os.path.realpath(p)
site_effects={n:loaded[n] for n in ('site','sitecustomize','usercustomize') if n in loaded}
assert not site_effects, site_effects
outside={name:path for name,path in loaded.items() if os.path.commonpath([path,stdlib])!=stdlib and os.path.commonpath([path,platstdlib])!=platstdlib}
assert not outside, outside
observed_images=[]
observer_error=None
try:
    # Read-only dyld introspection adds its own ctypes and libc runtime.
    # Late observer-only modules are excluded from the product import list.
    import ctypes
    dylib=ctypes.CDLL(None)
    count=dylib._dyld_image_count
    count.restype=ctypes.c_uint32
    get_name=dylib._dyld_get_image_name
    get_name.argtypes=(ctypes.c_uint32,)
    get_name.restype=ctypes.c_char_p
    for i in range(count()):
        found=get_name(i)
        if found:observed_images.append(os.fsdecode(found))
except Exception as exc:
    observer_error={'class':type(exc).__name__,'message':str(exc)}
print(json.dumps({'argv':sys.orig_argv if hasattr(sys,'orig_argv') else sys.argv,'version':sys.version,
  'versionInfo':list(sys.version_info),'platform':sys.platform,'machine':os.uname().machine,
  'exactExecutable':sys.executable,'realExecutable':os.path.realpath(sys.executable),'prefix':sys.prefix,'basePrefix':sys.base_prefix,
  'environmentKeys':sorted(os.environ),'cwd':os.getcwd(),'home':os.environ['HOME'],'tmp':os.environ['TMPDIR'],'flags':flags,
  'stdlib':stdlib,'platstdlib':platstdlib,'moduleOrigins':modules,'importErrors':errors,
  'paths':paths,'outsideStdlib':outside,'siteEffects':site_effects,'loadedStdlibCount':len(loaded)-len(outside),
  'localSmokes':smoke,'trapVisible':False,'systemDyldImageCount':sum(x.startswith(('/usr/lib/','/System/')) for x in observed_images),
  'nonSystemDyldImagesWithObserver':[x for x in observed_images if not x.startswith(('/usr/lib/','/System/'))],
  'dyldObserverError':observer_error},ensure_ascii=False,indent=2))
if errors:sys.exit(1)
