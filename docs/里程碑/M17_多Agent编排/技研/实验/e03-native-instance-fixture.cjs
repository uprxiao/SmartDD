// Minimal real Electron app, no BrowserWindow, no accounts/network. Private userData only.
const {app, BrowserWindow}=require('electron');
const fs=require('node:fs'), path=require('node:path');
const readline=require('node:readline');
const [baseArg,udArg,role,token]=process.argv.slice(2);
const emit=(event,extra={})=>process.stdout.write(JSON.stringify({event,role,pid:process.pid,...extra})+'\n');
try{
  const base=fs.realpathSync(baseArg), ud=fs.realpathSync(udArg);
  if(!base.startsWith('/private/tmp/m17-')||!ud.startsWith(base+path.sep)||fs.lstatSync(udArg).isSymbolicLink())throw Error('fixture outside private root');
  app.setName('M17 isolated single-instance research');
  app.setPath('userData',ud);app.setPath('sessionData',ud);
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-component-update');
  // An explicitly labelled old-version fixture does not yet use the candidate protocol.
  const legacy=role==='LEGACY';
  const lock=legacy?true:app.requestSingleInstanceLock({role,token,userData:ud});
  if(!lock){emit('lock-denied',{userData:app.getPath('userData'),token});app.exit(75);}
  else{
    emit(legacy?'legacy-no-lock':'lock-acquired',{userData:app.getPath('userData'),token});
    app.on('second-instance',(_event,_argv,_cwd,data)=>{emit('second-instance',{data});});
    app.on('before-quit',()=>emit('before-quit'));
    app.on('will-quit',()=>emit('will-quit'));
    app.on('quit',(_event,exitCode)=>emit('quit',{exitCode}));
    app.whenReady().then(()=>{
      if(process.platform==='darwin'){app.setActivationPolicy('accessory');app.dock?.hide();}
      const count=BrowserWindow.getAllWindows().length;
      if(count!==0)throw Error('probe must not create windows');
      // This is deliberately after real Electron lock acquisition. No real DB.
      fs.appendFileSync(path.join(ud,'maintenance-entry.jsonl'),JSON.stringify({role,token,pid:process.pid})+'\n');
      emit('ready',{userData:app.getPath('userData'),windows:count,token});
      const rl=readline.createInterface({input:process.stdin,terminal:false});
      rl.on('line',s=>{if(s==='quit'){rl.close();app.quit();}});
      rl.on('close',()=>{app.quit();});
    }).catch(e=>{emit('fixture-error',{message:e.message});app.exit(66);});
  }
}catch(e){emit('fixture-rejected',{message:e.message});app.exit(64);}
