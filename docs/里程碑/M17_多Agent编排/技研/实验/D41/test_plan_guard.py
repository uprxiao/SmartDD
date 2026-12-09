"""Preflight self-checks for the plan data interface; no actual role results."""
from copy import deepcopy
from plan_guard import validate,PlanInvalid
def node(i,o,t,deps=(),ins=(),g=None):
 return dict(id=i,owner=o,kind='review' if g else 'task',depends=list(deps),inputTypes=list(ins),outputType=t,qualityGate=g,goal='ordinary fixture goal')
def reject(reason,p,c):
 try:validate(p,c)
 except PlanInvalid as e: assert str(e)==reason,(e,reason)
 else:raise AssertionError(reason)
# Two unrelated team shapes and output types, with same validator.
c1=dict(workId='software',scopeRef='fixed-1',members=['l','p','d','qa','r1','r2','tc'],
 outputOwners={'spec':['p'],'implementation':['d'],'testPlan':['qa'],'review':['r1','r2','tc'],'delivery':['l']},
 requiredOutputs={'spec':1,'implementation':1,'testPlan':1,'delivery':1},
 gates={'implementation':{'engineering':['r1'],'requirements':['r2'],'independent-test':['tc']}},
 mustPrecede=[['spec','implementation'],['spec','testPlan']])
g=lambda t,k:dict(targets=[t],gate=k)
p1=dict(workId='software',scopeRef='fixed-1',items=[
 node('x','p','spec'),node('y','d','implementation',['x'],['spec']),node('q','qa','testPlan',['x'],['spec']),
 node('r1','r1','review',['y'],['implementation'],g('implementation','engineering')),
 node('r2','r2','review',['y'],['implementation'],g('implementation','requirements')),
 node('t','tc','review',['y','q'],['implementation','testPlan'],g('implementation','independent-test')),
 node('f','l','delivery',['r1','r2','t'])],deliveryItem='f')
c2=dict(workId='content',scopeRef='fixed-2',members=['editor','facts','writer','checker'],
 outputOwners={'source-summary':['facts'],'article':['writer'],'review':['checker'],'delivery':['editor']},
 requiredOutputs={'source-summary':1,'article':1,'delivery':1},
 gates={'article':{'fact-review':['checker']}},mustPrecede=[['source-summary','article']])
p2=dict(workId='content',scopeRef='fixed-2',items=[
 node('facts-17','facts','source-summary'),node('writing-44','writer','article',['facts-17'],['source-summary']),
 node('check','checker','review',['writing-44'],['article'],g('article','fact-review')),node('publish','editor','delivery',['check'])],
 deliveryItem='publish')
results={}
results['software-fixed']=validate(p1,c1); results['content-fixed']=validate(p2,c2)
p=deepcopy(p1); p['items'].reverse(); assert validate(p,c1)['gateBindings']==results['software-fixed']['gateBindings']
p=deepcopy(p1); p['items'][1]['outputType']='article'; reject('OUTPUT_OWNER_OR_TYPE',p,c1)
p=deepcopy(p1); p['items'][1]['outputType']='spec'; p['items'][1]['owner']='p'; reject('REQUIRED_OUTPUT_spec',p,c1)
p=deepcopy(p1); p['items'][5]['qualityGate']=None; reject('GATE_MISSING',p,c1)
p=deepcopy(p1); p['items'][-1]['depends']=['r1','r2']; reject('UNACCOUNTED_ITEM',p,c1)
p=deepcopy(p2); p['items'][1]['depends']=['publish']; reject('CYCLE',p,c2)
p=deepcopy(p2); p['scopeRef']='wrong'; reject('SCOPE_REF',p,c2)
results['negativeChecks']=6; results['layer']='RESEARCH_ONLY_NO_ACTUAL_ROLE_OUTPUTS'
if __name__=='__main__':
 import json
 print(json.dumps(results,indent=2,ensure_ascii=False))
