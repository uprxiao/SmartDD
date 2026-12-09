import sys,json,os,http.client
port=int(os.environ["WY_FIXTURE_PORT"])
auth=os.environ["WY_FIXTURE_AUTH"]
tools=[
 {"name":"wy_work_context","description":"Read the current authorized synthetic work contract, including its version and input reference. Always do this first for each REVIEW.","inputSchema":{"type":"object","properties":{},"additionalProperties":False}},
 {"name":"wy_work_input","description":"Read the exact required synthetic input from the current contract. Response includes base64 raw bytes; decode them mentally (simple ASCII digit).","inputSchema":{"type":"object","properties":{"ref":{"type":"string"},"offset":{"type":"integer","minimum":0}},"required":["ref"],"additionalProperties":False}},
 {"name":"wy_work_submit_fixture","description":"Submit your independent synthetic verdict after reading the current contract and all input. The host checks exact current revision, real read receipts, role code and numerical verdict. No external changes.","inputSchema":{"type":"object","properties":{"contract_ref":{"type":"string"},"role_code":{"type":"string"},"delta":{"type":"integer"},"verdict":{"enum":["match","mismatch"]}},"required":["contract_ref","role_code","delta","verdict"],"additionalProperties":False}},
]
def handle(msg):
 m=msg.get("method")
 p=msg.get("params") or {}
 if m=="initialize":return {"protocolVersion":p.get("protocolVersion","2024-11-05"),"capabilities":{"tools":{}},"serverInfo":{"name":"willyou-isolated-receipt-fixture","version":"1.0"}}
 if m=="tools/list":return {"tools":tools}
 if m=="ping":return {}
 if m=="tools/call":
  if p.get("name") not in [t["name"] for t in tools]:return {"isError":True,"content":[{"type":"text","text":"Unknown fixture tool"}]}
  c=http.client.HTTPConnection("127.0.0.1",port,timeout=7)
  try:
   b=json.dumps({"tool":p["name"],"args":p.get("arguments",{})}).encode()
   c.request("POST","/fixture-operation",body=b,headers={"Authorization":"Bearer "+auth,"Content-Type":"application/json"})
   r=c.getresponse(); v=r.read(262144).decode()
   return {"content":[{"type":"text","text":v}],"isError":r.status!=200}
  finally:c.close()
 raise ValueError("Unsupported fixture method")
for line in sys.stdin:
 try:
  msg=json.loads(line)
  if "id" not in msg:continue
  try:res={"jsonrpc":"2.0","id":msg["id"],"result":handle(msg)}
  except Exception as e:res={"jsonrpc":"2.0","id":msg["id"],"error":{"code":-32603,"message":"Fixture operation unavailable: "+type(e).__name__}}
  print(json.dumps(res,separators=(",",":")),flush=True)
 except Exception:pass
