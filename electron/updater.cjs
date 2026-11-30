'use strict';
/* ==========================================================================
   BRMATCHED — Motor de Atualização Inteligente (Live Patch com SHA-256)
   Baixa apenas arquivos alterados (~KB em vez de 785 MB), valida SHA-256
   e aplica sem re-executar .exe (zero alertas de antivírus/SmartScreen).
   ========================================================================== */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DEFAULT_MANIFEST_URL = 'https://brmatched.github.io/updates/manifest.json';
const ALLOWED_HOSTS = new Set([
  'brmatched.github.io',
  'raw.githubusercontent.com',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);
const ALLOWED_EXT = new Set([
  '.html', '.css', '.js', '.json', '.png', '.jpg', '.jpeg', '.webp', '.svg',
  '.mp3', '.ogg', '.wav', '.ico', '.woff', '.woff2', '.ttf',
]);

function parseSemver(v) {
  const parts = String(v || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function safeRelPath(raw) {
  const cleaned = String(raw || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('\0') || /^[a-zA-Z]:/.test(cleaned)) return null;
  const parts = cleaned.split('/');
  if (parts.some(p => !p || p === '.' || p === '..' || p.startsWith('.'))) return null;
  const ext = path.extname(cleaned).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) return null;
  return parts.join('/');
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
}

function sha256File(absPath) {
  try {
    if (!fs.existsSync(absPath)) return null;
    const st = fs.statSync(absPath);
    if (!st.isFile()) return null;
    return sha256Buffer(fs.readFileSync(absPath));
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

function createLiveUpdater({ appRoot, baseVersion, userDataDir, manifestUrl = DEFAULT_MANIFEST_URL }) {
  const patchRoot = path.join(userDataDir, 'live-patch');
  const currentDir = path.join(patchRoot, 'current');
  const stagingRoot = path.join(patchRoot, 'staging');
  const activeMetaPath = path.join(patchRoot, 'active.json');

  let activeMeta = null;
  let lastCheckedManifest = null;
  let lastCheckResult = null;

  function loadActiveMeta() {
    try {
      if (fs.existsSync(activeMetaPath)) {
        const parsed = JSON.parse(fs.readFileSync(activeMetaPath, 'utf8'));
        if (parsed && parsed.baseVersion === baseVersion && parsed.patchVersion) {
          activeMeta = parsed;
          return;
        }
        // Instalador completo mais novo foi instalado: limpar patches antigos de outra base
        fs.rmSync(currentDir, { recursive: true, force: true });
        fs.rmSync(activeMetaPath, { force: true });
      }
    } catch {
      activeMeta = null;
    }
    activeMeta = null;
  }

  loadActiveMeta();

  function getCurrentVersion() {
    return (activeMeta && activeMeta.patchVersion) ? activeMeta.patchVersion : baseVersion;
  }

  function resolveAppFile(rawRelPath) {
    const rel = safeRelPath(rawRelPath);
    if (!rel) return null;
    const patched = path.resolve(currentDir, rel);
    if (patched.startsWith(path.resolve(currentDir) + path.sep) && fs.existsSync(patched)) {
      try {
        if (fs.statSync(patched).isFile()) return patched;
      } catch {}
    }
    const bundled = path.resolve(appRoot, rel);
    if (bundled.startsWith(path.resolve(appRoot) + path.sep)) {
      return bundled;
    }
    return null;
  }

  function getStatus() {
    return {
      baseVersion,
      currentVersion: getCurrentVersion(),
      patched: !!activeMeta,
      appliedAt: activeMeta?.appliedAt || null,
      lastCheck: lastCheckResult,
    };
  }

  async function checkForUpdates() {
    const currentVersion = getCurrentVersion();
    const sep = manifestUrl.includes('?') ? '&' : '?';
    const res = await fetchWithTimeout(`${manifestUrl}${sep}t=${Date.now()}`, 12000);
    if (!res.ok) throw new Error(`HTTP ${res.status} ao verificar atualizações`);
    const manifest = await res.json();
    if (!manifest || typeof manifest !== 'object') throw new Error('Manifesto de atualização inválido');
    lastCheckedManifest = manifest;

    const remoteBase = String(manifest.baseVersion || baseVersion);
    const remotePatch = String(manifest.patchVersion || remoteBase);
    const notes = Array.isArray(manifest.notes) ? manifest.notes.map(String) : [];
    const installerUrl = String(manifest.installerUrl || 'https://brmatched.github.io/downloads');

    // Se a base exige instalador completo novo (ex: Beta 5.0 ou mudança no Electron)
    if (manifest.requiresFullInstaller || compareSemver(remoteBase, baseVersion) > 0) {
      lastCheckResult = {
        available: true,
        kind: 'installer',
        currentVersion,
        targetVersion: remotePatch,
        notes,
        installerUrl,
        publishedAt: manifest.publishedAt || null,
      };
      return lastCheckResult;
    }

    // Verifica se há versão de patch mais nova
    if (compareSemver(remotePatch, currentVersion) <= 0) {
      lastCheckResult = {
        available: false,
        kind: 'none',
        currentVersion,
        targetVersion: remotePatch,
        notes,
        publishedAt: manifest.publishedAt || null,
      };
      return lastCheckResult;
    }

    const filesMap = manifest.files && typeof manifest.files === 'object' ? manifest.files : {};
    const changedFiles = [];
    let downloadBytes = 0;

    for (const [rawPath, info] of Object.entries(filesMap)) {
      const rel = safeRelPath(rawPath);
      if (!rel || !info || typeof info.sha256 !== 'string' || !info.url) continue;
      const expectedHash = info.sha256.trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(expectedHash)) continue;
      const resolved = resolveAppFile(rel);
      const localHash = resolved ? sha256File(resolved) : null;
      if (localHash !== expectedHash) {
        const size = Number(info.size) || 0;
        changedFiles.push({ path: rel, url: String(info.url), sha256: expectedHash, size });
        downloadBytes += size;
      }
    }

    if (!changedFiles.length) {
      // Todos os arquivos já coincidem com o patch (ex: instalado direto do .exe já atualizado)
      lastCheckResult = {
        available: false,
        kind: 'none',
        currentVersion: remotePatch,
        targetVersion: remotePatch,
        notes,
        publishedAt: manifest.publishedAt || null,
      };
      return lastCheckResult;
    }

    lastCheckResult = {
      available: true,
      kind: 'patch',
      currentVersion,
      targetVersion: remotePatch,
      notes,
      changedCount: changedFiles.length,
      downloadBytes,
      changedFiles,
      publishedAt: manifest.publishedAt || null,
    };
    return lastCheckResult;
  }

  async function applyPatch(onProgress = () => {}) {
    const check = (!lastCheckResult || !lastCheckResult.available || lastCheckResult.kind !== 'patch')
      ? await checkForUpdates()
      : lastCheckResult;

    if (!check.available || check.kind !== 'patch' || !check.changedFiles?.length) {
      return { updated: false, reason: 'Nenhuma atualização pendente.', currentVersion: getCurrentVersion() };
    }

    const total = check.changedFiles.length;
    const bytesTotal = check.downloadBytes || 0;
    let bytesDone = 0;
    const stageDir = path.join(stagingRoot, String(Date.now()));
    fs.mkdirSync(stageDir, { recursive: true });

    try {
      for (let i = 0; i < total; i++) {
        const item = check.changedFiles[i];
        onProgress({ phase: 'downloading', done: i, total, bytesDone, bytesTotal, currentFile: item.path });

        const targetUrl = new URL(item.url, manifestUrl);
        if (targetUrl.protocol !== 'https:' && targetUrl.hostname !== '127.0.0.1' && targetUrl.hostname !== 'localhost') {
          throw new Error(`Protocolo não permitido: ${targetUrl.protocol}`);
        }
        if (targetUrl.hostname !== '127.0.0.1' && targetUrl.hostname !== 'localhost' && !ALLOWED_HOSTS.has(targetUrl.hostname)) {
          throw new Error(`Host de atualização não autorizado: ${targetUrl.hostname}`);
        }

        const sep = targetUrl.search ? '&' : '?';
        const res = await fetchWithTimeout(`${targetUrl.toString()}${sep}v=${encodeURIComponent(check.targetVersion)}`, 30000);
        if (!res.ok) throw new Error(`Falha ao baixar ${item.path} (HTTP ${res.status})`);
        const arrBuf = await res.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        const actualHash = sha256Buffer(buf);
        if (actualHash !== item.sha256) {
          throw new Error(`Integridade SHA-256 falhou para ${item.path}`);
        }

        const destStage = path.resolve(stageDir, item.path);
        if (!destStage.startsWith(path.resolve(stageDir) + path.sep)) {
          throw new Error(`Caminho inválido: ${item.path}`);
        }
        fs.mkdirSync(path.dirname(destStage), { recursive: true });
        fs.writeFileSync(destStage, buf);
        bytesDone += buf.length;
        onProgress({ phase: 'downloading', done: i + 1, total, bytesDone, bytesTotal, currentFile: item.path });
      }

      // Todos os arquivos validados: aplica no diretório live-patch/current
      onProgress({ phase: 'applying', done: total, total, bytesDone, bytesTotal, currentFile: '' });
      fs.mkdirSync(currentDir, { recursive: true });
      for (const item of check.changedFiles) {
        const src = path.resolve(stageDir, item.path);
        const dst = path.resolve(currentDir, item.path);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
      }

      const nextMeta = {
        baseVersion,
        patchVersion: check.targetVersion,
        appliedAt: new Date().toISOString(),
        filesCount: total,
      };
      fs.mkdirSync(patchRoot, { recursive: true });
      fs.writeFileSync(activeMetaPath, JSON.stringify(nextMeta, null, 2), 'utf8');
      activeMeta = nextMeta;
      lastCheckResult = {
        available: false,
        kind: 'none',
        currentVersion: check.targetVersion,
        targetVersion: check.targetVersion,
        notes: check.notes || [],
      };

      onProgress({ phase: 'done', done: total, total, bytesDone, bytesTotal, currentFile: '' });
      return { updated: true, version: check.targetVersion, filesCount: total, bytes: bytesDone };
    } finally {
      try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch {}
    }
  }

  function resetPatch() {
    try { fs.rmSync(currentDir, { recursive: true, force: true }); } catch {}
    try { fs.rmSync(activeMetaPath, { force: true }); } catch {}
    activeMeta = null;
    lastCheckResult = null;
    return { reset: true, currentVersion: baseVersion };
  }

  return {
    getCurrentVersion,
    resolveAppFile,
    getStatus,
    checkForUpdates,
    applyPatch,
    resetPatch,
  };
}

module.exports = { createLiveUpdater, compareSemver, safeRelPath, sha256Buffer, sha256File };
