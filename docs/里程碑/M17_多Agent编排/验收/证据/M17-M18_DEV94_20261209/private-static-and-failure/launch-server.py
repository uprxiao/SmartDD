#!/usr/bin/env python3
"""Explicit future own fixed endpoint launch under its separate OS policy. Never auto-start.
Caller owns this process lifetime/endpoint and must separately verify exact clean exit."""
from pathlib import Path
import os,json,subprocess,hashlib
r=Path(__file__).resolve().parent;assert r==Path('/private/tmp/willyou-a066-dev87-client-estimate-static.6dtbCr')
assert os.environ.get('A066_SERVER_CONTROLLER_APPROVED')=='DEV87-A066-own-loopback-48683-no-external'
m=json.loads((r/'static-manifest.json').read_text());a=json.loads((r/'static-validation.json').read_text());sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
for name in ('server.sb','endpoint.mjs','static-manifest.json'):assert sha(r/name)==a['artifactSHA256'][name]
assert sha(Path(m['paths']['node']))==m['binarySHA256']['node'];assert not (r/'evidence/server/server-live.json').exists()
env={'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(r/'server-home'),'TMPDIR':str(r/'server-tmp'),'LANG':'en_US.UTF-8','TZ':'Asia/Singapore','A066_LOCAL_SERVER_APPROVED':'DEV87-A066-own-loopback-48683-no-external'}
# Fixed exclusive bind; if port already held, actual bind fails. Do not contact
# or terminate an existing holder. No fallback/no alternate port/no proxy.
p=subprocess.run(['/usr/bin/sandbox-exec','-f',str(r/'server.sb'),m['paths']['node'],str(r/'endpoint.mjs'),'--serve'],cwd=r,env=env,timeout=135)
raise SystemExit(p.returncode)
