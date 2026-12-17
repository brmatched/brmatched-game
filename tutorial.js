/* BRMATCHED Beta 5.0 (v5.0.10) — tutorial integrado de regras: somente leitura; sem mutar o motor. */
(() => {
  'use strict';
  const steps = [
  {
    "title": "OBJETIVO E PREPARAÇÃO",
    "body": "Derrote o herói adversário reduzindo seus pontos de vida a zero. Cada baralho tem 30 cartas. O herói e seus ajudantes são seus combatentes; a vida, o movimento e o alcance (corpo a corpo ou à distância) variam conforme cada personagem.",
    "example": "🎯 A derrota do herói encerra a partida imediatamente, mesmo que ainda existam ajudantes vivos no tabuleiro."
  },
  {
    "title": "ESCOLHA SEU PERSONAGEM (16 HERÓIS)",
    "body": "O BRMATCHED reúne 16 heróis: Rei Arthur, Medusa, Alice, Sinbad, Robin Hood, Pé Grande, Sherlock Holmes, Drácula, Homem Invisível, Jekyll & Hyde, Beowulf, Chapeuzinho Vermelho, Aquiles, Bloody Mary, Sun Wukong e Yennenga. Cada carta indica se pode ser usada pelo HERÓI, por AJUDANTES ou por QUALQUER combatente.",
    "example": "🃏 Use o botão de lupa/habilidade para conferir as 30 cartas e a habilidade especial do herói antes da batalha."
  },
  {
    "title": "POSICIONAMENTO INICIAL",
    "body": "Coloque seu herói na casa inicial permitida da arena. Os ajudantes são posicionados em casas livres válidas conforme a preparação: adjacentes ao herói ou em qualquer casa livre que compartilhe uma das zonas do herói (mesmo em áreas desconectadas da mesma cor).",
    "example": "🦅 Harpias, Irmãs de Drácula, Foras-da-Lei e Arqueiras seguem o posicionamento por zona; Sun Wukong entra sozinho e invoca Clones durante a partida."
  },
  {
    "title": "CASAS, CONEXÕES E ZONAS",
    "body": "Para se mover, siga as linhas de conexão entre as casas; não confunda conexão com zona. Uma casa multicolorida pertence a todas as cores nela exibidas. Ataques corpo a corpo exigem adjacência. Combatentes à distância podem atacar qualquer alvo que compartilhe pelo menos uma cor de zona.",
    "example": "🟤+🔵 ↔ 🟤+🟣: compartilham a zona marrom (alcance à distância), mesmo sem ligação direta para andar."
  },
  {
    "title": "COMO FUNCIONA O TURNO",
    "body": "A cada turno você realiza duas ações. Pode repetir a mesma ação: duas manobras, dois ataques, dois esquemas ou qualquer combinação válida. Ações extras só acontecem quando o texto de uma carta ou habilidade (como Bloody Mary ou Irmãos de Armas) conceder +1 ação.",
    "example": "2 AÇÕES POR TURNO: Manobra • Ataque • Esquema (o indicador no canto direito mostra ações extras quando ganhas)."
  },
  {
    "title": "MANOBRA E REFORÇO DE MOVIMENTO",
    "body": "Ao manobrar, compre obrigatoriamente uma carta do baralho. Em seguida, você pode mover seus combatentes dentro do limite de movimento (sem precisar mover todos). Antes de mover, você pode descartar uma carta da mão para somar seu valor de reforço ao movimento de todos os seus lutadores naquela manobra.",
    "example": "👣 Primeiro compre; depois decida se quer reforçar e onde mover. Você pode optar por não mover ninguém."
  },
  {
    "title": "TIPOS DE CARTAS",
    "body": "ATAQUE (vermelha) serve apenas para atacar; DEFESA (azul) serve apenas para defender; VERSÁTIL (roxa) pode atacar ou defender; ESQUEMA (amarela, ícone de raio) é jogada fora de combate como ação de esquema. Respeite sempre a restrição HERÓI, AJUDANTE ou QUALQUER.",
    "example": "⚔️ Uma carta vermelha de ATAQUE nunca pode ser usada para DEFESA."
  },
  {
    "title": "COMO COMEÇA UM COMBATE",
    "body": "O atacante escolhe o combatente, a carta de ataque e um alvo válido. O defensor decide se joga uma carta de defesa/versátil ou se sofre o golpe sem defender. Ambas as cartas são reveladas simultaneamente na mesa antes de qualquer escolha de efeito, para que os dois jogadores tomem decisões vendo as cartas.",
    "example": "🃏 ATACANTE ESCOLHE → DEFENSOR RESPONDE → REVELAÇÃO SIMULTÂNEA → EFEITOS → DANO → PÓS-COMBATE."
  },
  {
    "title": "REGRA GERAL: QUEM RESOLVE PRIMEIRO?",
    "body": "Cada efeito é resolvido na janela indicada no texto da carta: INSTANTÂNEO, DURANTE O COMBATE ou APÓS O COMBATE. Sempre que os dois lados tiverem efeitos na mesma janela, resolve-se primeiro o efeito do DEFENSOR e depois o do ATACANTE.",
    "example": "🛡️ DEFENSOR PRIMEIRO → ⚔️ ATACANTE DEPOIS (dentro da mesma janela de combate)."
  },
  {
    "title": "INSTANTÂNEO — ANTES DOS DEMAIS EFEITOS",
    "body": "O efeito INSTANTÂNEO ocorre logo após a revelação das cartas e antes da etapa DURANTE O COMBATE. Uma Finta (Feint) é instantânea: cancela todos os efeitos de texto da carta adversária, mas não apaga o valor numérico impresso nem bônus externos do tabuleiro (como Terreno Elevado).",
    "example": "🛡️ Finta como defesa → cancela o texto da carta de ataque antes dos efeitos DURANTE e APÓS O COMBATE."
  },
  {
    "title": "DURANTE O COMBATE — ANTES DO DANO",
    "body": "Resolva os efeitos DURANTE O COMBATE antes de comparar os valores finais. Primeiro o defensor; depois o atacante. Aqui entram modificadores de valor (como Vidro Estilhaçado ou Golpes Infinitos), condições e reforços autorizados pelo texto da carta. Só então o dano de combate é calculado.",
    "example": "🪞 Vidro Estilhaçado (Bloody Mary): ambas as cartas viram primeiro para você decidir entre -1, 0 ou +1 de valor."
  },
  {
    "title": "APÓS O COMBATE — DEPOIS DO CONFRONTO",
    "body": "Depois de determinar o vencedor do combate e aplicar o dano normal, resolva os efeitos APÓS O COMBATE (defensor primeiro, depois atacante). Aqui acontecem compras de cartas, movimentações extras, curas, dano adicional, ganhos de ação extra e Ataques Bônus.",
    "example": "⚔️ Irmãos de Armas (Aquiles): se Pátroclo ainda estiver vivo, você ganha +1 ação após o combate."
  },
  {
    "title": "EXEMPLO COMPLETO DE ORDEM",
    "body": "Exemplo: Medusa ataca com Second Shot e Alice defende com Feint. 1) As cartas são reveladas juntas. 2) Feint (INSTANTÂNEO) cancela o texto de Second Shot. 3) O reforço DURANTE O COMBATE de Second Shot não acontece. 4) Comparam-se os valores e aplica-se o dano. 5) Efeitos APÓS O COMBATE não cancelados são resolvidos.",
    "example": "REVELAR → INSTANTÂNEO (defensor) → DURANTE (defensor) → DANO → APÓS (defensor)."
  },
  {
    "title": "VENCER UM COMBATE NÃO É VENCER A PARTIDA",
    "body": "O atacante vence o combate quando causa pelo menos 1 ponto de dano de combate. Se a defesa igualar ou superar o ataque (0 de dano de combate), o defensor vence o combate. Condições como “se venceu o combate” referem-se apenas àquele confronto.",
    "example": "🛡️ Defesa 3 contra Ataque 3 = 0 de dano de combate → o DEFENSOR venceu o combate."
  },
  {
    "title": "HABILIDADES DOS HERÓIS CLÁSSICOS",
    "body": "Alice alterna entre GRANDE (+2 ataque) e PEQUENA (+1 defesa) apenas para si. Rei Arthur pode reforçar seus ataques descartando uma carta oculta. Medusa causa 1 de dano no início do turno a um inimigo na sua zona. Sinbad ganha +1 de movimento por carta de Viagem no descarte. Robin Hood move-se 1 casa após atacar; Pé Grande compra carta se não houver inimigos na sua zona.",
    "example": "✨ Diferencie sempre a habilidade fixa do herói dos efeitos temporários das cartas."
  },
  {
    "title": "MECÂNICAS ESPECIAIS DAS ARENAS",
    "body": "Alguns mapas trazem regras táticas próprias: em HEOROT, portas fechadas bloqueiam movimento e ataques até serem abertas. Na MANSÃO BASKERVILLE e na MINA DO REI SALOMÃO (Beta 6.0), Passagens Secretas conectam salas distantes para movimento (1 passo entre qualquer fechadura). Nos JARDINS SUSPENSOS (Beta 5.0), atacar um alvo adjacente seguindo uma seta amarela de Terreno Elevado soma +1 ao ataque — e esse bônus do mapa não pode ser cancelado por Finta!",
    "example": "🔑 Passagens Secretas (Baskerville e Mina do Rei Salomão): valem para movimento (1 passo), nunca para ataques corpo a corpo."
  },
  {
    "title": "ATAQUES BÔNUS (COMBOS SEM GASTAR AÇÃO)",
    "body": "Cartas com “ATAQUE BÔNUS” disparam um segundo ataque imediato dentro da mesma ação, sem gastar uma nova ação do turno. O defensor pode jogar uma nova carta de defesa (ou optar por não defender), e os bônus contínuos válidos (como Terreno Elevado ou Fúria de Aquiles) continuam valendo.",
    "example": "⚡ Ataque Bônus: resolve o 1º combate completo → dispara o 2º ataque imediatamente → defensor escolhe se defende de novo."
  },
  {
    "title": "NÉVOA, FÚRIA, CESTA & SOMBRAS (EXPANSÕES)",
    "body": "Homem Invisível manipula 3 Fichas de Névoa (transporta-se entre elas e ganha +1 defesa sobre a névoa). Drácula drena 1 de vida de inimigo adjacente no início do turno para comprar 1 carta. Jekyll & Hyde alterna formas (Hyde causa +2 de dano mas sofre 1 de dano após manobrar). Beowulf acumula pontos de Fúria ao sofrer dano para potencializar cartas. Chapeuzinho ativa bônus conforme o ícone no topo da sua pilha de descarte (Cesta).",
    "example": "🌫️ Em Soho, Baskerville e Heorot, fique atento aos ícones especiais no painel do herói para acompanhar Névoa, Fúria e Cesta."
  },
  {
    "title": "AQUILES & BLOODY MARY (BETA 5.0)",
    "body": "Aquiles luta com Pátroclo: quando Pátroclo é derrotado, Aquiles descarta 2 cartas aleatórias e desperta sua Fúria — recebendo +2 em TODOS os seus ataques e comprando 1 carta sempre que vencer um combate. Bloody Mary luta sozinha com movimento 3: se começar seu turno com exatamente 3 cartas na mão, ganha +1 ação extra naquele turno (3 ações no total)!",
    "example": "🩸 Dica de Bloody Mary: gerencie a mão para fechar o turno adversário com 3 cartas e abrir o seu com 3 ações."
  },
  {
    "title": "SUN WUKONG & YENNENGA (BETA 5.0)",
    "body": "No início do turno, Sun Wukong pode sofrer 1 de dano para invocar um Clone (1 PV, até 3 no tabuleiro) em casa vazia adjacente; Clones atacam, defendem e usam as cartas de Sun Wukong normalmente. Yennenga lidera 2 Arqueiras (2 PV cada, ataque à distância): sempre que ela ou uma Arqueira sofrer dano, você pode dividir esse dano livremente entre Yennenga e as Arqueiras que estiverem na mesma zona.",
    "example": "🏹 Dica de Yennenga: mantenha ao menos uma Arqueira na mesma zona para absorver dano letal e salvar sua heroína."
  },
  {
    "title": "HOUDINI & O GÊNIO (BETA 6.0)",
    "body": "Houdini & Bess (14/5 PV): ao realizar uma Manobra e usar REFORÇO, você pode colocar Houdini em QUALQUER espaço vazio do mapa em vez de movê-lo — e várias cartas do baralho ativam efeitos bônus extras sempre que são usadas como REFORÇO (curar 2, comprar carta, +1 ação, 2 de dano ou descartar carta inimiga)! O Gênio (16 PV, mov. 3, à distância): no início do turno, pode descartar 1 carta para ganhar +1 ação, e usa TRÊS DESEJOS para comprar 5 cartas, travar o valor das suas cartas em 4 pelo turno ou forçar o rival a descartar 2 cartas.",
    "example": "🎩 Houdini: guarde cartas com faixa de REFORÇO para combos explosivos. 🧞 Gênio: combine Poder Infinito com Três Desejos!"
  },
  {
    "title": "EXEMPLOS DE EFEITOS DE CARTAS",
    "body": "Leia sempre na ordem: MOMENTO → CONDIÇÃO → RESULTADO. Exemplos: Golpes Infinitos (Sun Wukong) soma +1 para cada outro aliado adjacente ao defensor DURANTE O COMBATE; Arremesso de Lança (Aquiles) causa 2 de dano em um inimigo na mesma zona; Vidro Estilhaçado (Bloody Mary) ajusta o próprio valor em -1, 0 ou +1 para empatar com a carta adversária.",
    "example": "📖 Passe o mouse ou clique em qualquer carta para abrir a Caixa de Leitura Padronizada em fonte ampliada."
  },
  {
    "title": "FIM DO TURNO E EXAUSTÃO",
    "body": "Ao encerrar seu turno com mais de 7 cartas na mão, você deve descartar o excesso até ficar com 7. Se precisar comprar uma carta e seu baralho estiver vazio, todos os seus combatentes vivos sofrem 2 pontos de dano por exaustão imediatamente.",
    "example": "🃏 Mão máxima: 7 cartas. Baralho zerado: cada compra obrigatória causa 2 de dano em cada lutador seu."
  },
  {
    "title": "AJUDA E ATALHOS DE TECLADO",
    "body": "Você pode consultar este tutorial pelo menu inicial, em REGRAS DO JOGO ou apertando T na arena (somente leitura: não gasta ações nem revela a mão do adversário). Atalhos na Arena: M (Manobra), Espaço (Encerrar Turno), H (Histórico), T (Tutorial) e Esc (Cancelar seleção / fechar janela).",
    "example": "⌨️ Atalhos: M = Manobra • Espaço = Encerrar Turno • H = Histórico • T = Tutorial • Esc = Cancelar."
  }
];
  const exercises = [
    {at:4, q:'Você ainda tem duas ações. Qual sequência é permitida?', choices:['Manobra e manobra','Só um ataque','Três esquemas sem habilidade'], correct:0, why:'Você pode repetir uma ação; cada turno tem duas ações (salvo bônus de carta ou habilidade).'},
    {at:5, q:'Qual é a ordem correta da manobra?', choices:['Mover antes de comprar','Comprar 1 carta e então decidir o movimento','Mover todos obrigatoriamente'], correct:1, why:'A compra vem primeiro; reforço e movimento são opcionais.'},
    {at:6, q:'Uma carta vermelha de ATAQUE pode ser usada na defesa?', choices:['Sim','Não'], correct:1, why:'Defesa aceita apenas cartas de DEFESA (azul) ou VERSÁTEIS (roxa) válidas.'},
    {at:8, q:'Dois efeitos na mesma janela: quem resolve primeiro?', choices:['Atacante','Defensor'], correct:1, why:'Na mesma janela, o efeito do defensor sempre resolve antes do atacante.'},
    {at:9, q:'Finta (Feint) cancela o bônus +1 de Terreno Elevado em Jardins Suspensos?', choices:['Sim, cancela tudo','Não, cancela apenas os efeitos da carta adversária'], correct:1, why:'Finta é instantânea e cancela efeitos da carta adversária, mas nunca o bônus de terreno do mapa.'},
    {at:10, q:'Quando você decide ajustar o valor de Vidro Estilhaçado (-1, 0 ou +1)?', choices:['Antes de ver a carta inimiga','Depois que ambas as cartas são reveladas, DURANTE O COMBATE'], correct:1, why:'Ambas as cartas viram simultaneamente antes das escolhas INSTANTÂNEO e DURANTE O COMBATE.'},
    {at:11, q:'Quando acontecem os efeitos APÓS O COMBATE?', choices:['Antes de calcular dano','Depois de resolver o confronto e o dano normal'], correct:1, why:'Os efeitos após o combate só ocorrem depois do cálculo de dano.'},
    {at:14, q:'O bônus Grande (+2 ataque) de Alice também se aplica ao Coelho?', choices:['Sim','Não'], correct:1, why:'Os bônus Grande/Pequena são exclusivos da Alice.'},
    {at:15, q:'Em Heorot, um combatente pode atravessar ou atacar através de uma porta fechada?', choices:['Não, portas fechadas bloqueiam passagem e ataques','Sim, portas são apenas visuais'], correct:0, why:'Portas fechadas bloqueiam movimento e ataques até serem abertas.'},
    {at:18, q:'Quantas cartas na mão a Bloody Mary precisa ter no INÍCIO do turno para ganhar 1 ação extra?', choices:['Exatamente 3 cartas','3 ou mais cartas','Menos de 3 cartas'], correct:0, why:'A habilidade da Bloody Mary exige exatamente 3 cartas na mão ao iniciar seu turno.'},
    {at:19, q:'Quando Yennenga pode dividir dano com uma Arqueira?', choices:['Sempre, de qualquer lugar do mapa','Quando Yennenga e a Arqueira estiverem na mesma zona'], correct:1, why:'A divisão de dano de Yennenga funciona entre combatentes aliados na mesma zona.'},
    {at:21, q:'Você terminou o turno com 9 cartas. O que deve fazer?', choices:['Descartar até ficar com 7','Manter todas','Comprar mais uma'], correct:0, why:'Ao fim do turno, o limite máximo da mão é 7 cartas.'}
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
    const named = {start:0, rules:0, combat:7, immediate:9, during:10, after:11, abilities:14, maps:15, bonus:16, beta5:18};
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
