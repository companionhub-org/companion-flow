// Substantively different implementations of the finite behavioral contracts.
// These deliberately need not match the TSTM conformance oracle's internal structure.
export const alternatives={
 'reactive-diamond':'signal inventory=10 derive stock=inventory derive total=inventory*3+1 event adjust(delta) on adjust(delta){inventory=inventory+delta print(total)}',
 'event-order':'signal storage=1 derive x=storage event add(n) event captured(v) on add(n){storage=storage+n print(storage) emit captured(storage) storage=storage*2 print(storage)} on captured(v){print(v) print(storage)}',
 'temporal-boundaries':'signal accumulator=0 derive x=accumulator event add(n) on add(n){accumulator=n+accumulator print(x)} after 2 ms {accumulator=2+accumulator print(x)} after 5 ms {accumulator=accumulator+accumulator+accumulator print(x)}',
 'transaction-rollback':'signal storage=2 derive x=storage derive denominator=x derive ratio=12/denominator event setValue(v) event notify(n) on setValue(v){storage=v print(v) emit notify(v)} on notify(n){print(n)}',
 'alternative-effects':'signal reading=20 signal offset=0 signal accepted=false derive corrected=reading+offset derive difference=offset event done(id,ok,v) on done(id,ok,v){accepted=ok offset=v-reading print(accepted) print(difference)} after 1 ms {reading=reading} after 2 ms {request mock(reading) then done print("requested")} after 6 ms {print(corrected)}'
};
