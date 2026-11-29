'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'..');
const dom=()=>({style:{},innerHTML:'',classList:{contains(){return true},add(){},remove(){}},addEventListener(){},setAttribute(){},querySelector(){return null}});
const context={console,Math,Date,setTimeout,clearTimeout,window:{addEventListener(){},BRMatchedFX:null},document:{getElementById:dom,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}},localStorage:{getItem(){return null},setItem(){}},alert(){}};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),context);
const run=code=>vm.runInContext(code,context);
let checks=0;
function test(name,fn){fn();checks++;console.log('OK',name)}
test('Merlin em 3 cores (nó 15) e Alice em 2 cores (nó 27) compartilham marrom',()=>{
  assert.equal(run('shareZone(15,27)'),true);
  assert.equal(run('canAttack({obj:{name:"Merlin",pos:15,range:2,isHero:false},isHero:false}, {obj:{name:"Alice",pos:27},isHero:true})'),true);
});
test('Merlin pode atingir a casa 22 com marrom em comum',()=>{
  assert.equal(run('shareZone(15,22)'),true);
  assert.equal(run('canAttack({obj:{pos:15,range:2,isHero:false},isHero:false},{obj:{pos:22}})'),true);
});
test('Rei Arthur, corpo a corpo, não alcança casa distante pela cor',()=>{
  assert.equal(run('canAttack({obj:{pos:15,range:1,isHero:true},isHero:true},{obj:{pos:27}})'),false);
});
test('Casas multicoloridas: a presença de QUALQUER cor compartilhada permite alcance',()=>{
  const nodes=run('BOARD_NODES');
  let pairs=0;
  for(const a of nodes.filter(x=>x.zones.length===3)) for(const b of nodes.filter(x=>x.zones.length===2)) {
    const expected=a.zones.some(z=>b.zones.includes(z));
    const result=run(`shareZone(${a.id},${b.id})`);
    assert.equal(result,expected,`${a.id} -> ${b.id}`);
    if(a.id!==b.id && !run(`calcDistance(${a.id},${b.id}) === 1`)) {
      assert.equal(run(`canAttack({obj:{pos:${a.id},range:2,isHero:false},isHero:false},{obj:{pos:${b.id}}})`),expected,`${a.id} -> ${b.id}`);
    }
    pairs++;
  }
  console.log('  Pares 3 cores x 2 cores:',pairs);
});
// Exercise the exact click sequence the UI used to cancel by mistake.
run(`fighter1={id:'arthur',name:'Rei Arthur',hp:18,pos:0,range:1,hand:[{name:'Feint',type:'VERSATIL',who:'ANY'}],sidekicks:[{name:'Merlin',hp:7,pos:15,range:2,isHero:false}]}; fighter1.sidekicks[0].owner=fighter1;
 fighter2={id:'alice',name:'Alice',hp:13,pos:27,range:1,hand:[],sidekicks:[]};
 activePlayer=1; currentGameMode='solo';interactionState='ATTACK_SELECT_TARGET';tempAttackCardIdx=0;isGameOver=false;isMapEditorActive=false;
 tempAttacker=getFighterAt(0); window._lastBanner='';setBannerLog=(msg)=>{window._lastBanner=msg};playSoundEffect=()=>{};updateArenaUI=()=>{};`);
test('Clicar Merlin durante seleção de alvo transfere atacante em vez de cancelar',()=>{
  run('onCellClicked(15)');
  assert.equal(run('tempAttacker.obj.name'),'Merlin');
  assert.equal(run('interactionState'),'ATTACK_SELECT_TARGET');
  assert.equal(run('canAttack(tempAttacker,getFighterAt(27))'),true);
});
test('Clicar novamente no próprio Merlin não cancela o ataque',()=>{
  run('onCellClicked(15)');
  assert.equal(run('tempAttacker.obj.name'),'Merlin');
  assert.equal(run('interactionState'),'ATTACK_SELECT_TARGET');
});
test('Carta exclusiva do herói não permite Merlin e não cancela a escolha do alvo',()=>{
  run('fighter1.hand[0]={name:"Excalibur!",who:"HERO",type:"ATAQUE"};tempAttacker=getFighterAt(0);');
  run('onCellClicked(15)');
  assert.equal(run('tempAttacker.obj.name'),'Rei Arthur');
  assert.equal(run('interactionState'),'ATTACK_SELECT_TARGET');
  assert.match(run('window._lastBanner'),/somente pelo herói/);
});
console.log(`TOTAL: ${checks} testes aprovados`);
