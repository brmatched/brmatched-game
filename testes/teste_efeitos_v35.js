const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const code = fs.readFileSync(__dirname + '/../efeitos.js','utf8');
const classes = new Set();
let reduced = false, low = false, active = true, animations=0, labels=0;
const cellClasses = new Set();
const cell = {
  classList:{add:x=>cellClasses.add(x),remove:(...xs)=>xs.forEach(x=>cellClasses.delete(x))},
  getBoundingClientRect:()=>({left:100,top:100,width:76,height:76}),
  offsetWidth:76
};
const elements = {
 'arena-screen':{classList:{contains:x=>x==='active' && active}}
};
const document = {
  body:{classList:{contains:x=>x==='graphics-no-motion'&&reduced || x==='graphics-low'&&low},appendChild(node){labels++;node.parentNode=this}},
  getElementById:id=>elements[id]||null,
  querySelector:q=>q.includes('.board-cell')?cell:null,
  createElement:()=>({
    className:'', style:{}, textContent:'', setAttribute(){},remove(){},
    animate(){animations++;return {addEventListener(kind,fn){if(kind==='finish')fn()}}}
  }),
  addEventListener(){}
};
const timers=[];
const sandbox={document,window:{matchMedia:()=>({matches:false}),setTimeout:(fn)=>{timers.push(fn);return timers.length},clearTimeout(){}},console};
vm.createContext(sandbox);
vm.runInContext(code,sandbox);
const fx=sandbox.window.BRMatchedFX;
const state = dmg=>({tempAttacker:{obj:{pos:1}},tempTarget:{obj:{pos:2}},netDamage:dmg,defCardUsed:{name:'Escudo'}});
fx.combatStart(state(2)); assert(cellClasses.has('brm-attack-ready'));
fx.combatResult(state(2)); assert(cellClasses.has('brm-hit')); assert(!cellClasses.has('brm-attack-ready'));
fx.combatResult(state(0)); assert(cellClasses.has('brm-block'));
fx.combatResult({...state(0),defCardUsed:null}); assert(cellClasses.has('brm-block')); // efeito anterior não é reaplicado
assert(labels===2 && animations===2, 'Ataque deve gerar marcador apenas em dano ou defesa');
reduced=true; const old=labels;
fx.combatResult(state(2));assert(labels===old, 'Redução de movimento impede efeitos');
reduced=false;low=true;fx.combatStart(state(0));assert(!cellClasses.has('brm-attack-ready'));
active=false;low=false;fx.combatResult(state(2));assert(labels===old);
console.log('OK: preparação, impacto, defesa, sem defesa e configurações de redução de movimento');
