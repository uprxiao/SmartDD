from pathlib import Path
from hashlib import sha256
import json
from datetime import datetime, timezone

root=Path(__file__).resolve().parent
source=root/'progress.json'
raw=source.read_bytes()
progress=json.loads(raw)
current=progress.get('current') or {}
observation={
  'utc':datetime.now(timezone.utc).isoformat(),
  'pid':progress.get('hostPid'),
  'startedAt':progress.get('startedAt'),
  'recordSha256':sha256(raw).hexdigest(),
  'stage':progress.get('stage'),
  'workStage':progress.get('workStage'),
  'requestId':current.get('requestId'),
  'qualificationState':current.get('state'),
  'qualificationDetail':current.get('detail'),
  'witnessEntries':len(list((root/'dev116-work-witness').glob('*.json'))),
}
with (root/'observed-stages.jsonl').open('a') as log:
    log.write(json.dumps(observation,ensure_ascii=False)+'\n')
print(json.dumps(observation,ensure_ascii=False))
