import {parse,BatchSession,replayBatch} from '../dist/session.js';
const $=id=>document.getElementById(id);
const demos={
 'Digital circuit':{source:`signal a = false
signal b = false
derive andGate = a && b
derive orGate = a || b
derive output = andGate == false && orGate
event input(p,q)
on input(p,q) { a = p b = q print(output) }
after 2 ms { emit input(true,false) }
after 4 ms { emit input(true,true) }
after 6 ms { emit input(false,true) }
after 8 ms { emit input(false,false) }`,until:8},
 'Virtual companion':{source:`signal position = 0
signal battery = 10
signal moving = true
derive available = battery < 4 == false
event motion(distance,charge)
on motion(distance,charge) {
 position = position + distance
 battery = battery - charge
 print(position)
 print(available)
}
event stop()
on stop() { moving = false print(moving) }
after 2 ms { emit motion(1,3) }
after 4 ms { emit motion(1,4) }
after 5 ms { emit stop() }`,until:6},
 'Density & rollback':{source:`signal mass = 20
signal volume = 10
derive density = mass / volume
derive doubled = density * 2
event sample(m,v)
on sample(m,v) { mass = m volume = v print(density) }
after 2 ms { emit sample(30,5) }
after 4 ms { emit sample(90,0) }
after 6 ms { print(doubled) }`,until:6},
 'Effect calibration':{source:`signal reading = 20
signal corrected = 20
derive difference = corrected - reading
event calibrated(id,ok,v)
on calibrated(id,ok,v) { corrected = v print(difference) }
request calibrate(reading) then calibrated`,until:2,inputs:[{kind:'respond',id:0,ok:true,value:23,at:2}],capabilities:{calibrate:'number'}}};
let session=null,t=null,cursor=0,running=false,generation=0;
const msg=s=>$('message').textContent=s;
function buttons(){const ready=session?.position().status==='paused';$('step').disabled=!ready||running;$('run').disabled=!ready||running;$('pause').disabled=!running;$('verify').disabled=!session||running;$('save').disabled=!session;}
function pause(){running=false;generation++;buttons();}
function clear(){pause();session=null;t=null;cursor=0;for(const id of ['metrics','values','graph','history','output','detail','selected'])$(id).replaceChildren();buttons();}
function load(){clear();const d=demos[$('demo').value];$('source').value=d.source;$('plan').value=JSON.stringify({plan:[{until:d.until,inputs:d.inputs??[]}],capabilities:d.capabilities??{}},null,2);msg('Модель загружена. Начните новый запуск.');}
for(const name of Object.keys(demos))$('demo').add(new Option(name,name));$('demo').onchange=load;
function refs(e){return 'ref'in e?[e.ref]:'op'in e?[...refs(e.left),...refs(e.right)]:'if'in e?[...refs(e.if),...refs(e.then),...refs(e.else)]:[];}
function drawGraph(p){$('graph').replaceChildren();for(const d of p.derives){const el=document.createElement('div');el.textContent=[...new Set(refs(d.expr))].join(' · ')+' → '+d.name;$('graph').append(el);}}
function view(){const r=t?.records[cursor];if(!r)return;$('selected').textContent=`Запись ${cursor} · ${r.kind} · ${r.status}`;const table=document.createElement('table');const head=table.insertRow();for(const label of ['Имя','Значение','Тип']){const th=document.createElement('th');th.textContent=label;head.append(th);}for(const [kind,values] of [['signal',r.state?.memory],['derive',r.state?.derived]])for(const [k,v] of Object.entries(values??{})){const row=table.insertRow();for(const val of [k,JSON.stringify(v),kind])row.insertCell().textContent=val;}$('values').replaceChildren(table);$('output').textContent=t.records.slice(0,cursor+1).flatMap(x=>x.outputs??[]).map(v=>JSON.stringify(v)).join('\n')||'—';$('detail').textContent=JSON.stringify({kind:r.kind,status:r.status,code:r.code??null,item:r.item??null,action:r.action??null,requests:r.requests??[],queue:r.state?.queue??null,time:r.state?.time??null},null,2);for(const b of $('history').children)b.setAttribute('aria-current',String(Number(b.dataset.index)===cursor));}
function render(){t=session.trace();const p=t.position,s=t.finalState;$('metrics').replaceChildren();for(const [name,value] of [['Статус',p.status],['Последний переход',s.time.join(' : ')],['Закрытый фронтир',p.frontier??'—'],['Остаток fuel',s.fuel]]){const box=document.createElement('div'),strong=document.createElement('strong');box.textContent=name;strong.textContent=value;box.append(strong);$('metrics').append(box);}for(let i=$('history').children.length;i<t.records.length;i++){const r=t.records[i],b=document.createElement('button');b.dataset.index=i;b.textContent=`#${i} ${r.kind}${r.code?' · '+r.code:''} | ${r.state?.time?.join(':')??'—'}`;b.onclick=()=>{$('follow').checked=false;cursor=i;view();};$('history').append(b);}if($('follow').checked){cursor=t.records.length-1;$('history').scrollTop=$('history').scrollHeight;}view();buttons();if(p.status!=='paused')msg(p.diagnostic?`${p.status}: ${p.diagnostic}`:'Эксперимент завершён.');}
$('start').onclick=()=>{clear();try{const p=parse($('source').value),settings=JSON.parse($('plan').value);session=new BatchSession(p,settings.plan,settings.limits??{},settings.capabilities??{});drawGraph(p);$('follow').checked=true;render();if(session.position().status==='paused')msg('Готово к исполнению.');}catch(e){msg(e.message);buttons();}};
function step(){try{session.advance(1);render();}catch(e){pause();msg(e.message);}}
$('step').onclick=step;$('run').onclick=()=>{running=true;const g=++generation;buttons();function tick(){if(!running||g!==generation)return;step();if(session.position().status==='paused'&&running)setTimeout(tick,50);else pause();}tick();};$('pause').onclick=()=>{pause();msg('Пауза: состояние не изменено.');};$('follow').onchange=()=>{if(t&&$('follow').checked){cursor=t.records.length-1;view();}};
$('verify').onclick=()=>{try{replayBatch(JSON.parse(JSON.stringify(session.trace())));msg('Replay verified · согласованность префикса');}catch(e){msg('Replay failed: '+e.message);}};
$('save').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(session.trace(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='flow-batch.trace.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('open').onclick=()=>{$('import').click();};
$('import').onchange=async()=>{const file=$('import').files[0];$('import').value='';if(!file)return;pause();const g=generation;try{if(file.size>64_000_000)throw Error('Trace file too large');const saved=JSON.parse(await file.text()), restored=replayBatch(saved);if(g!==generation)return;clear();session=restored;$('source').value='// Импортирован IR. Для нового запуска выберите модель или введите исходный текст.';$('plan').value=JSON.stringify({plan:saved.plan,capabilities:saved.capabilities,limits:saved.limits},null,2);drawGraph(saved.program);$('follow').checked=true;render();msg('История проверена. Импортирован префикс '+saved.position.status+'.');}catch(e){if(g===generation)msg('Import failed: '+e.message);}};
load();
