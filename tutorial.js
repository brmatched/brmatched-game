/* BRMATCHED V49 — tutorial integrado de regras: somente leitura; sem mutar o motor. */
(() => {
  'use strict';
  const steps = [
  {
    "title": "OBJETIVO E PREPARAÇÃO",
    "body": "Derrote o herói adversário reduzindo seus pontos de vida a zero. Cada baralho tem 30 cartas. O herói e seus ajudantes são seus combatentes; a vida e o alcance de cada um podem ser diferentes.",
    "example": "🎯 A derrota do herói encerra a partida, mesmo que ainda existam ajudantes."
  },
  {
    "title": "ESCOLHA SEU PERSONAGEM",
    "body": "Rei Arthur atua com Merlin. Medusa atua com três Harpias. Alice atua com o Coelho Raivoso. Sinbad atua com seu Marujo. Os baralhos têm cartas exclusivas para HERÓI, AJUDANTE ou QUALQUER combatente.",
    "example": "🃏 Confirme quem pode usar a carta antes de atacar ou defender."
  },
  {
    "title": "POSICIONAMENTO INICIAL",
    "body": "Coloque seu herói na casa inicial permitida. Os ajudantes são posicionados em casas válidas conforme a preparação. Pela regra oficial, podem ocupar uma casa livre adjacente ao herói ou qualquer casa livre de uma de suas zonas, mesmo em partes desconectadas da mesma cor.",
    "example": "🦅 Harpias: cada Harpia deve ficar em uma casa livre adjacente à Medusa ou que compartilhe sua zona; áreas separadas da mesma cor também valem."
  },
  {
    "title": "CASAS, CONEXÕES E ZONAS",
    "body": "Para se mover, siga as conexões entre casas; não confunda uma conexão com uma zona. Uma casa com várias cores pertence a todas elas. Ataques corpo a corpo exigem adjacência. Um combatente à distância pode atacar outro que compartilhe pelo menos uma cor de zona.",
    "example": "🟤+🔵 ↔ 🟤+🟣: compartilham a zona marrom; isso não significa necessariamente que são adjacentes."
  },
  {
    "title": "COMO FUNCIONA O TURNO",
    "body": "A cada turno você realiza duas ações. Pode repetir a mesma ação: duas manobras, dois ataques, dois esquemas ou uma combinação válida. Os efeitos das cartas e habilidades não criam ações extras, a menos que o texto diga isso.",
    "example": "2 AÇÕES: Manobra • Ataque • Esquema."
  },
  {
    "title": "MANOBRA E REFORÇO DE MOVIMENTO",
    "body": "Ao manobrar, compre obrigatoriamente uma carta. Em seguida, você pode mover seus combatentes dentro do limite de movimento, sem precisar mover todos. Pode descartar uma carta para somar seu valor de reforço ao movimento quando permitido.",
    "example": "👣 Primeiro compre; depois decida onde mover. Você pode optar por não se mover."
  },
  {
    "title": "TIPOS DE CARTAS",
    "body": "ATAQUE (vermelha) é usada para atacar; DEFESA (azul) para defender; VERSÁTIL pode ser usada nas duas situações; ESQUEMA (amarela, raio) é jogada como ação de esquema. A restrição HERÓI, AJUDANTE ou QUALQUER também precisa ser respeitada.",
    "example": "⚔️ Uma carta apenas de ATAQUE não pode ser usada para DEFESA."
  },
  {
    "title": "COMO COMEÇA UM COMBATE",
    "body": "O atacante escolhe o combatente, a carta de ataque e um alvo válido. O defensor decide se joga uma carta de defesa/versátil ou se não defende. As cartas de combate são reveladas; depois seus efeitos são resolvidos por momento.",
    "example": "🃏 ATACANTE ESCOLHE → DEFENSOR RESPONDE → REVELAÇÃO → EFEITOS → DANO → PÓS-COMBATE."
  },
  {
    "title": "REGRA GERAL: QUEM RESOLVE PRIMEIRO?",
    "body": "Cada efeito deve ser resolvido na janela indicada na carta: INSTANTÂNEO, DURANTE O COMBATE ou APÓS O COMBATE. Em qualquer janela em que os dois lados tenham efeitos, resolva primeiro o efeito do DEFENSOR e depois o do ATACANTE. Siga o texto específico da carta se ele definir uma condição.",
    "example": "🛡️ DEFENSOR PRIMEIRO → ⚔️ ATACANTE DEPOIS (dentro da mesma janela)."
  },
  {
    "title": "INSTANTÂNEO — ANTES DOS DEMAIS EFEITOS",
    "body": "O efeito INSTANTÂNEO ocorre assim que as cartas de combate são reveladas e antes de efeitos DURANTE O COMBATE. Se ambos tiverem um efeito instantâneo, o do defensor vem primeiro. Uma Finta (Feint) é instantânea: cancela os efeitos da carta adversária, mas não apaga o valor numérico impresso da carta.",
    "example": "🛡️ Feint como defesa → cancela os efeitos da carta de ataque antes da etapa DURANTE O COMBATE."
  },
  {
    "title": "DURANTE O COMBATE — ANTES DO DANO",
    "body": "Resolva os efeitos DURANTE O COMBATE antes de calcular o resultado do confronto. Primeiro os do defensor; depois os do atacante. Aqui entram alterações de valor, efeitos condicionais e reforços autorizados pelo texto de uma carta. Após essa etapa, compare ataque e defesa para determinar o dano.",
    "example": "🐍 Second Shot: depois de revelar as cartas, a Medusa escolhe se quer reforçar o ataque; o reforço ocorre DURANTE O COMBATE, antes do dano."
  },
  {
    "title": "APÓS O COMBATE — DEPOIS DO CONFRONTO",
    "body": "Depois de determinar o vencedor do combate e aplicar o dano normal, resolva os efeitos APÓS O COMBATE. Se ambos tiverem efeito desse momento, o DEFENSOR resolve primeiro, depois o ATACANTE, sempre que ainda for possível cumprir o texto. Esses efeitos podem comprar cartas, causar dano adicional, curar ou mover personagens.",
    "example": "🐍 Gaze of Stone: se a Medusa venceu o combate, causa o dano adicional indicado pela carta APÓS O COMBATE."
  },
  {
    "title": "EXEMPLO COMPLETO DE ORDEM",
    "body": "Exemplo: Medusa ataca com Second Shot, e Alice defende com Feint. 1) As cartas são reveladas. 2) Feint é INSTANTÂNEO e cancela o efeito de Second Shot. 3) O reforço DURANTE O COMBATE de Second Shot não acontece. 4) Comparam-se os valores válidos e aplica-se o dano. 5) Resolvem-se possíveis efeitos APÓS O COMBATE que não foram cancelados.",
    "example": "REVELAR → INSTANTÂNEO (defensor antes) → DURANTE (defensor antes) → DANO → APÓS (defensor antes)."
  },
  {
    "title": "VENCER UM COMBATE NÃO É VENCER A PARTIDA",
    "body": "Em geral, o atacante vence o combate quando causa ao menos 1 de dano de combate. Se o defensor bloqueia todo o dano, o defensor vence o combate. Algumas cartas usam a condição “se vencer o combate”; ela se refere a esse confronto, não ao resultado final da partida.",
    "example": "🛡️ Defesa igual ou maior que o ataque: dano de combate zero."
  },
  {
    "title": "REGRAS DAS HABILIDADES DOS HERÓIS",
    "body": "Alice: quando GRANDE, recebe +2 ao atacar; quando PEQUENA, +1 ao defender. Esses bônus são apenas dela, nunca do Coelho Raivoso. Rei Arthur: pode descartar carta para reforçar seu próprio ataque. Medusa: sua habilidade causa dano conforme a condição de zona no início do turno. Sinbad: ganha movimento conforme as cartas de Viagem no descarte.",
    "example": "✨ Diferencie habilidade permanente do herói de efeito da carta utilizada."
  },
  {
    "title": "EXEMPLOS DE EFEITOS DE CARTAS",
    "body": "Manxome Foe: DURANTE O COMBATE, descarta a carta do topo e soma seu valor de reforço. Momentous Shift: DURANTE O COMBATE, pode ter valor 5 se sua condição for cumprida. Regroup: APÓS O COMBATE, compra cartas conforme o resultado. Skirmish: APÓS O COMBATE, permite movimentação se a condição for atendida.",
    "example": "📖 Leia o MOMENTO, a CONDIÇÃO e o RESULTADO de cada carta, nessa ordem."
  },
  {
    "title": "FIM DO TURNO E EXAUSTÃO",
    "body": "Ao terminar o turno com mais de sete cartas, descarte até sete. Se for obrigatório comprar do baralho e ele estiver vazio, seus combatentes vivos sofrem dois pontos de dano por exaustão, conforme as regras implementadas.",
    "example": "🃏 Mão máxima: 7. Baralho vazio: cuidado com a exaustão."
  },
  {
    "title": "AJUDA DURANTE A PARTIDA",
    "body": "Você pode consultar este tutorial pelo menu inicial, por REGRAS DO JOGO e pelo botão de ajuda durante o combate. Ele não executa jogadas, não consome ações e não mostra a mão do adversário.",
    "example": "🎮 Pronto para jogar! Retorne à partida e use o tutorial sempre que precisar."
  }
];
  const exercises = [
    {at:4, q:'Você ainda tem duas ações. Qual sequência é permitida?', choices:['Manobra e manobra','Só um ataque','Três esquemas'], correct:0, why:'Você pode repetir uma ação; cada turno tem duas ações.'},
    {at:5, q:'Qual é a ordem correta da manobra?', choices:['Mover antes de comprar','Comprar 1 carta e então decidir o movimento','Mover todos obrigatoriamente'], correct:1, why:'A compra vem primeiro; o movimento é opcional.'},
    {at:6, q:'Uma carta vermelha de ATAQUE pode ser usada na defesa?', choices:['Sim','Não'], correct:1, why:'Defesa usa cartas de DEFESA ou VERSÁTEIS válidas.'},
    {at:8, q:'Dois efeitos da mesma janela: quem resolve primeiro?', choices:['Atacante','Defensor'], correct:1, why:'Na mesma janela, resolve-se o efeito do defensor primeiro.'},
    {at:9, q:'Feint (Finta) é um efeito de qual momento?', choices:['Instantâneo','Após o combate','Durante o combate'], correct:0, why:'Finta é instantânea e pode cancelar efeitos da carta adversária.'},
    {at:10, q:'Second Shot pede reforço em qual momento?', choices:['Antes de revelar cartas','Depois da revelação, durante o combate'], correct:1, why:'As cartas são reveladas antes da escolha de reforçar.'},
    {at:11, q:'Quando acontecem os efeitos Após o Combate?', choices:['Antes de calcular dano','Depois de resolver o confronto e o dano'], correct:1, why:'Os efeitos após o combate vêm depois do dano normal.'},
    {at:14, q:'O bônus Grande (+2 ataque) de Alice também se aplica ao Coelho?', choices:['Sim','Não'], correct:1, why:'Os bônus Grande/Pequena são exclusivos de Alice.'},
    {at:16, q:'Você terminou o turno com 9 cartas. O que deve fazer?', choices:['Descartar até ficar com 7','Manter todas','Comprar mais uma'], correct:0, why:'Ao fim do turno, o limite da mão é 7 cartas.'}
  ];
  function renderPractice(){
    const container=$('brm-practice'), answers=$('brm-practice-choices');
    if (!container || !answers || typeof answers.replaceChildren !== 'function') return;
    const exercise=exercises.find(e=>e.at===index);
    container.hidden=!exercise; answers.replaceChildren();
    if (!exercise)return;
    $('brm-practice-question').textContent=exercise.q;
    const feedback=$('brm-practice-feedback');feedback.textContent='';
    exercise.choices.forEach((label,i)=>{
      const btn=document.createElement('button');btn.type='button';btn.textContent=label;
      btn.addEventListener('click',()=>{
        const correct=i===exercise.correct;
        feedback.textContent=(correct?'✓ Correto! ':'Tente novamente. ')+exercise.why;
        feedback.dataset.result=correct?'correct':'retry';
        if(correct)answers.querySelectorAll('button').forEach(b=>b.disabled=true);
      });
      answers.appendChild(btn);
    });
  }
  let index = 0;
  let lastFocus = null;
  const $ = id => document.getElementById(id);
  function render() {
    const step = steps[index];
    $('brm-tutorial-progress').textContent = `PASSO ${index+1} DE ${steps.length}`;
    $('brm-tutorial-title').textContent = step.title;
    $('brm-tutorial-description').textContent = step.body;
    $('brm-tutorial-example').textContent = step.example;
    $('brm-tutorial-prev').disabled = index === 0;
    $('brm-tutorial-next').textContent = index === steps.length-1 ? 'CONCLUIR' : 'PRÓXIMO';
    const nav = $('brm-tutorial-jump');
    if (nav) nav.value = String(index);
    renderPractice();
    if (typeof window !== 'undefined') window.BRMatchedPolishFX?.tutorialStep(step.title);
  }
  function open(topic='start') {
    lastFocus = document.activeElement;
    const named = {start:0, rules:0, combat:7, immediate:9, during:10, after:11, abilities:14};
    index = typeof topic === 'number' ? Math.max(0, Math.min(steps.length-1, topic)) : (named[topic] ?? 0);
    render();
    $('brm-tutorial').hidden = false;
    if (typeof window !== 'undefined') window.BRMatchedPolishFX?.tutorialStep(steps[index].title);
    $('brm-tutorial-close')?.focus();
  }
  function close() { $('brm-tutorial').hidden = true; lastFocus?.focus?.(); }
  function next() { if (index === steps.length-1) close(); else {index++;render();} }
  function previous() { if (index > 0) {index--;render();} }
  function jump(to) {const idx=Number(to);if(Number.isInteger(idx)&&idx>=0&&idx<steps.length){index=idx;render();}}
  function init() {
    const select = $('brm-tutorial-jump');
    if (!select) return;
    select.textContent = '';
    steps.forEach((s,i) => {
      const opt=document.createElement('option');
      opt.value = String(i);
      opt.textContent = `${i+1}. ${s.title}`;
      select.appendChild(opt);
    });
    select.addEventListener('change',event => jump(event.target.value));
  }
  document.addEventListener('keydown',event => {
    if ($('brm-tutorial')?.hidden !== false) return;
    if(event.key==='Escape'){event.preventDefault();close();return;}
    if(event.key==='Tab'){
      const dialog=$('brm-tutorial');
      const focusable=[...dialog.querySelectorAll('button:not(:disabled),select')].filter(el=>el.offsetParent!==null);
      if(focusable.length){
        const first=focusable[0], last=focusable[focusable.length-1];
        if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
      }
      return;
    }
    // Não roubar setas ao navegar por campos nativos.
    if(['SELECT','BUTTON'].includes(event.target?.tagName)) return;
    if(event.key==='ArrowRight'){event.preventDefault();next();}
    if(event.key==='ArrowLeft'){event.preventDefault();previous();}
  });
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
  window.BRMatchedTutorial = Object.freeze({open,close,next,previous,jump,count:steps.length});
})();
