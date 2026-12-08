'use strict';
// ============================================================================
// BRMATCHED BETA 5.0 — BUILDERS DE MODAIS PADRONIZADOS (STAGING ISOLADO)
// Segue exatamente o padrão visual das caixas de informação do Beta 4.0
// (header badge, pergunta clara, info box, botões pill Bangers itálico, XSS-safe).
// ============================================================================

function brm5EscapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 1. Modal de Início de Turno — Sun Wukong (Invocar Clone sofrendo 1 de dano)
 */
function brm5BuildWukongCloneModal({ wukongHp, clonesInReserve, validSpacesCount }) {
  const hpAfter = Math.max(0, Number(wukongHp || 0) - 1);
  const canSummon = Number(wukongHp || 0) > 1 && Number(clonesInReserve || 0) > 0 && Number(validSpacesCount || 0) > 0;
  return {
    type: 'B5_WUKONG_SUMMON_CLONE',
    badge: '🐒 HABILIDADE — SUN WUKONG',
    question: 'Deseja sofrer 1 de dano para invocar um Clone em um espaço adjacente?',
    subtitle: `PV de Sun Wukong: ${wukongHp} → ${hpAfter} • Clones na reserva: ${clonesInReserve}/3 • Espaços livres adjacentes: ${validSpacesCount}`,
    canConfirm: canSummon,
    actions: [
      { id: 'summon', label: '🐒 INVOCAR CLONE (-1 PV)', variant: 'primary', disabled: !canSummon },
      { id: 'skip', label: 'NÃO INVOCAR', variant: 'secondary', disabled: false }
    ],
    html: `<div class="b5-modal-box" role="dialog" aria-modal="true">
      <div class="b5-modal-badge">🐒 HABILIDADE — SUN WUKONG</div>
      <div class="b5-modal-question">Deseja sofrer 1 de dano para invocar um Clone em um espaço adjacente?</div>
      <div class="b5-modal-sub">PV: <strong>${brm5EscapeHtml(wukongHp)} → ${brm5EscapeHtml(hpAfter)}</strong> • Reserva: <strong>${brm5EscapeHtml(clonesInReserve)}/3</strong></div>
      <div class="b5-modal-actions">
        <button type="button" class="b5-btn b5-btn-gold" data-b5-action="summon" ${canSummon ? '' : 'disabled'}>🐒 INVOCAR CLONE (-1 PV)</button>
        <button type="button" class="b5-btn b5-btn-ghost" data-b5-action="skip">NÃO INVOCAR</button>
      </div>
    </div>`
  };
}

/**
 * 2. Modal de Redirecionamento de Dano — Yennenga (Dividir entre Arqueiras na zona)
 */
function brm5BuildYennengaSplitDamageModal({ incomingDamage, yennengaHp, eligibleArchers = [], sourceLabel = 'ataque' }) {
  const maxAbsorb = eligibleArchers.reduce((acc, a) => acc + Math.max(0, Number(a.hp || 0)), 0);
  const rowsHtml = eligibleArchers
    .map(
      (a) =>
        `<div class="b5-split-row" data-archer-id="${brm5EscapeHtml(a.id)}">
          <span>🎯 ${brm5EscapeHtml(a.name || a.id)} (${brm5EscapeHtml(a.hp)} PV)</span>
          <div class="b5-split-controls">
            <button type="button" class="b5-step-btn" data-b5-dec="${brm5EscapeHtml(a.id)}">−</button>
            <strong data-b5-val="${brm5EscapeHtml(a.id)}">0</strong>
            <button type="button" class="b5-step-btn" data-b5-inc="${brm5EscapeHtml(a.id)}">+</button>
          </div>
        </div>`
    )
    .join('');

  return {
    type: 'B5_YENNENGA_SPLIT_DAMAGE',
    badge: '🏹 PASSIVA — YENNENGA',
    question: `Yennenga sofreria ${incomingDamage} de dano (${sourceLabel}). Deseja redirecionar parte desse dano às Arqueiras na mesma zona?`,
    subtitle: `PV de Yennenga: ${yennengaHp} • Capacidade máxima das Arqueiras na zona: ${Math.min(incomingDamage, maxAbsorb)} dano`,
    incomingDamage: Number(incomingDamage || 0),
    maxAbsorb: Math.min(Number(incomingDamage || 0), maxAbsorb),
    eligibleCount: eligibleArchers.length,
    actions: [
      { id: 'confirm_split', label: '🏹 CONFIRMAR DIVISÃO', variant: 'primary' },
      { id: 'take_all', label: `YENNENGA SOFRE TUDO (${incomingDamage})`, variant: 'secondary' }
    ],
    html: `<div class="b5-modal-box" role="dialog" aria-modal="true">
      <div class="b5-modal-badge">🏹 PASSIVA — YENNENGA</div>
      <div class="b5-modal-question">Yennenga sofreria ${brm5EscapeHtml(incomingDamage)} de dano (${brm5EscapeHtml(sourceLabel)}). Quanto deseja atribuir às Arqueiras na zona?</div>
      <div class="b5-split-list">${rowsHtml}</div>
      <div class="b5-modal-actions">
        <button type="button" class="b5-btn b5-btn-green" data-b5-action="confirm_split">🏹 CONFIRMAR DIVISÃO</button>
        <button type="button" class="b5-btn b5-btn-ghost" data-b5-action="take_all">SOFRER TUDO (${brm5EscapeHtml(incomingDamage)})</button>
      </div>
    </div>`
  };
}

/**
 * 3. Modal de Vidro Estilhaçado — Maria Sangrenta (-1 / 0 / +1)
 */
function brm5BuildBrokenGlassModal({ opponentCurrentVal }) {
  const oppVal = Number(opponentCurrentVal || 0);
  const options = [
    { delta: -1, resultingVal: 2, matches: oppVal === 2, label: '−1 (Valor 2)' },
    { delta: 0, resultingVal: 3, matches: oppVal === 3, label: 'Manter (Valor 3)' },
    { delta: 1, resultingVal: 4, matches: oppVal === 4, label: '+1 (Valor 4)' }
  ];
  return {
    type: 'B5_MARY_BROKEN_GLASS',
    badge: '🪞 VIDRO ESTILHAÇADO — MARIA SANGRENTA',
    question: 'Deseja ajustar o valor de Vidro Estilhaçado em −1 ou +1?',
    subtitle: `Valor atual do oponente: ${oppVal}. Se empatar o valor final, você compra 1 carta e causa 2 de dano!`,
    options,
    html: `<div class="b5-modal-box" role="dialog" aria-modal="true">
      <div class="b5-modal-badge">🪞 VIDRO ESTILHAÇADO — MARIA SANGRENTA</div>
      <div class="b5-modal-question">Deseja ajustar o valor desta carta? (Oponente atual: ${brm5EscapeHtml(oppVal)})</div>
      <div class="b5-modal-actions">
        ${options
          .map(
            (o) =>
              `<button type="button" class="b5-btn ${o.matches ? 'b5-btn-green' : 'b5-btn-gold'}" data-b5-delta="${o.delta}">${brm5EscapeHtml(o.label)}${o.matches ? ' ★ EMPATA!' : ''}</button>`
          )
          .join('')}
      </div>
    </div>`
  };
}

/**
 * 4. Modal de Sob o Elmo de Aquiles — Trocar de lugar com Pátroclo
 */
function brm5BuildAchillesHelmModal({ achillesHp, patroclusHp }) {
  return {
    type: 'B5_ACHILLES_HELM_SWAP',
    badge: '⚔️ SOB O ELMO DE AQUILES',
    question: 'Deseja trocar Aquiles de espaço com Pátroclo para que Pátroclo seja o defensor?',
    subtitle: `Aquiles: ${achillesHp} PV • Pátroclo: ${patroclusHp} PV (se Pátroclo cair, Aquiles descarta 2 aleatórias e ativa Fúria +2 ATK).`,
    actions: [
      { id: 'swap', label: '🛡️ TROCAR COM PÁTROCLO', variant: 'primary' },
      { id: 'keep', label: 'MANTER AQUILES NA DEFESA', variant: 'secondary' }
    ],
    html: `<div class="b5-modal-box" role="dialog" aria-modal="true">
      <div class="b5-modal-badge">⚔️ SOB O ELMO DE AQUILES</div>
      <div class="b5-modal-question">Deseja trocar Aquiles de espaço com Pátroclo?</div>
      <div class="b5-modal-sub">Aquiles: <strong>${brm5EscapeHtml(achillesHp)} PV</strong> • Pátroclo: <strong>${brm5EscapeHtml(patroclusHp)} PV</strong></div>
      <div class="b5-modal-actions">
        <button type="button" class="b5-btn b5-btn-gold" data-b5-action="swap">🛡️ TROCAR COM PÁTROCLO</button>
        <button type="button" class="b5-btn b5-btn-ghost" data-b5-action="keep">MANTER AQUILES</button>
      </div>
    </div>`
  };
}

/**
 * 5. Modal de Ataque Bônus em Cadeia (Defensor escolhe defesa ou sofre sem defender)
 */
function brm5BuildBonusAttackModal({ bonusName, bonusTitlePt, bonusVal, highGroundBonus = 0, achillesBonus = 0, defenderName }) {
  const totalPreview = Number(bonusVal || 0) + Number(highGroundBonus || 0) + Number(achillesBonus || 0);
  const extras = [];
  if (highGroundBonus > 0) extras.push(`+${highGroundBonus} Terreno Elevado`);
  if (achillesBonus > 0) extras.push(`+${achillesBonus} Fúria de Aquiles`);
  return {
    type: 'B5_BONUS_ATTACK_DEFENSE',
    badge: '⚡ ATAQUE BÔNUS EM CADEIA',
    question: `${defenderName}, você sofre um Ataque Bônus: ${bonusTitlePt} (Valor ${totalPreview})! Deseja jogar uma carta de defesa?`,
    subtitle: extras.length ? `Base ${bonusVal} (${extras.join(' • ')})` : `Valor do ataque bônus: ${bonusVal}`,
    totalPreview,
    actions: [
      { id: 'select_defense', label: '🛡️ ESCOLHER CARTA DE DEFESA', variant: 'primary' },
      { id: 'no_defense', label: 'NÃO DEFENDER', variant: 'secondary' }
    ],
    html: `<div class="b5-modal-box" role="dialog" aria-modal="true">
      <div class="b5-modal-badge">⚡ ATAQUE BÔNUS — ${brm5EscapeHtml(bonusTitlePt || bonusName)}</div>
      <div class="b5-modal-question">${brm5EscapeHtml(defenderName)}, defenda o ataque bônus de valor ${brm5EscapeHtml(totalPreview)}!</div>
      <div class="b5-modal-sub">${brm5EscapeHtml(extras.length ? `Base ${bonusVal} (${extras.join(' • ')})` : `Valor impresso: ${bonusVal}`)}</div>
      <div class="b5-modal-actions">
        <button type="button" class="b5-btn b5-btn-green" data-b5-action="select_defense">🛡️ DEFENDER</button>
        <button type="button" class="b5-btn b5-btn-ghost" data-b5-action="no_defense">NÃO DEFENDER</button>
      </div>
    </div>`
  };
}

/**
 * 6. Modal de Escolha do Oponente (Descartar 1 carta ou sofrer efeito / Reforçar contra Ox ou Tortoise)
 */
function brm5BuildOpponentChoiceModal({ stateType, cardTitlePt, promptText, confirmLabel, declineLabel }) {
  return {
    type: stateType,
    badge: `⚠️ ESCOLHA — ${cardTitlePt}`,
    question: promptText,
    actions: [
      { id: 'confirm', label: confirmLabel, variant: 'primary' },
      { id: 'decline', label: declineLabel, variant: 'secondary' }
    ],
    html: `<div class="b5-modal-box" role="dialog" aria-modal="true">
      <div class="b5-modal-badge">⚠️ ${brm5EscapeHtml(cardTitlePt)}</div>
      <div class="b5-modal-question">${brm5EscapeHtml(promptText)}</div>
      <div class="b5-modal-actions">
        <button type="button" class="b5-btn b5-btn-gold" data-b5-action="confirm">${brm5EscapeHtml(confirmLabel)}</button>
        <button type="button" class="b5-btn b5-btn-ghost" data-b5-action="decline">${brm5EscapeHtml(declineLabel)}</button>
      </div>
    </div>`
  };
}

const _BRM5_MODAIS_API = {
  brm5EscapeHtml,
  brm5BuildWukongCloneModal,
  brm5BuildYennengaSplitDamageModal,
  brm5BuildBrokenGlassModal,
  brm5BuildAchillesHelmModal,
  brm5BuildBonusAttackModal,
  brm5BuildOpponentChoiceModal
};
if (typeof globalThis !== 'undefined') globalThis.BRM5_MODAIS = _BRM5_MODAIS_API;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = _BRM5_MODAIS_API;
}
