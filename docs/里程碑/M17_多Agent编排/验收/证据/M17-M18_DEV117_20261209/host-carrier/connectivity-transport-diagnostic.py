"""One independent unauthenticated fixed-origin non-generation transport check.
No original POST replay, no API path/body, no credentials or response body.
A result cannot settle the original unknown request.
"""
import datetime,os,pathlib,subprocess,time,json
p=pathlib.Path('/private/tmp/willyou-dev117-native-contract.WftDEX')
start=time.monotonic(); ts=datetime.datetime.now(datetime.timezone.utc).isoformat()
env={k:os.environ[k] for k in ('HTTP_PROXY','HTTPS_PROXY','NO_PROXY','http_proxy','https_proxy','no_proxy') if k in os.environ}; env.update(PATH='/usr/bin:/bin:/usr/sbin:/sbin',HOME=str(p/'unused-magpie-first-listener/relay-home'))
try:
 q=subprocess.run(['/usr/bin/curl','--disable','--head','--silent','--show-error','--connect-timeout','8','--max-time','20','--output','/dev/null','--write-out','%{http_code}\n%{time_connect}\n%{time_appconnect}\n%{time_starttransfer}\n','https://rjmodel.rjupc.com/'],env=env,capture_output=True,text=True,timeout=23)
 lines=q.stdout.strip().splitlines(); assert len(lines)==4 and lines[0].isdigit(); out={'exitCode':q.returncode,'httpStatus':int(lines[0]) or None,'connectSeconds':float(lines[1]),'tlsSeconds':float(lines[2]),'firstByteSeconds':float(lines[3])}
except subprocess.TimeoutExpired: out={'exitCode':None,'httpStatus':None,'timeout':True}
out.update(schema=1,method='HEAD',origin='https://rjmodel.rjupc.com',path='/',authenticated=False,modelGenerationRequests=0,bodySent=False,rawHeadersOrDiagnosticArchived=False,originalUnknownSettled=False,startedAt=ts,elapsedSeconds=round(time.monotonic()-start,3))
pout=p/'transport-head-diagnostic.json';fd=os.open(pout,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
with os.fdopen(fd,'w') as f:json.dump(out,f,indent=2);f.write('\n')
print(json.dumps(out))
