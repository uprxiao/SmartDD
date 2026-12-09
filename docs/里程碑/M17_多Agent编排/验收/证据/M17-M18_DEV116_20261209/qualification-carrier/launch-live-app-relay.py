# User-authorized actual provider reference stays only within this exact
# independent relay; actual App stores only its own synthetic local token.
from pathlib import Path
import json,os,shutil,sys
base=Path('/private/tmp/willyou-dev116-native-batch.iBtfBR'); relay,config=map(Path,sys.argv[1:3]); root=config.resolve().parent
cfg=json.loads(config.read_text());assert relay.resolve()==base/'qualification-carrier/qualification-app-relay.mjs' and root==base/'live-app-qualification' and cfg['mode']=='live' and cfg['transport']=='packaged-app'
allowed=('PATH','LANG','TZ','HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy');env={k:os.environ[k] for k in allowed if k in os.environ}
key=os.environ.get('RJMODEL_API_KEY');assert isinstance(key,str) and len(key)>=8;env['RJMODEL_API_KEY']=key;env['HOME']=str(root/'relay-home');env['TMPDIR']=str(root/'relay-tmp')
node=shutil.which('node',path=env.get('PATH'));assert node;os.execve(node,[node,str(relay),str(config)],env)
