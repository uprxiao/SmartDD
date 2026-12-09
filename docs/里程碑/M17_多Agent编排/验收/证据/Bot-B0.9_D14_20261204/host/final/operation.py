"""Research-only operation ledger using SQLite; never invokes model/host dispatch.
Host's real M14 acceptance is reconciled by original parent + request key.
"""
import hashlib, json, os, sqlite3, sys
path, action, raw = sys.argv[1:]
a=json.loads(raw)
d=sqlite3.connect(path, timeout=10, isolation_level=None)
d.row_factory=sqlite3.Row
d.execute("PRAGMA foreign_keys=ON")
d.execute("PRAGMA busy_timeout=10000")
def j(s): return json.dumps(s, sort_keys=True, separators=(',',':'), ensure_ascii=False)
def one(q,*p):
    r=d.execute(q,p).fetchone()
    return dict(r) if r else None
def err(code): raise ValueError(code)
def setup():
    d.executescript("""
CREATE TABLE IF NOT EXISTS d14_work(id TEXT PRIMARY KEY, parent TEXT NOT NULL UNIQUE, version INT NOT NULL, control TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS d14_operation(work TEXT NOT NULL REFERENCES d14_work(id), op_key TEXT NOT NULL, version INT NOT NULL, intent TEXT NOT NULL, state TEXT NOT NULL, receipt TEXT, PRIMARY KEY(work,op_key));
""")
def work(): 
    w=one("SELECT * FROM d14_work WHERE id=?",a['work'])
    if not w: err("UNKNOWN_WORK")
    return w
def op(): return one("SELECT * FROM d14_operation WHERE work=? AND op_key=?", a['work'], a['key'])
def digest(): return hashlib.sha256(j(a['intent']).encode()).hexdigest()
def handle():
    if action=='create':
        d.execute("INSERT INTO d14_work VALUES(?,?,1,'ACTIVE')",(a['work'],a['parent']))
        return {"state":"ACTIVE"}
    w=work()
    if action=='control':
        if a.get('version',w['version'])<w['version']: err("STALE_VERSION")
        d.execute("UPDATE d14_work SET control=?,version=? WHERE id=?",(a['control'],a.get('version',w['version']),a['work']))
        return {"state":a['control']}
    o=op()
    if action=='prepare':
        if o:
            if o['intent']!=digest() or o['version']!=a['version']: err("SAME_KEY_DIFFERENT_INTENT")
            return {"state":o['state'],"dispatch":False,"effective":o['state']=='ACCEPTED' and w['control']=='ACTIVE' and w['version']==o['version'],"receipt":json.loads(o['receipt']) if o['receipt'] else None}
        if w['control']!='ACTIVE': err(w['control'])
        if w['version']!=a['version']: err("STALE_VERSION")
        d.execute("INSERT INTO d14_operation VALUES(?,?,?,?, 'PENDING',NULL)",(a['work'],a['key'],a['version'],digest()))
        return {"state":"PENDING","dispatch":True}
    if not o: err("NO_RESERVATION")
    if o['intent']!=digest() or o['version']!=a['version']: err("SAME_KEY_DIFFERENT_INTENT")
    if action=='reconcile':
        if o['receipt']:
            return {"state":o['state'],"dispatch":False,"effective":o['state']=='ACCEPTED' and w['control']=='ACTIVE' and w['version']==o['version'],"receipt":json.loads(o['receipt'])}
        # Non-authoritative absence is intentionally blocked, not interpreted as safe resend.
        r=one("""SELECT d.parent_task_id parent,d.child_task_id child,d.delegation_id delegation,a.attempt_id attempt,a.child_turn_id turn,d.request_key key
        FROM agent_delegations d JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id 
        JOIN agent_turns t ON t.turn_id=a.child_turn_id AND t.task_id=d.child_task_id
        WHERE d.parent_task_id=? AND d.request_key=? AND a.ordinal=1""",w['parent'],a['key'])
        if not r: return {"state":"WAITING_RECONCILIATION","dispatch":False,"reason":"HOST_ACCEPTANCE_UNKNOWN"}
        if a.get('claimed') is not None and a['claimed'] != r: err("WRONG_RECEIPT")
        host=one("SELECT target_json,input_ref FROM agent_delegations d JOIN agent_delegation_attempts a ON a.delegation_id=d.delegation_id WHERE a.attempt_id=?",r['attempt'])
        target,inp=json.loads(host['target_json']),json.loads(host['input_ref'])
        model_input={"title":target['title'],"instructions":inp['text'],"model":target.get('model')}
        if model_input!=a['intent']: err("HOST_INTENT_MISMATCH")
        # Reconciliation records an already accepted host result even after revocation, not permission.
        state='ACCEPTED' if w['control']=='ACTIVE' and w['version']==o['version'] else 'RETIRED'
        d.execute("UPDATE d14_operation SET receipt=?,state=? WHERE work=? AND op_key=?",(j(r),state,a['work'],a['key']))
        if a.get('fault')=='before_commit': os._exit(86)
        return {"state":state,"dispatch":False,"effective":state=='ACCEPTED',"receipt":r}
    err("UNKNOWN_ACTION")
setup()
d.execute("BEGIN IMMEDIATE")
try:
    result=handle()
    d.execute("COMMIT")
    if a.get('fault')=='after_commit': os._exit(87)
except ValueError as e:
    d.execute("ROLLBACK")
    result={"error":str(e),"dispatch":False}
print(j({"pid":os.getpid(),**result}))
