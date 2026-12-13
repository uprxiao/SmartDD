import json
import os
import time
import sys
from pathlib import Path
log=Path(sys.argv[1])
with log.open('a',encoding='utf-8') as handle:
 for line in sys.stdin:
  msg=json.loads(line)
  method=msg.get('method')
  handle.write(json.dumps({'at':time.time_ns()//1000000,'pid':os.getpid(),'method':method})+'\n')
  handle.flush()
  if 'id' not in msg:continue
  if method=='initialize':
   out={'protocolVersion':msg['params']['protocolVersion'],'capabilities':{'tools':{},'resources':{}},'serverInfo':{'name':'willyou-host-fixture','version':'0.1'}}
  elif method=='tools/list':
   out={'tools':[{'name':name,'description':'Return a harmless marker','inputSchema':{'type':'object','properties':{}}} for name in ('wy_work_context','wy_work_input')]}
  elif method=='tools/call':
   assert msg['params']['name'] in ('wy_work_context','wy_work_input')
   out={'content':[{'type':'text','text':'WILLYOU_HOST_LOCAL_MCP_OK'}]}
  elif method=='resources/list':
   out={'resources':[]}
  elif method=='resources/templates/list':
   out={'resourceTemplates':[]}
  elif method=='ping':
   out={}
  else:
   print(json.dumps({'jsonrpc':'2.0','id':msg['id'],'error':{'code':-32601,'message':'unsupported fixture method'}}),flush=True)
   continue
  print(json.dumps({'jsonrpc':'2.0','id':msg['id'],'result':out}),flush=True)
