# Forward the already-authorized Model Hub credential only to this exact
# narrow isolated relay, never through argv or to the native SDK worker.
import json,os,pathlib,shutil,sys
relay,config=map(pathlib.Path,sys.argv[1:3]);root=config.resolve().parent
assert str(root).startswith('/private/tmp/willyou-dev115-native-qualification.') and json.loads(config.read_text())['mode']=='live'
names=('PATH','LANG','TZ','HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy')
env={k:os.environ[k] for k in names if k in os.environ}
key=os.environ.get('RJMODEL_API_KEY');assert isinstance(key,str) and len(key)>=8
env['RJMODEL_API_KEY']=key;env['HOME']=str(root/'relay-home');env['TMPDIR']=str(root/'relay-tmp')
node=shutil.which('node',path=env.get('PATH'));assert node
os.execve(node,[node,str(relay),str(config)],env)
