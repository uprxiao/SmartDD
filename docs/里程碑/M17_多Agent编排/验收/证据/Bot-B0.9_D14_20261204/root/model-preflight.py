'''Only read availability from the two pre-authorized existing routes documented in D13.
Never print secrets, never invoke model or route an unknown template model.'''
import os,json,urllib.request,urllib.error,pathlib,datetime,re
results=[]
for env,url,label in [('RJMODEL_API_KEY','https://rjmodel.rjupc.com/v1/models','RJModel previously configured responses gateway'),('DEEPSEEK_API_KEY','https://api.deepseek.com/models','previously configured DeepSeek official')]:
    key=os.environ.get(env);r={'route':label,'catalogOrigin':url.split('/')[2],'credentialAvailable':bool(key),'generationCalls':0}
    if key:
        try:
            req=urllib.request.Request(url,headers={'Authorization':'Bearer '+key,'Accept':'application/json'});resp=urllib.request.urlopen(req,timeout=12);r['httpStatus']=resp.status;obj=json.load(resp);ids=[str(x.get('id','')) for x in obj.get('data',[])];r['catalogCount']=len(ids);r['matchingExactFamilyNames']=[x for x in ids if re.search(r'(^|[\W_])(opus|glm)([\W_]|$)',x,re.I)];r['priorConfirmedCandidate']=[x for x in ids if x in {'gpt-6.1-sol','deepseek-flash'}]
        except urllib.error.HTTPError as e:r['httpStatus']=e.code
        except Exception as e:r['failureClass']=type(e).__name__
    results.append(r)
flags={k:bool(os.environ.get(k)) for k in ['ANTHROPIC_API_KEY','ZHIPU_API_KEY','GLM_API_KEY','OPENAI_API_KEY','GOOGLE_API_KEY','GEMINI_API_KEY']}
obj={'time':datetime.datetime.now(datetime.timezone.utc).isoformat(),'catalogs':results,'envKeyPresenceOnly':flags,'boundary':'catalog not proof of per-call role identity or actual configured profile; no new auth or secret disclosure; exact Opus/GLM dedicated profile remains unverified; D13 unknown document request must not be resent'}
pathlib.Path('/tmp/d14-root/evidence/model-preflight.json').write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n');print(json.dumps(obj,ensure_ascii=False,indent=2))
