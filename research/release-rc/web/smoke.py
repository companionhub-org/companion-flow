from pathlib import Path
from playwright.sync_api import sync_playwright
import json, tempfile, re
from playwright.sync_api import expect
path=Path(__file__).resolve().with_name('index.html')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=b.new_page(accept_downloads=True);errors=[];network=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:network.append(r.url) if r.url.startswith(('http:','https:')) else None);page.set_content(path.read_text());network.clear()
 def run(status='complete'):
  page.locator('#run').click();expect(page.locator("#status")).to_have_text(re.compile("^"+status),timeout=8000)
 for i in range(16):
  page.locator('#examples').select_option(str(i));run();page.locator('#verify').click();expect(page.locator("#status")).to_have_text(re.compile("^Replay verified"),timeout=8000)
 print('16 examples run and replay: PASS')
 page.locator('#examples').select_option('0');run()
 with page.expect_download() as d:page.locator('#saveTrace').click()
 tr=json.loads(Path(d.value.path()).read_text());assert tr['position']['status']=='complete'
 with page.expect_download() as d:page.locator('#saveProject').click()
 project=Path(d.value.path()).read_bytes();page.locator('#projectFile').set_input_files({'name':'project.json','mimeType':'application/json','buffer':project});expect(page.locator("#status")).to_have_text(re.compile("^Imported project"),timeout=8000);run()
 page.locator('#traceFile').set_input_files({'name':'trace.json','mimeType':'application/json','buffer':json.dumps(tr).encode()});expect(page.locator("#status")).to_have_text(re.compile("^Replay verified"),timeout=8000);tr['finalState']['memory']['balance']=999;page.locator('#traceFile').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(tr).encode()});expect(page.locator("#status")).to_have_text(re.compile("^Rejected"),timeout=8000);print('project/trace export/import and tamper rejection: PASS')
 page.locator('#source').fill('signal x = 0\nevent act(n)\non act(n) { emit act(n) }');run('faulted');print('recursive event bounded: PASS')
 page.locator('#examples').select_option('0');page.locator('#pin').click();page.locator('#compare').click();expect(page.locator('#status')).to_have_text(re.compile('^Comparison: unchanged'),timeout=8000);page.locator('#source').fill(page.locator('#source').input_value().replace('balance + n','balance + n + 1'));page.locator('#compare').click();expect(page.locator('#status')).to_have_text(re.compile('^Comparison: different'),timeout=8000);assert 'barriers' in page.locator('#comparisonResult').text_content();print('pinned baseline comparison: PASS')
 page.locator('#source').fill('derive x = '+' + '.join(['1']*400));run('Rejected');page.locator('#source').fill('x'*20001);run('Rejected');print('deep AST and oversized source rejected: PASS')
 page.locator('#examples').select_option('11');plan=json.loads(page.locator('#plan').input_value());plan[0]['inputs'][0]['args']=[0];page.locator('#plan').fill(json.dumps(plan));run('faulted');assert 'E_DIV_ZERO' in page.locator('#status').inner_text();print('rollback fault: PASS')
 assert not page.locator('#consent').is_checked();page.locator('#consent').check();page.locator('#examples').select_option('0');run();
 with page.expect_download() as d:page.locator('#exportStats').click()
 with_stats=json.loads(Path(d.value.path()).read_text());assert with_stats['runs']==1 and with_stats['completed']==1;page.locator('#resetStats').click();assert not page.locator('#consent').is_checked();print('opt-in/export/reset session counters: PASS')
 assert not errors,errors;assert not network,network;print('page errors=0; external HTTP(S) requests=0');b.close()
