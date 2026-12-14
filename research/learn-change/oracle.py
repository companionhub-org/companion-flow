"""Separate closed-form notification schedule for the bounded pilot; not an independent author."""
import json,sys
q=json.load(sys.stdin)
def evaluate(c, inputs):
    submissions=[(i,x) for i,x in enumerate(inputs) if x['name'].startswith('submit')]
    counts={k:sum(x['name']=='submit'+k for _,x in submissions) for k in 'AB'}
    events=[]
    for i,x in submissions:
        k=x['name'][-1]
        events.extend([(x['at'],0,i,'request'+k),(x['at']+c[k.lower()],1,x['at']*100+i,'done'+k)])
    # All audits in this contract occur after the last possible completion.
    for i,x in enumerate(inputs):
        if x['name'].startswith('audit'):
            k=x['name'][-1];report=('B' if k=='A' else 'A') if c['wrongAudit'+k] else k
            events.append((x['at'],0,i,counts[report]))
    return dict(state=dict(pendingA=0,pendingB=0,doneA=counts['A'],doneB=counts['B']),outputs=[dict(at=t,value=v) for t,_,_,v in sorted(events)],queued=0)
json.dump([evaluate(x['config'],x['inputs']) for x in q],sys.stdout,separators=(',',':'))
