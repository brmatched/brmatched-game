from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).resolve().parent.parent
out=[]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1280,'height':720})
 errs=[]
 page.on('pageerror',lambda e:errs.append(str(e)))
 try:
  page.goto((root/'index.html').as_uri(),wait_until='domcontentloaded',timeout=12000)
  page.wait_for_timeout(1500)
  r=page.evaluate('''() => ({heroes:typeof HEROES_DATA==='undefined'?null:HEROES_DATA.map(h=>h.id),maps:typeof ARENAS_DATA==='undefined'?null:Object.keys(ARENAS_DATA),ready:typeof launchBattle,errors:window.__browserErrors||[]})''')
  out.append({'status':'loaded','result':r,'jsErrors':errs})
  if r['heroes'] and r['maps']:
   assert len(r['heroes'])==10 and len(r['maps'])==4
   try:
    game=page.evaluate('''() => {window.alert=()=>{};window.confirm=()=>true;openHeroSelect('multi');p1HeroIdx=HEROES_DATA.findIndex(h=>h.id==='sherlock');p2HeroIdx=HEROES_DATA.findIndex(h=>h.id==='dracula');p1Confirmed=true;p2Confirmed=true;selectBattleArena('marmoreal');launchBattle();return {state:interactionState,mode:currentGameMode,p1:fighter1?.id,p2:fighter2?.id,actions:actionsLeft}}''')
    out.append({'status':'battle_start','result':game,'jsErrors':errs})
   except Exception as e:out.append({'status':'battle_start_error','error':str(e)[:800]})
 except Exception as e:out.append({'status':'failed','error':str(e)[:800]})
 finally:
  (root/'RESULTADOS_NAVEGADOR_06.json').write_text(json.dumps(out,indent=2,ensure_ascii=False))
  print(json.dumps(out,ensure_ascii=False)[:2500]);browser.close()
