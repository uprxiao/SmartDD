"""Separate controlled execution of the native Codex author's original Python Playwright test.
No installed state modified; broaden only exact installed browser runtime read/exec scope,
retain fresh private HOME/TMP/database and loopback-only networking. Independent Node
tests remain a separate layer. Original source is unmodified.
"""
import sys,os,json,signal,hashlib,subprocess
from pathlib import Path
from sandbox_driver import conf,PYTHON,quote
from run_team_tests import ident
import playwright
ROOT=Path(__file__).resolve().parents[1];E=ROOT/'evidence'
mode,label,project=sys.argv[1:];p=Path(project).resolve();q=ROOT/'qa'/label;q.mkdir();o=E/'actual-verification'/label;o.mkdir(parents=True)
package=Path(playwright.__file__).resolve().parent
cat=json.loads((package/'driver/package/browsers.json').read_text())
ver=next(x['revision'] for x in cat['browsers'] if x['name']=='chromium-headless-shell')
cache=Path('/Users/liubu/Library/Caches/ms-playwright')
selected=cache/('chromium_headless_shell-'+ver);node=(package/'driver/node').resolve()
shell=selected/'chrome-headless-shell-mac-arm64/chrome-headless-shell'
assert shell.is_file() and node.is_file(), 'existing exact version is absent'
profile,env=conf(p,q);s=profile.read_text()
# Existing system/runtime permissions unchanged; list metadata/read only exact cache subtree.
x='(deny file-read-data (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders"))'
y='(deny file-read-data (require-all (subpath "/Users") (require-not (require-any (literal '+quote(cache)+') (subpath '+quote(selected)+')))) (subpath "/Volumes") (subpath "/private/var/folders"))'
assert s.count(x)==1;s=s.replace(x,y)
x='(deny process-exec (require-not (literal '+quote(PYTHON)+')))'
y='(deny process-exec (require-not (require-any (literal '+quote(PYTHON)+') (literal '+quote(node)+') (literal '+quote(shell)+'))))'
assert s.count(x)==1;s=s.replace(x,y);profile.write_text(s)
env['PLAYWRIGHT_BROWSERS_PATH']=str(cache)
if mode=='preflight':
 args=['-c','from playwright.sync_api import sync_playwright;\nwith sync_playwright() as p:\n b=p.chromium.launch(headless=True); page=b.new_page(); page.goto("data:text/html,<h1>probe</h1>"); assert page.locator("h1").inner_text()=="probe"; b.close(); print("actual browser preflight ok")']
else:
 args=['-m','unittest','discover','-s',str(p/'tests'),'-p','test_b_browser.py','-v']
cmd=['/usr/bin/sandbox-exec','-f',str(profile),str(PYTHON),*args]
res={'mode':mode,'scope':'exact installed driver and shell executable only; local isolated project; no model credentials, no external network, no new downloads','selectedBrowser':str(shell),'selectedBrowserSHA256':hashlib.sha256(shell.read_bytes()).hexdigest(),'selectedDriverSHA256':hashlib.sha256(node.read_bytes()).hexdigest(),'argv':cmd,'sandboxProfile':s}
pr=subprocess.Popen(cmd,cwd=p,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True,text=True)
birth=ident([str(pr.pid)]);res['ownedProcess']=birth
try:
 try:out,err=pr.communicate(timeout=100)
 except subprocess.TimeoutExpired:
  res['timedOut']=True;os.killpg(pr.pid,signal.SIGTERM)
  try:out,err=pr.communicate(timeout=5)
  except subprocess.TimeoutExpired:os.killpg(pr.pid,signal.SIGKILL);out,err=pr.communicate(timeout=5)
 res.update({'exit':pr.returncode,'stdout':out,'stderr':err})
finally:
 res['ownedGroupAfter']=ident(['--owned-process-group',str(pr.pid),birth.get('startedAt','')]);(o/'result.json').write_text(json.dumps(res,ensure_ascii=False,indent=2)+'\n')
print('exit',res.get('exit'),'cleanup',res['ownedGroupAfter'].get('state'),'out',str(res.get('stdout',''))[-1000:],'err',str(res.get('stderr',''))[-2000:])
sys.exit(0 if res.get('exit')==0 and res['ownedGroupAfter'].get('state')=='stopped' else 1)
