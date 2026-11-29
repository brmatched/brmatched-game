"""Validação do editor em Chromium (recursos visuais externos ausentes do pacote)."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
soup=BeautifulSoup((root/'index.html').read_text(),'html.parser')
pre=soup.new_tag('script');pre.string='''window.alert=(m)=>window.__mapAlert=m;window.confirm=()=>true;const s={};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>s[k]??null,setItem:(k,v)=>s[k]=String(v),removeItem:k=>delete s[k]}});''';soup.head.insert(0,pre)
for tag in soup.select('link[rel=stylesheet]'):
 f=root/tag.get('href','');
 if f.is_file():t=soup.new_tag('style');t.string=f.read_text();tag.replace_with(t)
 else:tag.decompose()
for tag in soup.select('script[src]'):
 f=root/tag.get('src','');
 if f.is_file():t=soup.new_tag('script');t.string=f.read_text();tag.replace_with(t)
 else:tag.decompose()
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(str(soup),wait_until='domcontentloaded')
 result=page.evaluate('''()=>{
  audioMixer.master=0;
  openHeroSelect('solo');launchBattle();
  const edgesBefore=BOARD_EDGES.length;
  toggleMapEditor();
  if(!isMapEditorActive)throw Error('Editor não entrou');
  clearAllEdges();
  const persist=localStorage.getItem('brmatched_map_edits_marmoreal');
  if(persist)throw Error('Rascunho inválido persistido');
  toggleMapEditor();
  if(!isMapEditorActive)throw Error('Editor aceitou saída inválida');
  const blocked=window.__mapAlert;
  exitToMenu();
  if(isMapEditorActive || !isBattleArenaReady('marmoreal') || BOARD_EDGES.length!==edgesBefore)throw Error('Restauração da arena falhou');
  openHeroSelect('solo');
  return {edgesBefore,restoredEdges:BOARD_EDGES.length,blocked:!!blocked,invalidPersisted:!!persist,ready:isBattleArenaReady('marmoreal'),canStart:!document.getElementById('btn-start-battle').disabled};
 }''')
 assert result['blocked'] and result['ready'] and result['canStart']
 assert errors==[],errors
 print('Chromium editor V87:',result,'erros JS:',len(errors))
 browser.close()
