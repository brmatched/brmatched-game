/* ==========================================================================
   BRMATCHED — Interface do Atualizador Inteligente (Live Patch)
   Padrão Visual Oficial: moldura dourada, fundo azul-marinho, botões semânticos.
   ========================================================================== */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const desktop = () => (typeof window !== 'undefined' && window.BRMatchedDesktop) ? window.BRMatchedDesktop : null;

  let currentCheck = null;
  let isBusy = false;

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return 'alguns KB';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function setSettingsStatus(text, kind = 'info') {
    const el = $('brm-upd-settings-status');
    if (el) {
      el.textContent = text;
      el.dataset.kind = kind;
    }
  }

  function updateVersionLabel(ver, patched = false) {
    const el = $('brm-upd-version-label');
    if (el) {
      el.textContent = patched ? `v${ver} (Live Patch ativo)` : `v${ver}`;
    }
    const resetBtn = $('brm-upd-reset-btn');
    if (resetBtn) resetBtn.hidden = !patched;
  }

  function renderBanner(check) {
    const box = $('brm-update-banner');
    if (!box) return;
    if (!check || !check.available) {
      box.hidden = true;
      return;
    }
    currentCheck = check;
    const titleEl = $('brm-upd-title');
    const subEl = $('brm-upd-sub');
    const notesEl = $('brm-upd-notes');
    const applyBtn = $('brm-upd-apply-btn');
    const installerBtn = $('brm-upd-installer-btn');
    const progWrap = $('brm-upd-progress-wrap');

    if (progWrap) progWrap.hidden = true;

    if (check.kind === 'patch') {
      if (titleEl) titleEl.textContent = `✨ ATUALIZAÇÃO v${check.targetVersion} DISPONÍVEL`;
      if (subEl) subEl.textContent = `Patch inteligente: apenas ${check.changedCount || 1} arquivo(s) (${formatBytes(check.downloadBytes)}) — atualiza em 1 clique sem baixar o instalador inteiro!`;
      if (applyBtn) {
        applyBtn.hidden = false;
        applyBtn.style.display = '';
        applyBtn.disabled = false;
        applyBtn.textContent = `⬇️ ATUALIZAR AGORA (${formatBytes(check.downloadBytes)})`;
      }
      if (installerBtn) {
        installerBtn.hidden = true;
        installerBtn.style.display = 'none';
      }
    } else {
      if (titleEl) titleEl.textContent = `🚀 NOVA VERSÃO v${check.targetVersion} DISPONÍVEL`;
      if (subEl) subEl.textContent = 'Esta versão traz mudanças grandes e requer o novo instalador oficial no site.';
      if (applyBtn) {
        applyBtn.hidden = true;
        applyBtn.style.display = 'none';
      }
      if (installerBtn) {
        installerBtn.hidden = false;
        installerBtn.style.display = '';
      }
    }

    if (notesEl) {
      notesEl.innerHTML = '';
      const list = Array.isArray(check.notes) ? check.notes.slice(0, 4) : [];
      for (const line of list) {
        const li = document.createElement('li');
        li.textContent = line;
        notesEl.appendChild(li);
      }
      notesEl.hidden = list.length === 0;
    }

    box.hidden = false;
  }

  function renderProgress(p) {
    const wrap = $('brm-upd-progress-wrap');
    const bar = $('brm-upd-progress-bar');
    const txt = $('brm-upd-progress-text');
    if (!wrap) return;
    wrap.hidden = false;
    const total = Math.max(1, p.total || 1);
    const pct = p.phase === 'done' ? 100 : Math.min(99, Math.round(((p.done || 0) / total) * 100));
    if (bar) bar.style.width = `${pct}%`;
    if (txt) {
      if (p.phase === 'applying') txt.textContent = 'Aplicando atualização verificada (SHA-256)...';
      else if (p.phase === 'done') txt.textContent = '✅ Atualização concluída! Reiniciando o jogo...';
      else txt.textContent = `Baixando ${p.done || 0}/${total} (${formatBytes(p.bytesDone)} / ${formatBytes(p.bytesTotal)})...`;
    }
  }

  async function check(manual = false) {
    if (isBusy) return null;
    const d = desktop();
    if (!d || typeof d.checkForUpdates !== 'function') {
      if (manual) setSettingsStatus('Disponível no aplicativo Windows (.exe). No navegador, use Ctrl + F5.', 'info');
      return null;
    }
    if (manual) setSettingsStatus('Verificando atualizações...', 'info');
    try {
      const status = await d.getUpdateStatus?.();
      if (status) updateVersionLabel(status.currentVersion, !!status.patched);

      const res = await d.checkForUpdates();
      if (!res || !res.ok) {
        if (manual) setSettingsStatus(`Sem conexão com o servidor de patches (${res?.error || 'tente novamente'}).`, 'err');
        return res;
      }
      if (res.currentVersion) updateVersionLabel(res.currentVersion, !!status?.patched);
      if (res.available) {
        renderBanner(res);
        setSettingsStatus(`Nova versão v${res.targetVersion} disponível!`, 'ok');
      } else {
        renderBanner(null);
        if (manual) setSettingsStatus(`✅ Seu jogo já está na versão mais recente (v${res.currentVersion}).`, 'ok');
      }
      return res;
    } catch (err) {
      if (manual) setSettingsStatus(`Falha ao verificar: ${err?.message || err}`, 'err');
      return null;
    }
  }

  async function apply() {
    if (isBusy) return;
    if (currentCheck && currentCheck.kind === 'installer') {
      return openInstaller();
    }
    const d = desktop();
    if (!d || typeof d.applyPatch !== 'function') return;
    isBusy = true;
    const applyBtn = $('brm-upd-apply-btn');
    const dismissBtn = $('brm-upd-dismiss-btn');
    if (applyBtn) { applyBtn.disabled = true; applyBtn.textContent = '⏳ ATUALIZANDO...'; }
    if (dismissBtn) dismissBtn.disabled = true;

    const unsub = typeof d.onUpdateProgress === 'function' ? d.onUpdateProgress(renderProgress) : () => {};
    try {
      const res = await d.applyPatch();
      if (!res || !res.ok || !res.updated) {
        throw new Error(res?.error || res?.reason || 'Não foi possível aplicar o patch.');
      }
      renderProgress({ phase: 'done', done: 1, total: 1 });
      setSettingsStatus(`✅ Atualizado para v${res.version}! Recarregando...`, 'ok');
      setTimeout(() => { d.reloadApp?.(); }, 950);
    } catch (err) {
      isBusy = false;
      if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = '⬇️ TENTAR NOVAMENTE'; }
      if (dismissBtn) dismissBtn.disabled = false;
      const txt = $('brm-upd-progress-text');
      if (txt) txt.textContent = `❌ ${err?.message || err}`;
      setSettingsStatus(`Erro ao atualizar: ${err?.message || err}`, 'err');
    } finally {
      try { unsub(); } catch {}
    }
  }

  async function openInstaller() {
    const url = currentCheck?.installerUrl || 'https://brmatched.github.io/downloads';
    const d = desktop();
    if (d && typeof d.openExternal === 'function') {
      await d.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener');
    }
  }

  async function reset() {
    const d = desktop();
    if (!d || typeof d.resetPatch !== 'function') return;
    if (!window.confirm('Restaurar os arquivos originais do instalador e recarregar o jogo?')) return;
    await d.resetPatch();
  }

  function dismiss() {
    const box = $('brm-update-banner');
    if (box) box.hidden = true;
  }

  function init() {
    const d = desktop();
    if (d && typeof d.getUpdateStatus === 'function') {
      d.getUpdateStatus().then((st) => {
        if (st) updateVersionLabel(st.currentVersion, !!st.patched);
      }).catch(() => {});
      setTimeout(() => check(false), 1500);
    } else {
      updateVersionLabel('4.0.0', false);
    }
  }

  window.BRMatchedUpdater = Object.freeze({ check, apply, openInstaller, reset, dismiss });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
