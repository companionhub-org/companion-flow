"""Trusted, locally authored Python reference, not an arbitrary-code runner.
Implements finite external contracts without TSTM, microsteps, or effect IDs.
Input: task, plan, requested sample times. Never reads oracle/expected outputs.
"""
import json
import sys

def run(task, plan, sample_times):
    init = {'reactive-diamond':{'stock':10,'total':31}, 'event-order':{'x':1},
            'temporal-boundaries':{'x':0},'transaction-rollback':{'x':2,'ratio':6},
            'alternative-effects':{'reading':20,'corrected':20,'accepted':False,'difference':0}}[task]
    s = init.copy(); outputs=[]; requests=[]; states=[]; fault=None
    actions=[a for stage in plan for a in stage['inputs']]
    timed={}
    for a in actions: timed.setdefault(a['at'],[]).append(a)
    if task=='temporal-boundaries':
        for t,kind in [(2,'increase'),(5,'triple')]: timed.setdefault(t,[]).insert(0,{'kind':kind})
    if task=='alternative-effects':
        timed.setdefault(2,[]).insert(0,{'kind':'request'})
        timed.setdefault(6,[]).insert(0,{'kind':'report'})
    for t,group in sorted(timed.items()):
        def out(value): outputs.append({'t':t,'value':value})
        notes=[]
        for a in group:
            if task=='reactive-diamond':
                s['stock']+=a['args'][0]; s['total']=s['stock']*3+1; out(s['total'])
            elif task=='event-order':
                s['x']+=a['args'][0]; notes.append(s['x']); out(s['x']); s['x']*=2; out(s['x'])
            elif task=='temporal-boundaries':
                s['x']=s['x']+2 if a['kind']=='increase' else s['x']*3 if a['kind']=='triple' else s['x']+a['args'][0]; out(s['x'])
            elif task=='transaction-rollback':
                n=a['args'][0]
                if n==0: fault={'t':t,'reason':'division-by-zero'}; break
                s['x']=n; s['ratio']=12/n; out(n); notes.append(n)
            elif task=='alternative-effects':
                if a['kind']=='request': requests.append({'t':t,'service':'mock','payload':s['reading']}); out('requested')
                elif a['kind']=='report': out(s['corrected'])
                else: s['accepted']=a['ok']; s['corrected']=a['value']; s['difference']=s['corrected']-s['reading']; out(s['accepted']); out(s['difference'])
        if not fault:
            for n in notes:
                out(n)
                if task=='event-order': out(s['x'])
        states.append((t,s.copy()))
        if fault: break
    samples=[{'t':t,'values':next((v for when,v in reversed(states) if when<=t),init)} for t in sample_times]
    return {'initial':init,'samples':samples,'outputs':outputs,'requests':requests,'status':'faulted' if fault else 'complete','fault':fault,'final':s}

if __name__=='__main__':
    data=json.load(sys.stdin)
    json.dump([run(r['task'],r['plan'],r['sampleTimes']) for r in data],sys.stdout,allow_nan=False)
