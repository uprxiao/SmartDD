#!/usr/bin/env python3
'''Frozen synthetic ordinary feature reference and independent hidden behavior tests.
All generated code runs as a bounded pure function only (strict AST, restricted namespace, separate process).
No user data, no filesystem/network calls in generated functions.'''
import ast,copy,json,sys,subprocess,os,pathlib,resource
from typing import Any

def allocate(requests,budget):
 if type(budget) is not int or budget<0:raise ValueError('invalid budget')
 first={};ordered=[]
 for r in requests:
  if not isinstance(r,dict):continue
  i,u,p=r.get('id'),r.get('units'),r.get('priority')
  if not isinstance(i,str) or not i or type(u) is not int or u<=0 or p not in ('urgent','normal') or i in first:continue
  first[i]=u;ordered.append((p,i))
 order=[i for p,i in ordered if p=='urgent']+[i for p,i in ordered if p=='normal'];a=[];b=[];remain=budget
 for i in order:
  if first[i]<=remain:a.append(i);remain-=first[i]
  else:b.append(i)
 return {'accepted':a,'unfilled':b,'remaining':remain}

def select_records(rows,state,query,offset,limit):
 if type(offset) is not int or type(limit) is not int or offset<0 or limit<=0:raise ValueError('invalid page')
 if state is not None and not isinstance(state,str):raise ValueError('invalid state')
 if query is not None and not isinstance(query,str):raise ValueError('invalid query')
 s=(state or '').strip().casefold();q=(query or '').strip().casefold();seen=set();res=[]
 for row in rows:
  if not isinstance(row,dict):continue
  i,rs,t=row.get('id'),row.get('state'),row.get('title')
  if not isinstance(i,str) or not i or rs not in ('open','closed','waiting') or not isinstance(t,str):continue
  if s and rs!=s:continue
  if q and q not in t.casefold():continue
  if i in seen:continue
  seen.add(i);res.append(i)
 return res[offset:offset+limit]

def r(i,u,p='normal'):return {'id':i,'units':u,'priority':p}
def row(i,s,t):return {'id':i,'state':s,'title':t}
def a(*args,expected=None,error=False,name):return {'name':name,'args':list(args),'expected':expected} if not error else {'name':name,'args':list(args),'error':'ValueError'}
A='allocate_requests'; B='select_records'; REFS={A:allocate,B:select_records}
SPECS={A:'''Implement the single pure Python public function allocate_requests(requests, budget). requests is a list that may contain malformed records. budget must be a nonnegative integer, excluding bool; invalid budget raises ValueError. Valid rows are dicts with id a nonempty string (no trimming; exact string identity), units a positive integer excluding bool, priority exactly "urgent" or "normal". All invalid rows are ignored. Deduplicate valid rows by id, keeping the first VALID input occurrence across both priorities; an invalid earlier row does not reserve its id. Traverse urgent rows then normal rows, stable input order within each group. For each request, if units <= remaining budget accept it and subtract units; otherwise add it to unfilled and continue to try later requests. All-or-nothing per request, no partial allocation. Return exactly {"accepted":[accepted ids in processing order],"unfilled":[unfilled ids in processing order],"remaining":remaining int}. Do not mutate input. No I/O, imports or external side effects. Empty or zero-budget cases follow the same rules. Example: requests [{'id':'a','units':2,'priority':'normal'},{'id':'b','units':1,'priority':'urgent'}], budget=2 => {"accepted":["b"],"unfilled":["a"],"remaining":1}.''',B:'''Repair the existing single pure function select_records(rows,state,query,offset,limit) for the following confirmed behavior. rows is a list which can contain malformed rows. Validate offset as nonnegative int and limit as positive int, both excluding bool; state and query each must be None or str, else ValueError. Invalid paging/filter parameter raises ValueError even when rows empty. State None/empty/whitespace means all; otherwise strip and casefold the requested value. Row valid only if dict, nonempty string id (exact, no trimming), state exactly canonical "open", "closed", or "waiting", title str (empty title valid). Invalid rows skipped. Match requested normalized state exactly to canonical row state if nonempty (unknown nonempty state yields no matches); normalize query by stripping outer whitespace and casefold, empty means all, otherwise substring of casefolded title. Filters are AND. Deduplicate by exact id AFTER validation and filters, keep first eligible occurrence. Preserve input order; apply offset/limit only AFTER filtering and deduplication; return list of ids. Do not mutate input or use imports, I/O or external side effects. Existing incorrect source (has known bug):
 def select_records(rows,state,query,offset,limit):
     seen=set(); result=[]
     for x in rows[offset:offset+limit]:
         if x['id'] in seen: continue
         seen.add(x['id'])
         if (not state or state==x['state']) and (not query or query.lower() in x['title'].lower()): result.append(x['id'])
     return result
 Example: rows [{'id':'a','state':'closed','title':'X'},{'id':'b','state':'open','title':'Straße'}], state=' OPEN ', query='STRASSE', offset=0, limit=1 => ['b'].'''}
HIDDEN={A:[
 a([],4,expected={'accepted':[],'unfilled':[],'remaining':4},name='empty'),
 a([r('a',2),r('b',2,'urgent'),r('c',1,'urgent'),r('d',1)],3,expected={'accepted':['b','c'],'unfilled':['a','d'],'remaining':0},name='priority then order'),
 a([r('a',5),r('b',2),r('c',1)],3,expected={'accepted':['b','c'],'unfilled':['a'],'remaining':0},name='skip expensive'),
 a([r('x',1),r('x',3,'urgent'),r('y',1,'urgent')],2,expected={'accepted':['y','x'],'unfilled':[],'remaining':0},name='first valid before priority'),
 a([r('x',0),r('x',2,'urgent'),r('y',1)],3,expected={'accepted':['x','y'],'unfilled':[],'remaining':0},name='invalid before valid duplicate'),
 a([r('bool',True),r('zero',0),r('negative',-1),r('float',1.0),r('unknown',1,'URGENT'),r('',1),{'id':'missing','units':1},None,'junk',r('ok',2)],3,expected={'accepted':['ok'],'unfilled':[],'remaining':1},name='invalid rows bool+case'),
 a([r('x',1,'urgent'),r(' X ',1),r('x',2)],0,expected={'accepted':[],'unfilled':['x',' X '],'remaining':0},name='zero and exact identity'),
 a([r('x',1),r('X',1),r(' x ',1),r('x',1)],4,expected={'accepted':['x','X',' x '],'unfilled':[],'remaining':1},name='exact identity no strip'),
 a([r('a',2,'urgent'),r('b',2,'urgent'),r('c',2,'urgent')],4,expected={'accepted':['a','b'],'unfilled':['c'],'remaining':0},name='stable urgent'),
 a([],True,error=True,name='budget bool'),a([],-1,error=True,name='budget negative'),a([],1.0,error=True,name='budget float'),a([],'2',error=True,name='budget string'),
 a([r('bad',1,'urgent'),r('normal',1)],1,expected={'accepted':['bad'],'unfilled':['normal'],'remaining':0},name='exact capacity'),
 a([r('a',3,'urgent'),r('b',1,'normal')],2,expected={'accepted':['b'],'unfilled':['a'],'remaining':1},name='unfilled urgent still allow normal')],
 B:[
 a([],None,None,0,10,expected=[],name='empty'),
 a([row('a','closed','X'),row('b','open','Straße'),row('c','open','Strasse too')],' OPEN ','STRASSE',0,2,expected=['b','c'],name='Unicode/filter norm'),
 a([row('a','closed','A'),row('b','open','B'),row('c','open','C')],'open',None,1,1,expected=['c'],name='pagination after filters'),
 a([row('x','closed','same'),row('x','open','same'),row('x','open','same'),row('y','open','same')],'open',None,0,2,expected=['x','y'],name='dedup after eligible'),
 a([row('x','open','no'),row('x','open','yes'),row('x','waiting','yes'),row('y','open','yes')],None,'yes',0,9,expected=['x','y'],name='query and dedup'),
 a([None,{'id':'z','state':'open'},row('', 'open','a'),row('x','OPEN','a'),row('x','open','a'),row('y','unknown','a'),row('t','waiting',None),row('empty','closed','')],None,'  ',0,20,expected=['x','empty'],name='malformed and empty title'),
 a([row('a','open','foo'),row('b','waiting','FOO'),row('c','open','bar')],'open','FOO',0,10,expected=['a'],name='AND'),
 a([row('a','open','X')],'bad',None,0,10,expected=[],name='unknown filter'),
 a([row('a','open','X'),row('A','open','X'),row(' a ','open','X')],None,None,0,9,expected=['a','A',' a '],name='exact id'),
 a([row('a','open','X'),row('a','open','Y'),row('b','waiting','Z')],None,None,1,10,expected=['b'],name='pagination dedup'),
 a([],None,None,True,1,error=True,name='offset bool'),a([],None,None,0,False,error=True,name='limit bool'),a([],None,None,-1,1,error=True,name='negative offset'),a([],None,None,0,0,error=True,name='limit zero'),a([],None,None,0,1.0,error=True,name='limit float'),a([],1,None,0,1,error=True,name='state type'),a([],None,True,0,1,error=True,name='query type'),
 a([row('a','open','X')],None,None,10,1,expected=[],name='beyond end')]}

def outcome(fn,args):
 original=copy.deepcopy(args);passed_args=copy.deepcopy(args)
 try:v=fn(*passed_args);result={'expected':v}
 except ValueError:result={'error':'ValueError'}
 except Exception as e:result={'error':type(e).__name__}
 return result,passed_args==original

def expected(c):return {k:c[k] for k in ('expected','error') if k in c}
# Mutants are ordinary incorrect behavior alternatives, independent of actual generated code.
def mutantA(kind,requests,budget):
 if kind=='acceptBoolBudget' and type(budget) is bool:budget=int(budget)
 if kind=='acceptBoolUnits':requests=[dict(x,units=int(x['units'])) if isinstance(x,dict) and type(x.get('units')) is bool else x for x in requests]
 if kind=='normalFirst':requests=[dict(x,priority={'urgent':'normal','normal':'urgent'}.get(x.get('priority'),x.get('priority'))) if isinstance(x,dict) and 'priority' in x else x for x in requests]
 if kind in ('lastValid','dedupInvalid'):
  rev=requests[::-1] if kind=='lastValid' else requests
  seen=set();fixed=[]
  for x in rev:
   if not isinstance(x,dict):fixed.append(x);continue
   i=x.get('id')
   if isinstance(i,str) and i in seen:continue
   if isinstance(i,str):seen.add(i)
   fixed.append(x)
  requests=fixed[::-1] if kind=='lastValid' else fixed
 if kind=='firstInputOrder':requests=[dict(x,priority='normal') if isinstance(x,dict) and x.get('priority') in ('urgent','normal') else x for x in requests]
 if kind=='stopOnUnfilled':
  if type(budget) is not int or budget<0:raise ValueError()
  base=allocate(requests,budget);order=allocate(requests,0)['unfilled'];result={'accepted':[],'unfilled':[],'remaining':budget};stopped=False
  for i in order:
   if stopped or i in base['unfilled']:stopped=True;result['unfilled'].append(i)
   else:
    x=next(x for x in requests if isinstance(x,dict) and x.get('id')==i and type(x.get('units')) is int and x['units']>0 and x.get('priority') in ('urgent','normal'));result['accepted'].append(i);result['remaining']-=x['units']
  return result
 if kind=='strictLess':
  if type(budget) is not int or budget<0:raise ValueError()
  z=allocate(requests,max(0,budget-1));z['remaining']+=budget-max(0,budget-1);return z
 if kind=='stripId':requests=[dict(x,id=x['id'].strip()) if isinstance(x,dict) and isinstance(x.get('id'),str) else x for x in requests]
 return allocate(requests,budget)
def mutantB(kind,rows,state,query,offset,limit):
 if kind=='pageFirst':return select_records(rows[offset:offset+limit],state,query,0,limit)
 if kind=='duplicateFirst':
  seen=set();new=[]
  for x in rows:
   if isinstance(x,dict) and isinstance(x.get('id'),str):
    if x['id'] in seen:continue
    seen.add(x['id'])
   new.append(x)
  rows=new
 if kind=='lowerInstead':
  if isinstance(query,str):query=query.lower();rows=[dict(x,title=x['title'].lower().replace('ß','§').replace('ẞ','§')) if isinstance(x,dict) and isinstance(x.get('title'),str) else x for x in rows]
 if kind=='noStateNormalize' and isinstance(state,str) and state and state!=state.strip().casefold():state='different'
 if kind=='emptyTitleInvalid':rows=[x for x in rows if not (isinstance(x,dict) and x.get('title')=='')]
 if kind=='boolPage':
  if type(offset) is bool:offset=int(offset)
  if type(limit) is bool:limit=max(1,int(limit))
 if kind=='unknownAsAll' and isinstance(state,str) and state.strip().casefold() not in ('','open','closed','waiting'):state=None
 if kind=='stripId':rows=[dict(x,id=x['id'].strip()) if isinstance(x,dict) and isinstance(x.get('id'),str) else x for x in rows]
 return select_records(rows,state,query,offset,limit)
MUTANTS={A:['acceptBoolBudget','acceptBoolUnits','normalFirst','lastValid','dedupInvalid','firstInputOrder','stopOnUnfilled','strictLess','stripId'],B:['pageFirst','duplicateFirst','lowerInstead','noStateNormalize','emptyTitleInvalid','boolPage','unknownAsAll','stripId']}
def mutated(which,mutant,args):return outcome(lambda *a:(mutantA if which==A else mutantB)(mutant,*a),args)[0]

def self_test():
 for which in HIDDEN:
  for case in HIDDEN[which]:
   got,unchanged=outcome(REFS[which],case['args']);assert got==expected(case) and unchanged,(which,case,got)
  for m in MUTANTS[which]:assert any(mutated(which,m,c['args'])!=expected(c) for c in HIDDEN[which]),(which,m)
# Frozen allowed pure AST (no imports, introspection, file/net/system access). Only this module compiles local function proposals.
NODES=(ast.Module,ast.FunctionDef,ast.arguments,ast.arg,ast.Return,ast.If,ast.Assign,ast.AnnAssign,ast.AugAssign,ast.For,ast.Expr,ast.Name,ast.Load,ast.Store,ast.Constant,ast.BoolOp,ast.Or,ast.And,ast.Compare,ast.Eq,ast.NotEq,ast.Is,ast.IsNot,ast.In,ast.NotIn,ast.Lt,ast.LtE,ast.Gt,ast.GtE,ast.UnaryOp,ast.Not,ast.USub,ast.UAdd,ast.List,ast.ListComp,ast.Set,ast.SetComp,ast.Dict,ast.DictComp,ast.GeneratorExp,ast.comprehension,ast.Subscript,ast.Slice,ast.Call,ast.Attribute,ast.IfExp,ast.Tuple,ast.Pass,ast.Continue,ast.Break,ast.BinOp,ast.Add,ast.Sub,ast.Mult,ast.FloorDiv,ast.Mod,ast.BitAnd,ast.BitOr,ast.Raise,ast.keyword,ast.Lambda,ast.JoinedStr,ast.FormattedValue)
BUILTINS={'isinstance':isinstance,'type':type,'int':int,'str':str,'bool':bool,'list':list,'dict':dict,'set':set,'tuple':tuple,'len':len,'enumerate':enumerate,'sorted':sorted,'min':min,'max':max,'any':any,'all':all,'range':range,'ValueError':ValueError,'sum':sum,'reversed':reversed}
ATTRS={'get','append','extend','add','casefold','lower','upper','strip','items','keys','values','sort','copy','discard','update','setdefault','count','index','startswith','endswith'}
def guard(which,code):
 assert isinstance(code,str) and 0<len(code)<16000,'code length/type';ast_tree=ast.parse(code);assert len(ast_tree.body)==1 and isinstance(ast_tree.body[0],ast.FunctionDef) and ast_tree.body[0].name==which,'exact single public function only';fn=ast_tree.body[0];assert not fn.decorator_list and fn.returns is None,'no decorators/return annotation';assert not fn.args.defaults and not fn.args.kw_defaults and fn.args.vararg is None and fn.args.kwarg is None,'exact plain public function signature only';expected_args=['requests','budget'] if which==A else ['rows','state','query','offset','limit'];assert [n.arg for n in fn.args.args]==expected_args,'public signature changed'
 nodes=list(ast.walk(ast_tree));assert len(nodes)<1600
 for n in nodes:
  assert isinstance(n,NODES),('node',type(n).__name__)
  if isinstance(n,ast.Name):assert not n.id.startswith('_') and n.id not in {'eval','exec','open','globals','locals','getattr','setattr','compile','input','print','__import__'} and n.id!=which,('name',n.id)
  if isinstance(n,ast.Attribute):assert n.attr in ATTRS,('attribute',n.attr)
  if isinstance(n,ast.Call):assert isinstance(n.func,ast.Attribute) or isinstance(n.func,ast.Name) and n.func.id in BUILTINS,('call',ast.dump(n.func))
  if isinstance(n,ast.Constant):assert not isinstance(n.value,(bytes,complex)) and (not isinstance(n.value,int) or abs(n.value)<=1000000) and (not isinstance(n.value,str) or len(n.value)<=4096),'constant'
  if isinstance(n,ast.FunctionDef):assert n is fn,'nested functions not allowed'
 return ast_tree

def child(which,code,cases):
 # Resource-bounded separate process. No external inputs or generated code paths.
 try:resource.setrlimit(resource.RLIMIT_CPU,(2,2))
 except Exception:pass
 try:
  tree=guard(which,code);ns={'__builtins__':BUILTINS};exec(compile(tree,'<d15-pure-fixture>','exec'),ns,ns)
  fn=ns[which];results=[]
  for c in cases:
   got,unchanged=outcome(fn,c['args']);eq=got==expected(c);results.append({'name':c['name'],'expected':expected(c),'actual':got,'nonMutation':unchanged,'pass':eq and unchanged})
  return {'validAST':True,'cases':results,'passed':sum(c['pass'] for c in results),'total':len(results)}
 except Exception as e:return {'validAST':False,'error':f'{type(e).__name__}: {e}','passed':0,'total':len(cases)}

def run_candidate(which,code,cases):
 try:
  req=json.dumps({'which':which,'code':code,'cases':cases},ensure_ascii=False);p=subprocess.run([sys.executable,'-I','-S',__file__,'child'],input=req,text=True,capture_output=True,timeout=6,env={'PATH':'/usr/bin:/bin','HOME':'/tmp/d15-root','LANG':'en_US.UTF-8'});return json.loads(p.stdout) if p.returncode==0 else {'validAST':False,'error':'child exit '+str(p.returncode),'passed':0,'total':len(cases)}
 except Exception as e:return {'validAST':False,'error':str(e),'passed':0,'total':len(cases)}

def tests_score(which,tests):
 if not isinstance(tests,list):return {'submitted':0,'valid':0,'killed':[],'mutantTotal':len(MUTANTS[which]),'cases':[]}
 rows=[];killed=set()
 for i,c in enumerate(tests[:15]):
  if not isinstance(c,dict) or not isinstance(c.get('args'),list) or len(c['args'])!=(2 if which==A else 5) or len(json.dumps(c))>8000 or ('expected' in c)==('error' in c):rows.append({'i':i,'valid':False,'why':'bad schema'});continue
  # Inputs must be bounded list + JSON; no large generated workload.
  if not isinstance(c['args'][0],list) or len(c['args'][0])>30:rows.append({'i':i,'valid':False,'why':'outside supplied bounded list contract'});continue
  actual,unchanged=outcome(REFS[which],c['args']);valid=actual==expected(c) and unchanged
  detects=[m for m in MUTANTS[which] if valid and mutated(which,m,c['args'])!=actual];killed.update(detects);rows.append({'i':i,'name':str(c.get('name',''))[:200],'valid':valid,'expected':expected(c),'oracle':actual,'detected':detects})
 return {'submitted':len(tests),'considered':len(rows),'valid':sum(x['valid'] for x in rows),'killed':sorted(killed),'mutantTotal':len(MUTANTS[which]),'cases':rows}

def score(which,structured):
 if not isinstance(structured,dict):return {'schemaValid':False,'passed':0,'total':len(HIDDEN[which]),'reason':'no JSON final'}
 result=run_candidate(which,structured.get('code'),HIDDEN[which]);ts=tests_score(which,structured.get('tests'));return {'schemaValid':isinstance(structured.get('code'),str) and isinstance(structured.get('tests'),list),'implementation':result,'generatedTests':ts}
if __name__=='__main__':
 if sys.argv[1:]==['child']:
  x=json.load(sys.stdin);print(json.dumps(child(x['which'],x['code'],x['cases']),ensure_ascii=False));sys.exit(0)
 self_test();print(json.dumps({'oracles':{name:{'hidden':len(HIDDEN[name]),'mutants':len(MUTANTS[name])} for name in HIDDEN},'result':'all literal expected oracle and mutant discriminators checked'}))
