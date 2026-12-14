import {sources} from './references.mjs';
// Each edit has an explicit behavioral witness in the published task suite.
// This curated set is not a random sample of all bugs.
const edit=(task,id,from,to,witness)=>{const source=sources[task];if(!source.includes(from))throw Error(id);return {task,id,witness,candidate:{format:'flow',program:source.replace(from,to)}};};
export const mutations=[
 edit('reactive-diamond','wrong-operator','stock+delta','stock-delta',1),
 edit('reactive-diamond','wrong-initial','stock=10','stock=11',0),
 edit('reactive-diamond','wrong-derived','stock*2','stock*3',0),
 edit('reactive-diamond','ignore-input','stock+delta','stock+3',2),
 edit('reactive-diamond','final-correct-output-wrong','print(total)','print(double)',1),
 edit('reactive-diamond','extra-output','print(total)','print(total) print(total)',1),
 edit('reactive-diamond','extra-future-work','print(total)','print(total) after 20 ms {print(1)}',1),
 edit('event-order','handler-order','on add(n){x=x+n print(x) emit note(x)} on add(n){x=x*2 print(x)}','on add(n){x=x*2 print(x)} on add(n){x=x+n print(x) emit note(x)}',1),
 edit('event-order','missing-event','emit note(x)','',1),
 edit('event-order','duplicate-event','emit note(x)','emit note(x) emit note(x)',1),
 edit('event-order','stale-capture','emit note(x)','emit note(n)',1),
 edit('event-order','wrong-read','print(v) print(x)','print(x) print(v)',1),
 edit('temporal-boundaries','timer-early','after 5 ms','after 4 ms',0),
 edit('temporal-boundaries','timer-late','after 5 ms','after 6 ms',0),
 edit('temporal-boundaries','duration-zero','after 2 ms','after 0 ms',0),
 edit('temporal-boundaries','repeated-timer','after 2 ms','every 2 ms',0),
 edit('temporal-boundaries','wrong-final-same-path','x=x+2 print(x)','x=x+2 print(0)',0),
 edit('transaction-rollback','avoid-required-fault','ratio=12/x','ratio=12/(x+1)',1),
 edit('transaction-rollback','wrong-fault-code','x=v print(x) emit note(x)','x=v print(1+true) emit note(x)',1),
 edit('transaction-rollback','split-atomicity','x=v print(x) emit note(x)','after 0 ms {x=2 print(x)} x=v print(x) emit note(x)',0),
 edit('transaction-rollback','no-rollback-witness-output','x=v print(x) emit note(x)','x=v emit note(x)',0),
 edit('alternative-effects','wrong-payload','mock(reading)','mock(0)',0),
 edit('alternative-effects','wrong-response','corrected=v','corrected=20',0),
 edit('alternative-effects','ignore-failure','accepted=ok','accepted=true',2),
 edit('alternative-effects','wrong-effect-timing','after 2 ms','after 3 ms',0),
 edit('alternative-effects','duplicate-request','request mock(reading) then done','request mock(reading) then done request mock(reading) then done',0)
];
