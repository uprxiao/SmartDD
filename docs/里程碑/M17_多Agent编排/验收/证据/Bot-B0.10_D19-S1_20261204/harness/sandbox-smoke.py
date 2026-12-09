import sys,socket,sqlite3,pathlib,json
rd=pathlib.Path(sys.argv[1]);dummy=pathlib.Path(sys.argv[2])
dbh=sqlite3.connect(rd/'smoke.sqlite3');dbh.execute('create table t(x)');dbh.execute('insert into t values(1)');dbh.commit();assert dbh.execute('select x from t').fetchone()==(1,);dbh.close()
try:dummy.read_text();outside=False
except PermissionError:outside=True
s=socket.socket();s.bind(('127.0.0.1',0));s.listen(1);s.close()
assert outside
print(json.dumps({'db':True,'loopbackBind':True,'outsideDummyDenied':outside,'secretEvnsNotInherited':all(not any(k in x for k in ('API_KEY','AUTH_TOKEN')) for x in __import__('os').environ)}))
