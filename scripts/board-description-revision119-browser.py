from playwright.sync_api import sync_playwright
from pathlib import Path
root=Path(__file__).resolve().parents[1]
source=(root/'frontend/board/presentation/column-description.js').read_text().replace('export ','')
css=(root/'frontend/board/presentation/monday-board.css').read_text()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':900,'height':600})
 p.set_content('<button id="anchor" style="margin:40px">Column settings</button>')
 p.add_style_tag(content=css)
 p.add_script_tag(content=source+'''
 window.setup=(mode)=>{window.saved=[];window.allow=true;window.resolveRead=null;window.rejectRead=null;openColumnDescription(document,document.querySelector('#anchor'),{authorized:()=>window.allow,onRead:()=>new Promise((res,rej)=>{window.resolveRead=res;window.rejectRead=rej}),onSave:async text=>window.saved.push(text)});};''')
 def setup():
  p.evaluate('setup()');p.wait_for_function('window.resolveRead!==null');return p.locator('.mb117-description textarea'),p.locator('[data-desc-save]')
 f,s=setup();assert f.is_enabled() and s.is_disabled();assert f.evaluate('(el)=>el===document.activeElement');p.keyboard.type('Delivery dates');assert f.input_value()=='Delivery dates';p.evaluate("resolveRead({description:'Old description'})");s.wait_for();p.wait_for_function('!document.querySelector("[data-desc-save]").disabled');assert f.input_value()=='Delivery dates';s.click();assert p.evaluate('saved')==['Delivery dates'];assert p.locator('.mb117-description').count()==0
 print('PASS: immediate typing, late read preserves draft, verified save')
 f,s=setup();p.evaluate("rejectRead(new Error('Column description database support is not installed. Contact your administrator.'))");p.wait_for_function('document.querySelector("[role=status]").textContent.includes("saving requires")');f.press_sequentially('Draft without migration');assert f.input_value()=='Draft without migration';assert s.is_disabled();assert 'saving requires' in p.locator('[role=status]').inner_text();p.locator('form').evaluate('(f)=>f.requestSubmit()');assert p.evaluate('saved')==[];p.keyboard.press('Escape');assert p.locator('.mb117-description').count()==0
 print('PASS: failed read allows typing; warning persists; forced submit does not write; Escape closes')
 f,s=setup();p.evaluate("resolveRead({description:'Existing saved description'})");p.wait_for_function('!document.querySelector("[data-desc-save]").disabled');assert f.input_value()=='Existing saved description';assert f.evaluate('(el)=>el===document.activeElement');f.fill('');s.click();assert p.evaluate('saved')==[''];print('PASS: existing description loads, clearing saves empty string')
 f,s=setup();p.evaluate('window.allow=false;resolveRead({description:"secret"})');p.wait_for_function('!document.querySelector(".mb117-description")');assert p.evaluate('saved')==[];print('PASS: authorization loss closes popup before displaying read result')
 b.close()
