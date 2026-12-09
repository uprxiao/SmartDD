"""Offline guard correction: integrate only exact role-owned function. Preserve duplicate helper if semantically identical; never alter generated function body or claim previous harness pass."""
import ast, json,sys,subprocess,hashlib
from pathlib import Path
root=Path('/tmp/d13-team-chain'); ar=root/'artifact'; e=root/'evidence'
allowednodes=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Return,ast.If,ast.Assign,ast.AnnAssign,ast.For,ast.Expr,ast.Name,ast.Load,ast.Store,ast.Constant,ast.BoolOp,ast.Or,ast.And,ast.Compare,ast.Eq,ast.NotEq,ast.Is,ast.IsNot,ast.In,ast.NotIn,ast.UnaryOp,ast.Not,ast.List,ast.ListComp,ast.comprehension,ast.Subscript,ast.Call,ast.Attribute,ast.IfExp,ast.Tuple,ast.Pass,ast.BinOp,ast.Add)
allowedcall={'matches_status','append','get','casefold','lower','strip'}
def read(name):return json.loads((ar/(name+'.json')).read_text())
def extract(code,name):
 t=ast.parse(code)
 assert all(isinstance(n,allowednodes) for n in ast.walk(t))
 assert len([n for n in t.body if isinstance(n,ast.FunctionDef) and n.name==name])==1
 for n in ast.walk(t):
  if isinstance(n,ast.Attribute):assert n.attr in allowedcall
  if isinstance(n,ast.Call):assert (isinstance(n.func,ast.Name) and n.func.id=='matches_status') or (isinstance(n.func,ast.Attribute) and n.func.attr in allowedcall)
  if isinstance(n,ast.Name):assert not n.id.startswith('_')
  if isinstance(n,ast.FunctionDef):assert not n.decorator_list
 assert all(isinstance(n,ast.FunctionDef) and n.name in {'matches_status','filter_tasks'} for n in t.body)
 return t,next(n for n in t.body if n.name==name)
def verify(v):
 a=read('dev-deepseek')['code'];b=read('dev-codex-'+v)['code']; at,an=extract(a,'matches_status');bt,bn=extract(b,'filter_tasks')
 dup=[x for x in bt.body if x.name=='matches_status']
 assert not dup or ast.dump(dup[0],include_attributes=False)==ast.dump(an,include_attributes=False),'unexpected different helper, no silent replace'
 src=ast.get_source_segment(a,an)+'\n\n'+ast.get_source_segment(b,bn)+'\n'
 p=ar/(v+'-integrated-exact.py');p.write_text(src)
 tests=[('all',None,None,['a','b','c','d','e']),('empty','','',['a','b','c','d','e']),('status','todo',None,['a','c','e']),('query',None,'beta',['b','c']),('AND','todo','BETA',['c']),('none','done','ALPHA',[]),('unicode-casefold',None,'STRASSE',['e'])]
 # run exact integrated safe code in bounded separate host process
 runner=ar/'reconcile_objective.py'
 runner.write_text("""import json,sys,copy
g={'__builtins__':{}};exec(compile(open(sys.argv[1]).read(),sys.argv[1],'exec'),g,g)
data=json.load(sys.stdin); rows=data['rows']; pre=copy.deepcopy(rows); tests=data['tests'];res=[]
for id,s,q,expected in tests:
 try:
  r=g['filter_tasks'](rows,s,q); ids=[x['id'] for x in r];same=all(any(x is y for y in rows) for x in r);ok=ids==expected and rows==pre and same and r is not rows
 except Exception as ex:ids=[];same=False;ok=False
 res.append({'id':id,'expected':expected,'observed':ids,'originalObjectsAndNoMutation':same and rows==pre,'passed':ok})
print(json.dumps(res))
""")
 rows=[{'id':'a','status':'todo','title':'Alpha task'},{'id':'b','status':'done','title':'BETA note'},{'id':'c','status':'todo','title':'beta task'},{'id':'d','status':'done','title':'Gamma'},{'id':'e','status':'todo','title':'Straße'}]
 x=subprocess.run([sys.executable,'-I','-S',str(runner),str(p)],input=json.dumps({'rows':rows,'tests':tests}),text=True,capture_output=True,timeout=4,env={'PATH':'/usr/bin:/bin','HOME':str(root/'runtime'),'LANG':'C'},cwd=str(root/'runtime'))
 obs=json.loads(x.stdout) if x.returncode==0 else []
 o={'version':v,'actualTests':obs,'exit':x.returncode,'stderr':x.stderr,'passed':len(obs)==len(tests) and all(x['passed'] for x in obs),'codeSHA256':hashlib.sha256(p.read_bytes()).hexdigest(),'sourceDuplicateHelper':bool(dup),'duplicateHelperASTIdentical':not dup or ast.dump(dup[0],include_attributes=False)==ast.dump(an,include_attributes=False),'integration':'only exact role-owned function source slices; no body edits'}
 (e/(v+'-host-reconciled.json')).write_text(json.dumps(o,indent=2)+'\n')
 print(v,len([r for r in obs if r['passed']]),'/',len(tests),o['passed'])
for v in sys.argv[1:]:verify(v)
