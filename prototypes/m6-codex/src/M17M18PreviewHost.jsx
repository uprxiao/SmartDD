import {useEffect,useRef,useState} from 'react';
import {expireLaunch,prepareLaunch,resolveLaunch,visibleLaunch} from './m17-launch.mjs';
import {templates,defaultTeam,baseRoles,inventories} from './m17-fixtures.mjs';
import {demoRuns} from './m17-model.mjs';
import {extensionExamples} from './m17-extension-fixtures.mjs';
import {defaultBot,proposalErrors} from './m18-model.mjs';
import {M17OrchestrationPreview} from './M17OrchestrationPreview.jsx';
import {M18DeveloperBotPreview} from './M18DeveloperBotPreview.jsx';

// One in-memory shared catalog and Run ledger for both prototype surfaces.
export function M17M18PreviewHost({initial='m17'}){
  const params=new URLSearchParams(location.search),scenario=params.get('m17')??'templates';
  const [surface,setSurface]=useState(initial),[launch,setLaunch]=useState(null),[activeRun,setActiveRun]=useState(null),[entryKey,setEntryKey]=useState(0),[activeRequest,setActiveRequest]=useState(null);
  const [dark,setDark]=useState(params.get('theme')!=='light');
  const [library,setLibrary]=useState(()=>structuredClone(templates));
  const [histories,setHistories]=useState(()=>Object.fromEntries(templates.map(t=>[t.id,[structuredClone(t)]])));
  const [teams,setTeams]=useState(()=>[defaultTeam()]),[catalog,setCatalog]=useState(()=>structuredClone(baseRoles));
  const [inventoryKey,setInventoryKey]=useState(Object.hasOwn(inventories,params.get('inventory'))?params.get('inventory'):'full');
  const [runs,setRuns]=useState(()=>initial==='m18'||scenario==='empty'||(!['running','decision'].includes(scenario)&&['single','none','unknown'].includes(params.get('inventory')))?[]:demoRuns());
  const [bots,setBots]=useState(()=>[defaultBot()]),[botHistories,setBotHistories]=useState(()=>({'bot-development':[defaultBot()]})),[selectedBot,setSelectedBot]=useState('bot-development');
  const [launches,setLaunches]=useState([]),launchRef=useRef([]),[unknownKeys,setUnknownKeys]=useState([]);
  const [botChats,setBotChats]=useState({});
  const commitLaunches=next=>{launchRef.current=next;setLaunches(next)};
  useEffect(()=>{
    const timer=setInterval(()=>{const prev=launchRef.current,next=prev.map(r=>expireLaunch(r,Date.now()));if(next.some((r,i)=>r!==prev[i]))commitLaunches(next)},1000);
    return ()=>clearInterval(timer);
  },[]);
  const prepare=record=>{const out=prepareLaunch(launchRef.current,record,Date.now());commitLaunches(out.records);return out.record};
  const settle=(key,options)=>{const out=resolveLaunch(launchRef.current,key,{...options,now:Date.now()});commitLaunches(out.records);return out.record};
  const simulateUnknown=key=>setUnknownKeys(old=>old.includes(key)?old:[...old,key]);
  const reconcile=key=>{setUnknownKeys(old=>old.filter(k=>k!==key));return settle(key,{action:'query'})};
  const visibleLaunches=launches.map(r=>visibleLaunch(r,unknownKeys));
  const loadExamples=()=>{
    const examples=extensionExamples();
    setLibrary(old=>[...old,...examples.workflows.filter(w=>!old.some(x=>x.id===w.id))]);
    setHistories(old=>({...Object.fromEntries(examples.workflows.filter(w=>!old[w.id]).map(w=>[w.id,[w]])),...old}));
    setTeams(old=>[...old,...examples.teams.filter(t=>!old.some(x=>x.id===t.id))]);
    setCatalog(old=>[...old,...examples.roles.filter(t=>!old.some(x=>x.id===t.id))]);
  };
  const context={library,histories,teams,catalog,profiles:inventories[inventoryKey].profiles};
  const platform={...context,setLibrary,setHistories,setTeams,setCatalog,inventoryKey,setInventoryKey,runs,setRuns,dark,setDark,loadExamples,launches:visibleLaunches,prepare,settle,simulateUnknown,reconcile,botChats,setBotChats};
  const goBots=()=>{setLaunch(null);setActiveRun(null);setActiveRequest(null);setSurface('m18');setEntryKey(k=>k+1)};
  const goFlow=(proposal=null,runId=null,requestKey=null)=>{setLaunch(proposal);setActiveRun(runId);setActiveRequest(requestKey);setSurface('m17');setEntryKey(k=>k+1)};
  return surface==='m18'?<M18DeveloperBotPreview key={entryKey} platform={platform} bots={bots} setBots={setBots} botHistories={botHistories} setBotHistories={setBotHistories} selectedBot={selectedBot} setSelectedBot={setSelectedBot} goFlow={goFlow}/>:
    <M17OrchestrationPreview key={entryKey} platform={platform} botStart={launch} openRunId={activeRun} openRequestKey={activeRequest} goBots={goBots} validateBotLaunch={p=>proposalErrors(p,bots,context)} fromTask={params.get('fromTask')} initialScenario={entryKey===0?scenario:'templates'}/>;
}
