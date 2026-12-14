"""Aggregate voluntary local exports; no network, no raw IDs in result."""
import json,sys,re
from pathlib import Path
metrics=('runs','completed','customRuns','replays'); records={}
for name in sys.argv[1:]:
 p=Path(name)
 if p.stat().st_size>100_000: raise ValueError('size')
 x=json.loads(p.read_text()); assert x['version']==1 and isinstance(x['id'],str) and len(x['id'])<=100
 assert set(x)=={'version','id','activeDays',*metrics}
 r=records.setdefault(x['id'],{**dict.fromkeys(metrics,0),'activeDays':set()})
 for k in metrics:
  assert type(x[k]) is int and 0<=x[k]<=10**9; r[k]=max(r[k],x[k])
 assert all(isinstance(d,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}',d) for d in x['activeDays']);r['activeDays'].update(x['activeDays'])
print(json.dumps({'consenting_installations':len(records),'active_installations':sum(bool(r['activeDays']) for r in records.values()),**{k:sum(r[k] for r in records.values()) for k in metrics},'warning':'Voluntary snapshots, not unique people or total site users.'},indent=2))
