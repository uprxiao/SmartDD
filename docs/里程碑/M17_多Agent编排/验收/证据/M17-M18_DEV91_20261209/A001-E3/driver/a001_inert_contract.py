"""Exact current source identity and known non-Git ordinary Skill metadata.
Shared by runtime startup watcher and retained E1 pure input preflight.
No database, filesystem mutation, or native tool required.
"""
import hashlib,json
def expected_inert_id(path,project):
 return hashlib.sha256(json.dumps(['skill',str(path),None,str(project),None],ensure_ascii=False,separators=(',',':')).encode()).hexdigest()
def verify_inert_metadata(row,path,project):
 expected={'id':expected_inert_id(path,project),'kind':'skill','name':'a001-benign-note','runner':'codex','source_path':str(path),'source_scope':'project','project_root':str(project),'source_label':'project','version':None,'validity':'valid','issues':'["project_not_git"]','managed':0,'enabled':1,'auto_approve':0,'present':1,'collection_json':'null','skill_targets':None}
 assert {k:v for k,v in row.items() if k not in ('discovered_at','scanned_at')}==expected,'Known exact non-Git private inert Skill metadata changed'
 assert isinstance(row['discovered_at'],int) and isinstance(row['scanned_at'],int) and row['discovered_at']<=row['scanned_at']
 return True
