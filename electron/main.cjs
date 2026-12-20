"use strict";
const { app, BrowserWindow, shell, session, ipcMain, protocol, net } = require('electron');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const fs = require('node:fs');
const { createLiveUpdater } = require('./updater.cjs');

const appRoot = fs.realpathSync(path.join(__dirname, '..'));
const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
const baseVersion = String(pkg.version || '4.0.0');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'brmatched',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function isTrustedAppUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'brmatched:' && parsed.hostname === 'app') return true;
    if (parsed.protocol === 'file:') {
      const file = path.resolve(fileURLToPath(parsed));
      return file === appRoot || file.startsWith(appRoot + path.sep);
    }
    return false;
  } catch {
    return false;
  }
}

function isTrustedExternalUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    return u.hostname === 'brmatched.github.io' || u.hostname === 'github.com' || u.hostname === 'discord.gg' || u.hostname === 'discord.com';
  } catch {
    return false;
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.maximize();
      w.focus();
    }
  });

  app.whenReady().then(() => {
    const liveUpdater = createLiveUpdater({
      appRoot,
      baseVersion,
      userDataDir: app.getPath('userData'),
    });

    // Protocolo interno brmatched://app/... serve primeiro arquivos do Live Patch (SHA-256 validado)
    // e faz fallback automático para o app.asar original para imagens/sons não alterados.
    protocol.handle('brmatched', async (request) => {
      try {
        const u = new URL(request.url);
        if (u.hostname !== 'app') {
          return new Response('Forbidden', { status: 403 });
        }
        let decoded = decodeURIComponent(u.pathname || '/');
        if (decoded === '/' || !decoded) decoded = '/index.html';
        const resolved = liveUpdater.resolveAppFile(decoded);
        if (!resolved || !fs.existsSync(resolved)) {
          return new Response('Not Found', { status: 404 });
        }
        const fileUrl = pathToFileURL(resolved).toString();
        const opts = { method: request.method };
        const range = request.headers.get('range');
        if (range) opts.headers = { range };
        const resp = await net.fetch(fileUrl, opts);
        // Evita cache antigo após aplicar um Live Patch
        const headers = new Headers(resp.headers);
        headers.set('Cache-Control', 'no-store');
        return new Response(resp.body, {
          status: resp.status,
          statusText: resp.statusText,
          headers,
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    });

    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

    ipcMain.on('brmatched:quit', () => { app.quit(); });
    ipcMain.handle('brmatched:update:status', () => liveUpdater.getStatus());
    ipcMain.handle('brmatched:update:check', async () => {
      try {
        return { ok: true, ...(await liveUpdater.checkForUpdates()) };
      } catch (err) {
        return { ok: false, error: err?.message || 'Erro ao verificar atualizações', currentVersion: liveUpdater.getCurrentVersion() };
      }
    });
    ipcMain.handle('brmatched:update:apply', async (event) => {
      try {
        const result = await liveUpdater.applyPatch((progress) => {
          try { event.sender.send('brmatched:update:progress', progress); } catch {}
        });
        return { ok: true, ...result };
      } catch (err) {
        return { ok: false, error: err?.message || 'Falha ao aplicar atualização' };
      }
    });
    ipcMain.handle('brmatched:update:reload', async (event) => {
      try {
        await session.defaultSession.clearCache();
        event.sender.reloadIgnoringCache();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err?.message || 'Erro ao recarregar' };
      }
    });
    ipcMain.handle('brmatched:update:reset', async (event) => {
      const res = liveUpdater.resetPatch();
      try {
        await session.defaultSession.clearCache();
        event.sender.reloadIgnoringCache();
      } catch {}
      return { ok: true, ...res };
    });
    ipcMain.handle('brmatched:open-external', async (_event, url) => {
      if (!isTrustedExternalUrl(url)) return { ok: false, error: 'URL não autorizada' };
      await shell.openExternal(url);
      return { ok: true };
    });

    const iconPath = path.join(__dirname, 'icon.ico');
    const win = new BrowserWindow({
      width: 1600,
      height: 900,
      minWidth: 960,
      minHeight: 600,
      show: false,
      autoHideMenuBar: true,
      backgroundColor: '#090d16',
      ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
      },
    });

    ipcMain.on('brmatched:flash-frame', (_event, flag) => {
      if (win.isDestroyed()) return;
      if (flag) {
        if (!win.isFocused()) win.flashFrame(true);
      } else {
        win.flashFrame(false);
      }
    });
    win.on('focus', () => {
      if (!win.isDestroyed()) win.flashFrame(false);
    });

    // Auto-ajuste de vídeo para notebooks e monitores com resolução menor ou escala DPI alta (125%-150%).
    // Em monitores Full HD (100% DPI) ou maiores (ultrawide/QHD/4K), mantém exatamente 100% (1.0).
    let lastZoom = 1;
    function applyAutoVideoFit() {
      if (win.isDestroyed()) return;
      const [w, h] = win.getContentSize();
      if (!w || !h) return;
      const raw = Math.min(w / 1660, h / 920);
      const next = Math.round(Math.max(0.62, Math.min(1.0, raw)) * 100) / 100;
      if (Math.abs(next - lastZoom) >= 0.01) {
        lastZoom = next;
        try { win.webContents.setZoomFactor(next); } catch {}
      }
    }
    win.on('resize', applyAutoVideoFit);
    win.on('maximize', () => setTimeout(applyAutoVideoFit, 60));
    win.on('unmaximize', () => setTimeout(applyAutoVideoFit, 60));
    win.on('enter-full-screen', () => setTimeout(applyAutoVideoFit, 60));
    win.on('leave-full-screen', () => setTimeout(applyAutoVideoFit, 60));
    win.webContents.on('did-finish-load', () => {
      try { win.webContents.setVisualZoomLevelLimits(1, 1); } catch {}
      applyAutoVideoFit();
    });

    // Abre maximizado em cada inicialização, respeitando a barra de tarefas.
    win.once('ready-to-show', () => {
      win.maximize();
      applyAutoVideoFit();
      win.show();
    });

    win.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (event, url) => {
      if (!isTrustedAppUrl(url)) event.preventDefault();
    });

    win.loadURL('brmatched://app/index.html');
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
