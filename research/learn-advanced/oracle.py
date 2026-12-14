import json,sys
from collections import defaultdict

def simulate(case,policy):
    level={k:2 for k in 'AB'}; wins=dict.fromkeys('AB',0); streak=wins.copy(); last=wins.copy(); timeouts=wins.copy(); pending=dict.fromkeys('AB',None)
    def snapshot():
        return {k:dict(level=level[k],progress=wins[k],streak=streak[k],active=pending[k][0] if pending[k] else 0,serial=last[k],deadline=pending[k][1] if pending[k] else 0,expired=timeouts[k]) for k in 'AB'}
    buckets=defaultdict(list)
    for a in case['actions']: buckets[a['at']].append(a)
    rows=[]
    for now in range(1,case['horizon']+1):
        for k,p in list(pending.items()):
            if p is not None and p[1]<=now:
                pending[k]=None; timeouts[k]+=1
        outputs=[]
        for a in buckets[now]:
            k=a['track']; p=pending[k]
            if a['kind']=='submit':
                if p is None:
                    last[k]+=1; pending[k]=(last[k],now+policy['timeout'])
                response=pending[k][0]
            else:
                response=p is not None and p[0]==a['id'] and (a['kind']=='cancel' or a['score'] in (0,1))
                if response:
                    pending[k]=None
                    if a['kind']=='grade':
                        if a['score']==0: level[k]=max(1,level[k]-1);streak[k]=0
                        else:
                            wins[k]+=1; streak[k]+=1
                            if streak[k]==policy['threshold']:level[k]=min(4,level[k]+1);streak[k]=0
            outputs.append(dict(output=response,state=snapshot()))
        rows.append(dict(at=now,inputs=outputs,state=snapshot()))
    return rows
q=json.load(sys.stdin);json.dump([simulate(c,q['policy']) for c in q['cases']],sys.stdout,separators=(',',':'))
