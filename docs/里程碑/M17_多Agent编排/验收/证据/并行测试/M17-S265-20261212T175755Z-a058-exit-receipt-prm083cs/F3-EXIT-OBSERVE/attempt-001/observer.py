"""Darwin one-shot exit status observation for the isolated IES256 App only.
No quit request, signals, GUI calls, attachments, reaping or database access.
"""
from pathlib import Path
from contextlib import closing
import datetime as dt, hashlib, json, os, select, subprocess, sys, time

BASE = Path('/private/tmp/willyou-a058-exit-receipt.prm083cs')
ORIGINAL = Path('/private/tmp/willyou-a071-f3-start.5ceuwt4k')
RUNTIME = ORIGINAL / 'owned-node-a058'
APP = Path('/private/tmp/willyou-supplement-package.ms1rdqtf/package/mac-arm64/WillYou.app/Contents')
PROC = APP / 'Resources/native/willyou-process-identity'
PID, PARENT = 49694, 49689
# Darwin SDK sys/event.h
REPORT_STATUS = 0x04000000
MASK = select.KQ_NOTE_EXIT | REPORT_STATUS

def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()

def require(test, reason):
    if not test:
        raise ValueError(reason)

def exact(p, wanted):
    require(p == wanted and '..' not in p.parts and p.resolve(strict=True) == wanted
            and p.stat().st_uid == os.getuid(), 'Unexpected test path or owner')
    return p

def save(name, data):
    exact(Path(__file__).parent, BASE)
    with (BASE / name).open('x') as out:
        json.dump(data, out, indent=2)
        out.write('\n')
    print(name, flush=True)

def register(q, pid):
    change = select.kevent(pid, filter=select.KQ_FILTER_PROC,
        flags=select.KQ_EV_ADD | select.KQ_EV_ENABLE | select.KQ_EV_ONESHOT, fflags=MASK)
    q.control([change], 0, 0)

def decode(e, expected):
    require(e.ident == expected and e.filter == select.KQ_FILTER_PROC, 'unexpected process')
    require(not e.flags & select.KQ_EV_ERROR and e.fflags & MASK == MASK, 'incomplete exit status')
    require(0 <= e.data <= 65535, 'out of range')
    require(os.WIFEXITED(e.data) or os.WIFSIGNALED(e.data), 'not a terminal event')
    return dict(pid=e.ident, raw=e.data, flags=e.flags, fflags=e.fflags,
                code=os.WEXITSTATUS(e.data) if os.WIFEXITED(e.data) else None,
                signal=os.WTERMSIG(e.data) if os.WIFSIGNALED(e.data) else None)

def read_exit(q, pid, timeout):
    events = q.control(None, 1, timeout)
    if not events:
        return None
    return decode(events[0], pid)

def self_test():
    # Also verify an indirect child with the real parent independently reporting its exit.
    child = "import sys;sys.stdin.readline();sys.exit(int(sys.argv[1]))"
    parent = ("import subprocess,sys;"
              "c=subprocess.Popen([sys.executable,'-IB','-c',sys.argv[1],sys.argv[2]]);"
              "print(c.pid,flush=True);print(c.wait(),flush=True)")
    controls = []
    for status in (0, 7):
        with subprocess.Popen([sys.executable, '-IB', '-c', parent, child, str(status)],
                              stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as holder:
            pid = int(holder.stdout.readline())
            with closing(select.kqueue()) as q:
                register(q, pid)
                require(read_exit(q, pid, 0.03) is None, 'no event before exit')
                holder.stdin.write('\n')
                holder.stdin.flush()
                event = read_exit(q, pid, 4)
                require(event is not None, 'exit not observed')
                require(read_exit(q, pid, 0) is None, 'duplicate')
            parent_code = int(holder.stdout.readline())
            require(holder.wait(timeout=3) == 0 and parent_code == status == event['code']
                    and event['signal'] is None, 'wrong exit status')
            controls.append(dict(observed=event, parentReported=parent_code))
    rejected = 0
    for ident, mask in [(150, MASK), (100, select.KQ_NOTE_EXIT), (100, REPORT_STATUS)]:
        e = select.kevent(ident, filter=select.KQ_FILTER_PROC, fflags=mask)
        try:
            decode(e, 100)
        except ValueError:
            rejected += 1
    require(rejected == 3, 'invalid observation accepted')
    for other in [BASE, ORIGINAL.parent/'willyou-a058-recovery.otkpk47k', ORIGINAL/'..'/ORIGINAL.name]:
        try:
            exact(other, ORIGINAL)
        except ValueError:
            rejected += 1
    require(rejected == 6, 'scope not exact')
    exact(ORIGINAL, ORIGINAL)
    save('controls-final.json',dict(time=now(), controls=controls, rejected=rejected,
                              appObserved=False, appInput=False))

def checked(p, expected):
    exact(p, p)
    with p.open('rb') as stream:
        require(hashlib.file_digest(stream, 'sha256').hexdigest() == expected, 'changed file '+p.name)

def validate_original():
    anchor = ORIGINAL/'lock-observation.json'
    record = ORIGINAL/'live-evidence/owned-app-result.json'
    checked(anchor, 'd039b3625f2bb57489bc577e03e9bf5e9ee7ae6fa53944f3d0b5a65e1d4e4cda')
    checked(record, '9aff016d708bbd0b7f77f68654d60429a1dba471f782fed5b7f41d73c1dc1acc')
    checked(ORIGINAL/'live-evidence/before-exit.json','a0730f555db4bacece2d7f97d1fa33dfaea2461ca8cb9ec4f01b10c262dfde63')
    checked(RUNTIME/'handoff.json','2e324b552347ab1ee4ebd9b93d3c43494fcb165ad785ba8ab20e70ae46d40b3d')
    checked(PROC, '9a411649c1ce197276ed73446ad55c1ca418c9a3b46ff5e2f7940f15f51882c5')
    snapshot = json.loads(anchor.read_bytes())
    record = json.loads(record.read_bytes())
    owner = record['owned']
    require(record['stageComplete'] is False and snapshot['quitRequested'] and
            not snapshot['confirmationClicked'] and not snapshot['closeReceiptPresent'], 'not original failed wait')
    require(owner['identity'] == snapshot['original'] and owner['target'] == snapshot['target'] and
            owner['exact']['userData'] == str(RUNTIME/'userData') and
            owner['exact']['exe'] == str(APP/'MacOS/WillYou'), 'wrong instance')
    f = RUNTIME/'userData/smartdd.db'
    st = exact(f, f).stat()
    require(owner['dataIdentity'] == snapshot['database'] == {'device': st.st_dev, 'inode': st.st_ino}, 'wrong db')
    for pid, expected in ((PARENT, snapshot['controller']), (PID, snapshot['original'])):
        current = json.loads(subprocess.check_output([str(PROC), str(pid)], timeout=4))
        require(current == expected and current['pid'] == pid and current['state'] == 'running','wrong birth')
    return dict(app=snapshot['original'], parent=snapshot['controller'], db=owner['dataIdentity'],
                target=owner['target'], controls='indirect child normal and nonzero')

def observe():
    exact(Path(__file__).parent, BASE)
    require(not (BASE/'registered.json').exists() and not (BASE/'outcome.json').exists(),'receipt exists')
    controls = json.loads((BASE/'controls-final.json').read_bytes())
    require([c['observed']['code'] for c in controls['controls']] == [0, 7] and controls['rejected'] == 6, 'controls')
    checked(APP/'Resources/app.asar','91a4a0a4260785f1afeea37c5f2522e6555027beb1a2ee98aa4506047b8c73ac')
    checked(APP/'MacOS/WillYou','09a4588230d7f674d17e3381478020fce7b7eea337826658e98857e7f2b5ebaa')
    prior = validate_original()
    with closing(select.kqueue()) as q:
        register(q, PID)
        require(validate_original() == prior, 'changed during registration')
        save('registered.json', dict(time=now(), source='macOS EVFILT_PROC + NOTE_EXITSTATUS',
             owner=prior, observerPid=os.getpid(), timeoutSeconds=28800,
             requestOrSignalSent=False, actionCount=0))
        deadline = time.monotonic()+28800
        event = None
        while event is None and time.monotonic() < deadline:
            event = read_exit(q,PID,min(120,max(0,deadline-time.monotonic())))
        save('outcome.json', dict(time=now(), owner=prior, event=event, timedOut=event is None,
             originalChildProcessCallback=False, confirmationObserved=False,
             independentExitStatusOnly=True, actionCount=0))

if __name__ == '__main__':
    os.umask(0o077)
    require(sys.platform == 'darwin' and Path(__file__).parent == BASE,'test root')
    if sys.argv[1:] == ['--self-test']:
        self_test()
    elif sys.argv[1:] == ['--observe-ies256']:
        observe()
    else:
        raise ValueError("unsupported action")
