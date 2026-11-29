/* BRMATCHED 3.0 — observador experimental de partidas autônomas.
   Motor de simulação independente: NÃO substitui engine.js nem homologa efeitos oficiais. */
(function(root){
'use strict';
const choose=(xs,rand)=>xs[Math.floor(rand()*xs.length)];
function seedRandom(seed){let x=(seed>>>0)||1;return ()=>((x=Math.imul(1664525,x)+1013904223)>>>0)/4294967296;}
function battle(heroData,arenas,opts={}){
 const rnd=seedRandom(opts.seed||12345), hs=opts.heroes||['sherlock','dracula'], arena=arenas[opts.arena||'marmoreal'];
 if(!arena)throw Error('Arena inválida');
 const nodes=arena.nodes, edges=arena.edges, neighbors=new Map(nodes.map(n=>[n.id,[]]));
 for(const [a,b] of edges){neighbors.get(a)?.push(b);neighbors.get(b)?.push(a)}
 const distance=(a,b)=>{if(a===b)return 0;let seen=new Set([a]),q=[[a,0]];for(let i=0;i<q.length;i++){let [n,d]=q[i];for(let to of neighbors.get(n)||[]){if(to===b)return d+1;if(!seen.has(to)){seen.add(to);q.push([to,d+1])}}}return 999};
 const zone=(a,b)=>nodes.find(n=>n.id===a)?.zones?.some(z=>nodes.find(n=>n.id===b)?.zones?.includes(z))||false;
 const newFighter=(id,start)=>{const h=heroData.find(x=>x.id===id);if(!h)throw Error('Herói inexistente '+id);let deck=h.cards.flatMap(c=>Array.from({length:c.count},()=>({...c})));for(let i=deck.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}return {id,name:h.name,hp:h.hp,maxHp:h.hp,move:h.move,range:h.range,pos:start,hand:[],deck,discard:[],allies:[],form:id==='jekyll'?'JEKYLL':null,fog:[]}};
 let A=newFighter(hs[0],arena.startNodes[0]),B=newFighter(hs[1],arena.startNodes[1]),logs=[],round=0,ended=false;
 const parties=[A,B], emit=(msg,extra={})=>{let row={round, text:msg, hp:[A.hp,B.hp],positions:[A.pos,B.pos],...extra};logs.push(row);return row};
 const draw=(f,count=1)=>{for(let i=0;i<count;i++){if(f.deck.length)f.hand.push(f.deck.pop());else {f.hp=Math.max(0,f.hp-2);for(const sk of f.allies)sk.hp=Math.max(0,sk.hp-2);emit(`${f.name}: exaustão −2 PV`)}}};
 const aliveAllies=f=>f.allies.filter(s=>s.hp>0);
 const occupied=()=>new Set(parties.flatMap(p=>[p.pos,...aliveAllies(p).map(a=>a.pos)]));
 const stepToward=(pos,target,limit)=>{let at=pos;for(let n=0;n<limit;n++){const occup=occupied();let opts=(neighbors.get(at)||[]).filter(x=>!occup.has(x));if(!opts.length)break;opts.sort((a,b)=>distance(a,target)-distance(b,target));if(distance(opts[0],target)>=distance(at,target))break;at=opts[0];}return at};
 for(const f of parties){const hero=heroData.find(h=>h.id===f.id);draw(f,5);if(hero.sidekick){let near=(neighbors.get(f.pos)||[]).filter(x=>!occupied().has(x));for(let i=0;i<hero.sidekick.count;i++){let pos=near[i];if(pos===undefined)break;f.allies.push({name:hero.sidekick.name,hp:hero.sidekick.hp,pos,range:hero.sidekick.range})}}if(f.id==='invisible')f.fog=[f.pos,...(neighbors.get(f.pos)||[]).slice(0,2)];}
 emit(`Início: ${A.name} × ${B.name} — ${arena.name}`);
 const damage=(target,amount,reason)=>{const old=target.hp;target.hp=Math.max(0,target.hp-amount);emit(`${reason}: ${target.name} −${old-target.hp} PV`)};
 const heal=(f,amount)=>{f.hp=Math.min(f.maxHp,f.hp+amount);emit(`${f.name} recupera ${amount} PV`)};
 function scheme(f,enemy,c){
  let used=true;
  switch(c.name){
   case 'Baptism of Blood': heal(f,2);{let fallen=f.allies.find(s=>s.hp<=0);if(fallen){fallen.hp=1;fallen.pos=choose(nodes.filter(n=>zone(n.id,f.pos)&&!occupied().has(n.id)),rnd)?.id??fallen.pos}}break;
   case 'Mistform':case 'Pure Evil':case 'Master of Disguise': {let p=f.pos;f.pos=stepToward(f.pos,enemy.pos,Math.max(2,f.move+2));if(c.name==='Master of Disguise'){f.pos=enemy.pos;enemy.pos=p;damage(enemy,1,c.name)}if(c.name==='Pure Evil'&&distance(f.pos,enemy.pos)===1)damage(enemy,2,c.name);break;}
   case 'Prey Upon':if(distance(f.pos,enemy.pos)===1){damage(enemy,1,c.name);heal(f,1)}else used=false;break;
   case 'Ravening Seduction':if(distance(f.pos,enemy.pos)<=3)damage(enemy,aliveAllies(f).filter(s=>distance(s.pos,enemy.pos)===1).length,c.name);break;
   case 'Administer Aid':heal(f,1);draw(f);break;
   case 'Confirm Suspicion':{let sample=enemy.hand.find(x=>x.val===3);if(sample){enemy.hand.splice(enemy.hand.indexOf(sample),1);enemy.discard.push(sample);damage(enemy,sample.boost,c.name)}break;}
   case 'Eliminate the Impossible':{if(enemy.hand.length){let x=enemy.hand.splice(enemy.hand.length-1,1)[0];enemy.discard.push(x);emit(`${enemy.name} descartou ${x.name}`)}break;}
   case 'Reign of Terror':if(f.fog.includes(f.pos))damage(enemy,2,c.name);else used=false;break;
   case 'Step Lightly':if(distance(f.pos,enemy.pos)===1)damage(enemy,f.fog.includes(f.pos)?3:1,c.name);else used=false;break;
   case 'Rolling Fog': {f.fog[0]=f.pos;break;}
   case 'Vanish':heal(f,1);break;
   case 'Calming Research':heal(f,2);draw(f);break;
   case 'Strange Case':if(distance(f.pos,enemy.pos)===1&&f.deck.length){let top=f.deck.pop();damage(enemy,top.boost,c.name);f.hand.push(top)}else used=false;break;
   default:used=false;
  }
  return used;
 }
 function combat(f,enemy,c,actor,target){let options=enemy.hand.filter(x=>(x.type==='DEFESA'||x.type==='VERSATIL')&&(!x.brm3role||x.brm3role==='ANY'||(target===enemy&&x.who!=='SIDEKICK')||(target!==enemy&&x.who!=='HERO')));let defense=options.length?options.sort((a,b)=>b.val-a.val)[0]:null;
   if(defense){enemy.hand.splice(enemy.hand.indexOf(defense),1);enemy.discard.push(defense)}
   let atk=c.val,def=defense?.val||0;
   if(c.name==='Duality of Man'&&f.form==='HYDE')atk=6;
   if(c.name==='Emerge From Mist'&&f.fog.includes(f.pos))atk=5;
   if(c.name==='Feeding Frenzy')atk+=aliveAllies(f).filter(s=>zone(s.pos,target.pos)).length;
   if(c.name==='Forever Hyde')atk+=2*Math.min(2,f.hand.filter(x=>x.brm3role==='JEKYLL').length);
   if(c.name==='Beastform')atk+=Math.min(3,f.hand.length);
   if(c.name==='Ambush'&&enemy.hand.length){const picked=enemy.hand.splice(Math.floor(rnd()*enemy.hand.length),1)[0];enemy.discard.push(picked);atk+=picked.boost||0;}
   if(defense?.name==='Duality of Man'&&enemy.form==='JEKYLL')def=6;
   if(defense?.name==='Look Into My Eyes')def+=(c.boost||0);
   if(defense?.name==='Impossible to See')atk=0;
   if(defense?.isFeint&&!(['sherlock'].includes(f.id)&&c.who!=='ANY'))atk=c.val;
   if(c.isFeint)def=defense?.val||0;
   if(enemy.id==='invisible'&&enemy.fog.includes(enemy.pos)&&defense)def+=1;
   const hit=Math.max(0,atk-def);emit(`${f.name} ${c.name} (${atk}) → ${target.name} (${defense?.name||'sem defesa'} ${def}): ${hit} dano`);
   damage(target,hit,'Combate');
   if(defense?.name==='Counterpunch'&&distance(enemy.pos,f.pos)===1)damage(f,2,'Contra-ataque');
   if(defense?.name==='Distracted Triage'&&def>=atk)heal(enemy,2);
   if(defense?.name==='Scientific Method')draw(enemy,hit);
   if(defense?.name==='Coded Notes')draw(enemy,1);
   if(c.name==='Counterpunch'&&distance(f.pos,target.pos)===1)damage(target,2,'Contra-ataque');
   if(c.name==='The Game is Afoot')f.pos=stepToward(f.pos,enemy.pos,3);
   if(c.name==='Madness Relents')f.form='JEKYLL';
   if(c.name==='Succumb to Compulsion')f.form='HYDE';
   if(c.name==='Recoiling Blow')f.form='JEKYLL';
   if(c.name==='Education Never Ends'){if(atk>def)draw(enemy);else if(atk<def)draw(f,2)}
 }
 function takeTurn(f,enemy){if(f.hp<=0||enemy.hp<=0)return;
  round++;if(f.id==='jekyll')f.form=(round%4<2?'HYDE':'JEKYLL');
  if(f.id==='dracula'&&distance(f.pos,enemy.pos)===1){damage(enemy,1,'Habilidade de Drácula');draw(f)}
  for(let act=0;act<2;act++){if(f.hp<=0||enemy.hp<=0)break;
   let playable=f.hand.filter(c=>c.type==='ESQUEMA'&&(c.who!=='SIDEKICK'||aliveAllies(f).length));
   let best=playable.find(c=>['Baptism of Blood','Calming Research','Prey Upon','Reign of Terror','Step Lightly','Confirm Suspicion','Eliminate the Impossible','Strange Case'].includes(c.name));
   if(best&&scheme(f,enemy,best)){f.hand.splice(f.hand.indexOf(best),1);f.discard.push(best);emit(`${f.name} jogou esquema ${best.name}`);continue}
   let canAttack=(actor,target)=>distance(actor.pos,target.pos)===1||(actor.range>1&&zone(actor.pos,target.pos));
   const units=[{...f,range:f.range},...aliveAllies(f).map(s=>({...s,range:s.range}))];
   let attacks=[];for(const c of f.hand.filter(c=>c.type==='ATAQUE'||c.type==='VERSATIL')){if(f.id==='jekyll'&&c.brm3role==='HYDE'&&f.form!=='HYDE')continue;if(f.id==='jekyll'&&c.brm3role==='JEKYLL'&&f.form!=='JEKYLL')continue;for(const actor of units){if(c.who==='HERO'&&actor!==units[0])continue;if(c.who==='SIDEKICK'&&actor===units[0])continue;for(const target of [enemy,...aliveAllies(enemy)])if(canAttack(actor,target))attacks.push({c,actor,target,score:c.val+(target===enemy?2:0)+(c.name==='Beastform'?2:0)});}}
   if(attacks.length){attacks.sort((a,b)=>b.score-a.score);let {c,actor,target}=attacks[0];f.hand.splice(f.hand.indexOf(c),1);f.discard.push(c);combat(f,enemy,c,actor,target);continue}
   draw(f);if(f.hp<=0)break;const old=f.pos;f.pos=stepToward(f.pos,enemy.pos,f.move);emit(`${f.name} manobrou da casa ${old+1} para ${f.pos+1}`);if(f.id==='jekyll'&&f.form==='HYDE')damage(f,1,'Habilidade de Hyde');
  }
  while(f.hand.length>7){f.discard.push(f.hand.pop())}
 }
 const step=()=>{if(ended)return null;let f=parties[(round)%2],enemy=f===A?B:A;const before=round;takeTurn(f,enemy);if(round===before){ended=true;return null}if(A.hp<=0||B.hp<=0||round>=250){ended=true;emit('FIM: '+(A.hp===B.hp?'Empate':A.hp>B.hp?A.name+' venceu':B.name+' venceu'),{finished:true})}return logs[logs.length-1]};
 const run=()=>{while(!ended)step();return result()};
 const result=()=>({arena:arena.id,heroes:hs,rounds:round,winner:A.hp===B.hp?'empate':A.hp>B.hp?A.id:B.id,finalHp:[A.hp,B.hp],completed:ended,logs});
 return {step,run,result,get logs(){return logs},get fighters(){return parties}};
}
root.BRMatchedBotDev={battle,seedRandom};
if(typeof module!=='undefined'&&module.exports)module.exports={battle,seedRandom};
})(typeof window!=='undefined'?window:globalThis);
