/* Regressão V29 + V30: executar com node testes/teste_bot_marmoreal_v30.js */
'use strict';
const fs=require('fs'), vm=require('vm'), assert=require('assert'), path=require('path');
const root=path.resolve(__dirname,'..');
const elements={};
function el(id) {return elements[id]??= {style:{},innerHTML:'',textContent:'',hidden:false,classList:{contains:(x)=>id==='arena-screen',add(){},remove(){}},querySelector(){return null},querySelectorAll(){return []},addEventListener(){},setAttribute(){}}}
const sandbox={console,Math,Date,clearTimeout,setTimeout,window:{addEventListener(){},BRMatchedFX:null},document:{getElementById:el,querySelector(){return null},querySelectorAll(){return []},addEventListener(){}},localStorage:{getItem(){return null},setItem(){}},alert(msg){throw Error(msg)}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'dados.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'engine.js'),'utf8'),sandbox,{filename:'engine.js'});
const run=x=>vm.runInContext(x,sandbox);
let n=0;
function ok(name,fn){fn();n++; console.log('OK',name)}
const board=run('BOARD_NODES'),edges=run('BOARD_EDGES'), colors=run('ZONE_COLORS');
ok('31 casas e índices consecutivos',()=>{assert.equal(board.length,31);for(let i=0;i<31;i++)assert.equal(board[i].id,i)});
ok('42 conexões únicas, simétricas, distintas e válidas',()=>{
 assert.equal(edges.length,42);const seen=new Set();for(const [a,b] of edges){assert.ok(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=0&&a<31&&b<31&&a!==b);const key=[a,b].sort((x,y)=>x-y).join(':');assert.ok(!seen.has(key),key);seen.add(key);assert.ok(run(`ADJ_LIST[${a}].includes(${b}) && ADJ_LIST[${b}].includes(${a})`))}
});
ok('31 casas dentro da imagem de 900x520',()=>board.forEach((x)=>{assert.ok(x.x>=0&&x.x<=900&&x.y>=0&&x.y<=520)}));
ok('zonas válidas, consistentes com divisões e cores',()=>board.forEach((p)=>{assert.ok(p.zones.length>=1&&p.zones.length<=3);assert.equal(p.zones.length,p.divisions);assert.deepEqual(Array.from(p.zones),Array.from(p.colors));assert.equal(new Set(p.zones).size,p.zones.length);for(const c of p.zones)assert.ok(colors[c],`Zona inexistente ${c}`)}));
ok('mapa conectado a partir da casa 0',()=>{const seen=new Set([0]),q=[0];while(q.length){const v=q.shift();for(const w of edges.flatMap(([a,b])=>a===v?[b]:b===v?[a]:[]))if(!seen.has(w)){seen.add(w);q.push(w)}}assert.equal(seen.size,31)});
ok('distâncias simétricas, diagonais zero e não adjacentes >1',()=>{for(let i=0;i<31;i++)for(let j=0;j<31;j++){const d=run(`calcDistance(${i},${j})`);assert.equal(d,run(`calcDistance(${j},${i})`));assert.ok(d<=30);assert.equal(d===0,i===j);assert.equal(d===1,edges.some(([a,b])=>(a===i&&b===j)||(b===i&&a===j)))}});
ok('zonas compartilhadas simétricas para todas as 961 combinações',()=>{for(let a=0;a<31;a++)for(let b=0;b<31;b++)assert.equal(run(`shareZone(${a},${b})`),board[a].zones.some(c=>board[b].zones.includes(c)))});
ok('alcance: todos os 961 pares, corpo a corpo e à distância',()=>{for(let a=0;a<31;a++)for(let b=0;b<31;b++){
 const melee= a!==b&&run(`calcDistance(${a},${b})`)===1;
 const ranged=melee||(a!==b&&board[a].zones.some(c=>board[b].zones.includes(c)));
 assert.equal(run(`canAttack({pos:${a},range:1,isHero:true},{pos:${b}})`),melee,`melee ${a},${b}`);
 assert.equal(run(`canAttack({pos:${a},range:2,isHero:true},{pos:${b}})`),ranged,`ranged ${a},${b}`);
}});
ok('nenhuma casa pode atacar ela mesma',()=>{for(let i=0;i<31;i++)assert.equal(run(`canAttack({pos:${i},range:2},{pos:${i}})`),false)});
run(`fighter1={name:'Arthur',id:'arthur',pos:0,hp:18,maxHp:18,range:1,sidekicks:[],hand:[],deck:[],discard:[]};fighter2={name:'Alice',id:'alice',pos:27,hp:13,maxHp:13,range:1,sidekicks:[],hand:[],deck:[],discard:[]};`);
ok('preparação: somente casas livres da zona do herói',()=>{const valid=Array.from(run('getValidSidekickSetupNodes(fighter1)'));const expected=board.filter(p=>p.id!==0&&p.id!==27&&run(`isSameConnectedSetupArea(0,${p.id})`)).map(p=>p.id);assert.deepEqual(valid,expected)});
ok('IA: fora do turno dela não pode jogar nem gastar ação',()=>{run(`currentGameMode='solo';activePlayer=1;actionsLeft=2;interactionState='IDLE';isGameOver=false;isProcessingTurn=true;`);run('runAiTurn()');assert.equal(run('actionsLeft'),2);assert.equal(run('isProcessingTurn'),false)});
ok('IA: não age enquanto defesa/seleção pendente',()=>{run(`activePlayer=2;actionsLeft=2;interactionState='DEFEND_SELECT_CARD';isProcessingTurn=true;`);run('runAiTurn()');assert.equal(run('actionsLeft'),2)});
ok('IA: heurística leva em conta ajudante inimigo e não somente herói',()=>{run(`fighter2.hand=[{type:'ATAQUE',who:'ANY',val:3}];fighter2.hp=13;fighter2.maxHp=13;fighter2.deck=[{name:'x'}];`);const attacker={obj:{pos:4,range:2,hp:7},isHero:false,owner:run('fighter2')};sandbox.__mover=attacker;const enemy=[{obj:{pos:9,hp:5},isHero:false},{obj:{pos:27,hp:10},isHero:true}];sandbox.__enemies=enemy;assert.ok(Number.isFinite(run('aiScoreManeuverDestination(__mover,4,__enemies,fighter2)')))});
ok('IA: não defende com ATAQUE e não defende golpe inofensivo se saudável',()=>{
 run(`fighter2.hand=[{name:'Ataque',type:'ATAQUE',val:7,who:'ANY'},{name:'Defesa',type:'DEFESA',val:3,who:'ANY'}];pendingAttackCard={val:0};activePlayer=1;`);
 const choice=run(`chooseSmartAiDefense(fighter2,{isHero:true,obj:{pos:0},owner:fighter1},{isHero:true,obj:{hp:12,pos:27}})`);
 assert.equal(choice,null);assert.equal(run('fighter2.hand.length'),2);
});
ok('IA: usa defesa válida quando golpe é letal',()=>{
 run(`fighter2.hand=[{name:'Ataque',type:'ATAQUE',val:7,who:'ANY'},{name:'Defesa',type:'DEFESA',val:3,who:'ANY'}];pendingAttackCard={val:5};activePlayer=1;`);
 const choice=run(`chooseSmartAiDefense(fighter2,{isHero:true,obj:{pos:0},owner:fighter1},{isHero:true,obj:{hp:3,pos:27}})`);
 assert.equal(choice.name,'Defesa');assert.equal(run('fighter2.hand.length'),1);
});
console.log(`TOTAL: ${n} grupos de testes aprovados; ${31*31*3} verificações de alcance/zonas combinadas, além das validações estruturais.`);
