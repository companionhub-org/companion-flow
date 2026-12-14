"""Chromium UI + real Node HTTP bridge. Navigation is blocked in the test host.
The DOM runs the exact server HTML/CSS/app.js; only fetch is transported by Python.
This tests UI actions and persistence, not native browser network transport.
"""
from pathlib import Path
import json, subprocess, tempfile, urllib.request, urllib.error, sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
project=root.parents[1]

def load(p):return json.loads((project/p).read_text())
def request(url,body=None,headers=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(url,data=body,headers=headers or {}),timeout=125) as r:return r.status,r.read().decode('utf-8')
    except urllib.error.HTTPError as e:return e.code,e.read().decode('utf-8')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    server=subprocess.Popen(['node',str(root/'server.mjs'),tmp,str(project/'research/evolution-evidence/examples/policy.json'),'0'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    try:
        base=server.stdout.readline().strip().split()[-1].rstrip('/')
        assert base.startswith('http://127.0.0.1:')
        html=request(base+'/')[1];css=request(base+'/style.css')[1];app=request(base+'/app.js')[1]
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':1040},accept_downloads=True,offline=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        def bridge(source,body,headers):
            code,text=request(base+'/api',body.encode(),headers)
            return {'status':code,'text':text}
        page.expose_binding('httpBridge',bridge)
        # Preserve all production logic except native fetch transport (blocked by host policy).
        shim="<script>window.fetch=async (url,opts)=>{if(url!=='/api')throw Error('unexpected URL');const r=await window.httpBridge(opts.body,opts.headers);return new Response(r.text,{status:r.status,headers:{'Content-Type':'application/json'}});};</script>"
        page.set_content(html.replace('<link rel="stylesheet" href="/style.css">','<style>'+css+'</style>').replace('<script defer src="/app.js"></script>','').replace('</body>',shim+'<script>'+app+'</script></body>'))
        def wait(ok=True):
            page.wait_for_function("document.querySelector('#status').textContent.startsWith('Операция завершена') || document.querySelector('#status').textContent.startsWith('Операция не завершена')",timeout=30000)
            text=page.locator('#status').inner_text();assert text.startswith('Операция завершена' if ok else 'Операция не завершена'),text
        def run(id,ok=True):page.locator('#'+id).click();wait(ok)
        def tab(name):page.locator(f'[data-tab={name}]').click()
        def export(id):
            with page.expect_download() as d:run(id)
            return d.value.path().read_bytes()
        def choose():page.locator('#frontier tr').last.locator('button').click()
        wait();assert page.locator('#head').input_value()=='';run('init');head=page.locator('#discovered-head').input_value();assert len(head)==64;assert page.locator('#head').input_value()==''
        run('sites');assert page.locator('#site-select option').count()>0
        run('plan');d=json.loads(export('download-search'));assert d['result']['summary']['frontierEstablishedInPool'];assert page.locator('#commit').is_disabled();choose();assert page.locator('#commit').is_disabled();page.locator('#confirm').check();assert page.locator('#commit').is_enabled()
        # independent request binding and tampering; previous good result retained
        bad=json.loads(json.dumps(d));bad['result']['frontier'][0]['values'][0]+=100
        page.locator('#import-search').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()});wait(False)
        assert json.loads(export('download-search'))==d
        page.locator('#head').fill(head);run('refresh');run('verify');choose();page.locator('#confirm').check();run('commit');assert page.locator('#discovered-head').input_value()!=head;assert page.locator('#head').input_value()==head;assert 'не подтверждён' in page.locator('#head-note').inner_text();run('plan',False);page.locator('#head').fill('');run('unbound')
        print('V1 → V2: plan, explicit confirmation, tampering, export and verification PASS')
        run('demo-second');run('plan');choose();page.locator('#confirm').check();run('commit');last=page.locator('#discovered-head').input_value();assert page.locator('#head').input_value()=='';tab('history');assert page.locator('#timeline button').count()==3
        page.locator('#timeline button').nth(1).click();record=json.loads(export('export-record'));assert record==load('research/evolution-evidence/examples/ledger/0001.evolution.json')
        history=json.loads(export('export-history'));assert history['head']==last;assert len(history['records'])==3
        page.locator('#timeline button').last.click()
        if len(sys.argv)>1:page.screenshot(path=sys.argv[1],full_page=True)
        print('V2 → V3: three historical records, earlier decision and export parity PASS')
        tab('evolution');page.locator('#head').fill('0'*64);run('refresh',False);assert page.locator('#commit').is_disabled();page.locator('#head').fill(last);run('refresh');assert 'явно заданным' in page.locator('#head-note').inner_text();run('unbound');assert page.locator('#head').input_value()==last;assert 'не подтверждён' in page.locator('#head-note').inner_text();run('plan',False);page.locator('#head').fill('');run('unbound');assert 'без внешнего pin' in page.locator('#head-note').inner_text();print('Trust: discovered HEAD separate; failed pin blocks operation; unbound view never establishes trust PASS')
        tab('future');run('future-run');doc=json.loads(export('future-export'));assert doc==load('research/future/examples/effects.evidence.json');run('future-verify');run('future-witness');assert json.loads(page.locator('#witness-result').inner_text())==load('research/future/examples/effects.witness.json')
        print('Future Explorer: exact JSON value parity, verification and witness PASS')
        tab('worlds');run('world-create');parent=page.locator('#world-id').input_value();data=export('world-export');assert data==(project/'research/checkpoint/examples/parent.checkpoint.json').read_bytes();run('world-fork');child=page.locator('#world-id').input_value();assert parent!=child;assert json.loads(page.locator('#world-result').inner_text())['state']['memory']['x']==3
        page.locator('#world-id').fill(parent);run('world-inspect');assert json.loads(page.locator('#world-result').inner_text())['state']['memory']['x']==0
        page.locator('#world-pin').fill(parent);page.locator('#world-import').set_input_files({'name':'parent.json','mimeType':'application/json','buffer':data});wait();assert page.locator('#world-id').input_value()==parent
        print('Persistent Worlds: create, branch, pinned import, ancestor and exact file parity PASS')
        assert not errors,errors
        print('Chromium UI + Python HTTP bridge; no pageerrors; native navigation NOT tested')
        browser.close()
    finally:
        server.terminate();server.wait(timeout=10)
