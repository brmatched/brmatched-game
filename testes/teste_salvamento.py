from pathlib import Path
from playwright.sync_api import sync_playwright
import re
P=Path('/mnt/data/BRMATCHED_V33_FINAL')
HTML=re.sub(r'<script\s+src="[^"]+"\s*>\s*</script>','', (P/'index.html').read_text(),flags=re.I)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True, executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1366,'height':768})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(HTML)
 page.evaluate('''() => {
   const mem = new Map();
   Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>mem.has(k)?mem.get(k):null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)}});
 }''')
 for f in ['dados.js','engine.js','graficos.js','efeitos.js','partidas.js']:
  page.add_script_tag(content=(P/f).read_text())
 print('init',page.evaluate('typeof BRMatchedSaves'),errors[:3])
 page.evaluate("openHeroSelect('solo')")
 print('select initially',page.locator('#btn-start-battle').is_enabled())
 page.evaluate("cycleHero('p1',1)")
 print('after change',page.locator('#btn-start-battle').is_enabled())
 page.evaluate("toggleConfirm('p1')")
 print('after confirm',page.locator('#btn-start-battle').is_enabled())
 page.evaluate("launchBattle();setupQueue=[];processNextSetupStep()")
 print('state',page.evaluate('({turn:activePlayer,state:interactionState,actions:actionsLeft})'))
 print('safe',page.evaluate('BRMatchedSaves.safeToSave()'))
 print('save',page.evaluate('BRMatchedSaves.save()'))
 print('length',page.evaluate('localStorage.getItem("brmatched_checkpoint_v33")?.length'))
 page.evaluate('exitToMenu()')
 print('btn resume hidden',page.locator('#btn-resume-game').evaluate('(el)=>el.hidden'))
 print('resumed',page.evaluate('BRMatchedSaves.resume()'))
 print('resume state',page.evaluate('({turn:activePlayer,state:interactionState,actions:actionsLeft,hero:fighter1.name,hand:fighter1.hand.length,shown:document.querySelectorAll("#cards-hand-rack .deck-card").length})'))
 print('errors',errors[:10])
 # simulate multi local restore
 page.evaluate("exitToMenu();openHeroSelect('multi');launchBattle();setupQueue=[];processNextSetupStep();localHandAuthorizedPlayer=1;updateArenaUI()")
 print('multi safe',page.evaluate('BRMatchedSaves.safeToSave()'))
 print('multi saved',page.evaluate('BRMatchedSaves.save()'))
 page.evaluate('exitToMenu()')
 print('multi resumed',page.evaluate('BRMatchedSaves.resume()'))
 print('handoff',page.evaluate('({locked:localHandLocked(),overlay:document.getElementById("local-hand-pass-overlay").hidden,shown:document.querySelectorAll("#cards-hand-rack .deck-card").length})'))
 print('errors2',errors[:15])
 b.close()
