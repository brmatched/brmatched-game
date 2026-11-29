"""Partidas completas no motor gráfico com ações reais do jogo; recursos artísticos ausentes no ZIP."""
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, sys
root=Path(__file__).resolve().parent.parent
soup=BeautifulSoup((root/'index.html').read_text(encoding='utf-8'),'html.parser')
pre=soup.new_tag('script')
pre.string='''window.__browserAlerts=[];window.alert=(m)=>window.__browserAlerts.push(m);window.confirm=()=>true;const __stored={};Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>__stored[k]??null,setItem:(k,v)=>__stored[k]=String(v),removeItem:k=>delete __stored[k],clear:()=>Object.keys(__stored).forEach(k=>delete __stored[k])}});const __origSetTimeout=window.setTimeout.bind(window);window.setTimeout=(fn,ms,...args)=>__origSetTimeout(fn,Math.min(Number(ms)||0,5),...args);'''
soup.head.insert(0,pre)
for tag in soup.select('link[rel=stylesheet]'):
 f=root/tag.get('href','');
 if f.is_file():new=soup.new_tag('style');new.string=f.read_text(encoding='utf-8');tag.replace_with(new)
 else:tag.decompose()
for tag in soup.select('script[src]'):
 f=root/tag.get('src','');
 if f.is_file():new=soup.new_tag('script');new.string=f.read_text(encoding='utf-8');tag.replace_with(new)
 else:tag.decompose()

def run_game(browser,mode,arena,p1,p2,max_ticks=2500):
 page=browser.new_page(viewport={'width':1440,'height':900})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(str(soup),wait_until='domcontentloaded',timeout=30000)
 page.evaluate('''(cfg)=>{
  window.__gameErrors=[];
  audioMixer.master=0;
  openHeroSelect(cfg.mode);
  const p1Index=HEROES_DATA.findIndex(h=>h.id===cfg.p1),p2Index=HEROES_DATA.findIndex(h=>h.id===cfg.p2);
  p1HeroIdx=p1Index;p2HeroIdx=p2Index;p1Confirmed=true;p2Confirmed=true;
  selectBattleArena(cfg.arena);launchBattle();
 }''',{'mode':mode,'arena':arena,'p1':p1,'p2':p2})
 result=page.evaluate('''async (maxTicks)=>{
   const recent=[],counts={moves:0,choices:0,setup:0,turns:0};let prev='',ticks=0;
   for(ticks=0;ticks<maxTicks;ticks++){
      const state=interactionState;
      const k=activePlayer+':'+actionsLeft+':'+state;
      if(k!==prev){recent.push(k);if(recent.length>30)recent.shift();if(activePlayer!==Number(prev.split(':')[0]))counts.turns++;prev=k;}
      if(isGameOver)break;
      if(localHandLocked())revealLocalHand();
      else if(state==='SETUP_SIDEKICKS'){
         const nodes=getValidSidekickSetupNodes(currentSetupTask.fighter);
         if(!nodes.length)throw new Error('Preparação sem casas válidas');
         onCellClicked(nodes[0]);counts.setup++;
      }else if(state==='SETUP_ALICE_SIZE'){confirmAliceInitialSize('BIG');counts.setup++;}
      else if(state==='IDLE' && !(currentGameMode==='solo' && activePlayer===2)){
         if(actionsLeft>0){actionManeuver();counts.moves++;}
         else endTurnManual();
      }else if(state==='MANEUVER_QUEUE'||state==='POST_COMBAT_MOVE'||state==='CHOOSE_COMBAT_MOVER') skipCurrentFighterMove();
      else if(state==='DISCARD_EXCESS')manualDiscardCard(0);
      else if(state==='DEFEND_SELECT_CARD')onHumanDefenseSelected(-1);
      else if(state==='ATTACK_BOOST_SELECT')onHumanAttackBoostSelected(-1);
      await new Promise(done=>setTimeout(done,2));
   }
   return {ticks,mode:currentGameMode,arena:activeArenaId,gameOver:isGameOver,heroes:[fighter1.name,fighter2.name],health:[fighter1.hp,fighter2.hp],decks:[fighter1.deck.length,fighter2.deck.length],state:interactionState,active:activePlayer,actions:actionsLeft,recent,counts,alerts:window.__browserAlerts};
 }''',max_ticks)
 result['browserErrors']=errors
 page.close();return result

if __name__=='__main__':
 with sync_playwright() as playwright:
  b=playwright.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
  configs=[('multi','marmoreal','arthur','sinbad'),('solo','sarpedon','arthur','sinbad')]
  for cfg in configs:
   try:result=run_game(b,*cfg)
   except Exception as e:print('ERRO:',cfg,repr(e));raise
   print(json.dumps(result,ensure_ascii=False))
  b.close()
