/* BRMATCHED — verificações automatizadas de regras e privacidade (Node.js)
   Executar: node testes/teste_regras_v28.js
   Estes testes não substituem uma partida completa no navegador. */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const data = fs.readFileSync(path.join(root, 'dados.js'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'engine.js'), 'utf8');
const nodes = {};
function elem(id) {
  return nodes[id] ||= {
    hidden:true, textContent:'', innerHTML:'', style:{}, classList:{ contains(){return id==='arena-screen';},add(){},remove(){} },
    replaceChildren(){this.innerHTML='';},addEventListener(){},querySelector(){return null;},querySelectorAll(){return []}
  };
}
const sandbox = {
  console, setTimeout, clearTimeout, Math, Date,
  localStorage:{getItem(){return null},setItem(){}},
  window:{ addEventListener(){}, BRMatchedFX:null },
  document:{getElementById:elem,addEventListener(){},querySelector(){return null},querySelectorAll(){return []}},
  alert(){throw new Error('Alerta inesperado em teste de carta')}
};
vm.createContext(sandbox);
vm.runInContext(data+'\n'+engine, sandbox, {filename:'engine.js'});
const run = (expr) => vm.runInContext(expr,sandbox);
let checks=0;
function test(name,fn){fn();checks++;console.log('OK',name)}
const heroes=run('HEROES_DATA');
const labels=['medusa','arthur','alice','sinbad'];
test('Todos os quatro heróis cadastrados',()=>assert.deepStrictEqual(Array.from(heroes,h=>h.id),labels));
for(const hero of heroes){
  test(`${hero.name}: 30 cartas físicas e metadados essenciais`,()=>{
    assert.strictEqual(hero.cards.reduce((sum,c)=>sum+c.count,0),30);
    for(const c of hero.cards){
      assert.ok(c.name && c.img && c.desc);
      assert.ok(['ATAQUE','DEFESA','VERSATIL','ESQUEMA'].includes(c.type));
      assert.ok(['HERO','SIDEKICK','ANY'].includes(c.who));
      assert.ok(Number.isInteger(c.count)&&c.count>0);
      assert.ok(Number.isInteger(c.boost)&&c.boost>=0);
      assert.ok(Number.isInteger(c.val)&&c.val>=0);
    }
  });
  for(const card of hero.cards) {
    for(const targetHero of [true,false]){
      const intended = (card.type==='DEFESA'||card.type==='VERSATIL') &&
        (card.who==='ANY'||(targetHero&&card.who==='HERO')||(!targetHero&&card.who==='SIDEKICK'));
      const target={obj:{hp:5},isHero:targetHero};
      // actual production defense validator
      sandbox.__testCard=card; sandbox.__testTarget=target;
      const actual=run('isCardValidForDefense(__testCard,__testTarget)');
      assert.strictEqual(actual,intended,`Defesa: ${hero.id}/${card.name} para ${targetHero?'herói':'ajudante'}`);
    }
  }
  checks+=hero.cards.length*2;
  console.log('OK',hero.name+': elegibilidade de defesa validada para todas as cartas (herói/ajudante)');
}
test('Sete viagens distintas de Sinbad',()=>assert.strictEqual(heroes.find(h=>h.id==='sinbad').cards.filter(c=>c.isVoyage).length,7));
test('Alice: seis cartas com mudança de tamanho',()=>assert.strictEqual(heroes.find(h=>h.id==='alice').cards.filter(c=>c.toggleSize).length,6));
test('Feint: presente e versátil nos quatro heróis',()=>assert.strictEqual(heroes.filter(h=>h.cards.some(c=>c.isFeint&&c.type==='VERSATIL')).length,4));
test('Rei Arthur: Excalibur ataque seis e Santo Graal defesa',()=>{
  const arthur=heroes.find(h=>h.id==='arthur');
  assert.strictEqual(arthur.cards.find(c=>c.name==='Excalibur!').val,6);
  assert.strictEqual(arthur.cards.find(c=>c.isGrail).type,'DEFESA');
});
// Privacy: no one can see another player's hand during hand-off.
test('1v1: jogador 1 necessita confirmação antes da primeira mão',()=>{
  run("currentGameMode='multi';activePlayer=1;localHandAuthorizedPlayer=0;interactionState='IDLE';");
  assert.strictEqual(run('localHandViewer()'),1);
  assert.strictEqual(run('localHandLocked()'),true);
});
test('1v1: jogador 2 bloqueado até sua confirmação',()=>{
  run("localHandAuthorizedPlayer=1;activePlayer=2;interactionState='IDLE'");
  assert.strictEqual(run('localHandViewer()'),2);
  assert.strictEqual(run('localHandLocked()'),true);
});
test('1v1: a mão da defesa pertence ao defensor',()=>{
  run("activePlayer=1;interactionState='DEFEND_SELECT_CARD';tempTarget={player:2,obj:{hp:8}};localHandAuthorizedPlayer=1");
  assert.strictEqual(run('localHandViewer()'),2);
  assert.strictEqual(run('localHandLocked()'),true);
});
test('1v1: ao voltar ao ataque, defensor não lê mão do atacante',()=>{
  run("interactionState='ATTACK_BOOST_SELECT';localHandAuthorizedPlayer=2;activePlayer=1");
  assert.strictEqual(run('localHandViewer()'),1);
  assert.strictEqual(run('localHandLocked()'),true);
});
test('1v1: preparação exige troca de controle para segundo jogador',()=>{
  run("interactionState='SETUP_SIDEKICKS';currentSetupTask={player:2};localHandAuthorizedPlayer=1");
  assert.strictEqual(run('localHandViewer()'),2);
});
test('1v1: efeito privado não expõe cartas ao jogador anterior',()=>{
  run("interactionState='IDLE';activePlayer=1;localHandAuthorizedPlayer=2;localPrivateEffectPlayer=1");
  assert.strictEqual(run('localHandLocked()'),true);
  run('localPrivateEffectPlayer=0');
});
test('Modo solo não exige tela de troca de controle',()=>{
  run("currentGameMode='solo';activePlayer=2;localHandAuthorizedPlayer=0");
  assert.strictEqual(run('localHandLocked()'),false);
});
// Sanity-check combat math under controlled conditions using the production function.
run('updateArenaUI = function(){}; playCombatReveal = function(s){ globalCapturedCombat = s; };');
function battle(heroId,atkName,defHeroId,defName,options={}) {
  const hero=heroes.find(h=>h.id===heroId);
  const opponent=heroes.find(h=>h.id===defHeroId);
  sandbox.__heroData=hero;
  sandbox.__oppData=opponent;
  sandbox.__atkName=atkName;
  sandbox.__defName=defName;
  sandbox.__opts=options;
  run(`
    currentGameMode='solo'; activePlayer=1;
    fighter1={id:__heroData.id,name:__heroData.name,deck:[],hand:[],discard:[],size:__opts.size||'BIG',hp:13,maxHp:18};
    fighter2={id:__oppData.id,name:__oppData.name,deck:[],hand:[],discard:[],size:__opts.defSize||'BIG',hp:13,maxHp:18};
    tempAttacker={obj:{name:fighter1.name,pos:4,startTurnPos:__opts.moved?3:4,hp:13},isHero:true,owner:fighter1,player:1};
    tempTarget={obj:{name:fighter2.name,pos:8,startTurnPos:__opts.defMoved?9:8,hp:13},isHero:true,owner:fighter2,player:2};
    pendingAttackCard=null;pendingDefenseCard=null;pendingArthurBoostCard=null;
    __att=__heroData.cards.find(c=>c.name===__atkName);
    __def=__defName?__oppData.cards.find(c=>c.name===__defName):null;
    if(__opts.voyages) fighter1.discard=Array(__opts.voyages).fill({isVoyage:true});
    executeCombatCalculation(__att,__def,null);
  `);
  return run('globalCapturedCombat');
}
test('Combate: Excalibur 6 supera defesa 2 por quatro pontos',()=>{
  const st=battle('arthur','Excalibur!','medusa','Feint');
  assert.strictEqual(st.netDamage,4);
});
test('Combate: Alice gigante soma +2 ao ataque do herói',()=>{
  const st=battle('alice','O Frabjous Day!','arthur',null,{size:'BIG'});
  assert.strictEqual(st.atkPower,6);
});
test('Combate: Alice pequena soma +1 à sua defesa',()=>{
  const st=battle('arthur','Excalibur!','alice','Feint',{defSize:'SMALL'});
  assert.strictEqual(st.defPower,3);
});
test('Combate: deslocamento Momentous Shift muda valor para 5',()=>{
  const st=battle('arthur','Momentous Shift','medusa',null,{moved:true});
  assert.strictEqual(st.atkPower,5);
});
test('Combate: Sinbad recebe bônus de viagens descartadas',()=>{
  const st=battle('sinbad','Voyage Home','arthur',null,{voyages:4});
  assert.strictEqual(st.atkPower,5); // motor desconta a viagem atual (-1)
});
console.log(`\n${checks} verificações concluídas.`);
// Valida também as zonas e o alcance de ajudantes e heróis.
// A lógica de canAttack usa os dados reais BOARD_NODES/BOARD_EDGES.
test('Merlin pode atacar à distância em zona compartilhada',()=>{
  run('rebuildGraph()');
  const spots=[];
  for(let i=0;i<31;i++)for(let j=0;j<31;j++){
    if(i===j)continue;
    sandbox.__i=i; sandbox.__j=j;
    if(run('shareZone(__i,__j) && calcDistance(__i,__j)>1 && calcDistance(__i,__j)<100')) spots.push([i,j]);
  }
  assert.ok(spots.length>0);
  const [a,b]=spots[0];
  sandbox.__unitA={obj:{pos:a},isHero:false,owner:{sidekick:{range:2}}};
  sandbox.__unitB={obj:{pos:b},isHero:true,owner:{range:1}};
  assert.strictEqual(run('canAttack(__unitA,__unitB)'),true);
});
test('Herói corpo a corpo não alcança alvo distante da mesma zona',()=>{
  sandbox.__unitA={obj:{pos:sandbox.__i},isHero:true,owner:{range:1}};
  const candidate=run('BOARD_NODES.find(a=>BOARD_NODES.some(b=>a.id!==b.id && shareZone(a.id,b.id) && calcDistance(a.id,b.id)>1 && calcDistance(a.id,b.id)<100))');
  assert.ok(candidate);
  const target=run(`BOARD_NODES.find(n=>n.id!==${candidate.id}&&shareZone(${candidate.id},n.id)&&calcDistance(${candidate.id},n.id)>1&&calcDistance(${candidate.id},n.id)<100)`);
  sandbox.__unitA.obj.pos=candidate.id; sandbox.__unitB={obj:{pos:target.id},isHero:true,owner:{range:1}};
  assert.strictEqual(run('canAttack(__unitA,__unitB)'),false);
});
console.log(`\nTOTAL FINAL: ${checks} verificações automatizadas aprovadas.`);
