from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':1100},accept_downloads=True)
    errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content((root/'Flow-Worlds.html').read_text())
    def export():
        with page.expect_download() as d: page.locator('#export').click()
        return json.loads(d.value.path().read_text())
    for name,field,expected in [('reservoir','level',[5,1,-3]),('calibration','corrected',[23,40])]:
        page.select_option('#demo',name); page.locator('#run').click()
        assert page.locator('#verify').is_enabled(), page.locator('#message').inner_text()
        original=export(); assert [w['trace']['finalState']['memory'][field] for w in original['evidence']['worlds']]==expected
        assert original['evidence']['status']=='fail'
        page.locator('#verify').click(); assert 'Evidence verified' in page.locator('#message').inner_text()
        page.select_option('#world','1'); page.select_option('#record','0'); assert 'общий префикс' in page.locator('#record-label').inner_text()
        assert export()==original
        page.locator('#source').fill('signal ='); page.locator('#run').click(); assert 'E_PARSE' in page.locator('#message').inner_text(); assert page.locator('#export').is_disabled()
        print(name+': PASS (run, full evidence verification, read-only history, evidence export, structured error)')
    page.select_option('#demo','reservoir');page.locator('#source').fill('signal level=0 after 1 ms {level=1/0}');page.locator('#run').click()
    assert 'faulted' in page.locator('#results').inner_text();d=export();assert d['evidence']['worlds']==[] and d['evidence']['prefix']['position']['diagnostic']=='E_DIV_ZERO';assert 'summary' not in d
    page.locator('#verify').click();assert 'Evidence verified: inconclusive' in page.locator('#message').inner_text(); print('faulted prefix: PASS (export, history, full evidence verification)')
    page.select_option('#demo','reservoir'); page.locator('#run').click();page.screenshot(path=str(root/'worlds-preview.png'),full_page=True)
    assert not errors,errors
    print('Chromium '+browser.version+'; page errors: 0')
    browser.close()
