#!/usr/bin/env python3
"""Benchmark da IA com motor real de combate, via Chromium/Playwright.

A IA controla o Jogador 2; um jogador automatizado *determinístico* controla o
Jogador 1 por chamadas reais do motor (manobra, declaração de ataque e defesa).
O teste NÃO usa o simulador de dano simplificado. O executor ainda não resolve
100% das decisões opcionais especiais; registra partidas inconclusas como tal.

Requisitos opcionais para desenvolvimento: pip install playwright; navegador Chromium.
Este script NÃO faz parte do instalador Windows nem altera as regras do jogo.
"""
import argparse, asyncio, json, re, statistics, time
from pathlib import Path
from playwright.async_api import async_playwright

ROOT=Path(__file__).resolve().parent.parent
HEROES=['arthur','medusa','alice','sinbad','bigfoot']
MAPS=['marmoreal','sarpedon']
JS_DRIVER=(ROOT/'scripts/driver_partidas_reais_v98_2_7.js').read_text(encoding='utf8')
HTML=(ROOT/'index.html').read_text(encoding='utf8')
SCRIPT_NAMES=re.findall(r'<script\s+src="([^"]+)"\s*>\s*</script>',HTML)
HTML=re.sub(r'<script\s+src="[^"]+"\s*>\s*</script>','',HTML)
KEY='brmatched_ai_learning_v1'

async def game(browser, hero, map_id, seed, mode='baseline', storage=None, max_steps=550, timeout_s=25):
    page=await browser.new_page(viewport={'width':1366,'height':768})
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    try:
        await page.set_content(HTML,wait_until='load')
        await page.evaluate('''({seed,stored})=>{
          let randSeed=seed|0;
          Math.random=()=>{randSeed=(randSeed+0x6D2B79F5)|0;let t=Math.imul(randSeed^(randSeed>>>15),1|randSeed);
            t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};
          const db={};if(stored) db.brmatched_ai_learning_v1=stored;
          Object.defineProperty(window,'localStorage',{configurable:true,value:{
            getItem:k=>db[k]??null,setItem:(k,v)=>db[k]=String(v),
            removeItem:k=>delete db[k],clear:()=>Object.keys(db).forEach(k=>delete db[k])}});
          const orig=window.setTimeout.bind(window);
          window.setTimeout=(fn,ms,...args)=>orig(fn,Math.min(Number(ms)||0,5),...args);
          window.__driverStore=db;
        }''', {'seed':seed,'stored':storage})
        for name in SCRIPT_NAMES:
            await page.add_script_tag(content=(ROOT/name).read_text(encoding='utf8'))
        await page.add_script_tag(content=JS_DRIVER)
        if mode=='baseline':
            # Não desativa o motor, apenas desliga o bônus do aprendizado.
            await page.evaluate("window.BRMatchedLearning.reset()")
        # O protagonista do Bot sempre ocupa o assento 2.
        human_hero=next(x for x in HEROES if x != hero)
        await page.evaluate('''({a,b,m})=>{p1Confirmed=true;p2Confirmed=true;currentGameMode='solo';
          p1HeroIdx=HEROES_DATA.findIndex(h=>h.id===a);p2HeroIdx=HEROES_DATA.findIndex(h=>h.id===b);
          selectedBattleArena=m;launchBattle();}''',{'a':human_hero,'b':hero,'m':map_id})
        state=None
        last_change=time.monotonic(); last_key=None
        started=time.monotonic()
        for i in range(max_steps):
            state=await page.evaluate('''()=>{__BRMDriver.step();const s=__BRMDriver.state();
              return {...s,blocked: v59ChoiceActive, hero1:fighter1?.id,hero2:fighter2?.id};}''')
            if state['gameOver']:break
            sig=(state['turn'],state['mode'],state['active'],state['actions'],state['hp1'],state['hp2'],state['hand1'],state['hand2'],state['deck1'],state['deck2'])
            if sig!=last_key: last_key=sig;last_change=time.monotonic()
            if time.monotonic()-started>timeout_s or time.monotonic()-last_change>2.5:break
            await asyncio.sleep(.005)
        result=await page.evaluate('''()=>{
          const alive=f=>[f,...(f.sidekicks||[])].filter(u=>u&&u.hp>0&&u.pos>=0);
          const values=f=>f.discard.filter(c=>(Number(c.val)||0)>=5||(Number(c.boost)||0)>=3).length;
          return {done:isGameOver,rounds:brmBattleRound,botHp:Math.max(0,fighter2.hp),enemyHp:Math.max(0,fighter1.hp),
            botSidekicksAlive:(fighter2.sidekicks||[]).filter(u=>u.hp>0&&u.pos>=0).length,
            enemySidekicksAlive:(fighter1.sidekicks||[]).filter(u=>u.hp>0&&u.pos>=0).length,
            botStrongDiscard:values(fighter2),enemyStrongDiscard:values(fighter1),
            botHand:fighter2.hand.length,botDeck:fighter2.deck.length,botDiscard:fighter2.discard.length,
            enemyHand:fighter1.hand.length,enemyDeck:fighter1.deck.length,enemyDiscard:fighter1.discard.length,
            learning:window.BRMatchedLearning.stats(),stored:window.__driverStore.brmatched_ai_learning_v1||null};
        }''')
        result.update({'hero':hero,'opponent':human_hero,'map':map_id,'mode':mode,'seed':seed,'steps':i+1,'seconds':round(time.monotonic()-started,2),'errors':errors})
        result['winner']=('bot' if result['done'] and result['botHp']>0 and result['enemyHp']==0 else
                          'opponent' if result['done'] and result['enemyHp']>0 and result['botHp']==0 else
                          'draw' if result['done'] else 'incomplete')
        return result
    except Exception as exc:
        return {'hero':hero,'map':map_id,'mode':mode,'seed':seed,'winner':'error','errors':errors+[str(exc)]}
    finally:
        await page.close()

def summarize(rows):
    return {'games':len(rows),'finished':sum(r.get('done',False) for r in rows),
            'wins':sum(r.get('winner')=='bot' for r in rows),
            'losses':sum(r.get('winner')=='opponent' for r in rows),
            'draws':sum(r.get('winner')=='draw' for r in rows),
            'incomplete':sum(r.get('winner')=='incomplete' for r in rows),
            'errors':sum(r.get('winner')=='error' or r.get('errors') for r in rows),
            'avgBotHP':round(statistics.mean(r.get('botHp',0) for r in rows),3) if rows else None,
            'avgSurvivingSidekicks':round(statistics.mean(r.get('botSidekicksAlive',0) for r in rows),3) if rows else None,
            'avgStrongCardsSpent':round(statistics.mean(r.get('botStrongDiscard',0) for r in rows),3) if rows else None}

async def main():
    p=argparse.ArgumentParser()
    p.add_argument('--out',default=str(ROOT/'RESULTADOS_PARTIDAS_MOTOR_REAL_V98_2_7.json'))
    p.add_argument('--chromium',default='/usr/bin/chromium')
    p.add_argument('--rounds',type=int,default=1,help='Número de sementes por herói e mapa')
    p.add_argument('--max-steps',type=int,default=550)
    args=p.parse_args()
    all_rows=[];learning_storage=None
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.chromium,headless=True,args=['--no-sandbox','--disable-gpu'])
        # Treino com o motor real, separado do conjunto de avaliação.
        for i,hero in enumerate(HEROES):
            m=MAPS[i%2];res=await game(browser,hero,m,17001+i,'training',learning_storage,args.max_steps)
            all_rows.append(res)
            if res.get('stored'):learning_storage=res['stored']
            print('TREINO',hero,m,res.get('winner'),res.get('rounds'),res.get('errors'),flush=True)
        for hero in HEROES:
            for map_id in MAPS:
                for n in range(args.rounds):
                    seed=350000+HEROES.index(hero)*931+MAPS.index(map_id)*97+n*7919
                    for mode in ['baseline','trained']:
                        res=await game(browser,hero,map_id,seed,mode,learning_storage,args.max_steps)
                        all_rows.append(res)
                        print(mode,hero,map_id,seed,res.get('winner'),res.get('rounds'),res.get('errors'),flush=True)
        await browser.close()
    measured=[r for r in all_rows if r['mode'] in ('baseline','trained')]
    report={'type':'Partidas com motor real do navegador; jogador 1 usa piloto automatizado deterministico; jogador 2 usa IA do jogo',
            'limitations':'Não é partida Bot contra Bot com o mesmo algoritmo nos dois assentos. Alguns efeitos exigem escolhas humanas automatizadas; casos interrompidos não contam como concluídos. Aprendizado deve ser calibrado só com evidência suficiente.',
            'training':summarize([x for x in all_rows if x['mode']=='training']),
            'baseline':summarize([x for x in measured if x['mode']=='baseline']),
            'trained':summarize([x for x in measured if x['mode']=='trained']),
            'results':all_rows}
    Path(args.out).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print('SUMMARY',json.dumps({k:report[k] for k in ('training','baseline','trained')},ensure_ascii=False),flush=True)
    print('RESULT',args.out,flush=True)

if __name__=='__main__': asyncio.run(main())
