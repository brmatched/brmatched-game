"""Renderiza o cliente online isoladamente com snapshots VERDADEIROS gerados pelo servidor,
sem afirmar que a conexão HTTP do browser foi homologada."""
from pathlib import Path
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
import subprocess,json
ROOT=Path(__file__).resolve().parents[1]
cmd="""const m=require('./server/match');console.log(JSON.stringify(Object.fromEntries(['marmoreal','sarpedon'].map(id=>{let game=m.makeMatch({hero:'medusa'},{hero:'sinbad'},id);return [id,{roomId:'AB12CD34EF',mapId:id,revision:9,players:[{seat:1,hero:'medusa',ready:true},{seat:2,hero:'sinbad',ready:true}],bothReady:true,match:m.view(game,1),message:'Sessão de teste'}]}))));"""
fixtures=json.loads(subprocess.check_output(['node','-e',cmd],cwd=ROOT,text=True))
html=(ROOT/'online.html').read_text()
soup=BeautifulSoup(html,'html.parser')
for el in soup.select('link[rel="stylesheet"]'):
 f=ROOT/el['href'];el.name='style';el.attrs={};el.string=f.read_text()
for el in soup.select('script[src]'):
 f=ROOT/el['src'];el.attrs={};el.string=f.read_text()
pre=soup.new_tag('script')
pre.string='''const __store={};Object.defineProperty(window,'sessionStorage',{configurable:true,value:{getItem:k=>__store[k]||null,setItem:(k,v)=>__store[k]=v,removeItem:k=>delete __store[k]}});
class EventSource{constructor(){} addEventListener(){} close(){}}window.EventSource=EventSource;
window.fetch=async(url,opts)=>({ok:true,json:async()=>({roomId:'AB12CD34EF',token:'a'.repeat(48),seat:1,state:window.__fixture})});
'''
soup.head.insert(0,pre)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'],headless=True)
 for mapid,fixture in fixtures.items():
  page=b.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.evaluate('data => window.__fixture=data', fixture)
  page.set_content(str(soup),wait_until='domcontentloaded')
  page.locator('#create').click()
  page.wait_for_function("document.querySelectorAll('#board .online-board-cell').length>0",timeout=5000)
  n=page.locator('#board .online-board-cell').count()
  assert n==len(fixture['match']['board']['nodes']),(mapid,n)
  assert page.locator('#online-map-title').inner_text().find(fixture['match']['board']['name'])>=0
  assert page.locator('#destination').get_attribute('max')==str(n-1)
  assert page.locator('#online-map').input_value()==mapid
  assert page.locator('#online-map').is_disabled()
  assert fixture['match']['board']['image'].split('/')[-1] in page.locator('#board').get_attribute('style')
  assert not errors,errors
  path=f'/mnt/data/BRMATCHED_V88_{mapid}_preview.png'
  page.screenshot(path=path,full_page=True)
  print(f'{mapid}: {n} casas renderizadas, controles e imagem de fundo selecionados, erros JS {len(errors)}; screenshot {path}')
  page.close()
 b.close()
