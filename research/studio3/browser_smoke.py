"""Real offline Chromium integration + cross-checks using unchanged Node CLI.
Run from any directory: python research/studio3/browser_smoke.py
"""
from pathlib import Path
import json, subprocess, tempfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
project=root.parents[1]
html=root/'Companion-Flow-Studio-3.html'

def read(p):return json.loads((project/p).read_text())
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True,offline=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(html.read_text())
    page.wait_for_function("document.querySelector('#baseline').value.length>0")
    def tab(name):page.locator(f'[data-tab={name}]').click()
    def wait(prefix='Операция завершена:'):
        try:page.wait_for_function("prefix=>document.querySelector('#cancel').disabled && document.querySelector('#message').textContent.startsWith(prefix)",arg=prefix,timeout=30000)
        except Exception:raise AssertionError(page.locator('#message').inner_text())
    def run(button,prefix='Операция завершена:'):
        page.locator(button).click();wait(prefix)
    def download():
        tab('evidence')
        with page.expect_download() as d:page.locator('#download').click()
        return d.value.path().read_bytes()
    def current_spec():
        spec=json.loads(page.locator('#spec').input_value());spec['baseline']=page.locator('#baseline').input_value()
        if page.locator('#compare').is_checked():spec['candidate']=page.locator('#candidate').input_value()
        return spec
    def parity(kind,b,request=None):
        base=Path(tmp);s=base/'spec.json';q=base/'request.json';e=base/'evidence.json';s.write_text(json.dumps(current_spec(),ensure_ascii=False));e.write_bytes(b)
        cli=project/f'research/{kind}/cli.mjs';cmd='run-shared' if kind=='exploration' else 'run'
        tail=[]
        if request is not None:q.write_text(json.dumps(request));tail=[str(q)]
        expected=subprocess.check_output(['node',str(cli),cmd,str(s),*tail],cwd=project)
        assert b==expected,(kind,'byte mismatch')
        result=json.loads(subprocess.check_output(['node',str(cli),'verify',str(e),str(s),*tail],cwd=project));assert result['status']=='verified'
        run('#verify','Verified:');return json.loads(b)
    for demo,count in [('resource',4),('service',6),('lift',3),('reservoir',18),('companion',12),('regression',4)]:
        page.select_option('#demo',demo);run('#run');assert page.locator('#rows tr').count()==count
        b=download();doc=parity('exploration',b);assert doc['result']['summary']['visited']==count
        tab('explore');page.locator('#rows tr').last.locator('button').click();wait();assert 'Сценарий' in page.locator('#record-label').inner_text()
        original=page.locator('#record').inner_text();page.locator('#prev').click();page.locator('#next').click();assert original==page.locator('#record').inner_text()
        assert download()==b
        print(f'{demo}: {count} scenarios, byte parity Node CLI, verification in browser + Node, read-only history PASS')
    page.select_option('#demo','regression');tab('min');run('#minimize');b=download();q=json.loads(page.locator('#min-request').input_value());doc=parity('minimization',b,q);assert doc['result']['summary']['retainedInputs']==2
    tab('min');page.locator('#use-reduced').click();assert 'Сокращённый' in page.locator('#record-label').inner_text();print('regression minimization: 48 -> 2, parity + bound verification PASS')
    for demo in ['resource','service']:
        page.select_option('#demo',demo);tab('repair');run('#repair-run');b=download();q=json.loads(page.locator('#repair-request').input_value());doc=parity('repair',b,q);assert doc['result']['summary']['termination']=='accepted-in-finite-domain'
        if demo=='resource':
            # Inspect pre-existing Node document through browser, bound to the same inputs.
            old=(project/'research/repair/examples/resource.evidence.json').read_bytes();page.locator('#file').set_input_files({'name':'old.json','mimeType':'application/json','buffer':old});wait('Verified:')
            bad=json.loads(old);bad['result']['summary']['termination']='fabricated';page.locator('#file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()});wait('Операция не завершена:');assert 'E_REPAIR_EVIDENCE' in page.locator('#verification').inner_text()
            assert download()==json.dumps(json.loads(old),ensure_ascii=False,separators=(',',':')).encode() or json.loads(download())==json.loads(old)
        tab('repair');before=page.locator('#baseline').input_value();page.locator('#use-repair').click();assert page.locator('#baseline').input_value()==before;assert page.locator('#compare').is_checked();run('#run');d=json.loads(download());assert d['result']['summary']['candidate']['passing']==d['result']['summary']['domainSize'];print(demo+' repair: accepted; explicit transfer, full comparison, parity PASS')
    # Spec binding mismatch, edit invalidates old artifact. Keep editor independent.
    page.select_option('#demo','resource');tab('evidence');old=(project/'research/repair/examples/resource.evidence.json').read_bytes();tab('model');page.locator('#baseline').fill(page.locator('#baseline').input_value()+'\n// different trusted source');tab('evidence');page.locator('#file').set_input_files({'name':'mismatch.json','mimeType':'application/json','buffer':old});wait('Операция не завершена:');assert 'E_REPAIR_BINDING' in page.locator('#verification').inner_text();assert page.locator('#download').is_disabled();print('tampering + independent spec binding PASS')
    # Cancel synchronously before any worker message is processed; previous artifact retained.
    page.select_option('#demo','reservoir');run('#run');b=download();page.evaluate("document.querySelector('#rerun').click();document.querySelector('#cancel').click()")
    page.wait_for_timeout(250);assert 'остановлена' in page.locator('#message').inner_text();assert download()==b;print('worker cancellation + last completed artifact PASS')
    page.select_option('#demo','resource');tab('model')
    with page.expect_download() as saved:page.locator('#save-spec').click()
    settings=saved.value.path().read_bytes();assert json.loads(settings)==current_spec()
    page.select_option('#demo','lift');page.locator('#spec-file').set_input_files({'name':'trusted.json','mimeType':'application/json','buffer':settings});page.wait_for_function("document.querySelector('#message').textContent.startsWith('Спецификация загружена')");assert current_spec()==json.loads(settings)
    run('#run');assert page.locator('#rows tr').count()==4;print('independent specification export + reload PASS')
    # New modes: Node byte parity, browser bound verification, explicit transfer.
    for demo,kind,mode in [('structural','change','change'),('synth','synthesis','synthesis'),('guided','guided-synthesis','guided'),('multi','multi-synthesis','multi'),('tradeoff','optimization','optimize'),('latency','optimization','optimize'),('limited','optimization','optimize'),('conflict','optimization','optimize')]:
        page.select_option('#demo',demo);assert page.locator('#advanced-mode').input_value()==mode
        run('#advanced-run');b=download();q=json.loads(page.locator('#advanced-request').input_value());doc=parity(kind,b,q);r=doc['result'];tab('advanced')
        if demo=='tradeoff':
            assert len(r['frontier'])==4 and page.locator('#frontier tbody tr').count()==4
            assert 'только в сформированном пуле' in page.locator('#pareto-note').inner_text()
            assert page.locator('#use-advanced').is_disabled()
            page.locator('#frontier tbody tr').nth(1).locator('button').click()
            assert page.locator('#advanced-source').inner_text().strip()==r['frontier'][1]['source'].strip()
            page.locator('#opt-index').fill('2');run('#opt-inspect');assert 'Кандидат' in page.locator('#record-label').inner_text();assert download()==b
            tab('evidence');page.locator('#file').set_input_files({'name':'trusted-node.json','mimeType':'application/json','buffer':(project/'research/optimization/examples/tradeoff.evidence.json').read_bytes()});wait('Verified:');assert json.loads(download())==json.loads(b);b=download()
            tab('advanced');page.locator('#frontier tbody tr').nth(2).locator('button').click()
            tab('evidence');bad=json.loads(b);bad['result']['frontier'][0]['values'][0]+=1
            page.locator('#file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()});wait('Операция не завершена:');assert 'E_OPT_EVIDENCE' in page.locator('#verification').inner_text();assert download()==b
            tab('advanced');old=q['search']['maxCandidates'];q['search']['maxCandidates']=1;page.locator('#advanced-request').fill(json.dumps(q));assert page.locator('#use-advanced').is_disabled();tab('evidence');run('#verify','Операция не завершена:');assert 'E_OPT_BINDING' in page.locator('#verification').inner_text();print('optimization witness + tampering + request binding PASS')
            tab('advanced');page.locator('#advanced-request').fill(json.dumps(doc['request']));page.select_option('#advanced-mode','multi');tab('evidence');run('#verify','Ошибка настроек:');assert 'E_ADVANCED_MODE_BINDING' in page.locator('#verification').inner_text();assert download()==b
            tab('advanced');page.select_option('#advanced-mode','optimize');run('#advanced-run');page.locator('#frontier tbody tr').nth(1).locator('button').click();before=page.locator('#baseline').input_value();chosen=page.locator('#advanced-source').inner_text();page.locator('#use-advanced').click();assert page.locator('#baseline').input_value()==before and page.locator('#candidate').input_value().strip()==chosen.strip();run('#run');assert json.loads(download())['result']['summary']['candidate']['passing']==4
            print('optimization imported Node evidence + mode binding + explicit selected transfer PASS')
        elif demo=='limited':
            assert r['summary']['termination']=='budget-exhausted';assert 'Предварительные' in page.locator('#pareto-note').inner_text()
        elif demo=='conflict':
            assert not r['frontier'];assert page.locator('#use-advanced').is_disabled()
        else:
            assert not page.locator('#use-advanced').is_disabled(),demo
            before=page.locator('#baseline').input_value();page.locator('#use-advanced').click();assert page.locator('#baseline').input_value()==before;assert page.locator('#compare').is_checked();run('#run');d=json.loads(download());assert d['result']['summary']['candidate']['passing']==d['result']['summary']['domainSize']
        print(f'{demo}: {r["summary"]["termination"]}; byte parity and bound verification PASS')
    page.select_option('#demo','multi');run('#sites-run');assert page.locator('#site-select option').count()>0
    q=json.loads(page.locator('#advanced-request').input_value());target=q['sites'][1]['target'];opts=page.locator('#site-select option').all_text_contents();idx=next(i for i,v in enumerate(opts) if v.startswith(' / '.join(map(str,target['path']))+' · '));page.select_option('#site-select',str(idx));page.locator('#site-slot').fill('1');page.locator('#set-target').click();assert json.loads(page.locator('#advanced-request').input_value())==q
    with page.expect_download() as saved:page.locator('#save-advanced').click()
    data=saved.value.path().read_bytes();page.locator('#advanced-request').fill('{}');page.locator('#advanced-file').set_input_files({'name':'req.json','mimeType':'application/json','buffer':data});page.wait_for_function("document.querySelector('#message').textContent.startsWith('Запрос загружен')");assert json.loads(page.locator('#advanced-request').input_value())==q
    run('#advanced-run');b=download();tab('advanced');page.evaluate("document.querySelector('#advanced-run').click();document.querySelector('#cancel').click()");page.wait_for_timeout(200);assert 'остановлена' in page.locator('#message').inner_text();assert download()==b
    print('AST insertion + separate request round trip + advanced cancellation PASS')
    tab('model');spec=(project/'research/review-fixes/examples/held.spec.json').read_bytes();page.locator('#spec-file').set_input_files({'name':'held-state.json','mimeType':'application/json','buffer':spec});page.wait_for_function("document.querySelector('#message').textContent.startsWith('Спецификация загружена')");run('#run');d=parity('exploration',download());assert d['result']['rows'][0]['baseline']['checks'][0]['reason']=='held-state-violation';print('V3 always_state: independent spec import, counterexample and exact Node parity PASS')
    page.select_option('#demo','tradeoff');run('#advanced-run');page.locator('#frontier tbody tr').nth(2).locator('button').click();page.screenshot(path=str(root/'studio3-preview.png'),full_page=True)
    page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(root/'studio3-mobile.png'),full_page=True)
    assert not errors,errors
    print('Chromium '+browser.version+'; offline embedded HTML; page errors: 0')
    browser.close()
