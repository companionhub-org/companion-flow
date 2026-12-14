from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content((root/'Flow-Studio.html').read_text());page.wait_for_function("document.querySelector('#demo').options.length===4")
        def trace():
            with page.expect_download() as d:page.locator('#save').click()
            return json.loads(d.value.path().read_text())
        def verify():
            page.locator('#verify').click();assert 'Replay verified' in page.locator('#message').inner_text()
        results={'Digital circuit':('complete',[True,False,True,False]),'Virtual companion':('complete',[1,True,2,False,False]),'Density & rollback':('faulted',[6]),'Effect calibration':('complete',[3])}
        for demo,(status,outputs) in results.items():
            page.select_option('#demo',demo);page.locator('#start').click()
            assert page.locator('#step').is_enabled(),page.locator('#message').inner_text()
            while page.locator('#step').is_enabled():page.locator('#step').click()
            stepped=trace();assert stepped['position']['status']==status,stepped['position'];assert [v for r in stepped['records'] for v in r.get('outputs',[])]==outputs,(demo,stepped)
            verify();page.locator('#history button').first.click();assert trace()==stepped;page.locator('#start').click();page.locator('#run').click();page.wait_for_function("!document.querySelector('#pause').disabled")
            page.locator('#pause').click();paused=trace();page.locator('#history button').first.click();assert trace()==paused;verify()
            page.locator('#import').set_input_files({'name':'prefix.json','mimeType':'application/json','buffer':json.dumps(paused).encode()});page.wait_for_function("document.querySelector('#message').textContent.includes('Импортирован префикс')");assert trace()==paused;page.locator('#run').click();page.wait_for_function("document.querySelector('#run').disabled && document.querySelector('#pause').disabled",timeout=10000);assert trace()==stepped;verify();print(demo+': PASS (step/run/pause, read-only cursor, export/import, replay continuation)')
            if demo=='Digital circuit':
                page.select_option('#demo','Virtual companion');page.select_option('#demo','Digital circuit');page.locator('#start').click();
                while page.locator('#step').is_enabled():page.locator('#step').click()
                verify();page.locator('#follow').check();page.screenshot(path=str(root/'studio-preview.png'),full_page=True)
        assert not errors,errors
        print('Chromium '+browser.version+'; page errors: 0')
        browser.close()
finally:
    pass
