'''D14 research-only, no production schema or external requests. Host DB + managed content objects.
Actual terminated child processes and disk re-open; only synthetic ordinary team facts.'''
import hashlib,json,os,pathlib,sqlite3,subprocess,sys,tempfile,time,concurrent.futures
P=pathlib.Path
H=lambda b:hashlib.sha256(b).hexdigest()
assert_sys=lambda p: p.is_file() and not p.is_symlink()
def require(ok, why):
    if not ok: raise ValueError(why)
def db(root):
    con=sqlite3.connect(root/'memory.db',timeout=8,isolation_level=None);con.row_factory=sqlite3.Row;con.execute('PRAGMA foreign_keys=ON');con.execute('PRAGMA journal_mode=WAL');con.execute('PRAGMA synchronous=FULL');return con
def init(root):
    (root/'objects').mkdir(mode=0o700);(root/'stage').mkdir(mode=0o700)
    c=db(root);c.executescript('''CREATE TABLE member(id TEXT PRIMARY KEY,team TEXT NOT NULL,active INT NOT NULL);INSERT INTO member VALUES('A','T',1),('B','T',1),('C','OTHER',1);
    CREATE TABLE task(id TEXT PRIMARY KEY,team TEXT,owner TEXT);INSERT INTO task VALUES('tA','T','A'),('tB','T','B'),('tC','OTHER','C');
    CREATE TABLE proposal(id TEXT PRIMARY KEY,scope TEXT,owner TEXT,key TEXT,base INT,actor TEXT,task TEXT,digest TEXT,approved INT NOT NULL DEFAULT 0,state TEXT NOT NULL, UNIQUE(scope,owner,key,base));
    CREATE TABLE head(scope TEXT,owner TEXT,key TEXT,rev INT,retired INT DEFAULT 0,PRIMARY KEY(scope,owner,key));
    CREATE TABLE ver(scope TEXT,owner TEXT,key TEXT,rev INT,digest TEXT,proposal TEXT UNIQUE,PRIMARY KEY(scope,owner,key,rev));
    CREATE TABLE audit(seq INTEGER PRIMARY KEY,action TEXT,id TEXT);''');c.close()
def acl(c,actor,scope,owner):
    m=c.execute('SELECT * FROM member WHERE id=?',(actor,)).fetchone();require(m and m['active']==1,'actor revoked');require((scope=='bot' and actor==owner) or (scope=='team' and m['team']==owner),'scope denied');return m
def source(c,actor,task):
    m=c.execute('SELECT team FROM member WHERE id=?',(actor,)).fetchone();t=c.execute('SELECT * FROM task WHERE id=?',(task,)).fetchone();require(t and t['team']==m['team'] and t['owner']==actor,'source denied')
def head(c,scope,owner,key):
    x=c.execute('SELECT rev,retired FROM head WHERE scope=? AND owner=? AND key=?',(scope,owner,key)).fetchone();return tuple(x) if x else (0,0)
def tx(c,fn):
    c.execute('BEGIN IMMEDIATE')
    try: r=fn();c.execute('COMMIT');return r
    except BaseException: c.execute('ROLLBACK');raise
def proposal(root,id,actor,scope,owner,key,base,task,body):
    c=db(root);payload=body.encode();digest=H(payload)
    def op():
        acl(c,actor,scope,owner);source(c,actor,task);require(head(c,scope,owner,key)==(base,0),'stale or retired')
        require(key.isascii() and key.replace('-','').isalnum(),'invalid key');c.execute('INSERT INTO proposal VALUES(?,?,?,?,?,?,?,?,?,?)',(id,scope,owner,key,base,actor,task,digest,scope=='bot','prepared'))
    tx(c,op);c.close();return payload
def approve(root,id,authority):
    require(authority=='fixture-user-confirmed','approval not authorized');c=db(root)
    def op():
        q=c.execute('SELECT * FROM proposal WHERE id=?',(id,)).fetchone();require(q and q['state']=='prepared','no pending');acl(c,q['actor'],q['scope'],q['owner']);c.execute('UPDATE proposal SET approved=1 WHERE id=?',(id,));c.execute('INSERT INTO audit(action,id) VALUES(?,?)',('approved',id))
    tx(c,op);c.close()
def stage(root,id,payload):
    p=root/'stage'/id
    with p.open('xb') as f:f.write(payload);f.flush();os.fsync(f.fileno())
    fd=os.open(p.parent,os.O_DIRECTORY);os.fsync(fd);os.close(fd)
def commit(root,id,crash=None):
    c=db(root);q=c.execute('SELECT * FROM proposal WHERE id=?',(id,)).fetchone();require(q,'missing proposal')
    if q['state']=='committed':c.close();return 'original receipt'
    require(q['state']=='prepared' and q['approved'],'unapproved');acl(c,q['actor'],q['scope'],q['owner']);source(c,q['actor'],q['task']);require(head(c,q['scope'],q['owner'],q['key'])==(q['base'],0),'stale or retired')
    s=root/'stage'/id; f=root/'objects'/q['digest']
    if not f.exists():
        require(assert_sys(s) and H(s.read_bytes())==q['digest'],'missing or altered staging');os.replace(s,f);fd=os.open(f.parent,os.O_DIRECTORY);os.fsync(fd);os.close(fd)
    require(assert_sys(f) and H(f.read_bytes())==q['digest'],'object integrity mismatch')
    if crash=='after-rename':os._exit(81)
    def op():
        current=c.execute('SELECT * FROM proposal WHERE id=?',(id,)).fetchone();require(current['approved'] and current['state']=='prepared','no active approval');acl(c,q['actor'],q['scope'],q['owner']);source(c,q['actor'],q['task']);require(head(c,q['scope'],q['owner'],q['key'])==(q['base'],0),'stale or retired');rev=q['base']+1
        c.execute('INSERT INTO ver VALUES(?,?,?,?,?,?)',(q['scope'],q['owner'],q['key'],rev,q['digest'],id));c.execute('INSERT INTO head VALUES(?,?,?,?,0) ON CONFLICT(scope,owner,key) DO UPDATE SET rev=excluded.rev',(q['scope'],q['owner'],q['key'],rev));c.execute('UPDATE proposal SET state="committed" WHERE id=?',(id,));c.execute('INSERT INTO audit(action,id) VALUES(?,?)',('committed',id));
        if crash=='before-commit':os._exit(82)
    tx(c,op);c.close()
    if crash=='after-commit':os._exit(83)
    return 'committed'
def read(root,actor,scope,owner,key,rev=None):
    c=db(root)
    try:
        acl(c,actor,scope,owner);current,retired=head(c,scope,owner,key);require(current and not retired,'not available');r=c.execute('SELECT digest FROM ver WHERE scope=? AND owner=? AND key=? AND rev=?',(scope,owner,key,rev or current)).fetchone();require(r,'missing version');f=root/'objects'/r['digest'];require(assert_sys(f) and H(f.read_bytes())==r['digest'],'object integrity mismatch');return f.read_text()
    finally:c.close()
def change(root,sql,args=()):
    c=db(root);c.execute(sql,args);c.close()
def fail(fn,expected):
    try:fn()
    except (ValueError,sqlite3.IntegrityError) as e:assert expected in str(e),(expected,str(e));return
    raise AssertionError('should deny: '+expected)
def add(root,id,actor,scope,owner,key,base,task,body,approved=True):
    payload=proposal(root,id,actor,scope,owner,key,base,task,body);stage(root,id,payload)
    if scope=='team' and approved:approve(root,id,'fixture-user-confirmed')
    return payload
def context(root,actor,refs,max_bytes):
    out=[];seen=set();used=0
    for scope,owner,key in refs:
        try: value=read(root,actor,scope,owner,key)
        except ValueError:continue
        if (scope,owner,key) in seen:continue
        seen.add((scope,owner,key));size=len(value.encode())
        if used+size>max_bytes:continue
        out.append({'owner':owner,'scope':scope,'key':key,'body':value,'bytes':size});used+=size
    return out,used
if sys.argv[1:2]==['child']:
    commit(P(sys.argv[2]),sys.argv[3],sys.argv[4]);sys.exit(0)
results=[]
def obs(label,**kwargs):results.append(dict(test=label,**kwargs))
with tempfile.TemporaryDirectory(prefix='d14-memory-') as tmp:
    root=P(tmp)/'private-host';root.mkdir(mode=0o700);init(root);work=P(tmp)/'worktree';work.mkdir();(work/'README.md').write_text('ordinary fixture')
    add(root,'private-a','A','bot','A','pref',0,'tA','A_PRIVATE');commit(root,'private-a');add(root,'private-b','B','bot','B','pref',0,'tB','B_PRIVATE');commit(root,'private-b')
    add(root,'shared0','A','team','T','rule',0,'tA','TEAM_V1',False);fail(lambda:commit(root,'shared0'),'unapproved');fail(lambda:approve(root,'shared0','A self approval'),'approval not authorized');fail(lambda:read(root,'B','team','T','rule'),'not available');approve(root,'shared0','fixture-user-confirmed');commit(root,'shared0');assert read(root,'B','team','T','rule')=='TEAM_V1';fail(lambda:read(root,'C','team','T','rule'),'scope denied');fail(lambda:read(root,'B','bot','A','pref'),'scope denied');fail(lambda:proposal(root,'wrong','A','team','T','bad',0,'tC','wrong'),'source denied');assert not (work/'objects').exists();obs('approved sharing/private scope/host data separate',shared=True,authoritativeApproval=True,otherProjectDenied=True)
    for point,base,code in [('after-rename',1,81),('before-commit',2,82),('after-commit',3,83)]:
        id='crash-'+str(base);add(root,id,'A','team','T','rule',base,'tA','TEAM_V'+str(base+1));child=subprocess.run([sys.executable,__file__,'child',str(root),id,point],capture_output=True,timeout=10);assert child.returncode==code,(point,child.returncode,child.stderr)
        expected='TEAM_V'+str(base+1 if point=='after-commit' else base);assert read(root,'B','team','T','rule')==expected
        receipt=commit(root,id);assert receipt==('original receipt' if point=='after-commit' else 'committed');assert read(root,'B','team','T','rule')=='TEAM_V'+str(base+1);assert commit(root,id)=='original receipt';c=db(root);assert c.execute('SELECT count(*) FROM ver WHERE proposal=?',(id,)).fetchone()[0]==1;assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok';c.close();obs('actual child exit/recovery '+point,exitCode=code,visibleBeforeRecovery=expected,recovered=receipt,uniqueVersion=True)
    # Revocation after an actual process stop, not after a simple throw; old version remains.
    add(root,'revoked','A','team','T','rule',4,'tA','DO_NOT_PUBLISH');assert subprocess.run([sys.executable,__file__,'child',str(root),'revoked','after-rename'],timeout=10).returncode==81;change(root,"UPDATE member SET active=0 WHERE id='A'");fail(lambda:commit(root,'revoked'),'actor revoked');fail(lambda:read(root,'A','bot','A','pref'),'actor revoked');assert read(root,'B','team','T','rule')=='TEAM_V4';obs('revocation during recovery leaves prior shared version and denies future private reads',oldPreserved=True)
    # Freeze and budget are candidate logic; use byte bound, no vendor-token claim.
    add(root,'large','B','team','T','large',0,'tB','超'*80);commit(root,'large');refs=[('bot','A','pref'),('team','OTHER','rule'),('bot','B','pref'),('bot','B','pref'),('team','T','large'),('team','T','rule')];out,used=context(root,'B',refs,20);assert [x['body'] for x in out]==['B_PRIVATE','TEAM_V4'] and used==16;obs('scope first then deduplicate and UTF-8 budget',maxBytes=20,used=used,omittedLarge=True)
    assert read(root,'B','team','T','rule',1)=='TEAM_V1';change(root,"UPDATE head SET retired=1 WHERE scope='team' AND owner='T' AND key='rule'");fail(lambda:read(root,'B','team','T','rule'),'not available');fail(lambda:read(root,'B','team','T','rule',1),'not available');c=db(root);assert c.execute("SELECT count(*) FROM ver WHERE scope='team' AND owner='T' AND key='rule'").fetchone()[0]==4;assert c.execute('PRAGMA integrity_check').fetchone()[0]=='ok';c.close();obs('candidate forget/retire removes future+historical contents from model reads; retains audit versions',physicalEraseNotTested=True)
    # Tamper on a fresh approved staged item. Never publish bad data.
    add(root,'tamper','B','bot','B','new',0,'tB','valid');(root/'stage'/'tamper').write_text('changed');fail(lambda:commit(root,'tamper'),'altered staging');fail(lambda:read(root,'B','bot','B','new'),'not available');obs('altered content rejected',headNotCreated=True)
P('/tmp/d14-root/evidence/memory-crash-results.json').write_text(json.dumps({'cases':results,'scope':'candidate only, actual process exits and actual SQLite/files; explicit fixture authority, not OS sandbox, not vendor token budgeting or permanent erasure'},indent=2)+'\n');print(json.dumps(results,indent=2))
