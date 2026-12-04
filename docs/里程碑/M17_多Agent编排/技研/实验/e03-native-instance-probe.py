#!/usr/bin/env python3
"""Actual installed Electron single instance gate: isolated minimal app, no windows.
Only private owned process handles and private profiles. No model/user app data.
"""
import argparse, hashlib, json, os, signal, subprocess, tempfile, shutil, time, threading, queue
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def obs(helper,args):
    try:return json.loads(subprocess.check_output([str(helper),*map(str,args)],timeout=3,stderr=subprocess.DEVNULL))
    except Exception:return None
class Proc:
    def __init__(self,role,token,ud,base,out,exe,fixture,helper,env):
        self.role=role;self.token=token;self.ud=ud;self.helper=helper;self.out=out;self.events=[];self.q=queue.Queue();self.stderr=(out/(role+'-stderr.txt')).open('wb')
        self.command=[str(exe),str(fixture),str(base),str(ud),role,token]
        self.p=subprocess.Popen(self.command,cwd=base,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=self.stderr,text=True,bufsize=1,start_new_session=True)
        self.birth=obs(helper,[self.p.pid])
        self.thread=threading.Thread(target=self.read,daemon=True);self.thread.start()
    def read(self):
        for line in self.p.stdout:
            try:v=json.loads(line)
            except ValueError:v={'event':'unparsed-stdout','text':line}
            self.events.append(v);self.q.put(v)
    def wait(self,event,timeout=12,cond=lambda _:True):
        end=time.monotonic()+timeout
        while time.monotonic()<end:
            for v in self.events:
                if v.get('event')==event and cond(v):return v
            if self.p.poll() is not None and not self.thread.is_alive():break
            try:self.q.get(timeout=min(.10,max(0,end-time.monotonic())))
            except queue.Empty:pass
        raise AssertionError(f'{self.role} no {event}; code={self.p.poll()}, events={self.events}')
    def quit(self):
        if self.p.poll() is None:
            self.p.stdin.write('quit\n');self.p.stdin.flush()
        return self.p.wait(timeout=10)
    def kill_fixture(self):
        assert self.birth and self.birth.get('state')=='running'
        now=obs(self.helper,[self.p.pid]);assert now and now.get('startedAt')==self.birth['startedAt']
        self.p.kill();return self.p.wait(timeout=10)
    def finalize(self):
        if self.p.poll() is None:
            try:self.quit()
            except Exception:
                now=obs(self.helper,[self.p.pid])
                if self.birth and now and now.get('startedAt')==self.birth.get('startedAt'):
                    self.p.terminate()
                    try:self.p.wait(timeout=4)
                    except subprocess.TimeoutExpired:self.p.kill();self.p.wait(timeout=4)
        self.thread.join(timeout=3)
        self.stderr.close();self.p.stdout.close();self.p.stdin.close()
        group=obs(self.helper,['--owned-process-group',self.p.pid,self.birth['startedAt']]) if self.birth and self.birth.get('state')=='running' else None
        # app's own group only; do not scan or signal any unrelated process.
        if group and group.get('state')=='running':
            for i in group.get('processes',[]):
                now=obs(self.helper,[i['pid']])
                if now and now.get('startedAt')==i['startedAt'] and now.get('state')=='running':
                    try:os.kill(i['pid'],signal.SIGTERM)
                    except ProcessLookupError:pass
            deadline=time.monotonic()+4
            while time.monotonic()<deadline:
                group=obs(self.helper,['--owned-process-group',self.p.pid,self.birth['startedAt']])
                if group and group.get('state')=='stopped':break
                time.sleep(.1)
        dump(self.out/(self.role+'-events.json'),self.events)
        return {'role':self.role,'command':self.command,'pid':self.p.pid,'exit':self.p.returncode,'birth':self.birth,'groupAfter':group,'events':len(self.events)}
def main():
    p=argparse.ArgumentParser()
    for k in ('root','out','input','electron','fixture','helper','node'):p.add_argument('--'+k,type=Path,required=True)
    a=p.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();ins=a.input.resolve(strict=True)
    assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root
    out.mkdir(parents=True,exist_ok=True);assert not(out/'result.json').exists()
    frozen={}
    for l in (ins/'SHA256.txt').read_text().splitlines():h,n=l.split();assert sha(ins/n)==h;frozen[n]=h
    exe=a.electron.resolve(strict=True);fixture=a.fixture.resolve(strict=True);helper=a.helper.resolve(strict=True);assert helper.is_relative_to(root)
    runtime=Path(tempfile.mkdtemp(prefix='m17-instance-',dir=root));home=runtime/'home';tmp=runtime/'tmp'
    home.mkdir();tmp.mkdir()
    profiles={n:runtime/n for n in ('profile-one','profile-two','profile-race','profile-legacy','guard')}
    for x in profiles.values():x.mkdir()
    env=dict(PATH=str(a.node.resolve().parent)+':/usr/bin:/bin:/usr/sbin:/sbin',HOME=str(home),TMPDIR=str(tmp)+'/',LANG='en_US.UTF-8',ELECTRON_DISABLE_SECURITY_WARNINGS='1',GIT_CONFIG_NOSYSTEM='1',GIT_CONFIG_GLOBAL='/dev/null')
    procs=[];checks=[];error=None
    def spawn(label,profile,base=runtime):
        token='m17-token-'+label
        pr=Proc(label,token,profiles[profile],base,out,exe,fixture,helper,env);procs.append(pr);return pr
    def records(profile):
        f=profiles[profile]/'maintenance-entry.jsonl'
        return [json.loads(l) for l in f.read_text().splitlines()] if f.exists() else []
    def check(id,ok,facts):
        checks.append({'id':id,'status':'passed' if ok else 'failed','facts':facts})
        print(id,'PASS' if ok else 'FAIL',json.dumps(facts,ensure_ascii=False),flush=True)
        assert ok,id
    try:
        a1=spawn('A','profile-one');ar=a1.wait('ready')
        check('I01',ar['userData']==str(profiles['profile-one']) and ar['windows']==0 and a1.birth and a1.birth.get('state')=='running' and [x['role'] for x in records('profile-one')]==['A'],{'ready':ar,'identity':a1.birth,'entries':records('profile-one')})
        b=spawn('B','profile-one');br=b.wait('lock-denied');bcode=b.p.wait(timeout=8)
        second=a1.wait('second-instance',cond=lambda x:(x.get('data') or {}).get('token')==b.token)
        check('I02',bcode==75 and [x['role'] for x in records('profile-one')]==['A'] and second['data']['userData']==str(profiles['profile-one']),{'secondExit':bcode,'denial':br,'firstObservedSecondInstance':second,'entries':records('profile-one')})
        c=spawn('C','profile-two');cr=c.wait('ready')
        check('I03',a1.p.poll() is None and c.p.poll() is None and cr['windows']==0 and cr['userData']!=ar['userData'] and [x['role'] for x in records('profile-two')]==['C'],{'bothActualProcessesAlive':True,'A':ar,'C':cr})
        ac=a1.quit();a1.thread.join(timeout=3);old=obs(helper,[a1.p.pid]);events=[v.get('event') for v in a1.events]
        check('I04',ac==0 and 'before-quit' in events and 'will-quit' in events and 'quit' in events and old and old.get('state')=='stopped',{'normalExit':ac,'events':events,'nativeAfterExit':old})
        b2=spawn('B2','profile-one');b2r=b2.wait('ready')
        check('I05',b2r['userData']==ar['userData'] and [x['role'] for x in records('profile-one')]==['A','B2'],{'newIdentity':b2.birth,'entries':records('profile-one')})
        crash=c.kill_fixture();after=obs(helper,[c.p.pid])
        c2=spawn('C2','profile-two');c2r=c2.wait('ready')
        check('I06',crash==-signal.SIGKILL and after and after.get('state')=='stopped' and c2r['userData']==cr['userData'] and [x['role'] for x in records('profile-two')]==['C','C2'],{'actualCrashCode':crash,'oldNativeState':after,'newReady':c2r,'entries':records('profile-two')})
        # Fresh userData contention: start both real apps before waiting on either.
        d=spawn('D','profile-race');e=spawn('E','profile-race')
        end=time.monotonic()+15
        while time.monotonic()<end:
            evd={x.get('event') for x in d.events};eve={x.get('event') for x in e.events}
            if ('ready' in evd and 'lock-denied' in eve) or ('ready' in eve and 'lock-denied' in evd):break
            time.sleep(.05)
        winner=d if any(x.get('event')=='ready' for x in d.events) else e;loser=e if winner is d else d
        win=winner.wait('ready');deny=loser.wait('lock-denied');loser_code=loser.p.wait(timeout=8)
        check('I07',loser_code==75 and [x['role'] for x in records('profile-race')]==[winner.role],{'winningRole':winner.role,'losingRole':loser.role,'winner':win,'denied':deny,'entries':records('profile-race')})
        # Wrong target path remains inside the overall temporary experiment, but
        # outside its explicitly declared scope token/guard.
        rejected=spawn('INVALID','profile-race',base=profiles['guard']);rej=rejected.wait('fixture-rejected');rc=rejected.p.wait(timeout=8)
        check('I08',rc==64 and [x['role'] for x in records('profile-race')]==[winner.role],{'rejected':rej,'exit':rc,'unchangedEntries':records('profile-race')})
        # Close prior test apps before the separate compatibility fixture.
        for pr in (b2,c2,winner):assert pr.quit()==0
        oldapp=spawn('LEGACY','profile-legacy');oldready=oldapp.wait('ready');oldapp.wait('legacy-no-lock')
        gated=spawn('GATED','profile-legacy');gready=gated.wait('ready');gated.wait('lock-acquired')
        # Both are real no-window scratch apps. This is an explicit design
        # boundary: a legacy app that never uses the lock is not fenced by it.
        check('I09',oldapp.p.poll() is None and gated.p.poll() is None and oldready['userData']==gready['userData'] and [x['role'] for x in records('profile-legacy')]==['LEGACY','GATED'],{'legacyLive':True,'gatedLive':True,'legacyReady':oldready,'gatedReady':gready,'entries':records('profile-legacy'),'meaning':'single-instance lock is not a legacy writer detector'})
    except Exception as e:error=repr(e);print(error,flush=True)
    finally:
        entries={n:records(n) for n in profiles}
        clean=[pr.finalize() for pr in procs]
        oks=all(x['exit'] is not None and x['groupAfter'] and x['groupAfter'].get('state')=='stopped' for x in clean)
        # If cleanup identity is unknown, preserve fixture and fail closed.
        if oks:shutil.rmtree(runtime)
        dump(out/'cleanup.json',dict(processes=clean,ownedGroupsStopped=oks,privateRuntimeRemoved=not runtime.exists()))
        dump(out/'result.json',dict(scope='actual Electron minimal scratch apps, real requestSingleInstanceLock by isolated userData, no windows or business DB; candidate primitive not product integration',electronPath=str(exe),electronSHA256=sha(exe),fixtureSHA256=sha(fixture),nativeHelperSHA256=sha(helper),frozenInputs=frozen,checks=checks,entries=entries,error=error,limitations=['Only applications that request the same lock participate. Legacy writer without protocol not prevented; actual application domain gate and maintenance/receipt remain required.', 'Crash release of Electron lock does not prove independent worker drained or business result complete.', 'No packaged WillYou, real workflow, UI automation, models, account or daily data.']))
        dump(out/'manifest.json',dict(files=[dict(path=str(x.relative_to(out)),bytes=x.stat().st_size,sha256=sha(x)) for x in sorted(out.rglob('*')) if x.is_file() and x.name!='manifest.json']))
    return 0 if not error and oks and len(checks)==9 and all(x['status']=='passed' for x in checks) else 1
if __name__=='__main__':raise SystemExit(main())
