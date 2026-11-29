const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('engine.js','utf8'), data=fs.readFileSync('dados.js','utf8');
const context={};vm.createContext(context);vm.runInContext(data+';globalThis.testHeroes=HEROES_DATA;globalThis.testArenas=ARENAS_DATA;',context);
const heroes=context.testHeroes;
assert(heroes.length>=10,'Mínimo 10 heróis');for(const id of ['medusa','arthur','alice','sinbad','bigfoot','robinhood','sherlock','dracula','invisible','jekyll']) assert(heroes.some(h=>h.id===id),id);
for(const id of ['sherlock','dracula','invisible','jekyll']){const h=heroes.find(x=>x.id===id);assert.equal(h.cards.reduce((sum,c)=>sum+c.count,0),30,h.id); for(const c of h.cards){assert(['ATAQUE','DEFESA','VERSATIL','ESQUEMA'].includes(c.type));assert(c.boost>=0);assert(c.val>=0);assert(c.who);assert(fs.existsSync(c.img));}}
assert(Object.keys(context.testArenas).length>=6,'Mínimo seis mapas cadastrados');
function extract(name){const from=source.indexOf('function '+name+'(');assert(from>=0,name);let open=source.indexOf(') {',from)+2,depth=0,quote=null,escaped=false;for(let i=open;i<source.length;i++){const ch=source[i];if(quote){if(escaped){escaped=false;continue;}if(ch==='\\'){escaped=true;continue;}if(ch===quote)quote=null;continue;}if(ch==='"'||ch==="'"||ch==='`'){quote=ch;continue;}if(ch==='{')depth++;if(ch==='}'&&!--depth)return source.slice(from,i+1);}throw Error('No close for '+name);}
for(const name of ['brm3CardFormAllowed','brm3InitializeFog','brm3FogAt','brm3Heal','brm3AfterCombatCard','brm3MoveFog','isCardValidForDefense']) vm.runInContext(extract(name),context);
const j={id:'jekyll',form:'JEKYLL'};assert(context.brm3CardFormAllowed({brm3role:'JEKYLL'},j));assert(!context.brm3CardFormAllowed({brm3role:'HYDE'},j));j.form='HYDE';assert(context.brm3CardFormAllowed({brm3role:'HYDE'},j));assert(!context.brm3CardFormAllowed({brm3role:'JEKYLL'},j));
let v={maxHp:16,hp:15};context.brm3Heal(v,8);assert.equal(v.hp,16);
context.BOARD_NODES=Array.from({length:12},(_,id)=>({id}));context.shareZone=(a,b)=>true;context.isNodeOccupied=id=>id===11;context.calcDistance=(a,b)=>Math.abs(a-b);let invis={id:'invisible',pos:2};context.brm3InitializeFog(invis);assert.equal(invis.fogNodes.length,3);assert.equal(new Set(invis.fogNodes).size,3);assert(invis.fogNodes.every(x=>x!==11));assert(context.brm3FogAt(invis,invis.fogNodes[0]));
context.fighter1=j;context.fighter2=invis;assert(context.isCardValidForDefense({type:'DEFESA',who:'HERO',brm3role:'HYDE'},{obj:{hp:5},owner:j,isHero:true,player:1}));assert(!context.isCardValidForDefense({type:'ATAQUE',who:'HERO'},{obj:{hp:5},owner:j,isHero:true,player:1}));
// Efeito Sherlock: sem duplicar compras, respeitando vitória do atacante ou defensor
const sherlock={id:'sherlock',sidekicks:[],hand:[],deck:[]},opponent={id:'medusa',hand:[],deck:[]};let drawn=[];context.drawCard=o=>(drawn.push(o.id),true);let state={owner:sherlock,enemyOwner:opponent,attackerWonCombat:true,defenderWonCombat:false,tempTarget:{obj:{hp:9,pos:1}},tempAttacker:{obj:{hp:9,pos:2}}};context.brm3AfterCombatCard({name:'Education Never Ends'},state,sherlock,1,true,[]);assert.deepEqual(drawn,['medusa']);drawn=[];state.attackerWonCombat=false;context.brm3AfterCombatCard({name:'Education Never Ends'},state,sherlock,1,true,[]);assert.deepEqual(drawn,['sherlock','sherlock']);
// Caminhos de névoa: podem atravessar névoas em 1 passo, mas não inimigos.
vm.runInContext(extract('getLegalMovementRoutes'),context);
context.ADJ_LIST={0:[1],1:[0,2],2:[1,3],3:[2],4:[]};
const mover={id:'invisible',pos:0,fogNodes:[0,4]};context.fighter1=mover;context.fighter2={id:'medusa',pos:3};
context.getFighterAt=id=>id===3?{player:2}:null;
assert(context.getLegalMovementRoutes(mover,1,1).has(4),'travessia de névoa deveria custar 1 passo');
assert(!context.getLegalMovementRoutes(mover,1,1).has(3),'não pode atravessar oponente');
// Passagens Secretas (Mansão Baskerville): movimento em 1 passo entre casas marcadas, bloqueado por inimigo.
vm.runInContext('BOARD_NODES=[{id:0,secretPassage:true},{id:1},{id:2},{id:3,secretPassage:true},{id:4,secretPassage:true}];',context);
const walker={id:'dracula',pos:0};
assert(context.getLegalMovementRoutes(walker,1,1).has(4),'passagem secreta deveria ligar casas secretas em 1 passo');
assert(!context.getLegalMovementRoutes(walker,1,1).has(3),'passagem secreta ocupada por inimigo não pode ser destino');
assert(source.includes("v59ApplyDamage(currentFighter,1,'Manobra de Sr. Hyde')"));assert(source.includes("type: 'PLACE_FOG'") && source.includes('brm3InitializeFog(fighter2)'));
console.log('OK: 10 heróis, 6 mapas (incl. Soho e Mansão Baskerville + Passagens Secretas), 120 cartas novas, esquemas de névoa, formas Hyde/Jekyll, cura, defesa e compras condicionais.');
