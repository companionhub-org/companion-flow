import { Model, lit, ref, op, set, print, emit, after, every, request } from './builder.mjs';
const r = ref, l = lit;
export function model(rate = 2) {
    return new Model()
        .signal('level', 10).signal('rate', rate).signal('scale', 1)
        .derive('reserve', op('*', r('level'), r('scale')))
        .derive('low', op('<', r('level'), l(8)))
        .derive('ratio', op('/', l(100), r('level')))
        .event('refill', 'amount').event('calibrated', 'id', 'ok', 'value')
        .on('refill', set('level', op('+', r('level'), r('amount'))), print(l('refilled')), print(r('reserve')))
        .on('calibrated', set('scale', r('value')), print(r('ok')), print(r('reserve')))
        .start(every(2, set('level', op('-', r('level'), r('rate'))), print(r('level')), print(r('low'))), after(4, emit('refill', l(5))), after(3, request('calibrate', r('level'), 'calibrated')), after(8, print(l('checkpoint'))))
        .build();
}
