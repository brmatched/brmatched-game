/* BRMATCHED Beta Offline — limites de cópias físicas por baralho.
 * Nunca fabrica, apaga ou renomeia cartas durante a partida.
 */
(function (root) {
  'use strict';
  const key = c => String(c?.name || '').normalize('NFKC').trim();
  function definition(hero) {
    if (!hero || !Array.isArray(hero.cards)) throw new Error('Herói sem lista de cartas válida');
    const caps = new Map();
    for (const card of hero.cards) {
      const name = key(card), count = card.count;
      if (!name || !Number.isInteger(count) || count < 1 || count > 4 || caps.has(name)) {
        throw new Error(`Cadastro inválido ou duplicado (${hero.id}): ${name}`);
      }
      caps.set(name, count);
    }
    return caps;
  }
  function validateDeck(hero, cards) {
    const caps = definition(hero), actual = new Map();
    if (!Array.isArray(cards)) throw new Error('Baralho ausente');
    for (const card of cards) {
      const name = key(card);
      if (!caps.has(name)) throw new Error(`Carta não cadastrada em ${hero.id}: ${name}`);
      const next = (actual.get(name) || 0) + 1;
      if (next > caps.get(name)) throw new Error(`Limite excedido em ${hero.id}: ${name} (${next}/${caps.get(name)})`);
      actual.set(name, next);
    }
    for (const [name, count] of caps) if ((actual.get(name) || 0) !== count) {
      throw new Error(`Baralho incompleto em ${hero.id}: ${name} (${actual.get(name) || 0}/${count})`);
    }
    return true;
  }
  function validateInventory(hero, piles) {
    const caps = definition(hero), actual = new Map(), seenIds = new Set();
    for (const pile of piles) {
      if (!Array.isArray(pile)) throw new Error('Pilha de cartas inválida');
      for (const card of pile) {
        if (card && card.hidden) continue; // Modo Online: cartas ocultas do adversário são auditadas no servidor
        const name = key(card);
        if (!caps.has(name)) throw new Error(`Carta desconhecida em ${hero.id}: ${name}`);
        const n = (actual.get(name) || 0) + 1;
        if (n > caps.get(name)) throw new Error(`Cópias acima do limite em ${hero.id}: ${name} (${n}/${caps.get(name)})`);
        actual.set(name, n);
        if (card.brmInstanceId) {
          if (seenIds.has(card.brmInstanceId)) throw new Error(`Carta física repetida: ${card.brmInstanceId}`);
          seenIds.add(card.brmInstanceId);
        }
      }
    }
    return true;
  }
  const api = Object.freeze({definition, validateDeck, validateInventory});
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  root.BRMatchedCardAudit = api;
})(typeof window !== 'undefined' ? window : globalThis);
