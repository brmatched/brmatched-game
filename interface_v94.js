/* V94 — melhoramentos somente visuais/acessibilidade. */
(function () {
 'use strict';
 function setup() {
  [1,2].forEach(function (num) {
   const slot=document.getElementById('visual-discard-slot-p'+num);
   if(!slot)return;
   slot.setAttribute('role','button');
   slot.setAttribute('tabindex','0');
   slot.setAttribute('aria-label','Ver cartas descartadas do Jogador '+num);
   slot.addEventListener('keydown',function (event) {
    if(event.key==='Enter'||event.key===' '){
     event.preventDefault();
     if(typeof window.openDiscardModal==='function')window.openDiscardModal(num);
    }
   });
  });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});
 else setup();
})();
