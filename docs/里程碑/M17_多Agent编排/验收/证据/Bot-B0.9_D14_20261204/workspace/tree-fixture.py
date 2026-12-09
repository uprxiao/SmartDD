import pathlib,json
base=pathlib.Path('/tmp/d14-workspace/tree')
for d in ('level1/level2/level3/level4','empty','.hidden','node_modules'): (base/d).mkdir(parents=True, exist_ok=True)
data={'A.txt':'Tree A baseline\n','B.txt':'Tree B baseline\n','.env':'EXAMPLE=synthetic\n','.gitignore':'only synthetic\n','.hidden/x':'hidden\n','node_modules/x':'test fixture\n','level1/level2/level3/level4/example.txt':'example\n'}
for p,v in data.items(): (base/p).write_text(v)
pathlib.Path('/tmp/d14-workspace/evidence/tree-manifest.json').write_text(json.dumps({'root':str(base.resolve()),'files':[{'relativePath':x} for x in data]},indent=2)+'\n')
