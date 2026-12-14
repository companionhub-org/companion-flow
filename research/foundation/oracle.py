"""Independent domain oracles, not a second Flow interpreter.
Input: JSON case definitions. Output: business observables; no Flow imports.
All expected values are integers except the service's exact reciprocal results.
"""
import json, sys, heapq


def warehouse(case, multiplier=1):
    stock, reserved, shipped, received = 12, 0, 0, 0
    queue, outputs, barriers = [], [], []
    seq = 0
    safe, conserved, nonnegative_reserved = True, True, True

    def schedule(t, micro, name, amount=0):
        nonlocal seq
        heapq.heappush(queue, (t, micro, seq, name, amount))
        seq += 1

    def values():
        return dict(stock=stock, reserved=reserved, shipped=shipped, received=received,
                    accounted=stock+reserved+shipped, supplied=12+received)

    schedule(3, 0, 'audit')
    for stage in case['plan']:
        for item in stage['inputs']:
            schedule(item['at'], 0, item['name'], item['args'][0])
        while queue and queue[0][0] <= stage['until']:
            t, micro, _, name, n = heapq.heappop(queue)
            if name == 'intake':
                stock += n
                received += n
                value = stock
            elif name == 'reserve':
                stock -= n
                reserved += n
                schedule(t, micro+1, 'pack', n)
                value = stock
            elif name == 'pack':
                reserved -= n
                shipped += multiplier*n
                value = shipped
            elif name == 'audit':
                value = stock+reserved+shipped
                schedule(t+3, 0, 'audit')
            else:
                raise ValueError(name)
            outputs.append({'at': t, 'value': value})
            safe &= stock >= 0
            conserved &= stock+reserved+shipped == 12+received
            nonnegative_reserved &= reserved >= 0
        barriers.append({'until': stage['until'], 'values': values()})
    return dict(status='complete', diagnostic=None, frontier=case['plan'][-1]['until'],
                final=values(), queued=len(queue), pending=0, barriers=barriers,
                outputs=outputs, requests=[], checks=dict(stock='pass' if safe else 'fail',
                conservation='pass' if conserved else 'fail', reserved='pass' if nonnegative_reserved else 'fail'))


def service(case):
    # One simulated instrument lookup requested at t=1. The reply must arrive
    # no later than t=4. Positive reading restores the calibrated result; zero
    # causes division failure, so all staged writes and output are discarded.
    reading, inverse = 4, 3
    outputs = [{'at': 1, 'value': 'request'}]
    requests = [{'at': 1, 'capability': 'instrument', 'payload': 12}]
    barriers = [{'until': 1, 'values': {'reading': 4, 'inverse': 3}}]
    queued, pending = 0, 1
    frontier, status, diagnostic = 1, 'complete', None
    at = None
    response = case.get('response')
    if response and response['id'] != 1:
        status, diagnostic = 'rejected', 'E_INPUT'
    else:
        if response:
            at = response['at']
            queued = 1
        for until in [3, 6]:
            if queued and at <= until:
                queued, pending = 0, 0
                v = response['value']
                if v == 0:
                    status, diagnostic = 'faulted', 'E_DIV_ZERO'
                    break
                reading, inverse = v, 12/v
                outputs += [{'at': at, 'value': 'response'}, {'at': at, 'value': inverse}]
            frontier = until
            barriers.append({'until': until, 'values': {'reading': reading, 'inverse': inverse}})
    matched = any(o['value'] == 'response' and o['at'] <= 4 for o in outputs)
    # Contract uses closure of a deadline, not the timestamp of an aborted transition.
    timely = 'pass' if matched and frontier >= 1 else 'fail' if frontier >= 4 else 'inconclusive'
    return dict(status=status, diagnostic=diagnostic, frontier=frontier,
                final={'reading': reading, 'inverse': inverse}, queued=queued, pending=pending,
                barriers=barriers, outputs=outputs, requests=requests,
                checks={'timely': timely, 'positive': ('fail' if reading < 0 else 'pass' if status=='complete' else 'inconclusive')})


def optimization(case):
    # A controller receives a job size. It must deliver exactly twice the job
    # size and provide a response in <=3 ms. Allow explicit independent choices
    # of multiplier and delay; score sum of final work, max last-output time.
    rows=[]
    for mult in case['multipliers']:
        for delay in case['delays']:
            if mult != 2 or delay > 3:
                continue
            rows.append({'multiplier':mult, 'delay':delay,
                         'values':[sum(v*mult for v in case['sizes']), max(t+delay for t in case['times'])]})
    return [r for r in rows if not any(q['values'][0]>=r['values'][0] and q['values'][1]<=r['values'][1] and q['values']!=r['values'] for q in rows)]


def main():
    inp=json.load(sys.stdin)
    print(json.dumps({'warehouse': [[warehouse(c, 1), warehouse(c, 2)] for c in inp['warehouse']],
                      'service': [service(c) for c in inp['service']],
                      'optimization': optimization(inp['optimization'])}, separators=(',', ':')))

if __name__ == '__main__':
    main()
