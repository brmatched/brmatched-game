/* V64 — renderização incremental: somente apresentação, sem regras. */
(() => {
  'use strict';
  const previous=new WeakMap();
  function setText(el,value){
    if(!el)return;
    const text=String(value);
    if(previous.get(el)===text && el.textContent===text)return;
    if(el.textContent!==text)el.textContent=text;
    previous.set(el,text);
  }
  function setHTML(el,value){
    if(!el)return;
    const html=String(value);
    if(previous.get(el)===html && el.innerHTML===html)return;
    if(el.innerHTML!==html)el.innerHTML=html;
    previous.set(el,html);
  }
  function cells(container){
    // Snapshot por atualização, invalidado quando o tabuleiro é recriado.
    return new Map([...container.querySelectorAll('.board-cell')].map(el=>[Number(el.dataset.id),el]));
  }
  window.BRMatchedRenderV64=Object.freeze({setText,setHTML,cells});
})();
