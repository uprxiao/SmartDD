import sys,os
from pathlib import Path
from continue_roles import runscript,invoke
from host_state import read
from native_roles import ROOT,E
import continue_roles
continue_roles.base_env['D19_FLASH_REDUCED_THINKING']='1'
labels=['17-flash-s1','18-flash-s2','19-flash-s3','20-flash-s4']
try:
 for i in (2,3):
  l=labels[i];runscript('flash_replan.py',['prepare',i,l,*labels[:i]])
  invoke('T03',l,['implement'],None,'lead-approved distinct current slice; reduced thinking/unchanged cap; preserved candidate not prior success')
  runscript('flash_replan.py',['consume',i,l])
 runscript('flash_replan.py',['assemble',*labels])
except Exception as e:print('FLASH_REST_STOP',str(e),flush=True);sys.exit(2)
