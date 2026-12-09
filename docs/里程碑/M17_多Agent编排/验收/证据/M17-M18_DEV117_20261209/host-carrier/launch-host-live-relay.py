# Single isolated synthetic-only approved Model Hub carrier. Credential never output or persisted.
import json,os,pathlib,sys,hashlib
root=pathlib.Path('/private/tmp/willyou-dev117-native-contract.WftDEX')
relay=root/'qualification-carrier/qualification-host-relay.mjs'; config=root/'live-host-qualification/config.json'
assert relay.resolve()==relay and config.resolve()==config
assert hashlib.sha256(relay.read_bytes()).hexdigest()==sys.argv[1]
c=json.loads(config.read_text()); assert c['mode']=='live' and c['transport']=='host-integration' and c['approvedContractSha256']=='ea3e1db579ff6fffe8d178ad9089424547b83ba0faa15b4a63427865e6c70eed'
assert not (config.parent/'ready.json').exists()
env={k:os.environ[k] for k in ('LANG','TZ','HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy') if k in os.environ}
key=os.environ.get('RJMODEL_API_KEY'); assert key and len(key)>=8
node='/Users/liubu/.local/bin/node';env.update(RJMODEL_API_KEY=key,PATH='/Users/liubu/.local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',HOME=str(config.parent/'relay-home'),TMPDIR=str(config.parent/'relay-tmp'))
os.execve(node,[node,str(relay),str(config)],env)
