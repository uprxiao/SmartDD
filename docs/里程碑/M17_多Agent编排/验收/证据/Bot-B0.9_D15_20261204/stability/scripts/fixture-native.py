#!/usr/bin/python3
# Local deterministic driver only. No model, network, shell, or untrusted code.
import json, os, sys, time
from pathlib import Path

def emit(value):
    print(json.dumps(value, ensure_ascii=False), flush=True)

native_id = sys.argv[1]
active = None
count = 0
emit({"kind":"ready","nativeId":native_id,"pid":os.getpid(),"cwd":os.getcwd()})
for line in sys.stdin:
    msg = json.loads(line)
    if msg["kind"] == "start":
        if active is not None:
            emit({"kind":"error","request":msg["request"],"error":"busy"})
            continue
        count+=1
        active={"nativeTurnId":f"fixture-{os.getpid()}-{count}","clientInputId":msg["input"]["clientInputId"]}
        emit({"kind":"started","request":msg["request"],**active})
    elif msg["kind"] in ("finish","interrupt"):
        if active is None:
            emit({"kind":"ack","request":msg["request"]})
            continue
        status=msg.get("status","completed") if msg["kind"]=="finish" else "interrupted"
        if "artifact" in msg:
            a=msg["artifact"]
            name=a["filename"]
            # Fixture creates simple local output only in this own authorized cwd.
            if not name.startswith("D15-") or "/" in name or "\\" in name: raise RuntimeError("fixture name denied")
            Path(name).write_text(a["text"],encoding="utf-8")
        emit({"kind":"done","request":msg["request"],**active,"status":status,"text":msg.get("text","interrupted")})
        active=None
    elif msg["kind"] == "close":
        emit({"kind":"ack","request":msg["request"]})
        break
    else:
        emit({"kind":"ack","request":msg["request"]})
