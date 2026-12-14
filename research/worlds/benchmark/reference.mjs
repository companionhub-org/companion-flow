import {Model,lit,ref,op,set,print} from '../../g1/builder.mjs';
export const flow={format:'flow',program:'signal stock=10\nderive double=stock*2\nevent adjust(delta)\non adjust(delta){stock=stock+delta print(double)}'};
export const ir={format:'ir',program:new Model().signal('stock',10).derive('double',op('*',ref('stock'),lit(2))).event('adjust','delta').on('adjust',set('stock',op('+',ref('stock'),ref('delta'))),print(ref('double'))).build()};
