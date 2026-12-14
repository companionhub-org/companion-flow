"""Domain reference, no Flow/TS code or traces read. Inputs supplied via stdin."""
import sys,json

def run(actions,threshold):
    level,completed,consecutive,current,last=2,0,0,0,0
    rows=[]
    for a in actions:
        kind=a['kind']
        if kind=='ask':
            if current==0:
                last+=1
                current=last
            answer=current
        else:
            answer=current!=0 and a['id']==current and (kind=='cancel' or a['score'] in (0,1))
            if answer:
                current=0
                if kind=='grade':
                    if a['score']==0:
                        level=max(level-1,1)
                        consecutive=0
                    else:
                        completed+=1
                        consecutive=(consecutive+1)%threshold
                        if consecutive==0:
                            level=min(level+1,4)
        rows.append({'state':dict(level=level,progress=completed,streak=consecutive,active=current,serial=last),'output':answer})
    return rows
q=json.load(sys.stdin)
json.dump([run(x,q['threshold']) for x in q['cases']],sys.stdout,separators=(',',':'))
