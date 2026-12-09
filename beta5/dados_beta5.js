'use strict';
// ============================================================================
// BRMATCHED — BETA 5.0 (STAGING ISOLADO — NÃO ATIVADO NO JOGO NEM NO SITE)
// Baseado em Unmatched: Battle of Legends, Volume Two
// 4 Novos Heróis (120 cartas) + Arena Jardins Suspensos da Babilônia (+ Slot 2º Mapa)
// ============================================================================

const BETA5_VERSION_TARGET = '5.0.0';
const BETA5_STATUS = 'STAGING_ONLY'; // Não conectado ao index.html / dados.js / site

const BETA5_HABILIDADES_ARTS = {
  aquiles: 'LAYOUT/HABILIDADES/aquiles_habilidade.png',
  maria_sangrenta: 'LAYOUT/HABILIDADES/bloody mary_habilidade.png',
  sun_wukong: 'LAYOUT/HABILIDADES/sun wukong_habilidade.png',
  yennenga: 'LAYOUT/HABILIDADES/yennenga_habilidade.png'
};

const BETA5_MARCADORES_ARTS = {
  aquiles: 'LAYOUT/MARCADORES/aquiles_marcador.png',
  patroclo: 'LAYOUT/MARCADORES/patroclo_marcador.png',
  maria_sangrenta: 'LAYOUT/MARCADORES/bloodymary_marcador.png',
  sun_wukong: 'LAYOUT/MARCADORES/sunwukong_marcador.png',
  yennenga: 'LAYOUT/MARCADORES/yennenga_marcador.png'
};

// ============================================================================
// 4 NOVOS HERÓIS — VOLUME 2 (30 CARTAS CADA = 120 CARTAS)
// ============================================================================
const BETA5_HEROES_DATA = [
  // --------------------------------------------------------------------------
  // 1. AQUILES & PÁTROCLO
  // --------------------------------------------------------------------------
  {
    id: 'aquiles',
    name: 'Aquiles',
    iconImg: 'LAYOUT/ICONES DOS HEROIS/aquiles.png',
    iconFallback: '⚔️',
    hp: 18,
    move: 2,
    range: 1,
    colorClass: 'color-aquiles',
    cardBack: 'LAYOUT/VERSO DO BARALHO/aquiles_verso.png',
    abilityCard: BETA5_HABILIDADES_ARTS.aquiles,
    passive:
      'Quando Pátroclo for derrotado, descarte 2 cartas aleatórias. Pelo resto da partida, adicione +2 ao valor de todos os ataques de Aquiles e, sempre que Aquiles vencer um combate, compre 1 carta.',
    sidekick: {
      name: 'Pátroclo',
      count: 1,
      hp: 6,
      range: 1,
      iconImg: 'LAYOUT/ICONES DOS HEROIS/patroclo.png',
      iconFallback: '🛡️'
    },
    cards: [
      {
        name: 'Brothers in Arms',
        titlePt: 'Irmãos de Armas',
        type: 'ATAQUE',
        val: 4,
        boost: 2,
        count: 3,
        who: 'ANY',
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/BROTHER IN ARMS.PNG',
        desc: 'APÓS O COMBATE: Se Pátroclo não foi derrotado, ganhe 1 ação.'
      },
      {
        name: 'Test for Weakness',
        titlePt: 'Teste de Fraqueza',
        type: 'ATAQUE',
        val: 1,
        boost: 3,
        count: 3,
        who: 'ANY',
        brm5key: 'aquiles',
        bonusAttack: { name: 'Relentless Assault', titlePt: 'Investida Implacável', val: 3 },
        img: 'BARALHOS/aquiles/TEST FOR WEAKNESS.PNG',
        desc: 'APÓS O COMBATE: INVESTIDA IMPLACÁVEL (Ataque Bônus de valor 3).'
      },
      {
        name: 'The Day of Your Doom',
        titlePt: 'O Dia da Sua Ruína',
        type: 'ATAQUE',
        val: 3,
        boost: 2,
        count: 2,
        who: 'SIDEKICK',
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/THE DAY OF YOUT DOOM.PNG',
        desc: 'DURANTE O COMBATE: Você pode causar 2 de dano a Pátroclo. Se fizer isso, o valor deste ataque passa a ser 5.'
      },
      {
        name: 'Battle Frenzy',
        titlePt: 'Frenesi de Batalha',
        type: 'ATAQUE',
        val: 3,
        boost: 2,
        count: 2,
        who: 'SIDEKICK',
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/BATTLE FRENZY.PNG',
        desc: 'APÓS O COMBATE: Cause 2 de dano a ambos os lutadores envolvidos no combate.'
      },
      {
        name: "Achilles' Heel",
        titlePt: 'Calcanhar de Aquiles',
        type: 'DEFESA',
        val: 4,
        boost: 2,
        count: 3,
        who: 'HERO',
        brm5key: 'aquiles',
        img: "BARALHOS/aquiles/ACHILLES'HELL.PNG",
        desc: 'APÓS O COMBATE: Se você perdeu o combate, seu oponente ganha 1 ação.'
      },
      {
        name: "Under Achilles' Helm",
        titlePt: 'Sob o Elmo de Aquiles',
        type: 'DEFESA',
        val: 2,
        boost: 4,
        count: 3,
        who: 'HERO',
        brm5key: 'aquiles',
        img: "BARALHOS/aquiles/UNDER ACHILLES' HELM.PNG",
        desc: 'INSTANTÂNEO: Se Pátroclo não tiver sido derrotado, Aquiles pode trocar de espaço com ele. Se o fizer, Pátroclo agora é o defensor.'
      },
      {
        name: 'Blessed by Hermes',
        titlePt: 'Bênção de Hermes',
        type: 'VERSATIL',
        val: 3,
        boost: 1,
        count: 2,
        who: 'ANY',
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/BLESSED BY HERMES.PNG',
        desc: 'APÓS O COMBATE: Mova cada um dos seus combatentes em até 3 espaços. Eles podem se mover através de combatentes oponentes.'
      },
      {
        name: 'Battle Hardened',
        titlePt: 'Batalha Endurecida',
        type: 'VERSATIL',
        val: 2,
        boost: 2,
        count: 2,
        who: 'ANY',
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/BATTLE HARDENED.PNG',
        desc: 'APÓS O COMBATE: Escolha uma carta na sua pilha de descarte e devolva-a para a sua mão.'
      },
      {
        name: 'Wily Fighting',
        titlePt: 'Combate Astuto',
        type: 'VERSATIL',
        val: 3,
        boost: 1,
        count: 2,
        who: 'ANY',
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/WILY FIGHTING.PNG',
        desc: 'APÓS O COMBATE: Cause 1 de dano a cada lutador oponente adjacente ao seu lutador.'
      },
      {
        name: 'Skirmish',
        titlePt: 'Escaramuça',
        type: 'VERSATIL',
        val: 4,
        boost: 1,
        count: 3,
        who: 'ANY',
        isSkirmish: true,
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/SKIRMISH.PNG',
        desc: 'APÓS O COMBATE: Se você venceu o combate, escolha um dos combatentes do combate e mova-o em até 2 espaços.'
      },
      {
        name: 'Feint',
        titlePt: 'Finta',
        type: 'VERSATIL',
        val: 2,
        boost: 1,
        count: 3,
        who: 'ANY',
        isFeint: true,
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/FEINT.PNG',
        desc: 'INSTANTÂNEO: Cancele todos os efeitos na carta do seu oponente.'
      },
      {
        name: 'Spear Throw',
        titlePt: 'Arremesso de Lança',
        type: 'ESQUEMA',
        val: 0,
        boost: 1,
        count: 2,
        who: 'HERO',
        brm5key: 'aquiles',
        img: 'BARALHOS/aquiles/SPEAR THROW.PNG',
        desc: 'Cause 2 de dano a um combatente oponente na zona de Aquiles.'
      }
    ]
  },

  // --------------------------------------------------------------------------
  // 2. BLOODY MARY (MARIA SANGRENTA)
  // --------------------------------------------------------------------------
  {
    id: 'maria_sangrenta',
    name: 'Bloody Mary',
    iconImg: 'LAYOUT/ICONES DOS HEROIS/bloody mary.png',
    iconFallback: '🪞',
    hp: 16,
    move: 3,
    range: 1,
    colorClass: 'color-maria-sangrenta',
    cardBack: 'LAYOUT/VERSO DO BARALHO/verso_bloodymary.png',
    abilityCard: BETA5_HABILIDADES_ARTS.maria_sangrenta,
    passive: 'No início do seu turno, se você tiver exatamente 3 cartas na mão, ganhe 1 ação.',
    sidekick: null,
    cards: [
      {
        name: 'Bloody Requiem',
        titlePt: 'Réquiem Sangrento',
        type: 'ATAQUE',
        val: 3,
        boost: 4,
        count: 3,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        bonusAttack: { name: 'Bloody Reprise', titlePt: 'Reprise Sangrenta', val: 0, copyOpponentPrintedVal: true },
        img: 'BARALHOS/bloody mary/bloody requiem.png',
        desc: 'APÓS O COMBATE: REPRISE SANGRENTA (Ataque Bônus valor 0. DURANTE O COMBATE: Se o oponente jogou uma carta contra Réquiem Sangrento, o valor deste ataque é igual ao valor impresso daquela carta).'
      },
      {
        name: 'Speak Three Times',
        titlePt: 'Diga Três Vezes',
        type: 'ATAQUE',
        val: 3,
        boost: 2,
        count: 2,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/speak three times.png',
        desc: 'DURANTE O COMBATE: Se esta for sua terceira ação neste turno, o valor desta carta é 7.'
      },
      {
        name: 'Out of the Mirror',
        titlePt: 'Fora do Espelho',
        type: 'ATAQUE',
        val: 1,
        boost: 2,
        count: 2,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/out of the mirror.png',
        desc: 'DURANTE O COMBATE: Seu oponente descarta 1 carta aleatória. Adicione o valor de REFORÇO dela ao valor desta carta. APÓS O COMBATE: Se esta for sua terceira ação, compre 1 carta.'
      },
      {
        name: 'Ghostly Touch',
        titlePt: 'Toque Espectral',
        type: 'ATAQUE',
        val: 1,
        boost: 2,
        count: 2,
        who: 'HERO',
        canBoostAtk: true,
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/ghostly touch.png',
        desc: 'DURANTE O COMBATE: Você pode REFORÇAR este ataque. APÓS O COMBATE: Se esta for sua terceira ação neste turno, recupere 3 de vida.'
      },
      {
        name: 'Jump Scare',
        titlePt: 'Susto Repentino',
        type: 'VERSATIL',
        val: 3,
        boost: 2,
        count: 2,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/jump scare.png',
        desc: 'DURANTE O COMBATE: Se Bloody Mary não compartilhar zonas com o espaço onde começou este turno, o valor desta carta passa a ser 6.'
      },
      {
        name: 'Mirror Image',
        titlePt: 'Imagem no Espelho',
        type: 'DEFESA',
        val: 0,
        boost: 2,
        count: 2,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/mirror image.png',
        desc: 'DURANTE O COMBATE: O valor desta carta é igual ao valor impresso da carta do seu oponente.'
      },
      {
        name: 'Infinity Mirror',
        titlePt: 'Espelho Infinito',
        type: 'VERSATIL',
        val: 4,
        boost: 2,
        count: 2,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/infinity mirror.png',
        desc: 'APÓS O COMBATE: Escolha um dos combatentes envolvidos no combate e mova-o em até 4 espaços.'
      },
      {
        name: 'Broken Glass',
        titlePt: 'Vidro Estilhaçado',
        type: 'VERSATIL',
        val: 3,
        boost: 2,
        count: 3,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/broken glass.png',
        desc: 'DURANTE O COMBATE: Você pode aumentar ou diminuir o valor desta carta em 1. APÓS O COMBATE: Se o valor desta carta for igual ao da carta do seu oponente, compre 1 carta e o lutador oponente sofre 2 de dano.'
      },
      {
        name: 'Trick of the Light',
        titlePt: 'Truque da Luz',
        type: 'VERSATIL',
        val: 2,
        boost: 3,
        count: 3,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/trick of the light.png',
        desc: 'APÓS O COMBATE: Você pode colocar Bloody Mary em um espaço vazio adjacente ao lutador oposto.'
      },
      {
        name: 'Evade',
        titlePt: 'Esquiva',
        type: 'DEFESA',
        val: 3,
        boost: 1,
        count: 3,
        who: 'HERO',
        draw: 1,
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/evade.png',
        desc: 'APÓS O COMBATE: Compre 1 carta.'
      },
      {
        name: 'Feint',
        titlePt: 'Finta',
        type: 'VERSATIL',
        val: 2,
        boost: 2,
        count: 2,
        who: 'HERO',
        isFeint: true,
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/feint.png',
        desc: 'IMEDIATAMENTE: Cancele todos os efeitos na carta do seu oponente.'
      },
      {
        name: 'Closer Than She Appears',
        titlePt: 'Mais Perto do Que Parece',
        type: 'ESQUEMA',
        val: 0,
        boost: 2,
        count: 2,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/closer than she appears.png',
        desc: 'Mova Bloody Mary em até 1 espaço. Compre 1 carta. Ganhe 1 ação.'
      },
      {
        name: 'Stolen Memories',
        titlePt: 'Memórias Roubadas',
        type: 'ESQUEMA',
        val: 0,
        boost: 3,
        count: 2,
        who: 'HERO',
        brm5key: 'maria_sangrenta',
        img: 'BARALHOS/bloody mary/stolen memories.png',
        desc: 'Veja a mão de um oponente e escolha 1 carta. Seu oponente pode descartá-la. Caso não descarte, o herói dele sofre dano igual ao valor de REFORÇO dessa carta.'
      }
    ]
  },

  // --------------------------------------------------------------------------
  // 3. SUN WUKONG & 3 CLONES
  // --------------------------------------------------------------------------
  {
    id: 'sun_wukong',
    name: 'Sun Wukong',
    iconImg: 'LAYOUT/ICONES DOS HEROIS/sun wukong.png',
    iconFallback: '🐒',
    hp: 17,
    move: 2,
    range: 1,
    colorClass: 'color-sun-wukong',
    cardBack: 'LAYOUT/VERSO DO BARALHO/sunwukong_verso.png',
    abilityCard: BETA5_HABILIDADES_ARTS.sun_wukong,
    passive:
      'Você começa a partida sem nenhum Clone no tabuleiro. No início do seu turno, você pode sofrer 1 de dano para invocar um Clone em um espaço vazio adjacente a Sun Wukong. (Qualquer carta do seu baralho pode ser jogada por Sun Wukong ou por um Clone.)',
    sidekick: {
      name: 'Clones',
      count: 3,
      hp: 1,
      range: 1,
      startsOffBoard: true,
      iconImg: 'LAYOUT/ICONES DOS HEROIS/sun wukong clone.png',
      iconFallback: '🐵'
    },
    cards: [
      {
        name: 'Ox Form',
        titlePt: 'Forma de Boi',
        type: 'ATAQUE',
        val: 7,
        boost: 2,
        count: 2,
        who: 'ANY',
        uncancellable: true,
        wukongForm: 'ox',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/forma de boi.png',
        desc: 'Os efeitos desta carta não podem ser cancelados. DURANTE O COMBATE: Se o seu oponente jogou uma carta, ele pode REFORÇÁ-LA.'
      },
      {
        name: 'Taunting Laughter',
        titlePt: 'Risos Zombeteiros',
        type: 'ATAQUE',
        val: 3,
        boost: 2,
        count: 3,
        who: 'ANY',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/risos zombeteiros.png',
        desc: 'INSTANTÂNEO: Seu oponente pode descartar 1 carta da mão. Se não o fizer, ignore o valor da carta dele.'
      },
      {
        name: 'Infinite Strikes',
        titlePt: 'Golpes Infinitos',
        type: 'ATAQUE',
        val: 2,
        boost: 2,
        count: 3,
        who: 'ANY',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/golpes infinitos.png',
        desc: 'DURANTE O COMBATE: Para cada outro combatente aliado adjacente ao combatente oponente, aumente o valor desta carta em +1. APÓS O COMBATE: Ganhe 1 ação.'
      },
      {
        name: 'Ruyi Jingu Bang',
        titlePt: 'Ruyi Jingu Bang',
        type: 'ATAQUE',
        val: 0,
        boost: 3,
        count: 3,
        who: 'ANY',
        brm5key: 'sun_wukong',
        bonusAttack: { name: 'Tricked You', titlePt: 'Você Foi Enganado', val: 4, requiresOpponentDefense: true },
        img: 'BARALHOS/sun wukong/ruyi jingo bang.png',
        desc: 'APÓS O COMBATE: Se seu oponente jogou uma carta de defesa, VOCÊ FOI ENGANADO (Ataque Bônus de valor 4).'
      },
      {
        name: 'Tortoise Form',
        titlePt: 'Forma de Tartaruga',
        type: 'DEFESA',
        val: 5,
        boost: 2,
        count: 2,
        who: 'ANY',
        wukongForm: 'tortoise',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/forma de tartaruga.png',
        desc: 'DURANTE O COMBATE: Seu oponente pode REFORÇAR o ataque dele.'
      },
      {
        name: 'Golden Chain Mail',
        titlePt: 'Cota de Malha Dourada',
        type: 'DEFESA',
        val: 4,
        boost: 2,
        count: 2,
        who: 'ANY',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/cota de malha dourada.png',
        desc: 'DURANTE O COMBATE: Qualquer dano de combate que você sofreria é causado ao lutador oponente em vez disso.'
      },
      {
        name: 'Bewilderment',
        titlePt: 'Duplicidade',
        type: 'DEFESA',
        val: 0,
        boost: 2,
        count: 2,
        who: 'ANY',
        isBewildermentNew: true,
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/duplicidade.png',
        desc: 'DURANTE O COMBATE: Previna todo o dano deste combate. APÓS O COMBATE: Você pode posicionar seu lutador em qualquer espaço.'
      },
      {
        name: 'Sly Monkey',
        titlePt: 'Macaco Astuto',
        type: 'VERSATIL',
        val: 2,
        boost: 3,
        count: 4,
        who: 'ANY',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/macaco astuto.png',
        desc: 'APÓS O COMBATE: Se Sun Wukong jogou esta carta, invoque um Clone no espaço de Sun Wukong e, em seguida, coloque Sun Wukong em um espaço na zona dele.'
      },
      {
        name: '72 Transformations',
        titlePt: '72 Transformações',
        type: 'VERSATIL',
        val: 2,
        boost: 2,
        count: 3,
        who: 'ANY',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/72 transformações.png',
        desc: 'APÓS O COMBATE: Pegue uma Forma de Boi, Forma de Tartaruga ou Forma de Fênix da sua pilha de descarte e retorne-a para a sua mão.'
      },
      {
        name: 'Wily Fighting',
        titlePt: 'Luta Astuta',
        type: 'VERSATIL',
        val: 3,
        boost: 1,
        count: 3,
        who: 'ANY',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/luta astuta.png',
        desc: 'APÓS O COMBATE: Cause 1 ponto de dano a cada lutador oponente adjacente ao seu lutador.'
      },
      {
        name: 'Fiery Eyes That See',
        titlePt: 'Olhos Ardentes Que Veem',
        type: 'ESQUEMA',
        val: 0,
        boost: 1,
        count: 2,
        who: 'ANY',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/olhos ardentes que veem.png',
        desc: 'Olhe a mão de um oponente e escolha uma carta. Coloque essa carta no fundo do baralho dele. Cada um de vocês compra 1 carta.'
      },
      {
        name: 'Phoenix Form',
        titlePt: 'Forma de Fênix',
        type: 'ESQUEMA',
        val: 0,
        boost: 1,
        count: 1,
        who: 'ANY',
        wukongForm: 'phoenix',
        brm5key: 'sun_wukong',
        img: 'BARALHOS/sun wukong/FORMA DE FENIX.png',
        desc: 'Sun Wukong recupera 1 ponto de vida para cada Clone no tabuleiro.'
      }
    ]
  },

  // --------------------------------------------------------------------------
  // 4. YENNENGA & 2 ARQUEIRAS
  // --------------------------------------------------------------------------
  {
    id: 'yennenga',
    name: 'Yennenga',
    iconImg: 'LAYOUT/ICONES DOS HEROIS/yennenga.png',
    iconFallback: '🏹',
    hp: 15,
    move: 2,
    range: 2,
    colorClass: 'color-yennenga',
    cardBack: 'LAYOUT/VERSO DO BARALHO/yennenga_verso.png',
    abilityCard: BETA5_HABILIDADES_ARTS.yennenga,
    passive:
      'Sempre que Yennenga sofrer dano, você pode atribuir qualquer parte desse dano a uma ou mais Arqueiras na zona dela (não podendo atribuir mais dano do que os pontos de vida restantes de cada Arqueira).',
    sidekick: {
      name: 'Arqueiras',
      count: 2,
      hp: 2,
      range: 2,
      iconImg: 'LAYOUT/ICONES DOS HEROIS/arqueiro ajudante yennenga.png',
      iconFallback: '🎯'
    },
    cards: [
      {
        name: 'Rain of Arrows',
        titlePt: 'Chuva de Flechas',
        type: 'ATAQUE',
        val: 3,
        boost: 3,
        count: 3,
        who: 'HERO',
        brm5key: 'yennenga',
        bonusAttack: { name: 'Volley', titlePt: 'Projétil', val: 3 },
        img: 'BARALHOS/yennenga/rain of arrows.png',
        desc: 'APÓS O COMBATE: PROJÉTIL (Ataque Bônus de valor 3).'
      },
      {
        name: 'Surprise Volley',
        titlePt: 'Voleio Surpresa',
        type: 'ATAQUE',
        val: 3,
        boost: 3,
        count: 3,
        who: 'ANY',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/voleio surpresa.png',
        desc: 'INSTANTÂNEO: Você pode retornar um Arqueiro derrotado para um espaço na zona do lutador oponente. Se fizer isso, esse Arqueiro passa a ser o atacante. Caso contrário, ganhe 1 ação.'
      },
      {
        name: 'Pin the Prey',
        titlePt: 'Prende a Presa',
        type: 'VERSATIL',
        val: 1,
        boost: 2,
        count: 2,
        who: 'SIDEKICK',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/prende a presa.png',
        desc: 'APÓS O COMBATE: Mova o lutador adversário até 4 espaços. Seu oponente descarta 1 carta.'
      },
      {
        name: 'Shield Formation',
        titlePt: 'Escudo Protetor',
        type: 'DEFESA',
        val: 3,
        boost: 3,
        count: 2,
        who: 'HERO',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/escudo protetor.png',
        desc: 'INSTANTÂNEO: Seu oponente pode descartar uma carta. Se não o fizer, retorne um Arqueiro derrotado para um espaço na zona de Yennenga.'
      },
      {
        name: 'Stallion Charge',
        titlePt: 'Carga do Garanhão',
        type: 'VERSATIL',
        val: 3,
        boost: 3,
        count: 3,
        who: 'HERO',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/carga do garanhão.png',
        desc: 'APÓS O COMBATE: Mova Yennenga até 5 espaços. Ela pode atravessar lutadores oponentes. Em seguida, cause 1 ponto de dano a cada lutador oponente que ela atravessou.'
      },
      {
        name: 'Jaws of the Beast',
        titlePt: 'Passos da Besta',
        type: 'VERSATIL',
        val: 3,
        boost: 3,
        count: 3,
        who: 'HERO',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/passos da besta.png',
        desc: 'DURANTE O COMBATE: Para cada zona em que o lutador oponente estiver, aumente o valor desta carta em +1.'
      },
      {
        name: 'Point Blank',
        titlePt: 'Ponto Certo',
        type: 'VERSATIL',
        val: 2,
        boost: 2,
        count: 3,
        who: 'HERO',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/ponto certo.png',
        desc: 'APÓS O COMBATE: Se o lutador oponente estiver adjacente a Yennenga, cause-lhe 2 pontos de dano.'
      },
      {
        name: 'Divide and Conquer',
        titlePt: 'Dividir e Conquistar',
        type: 'VERSATIL',
        val: 2,
        boost: 1,
        count: 2,
        who: 'SIDEKICK',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/divida e conquiste.png',
        desc: 'DURANTE O COMBATE: Se o seu lutador não estiver na zona de Yennenga, o valor desta carta será 4.'
      },
      {
        name: 'Momentous Shift',
        titlePt: 'Impulso de Movimento',
        type: 'VERSATIL',
        val: 3,
        boost: 2,
        count: 3,
        who: 'ANY',
        isMomentous: true,
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/impulso de movimento.png',
        desc: 'DURANTE O COMBATE: Se o seu lutador começou este turno em um espaço diferente, o valor desta carta é 5.'
      },
      {
        name: 'Skirmish',
        titlePt: 'Escaramuça',
        type: 'VERSATIL',
        val: 4,
        boost: 2,
        count: 2,
        who: 'ANY',
        isSkirmish: true,
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/escaramuça.png',
        desc: 'APÓS O COMBATE: Se você venceu o combate, escolha um dos lutadores envolvidos e mova-o até 2 espaços.'
      },
      {
        name: 'Master of the Hunt',
        titlePt: 'Mestra da Caça',
        type: 'ESQUEMA',
        val: 0,
        boost: 3,
        count: 2,
        who: 'HERO',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/master of the hunt.png',
        desc: 'Ganhe 2 ações.'
      },
      {
        name: 'One With the Land',
        titlePt: 'Um Com a Terra',
        type: 'ESQUEMA',
        val: 0,
        boost: 2,
        count: 2,
        who: 'HERO',
        brm5key: 'yennenga',
        img: 'BARALHOS/yennenga/um com a terra.png',
        desc: 'Mova cada um de seus lutadores até 2 espaços. Cada um de seus lutadores recupera 1 ponto de vida. Compre 1 carta.'
      }
    ]
  }
];

// ============================================================================
// NOVOS MAPAS — BETA 5.0 (STAGING)
// 1) Jardins Suspensos da Babilônia (33 espaços, 8 zonas, Terreno Elevado +1)
// 2) Slot pronto para 2º Mapa Novo da 5.0 (aguardando definição/arte)
// ============================================================================
const BETA5_ARENAS_DATA = {
  jardins_suspensos: {
    id: 'jardins_suspensos',
    name: 'Jardins Suspensos',
    subtitle: 'Babilônia — Terreno Elevado (+1 ATK)',
    image: 'LAYOUT/MAPAS/jardins suspensos.png',
    bgImage: 'LAYOUT/MAPAS/fundo_jardins_suspensos.png',
    handArenaImage: 'LAYOUT/MAPAS/handarena/jardimsuspenso_handarena.png',
    width: 900,
    height: 520,
    calibrationVersion: 1, // Calibrado pixel a pixel sobre LAYOUT/MAPAS/jardins suspensos.png (1558x1010)
    calibrated: true,
    ready: true,
    mechanic: {
      id: 'high_ground',
      label: 'Terreno Elevado (+1)',
      description:
        'Ao atacar um lutador adjacente na direção de uma seta de Terreno Elevado, adicione +1 ao valor do ataque. Este bônus é do tabuleiro e não pode ser cancelado por cartas como Finta.'
    },
    // Todas as 20 setas direcionais oficiais [espaçoMaisAlto, espaçoMaisBaixo] conferidas sobre a arte final
    highGroundEdges: [
      [1, 2],
      [1, 7],
      [8, 3],
      [9, 3],
      [4, 5],
      [4, 9],
      [6, 14],
      [13, 14],
      [15, 16],
      [15, 22],
      [15, 23],
      [16, 17],
      [11, 12],
      [11, 18],
      [17, 18],
      [24, 18],
      [22, 29],
      [26, 28],
      [28, 29],
      [29, 30]
    ],
    // 33 espaços exatos e 8 zonas oficiais (pink, light_gray, green, dark_green, brown, blue, gold, cream)
    nodes: [
      { id: 0,  x: 95,  y: 62,  zones: ['pink'],                             colors: ['pink'],                             divisions: 1, diameter: 9.1 },
      { id: 1,  x: 206, y: 51,  zones: ['light_gray', 'green'],              colors: ['light_gray', 'green'],              divisions: 2, diameter: 9.1, highGround: true },
      { id: 2,  x: 328, y: 48,  zones: ['light_gray', 'green'],              colors: ['light_gray', 'green'],              divisions: 2, diameter: 9.1 },
      { id: 3,  x: 429, y: 49,  zones: ['light_gray'],                       colors: ['light_gray'],                       divisions: 1, diameter: 9.1 },
      { id: 4,  x: 648, y: 54,  zones: ['light_gray', 'green', 'dark_green'], colors: ['light_gray', 'green', 'dark_green'], divisions: 3, diameter: 9.1, highGround: true },
      { id: 5,  x: 801, y: 63,  zones: ['dark_green'],                       colors: ['dark_green'],                       divisions: 1, diameter: 9.1 },

      { id: 6,  x: 87,  y: 165, zones: ['pink'],                             colors: ['pink'],                             divisions: 1, diameter: 9.1, highGround: true },
      { id: 7,  x: 271, y: 163, zones: ['green'],                            colors: ['green'],                            divisions: 1, diameter: 9.1 },
      { id: 8,  x: 371, y: 162, zones: ['green'],                            colors: ['green'],                            divisions: 1, diameter: 9.1, highGround: true },
      { id: 9,  x: 472, y: 175, zones: ['light_gray', 'green', 'blue'],      colors: ['light_gray', 'green', 'blue'],      divisions: 3, diameter: 9.1, highGround: true },
      { id: 10, x: 608, y: 161, zones: ['light_gray'],                       colors: ['light_gray'],                       divisions: 1, diameter: 9.1 },
      { id: 11, x: 698, y: 205, zones: ['light_gray', 'cream'],              colors: ['light_gray', 'cream'],              divisions: 2, diameter: 9.1, highGround: true },
      { id: 12, x: 826, y: 158, zones: ['dark_green'],                       colors: ['dark_green'],                       divisions: 1, diameter: 9.1 },

      { id: 13, x: 84,  y: 257, zones: ['pink', 'brown'],                    colors: ['pink', 'brown'],                    divisions: 2, diameter: 9.1, highGround: true },
      { id: 14, x: 231, y: 240, zones: ['green', 'pink', 'brown'],           colors: ['green', 'pink', 'brown'],           divisions: 3, diameter: 9.1 },
      { id: 15, x: 369, y: 259, zones: ['green', 'brown', 'blue'],           colors: ['green', 'brown', 'blue'],           divisions: 3, diameter: 9.1, highGround: true },
      { id: 16, x: 488, y: 256, zones: ['blue'],                             colors: ['blue'],                             divisions: 1, diameter: 9.1, highGround: true },
      { id: 17, x: 607, y: 256, zones: ['blue', 'cream'],                    colors: ['blue', 'cream'],                    divisions: 2, diameter: 9.1, highGround: true },
      { id: 18, x: 821, y: 265, zones: ['dark_green'],                       colors: ['dark_green'],                       divisions: 1, diameter: 9.1 },

      { id: 19, x: 83,  y: 354, zones: ['pink', 'brown'],                    colors: ['pink', 'brown'],                    divisions: 2, diameter: 9.1 },
      { id: 20, x: 178, y: 314, zones: ['pink', 'brown'],                    colors: ['pink', 'brown'],                    divisions: 2, diameter: 9.1 },
      { id: 21, x: 271, y: 334, zones: ['brown', 'gold'],                    colors: ['brown', 'gold'],                    divisions: 2, diameter: 9.1 },
      { id: 22, x: 369, y: 364, zones: ['blue', 'gold'],                     colors: ['blue', 'gold'],                     divisions: 2, diameter: 9.1, highGround: true },
      { id: 23, x: 463, y: 337, zones: ['blue', 'gold'],                     colors: ['blue', 'gold'],                     divisions: 2, diameter: 9.1 },
      { id: 24, x: 689, y: 309, zones: ['cream'],                            colors: ['cream'],                            divisions: 1, diameter: 9.1, highGround: true },
      { id: 25, x: 827, y: 366, zones: ['dark_green'],                       colors: ['dark_green'],                       divisions: 1, diameter: 9.1 },

      { id: 26, x: 113, y: 444, zones: ['pink', 'gold'],                     colors: ['pink', 'gold'],                     divisions: 2, diameter: 9.1, highGround: true },
      { id: 27, x: 633, y: 400, zones: ['cream'],                            colors: ['cream'],                            divisions: 1, diameter: 9.1 },
      { id: 28, x: 254, y: 463, zones: ['gold'],                             colors: ['gold'],                             divisions: 1, diameter: 9.1, highGround: true },
      { id: 29, x: 372, y: 463, zones: ['gold'],                             colors: ['gold'],                             divisions: 1, diameter: 9.1, highGround: true },
      { id: 30, x: 540, y: 461, zones: ['cream', 'gold'],                    colors: ['cream', 'gold'],                    divisions: 2, diameter: 9.1 },
      { id: 31, x: 814, y: 455, zones: ['dark_green'],                       colors: ['dark_green'],                       divisions: 1, diameter: 9.1 },
      { id: 32, x: 531, y: 67,  zones: ['light_gray'],                       colors: ['light_gray'],                       divisions: 1, diameter: 9.1 }
    ],
    edges: [
      [0, 1], [0, 6],
      [1, 2], [1, 7],
      [2, 3],
      [3, 8], [3, 9], [3, 32],
      [4, 5], [4, 9],
      [5, 12],
      [6, 13], [6, 14],
      [7, 8], [7, 14],
      [8, 9],
      [9, 16],
      [10, 11],
      [11, 12], [11, 17], [11, 18],
      [12, 18],
      [13, 14], [13, 19], [13, 20],
      [14, 20],
      [15, 16], [15, 22], [15, 23],
      [16, 17], [16, 23],
      [17, 18], [17, 24],
      [18, 24], [18, 25],
      [19, 20], [19, 26],
      [20, 21],
      [21, 22],
      [22, 23], [22, 29],
      [24, 27],
      [25, 27], [25, 31],
      [26, 28],
      [27, 30], [27, 31],
      [28, 29],
      [29, 30]
    ],
    startNodes: [3, 29],
    allStartNodes: [3, 29, 6, 25]
  },

  // Slot opcional reservado para expansões futuras (Beta 5.0 usa somente Jardins Suspensos)
  arena_beta5_extra: {
    id: 'arena_beta5_extra',
    name: 'Arena Futura (Opcional)',
    subtitle: 'Slot reservado para expansões futuras',
    image: 'LAYOUT/MAPAS/MAPA_BETA5_EXTRA.png',
    bgImage: 'LAYOUT/MAPAS/fundo_mapa_beta5_extra.png',
    handArenaImage: 'LAYOUT/MAPAS/handarena/mapa_beta5_extra_handarena.png',
    width: 900,
    height: 520,
    calibrationVersion: 0,
    calibrated: false,
    ready: false,
    isTemplateSlot: true,
    mechanic: null, // Suporta: highGroundEdges, doors ou secretPassages
    highGroundEdges: [],
    nodes: [],
    edges: [],
    startNodes: []
  }
};

const _BRM5_DADOS_API = {
  BETA5_VERSION_TARGET,
  BETA5_STATUS,
  BETA5_HABILIDADES_ARTS,
  BETA5_MARCADORES_ARTS,
  BETA5_HEROES_DATA,
  BETA5_ARENAS_DATA
};
if (typeof globalThis !== 'undefined') globalThis.BRM5_DADOS = _BRM5_DADOS_API;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = _BRM5_DADOS_API;
}
