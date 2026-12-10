'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function findRcedit() {
  const candidates = [];
  // 1) Local electron-builder cache (Windows)
  const localApp = process.env.LOCALAPPDATA || '';
  if (localApp) {
    const cacheDir = path.join(localApp, 'electron-builder', 'Cache', 'winCodeSign');
    if (fs.existsSync(cacheDir)) {
      for (const entry of fs.readdirSync(cacheDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const p = path.join(cacheDir, entry.name, 'rcedit-x64.exe');
        if (fs.existsSync(p)) candidates.push(p);
      }
    }
  }
  return candidates[0] || null;
}

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const projectDir = context.packager.projectDir;
  const iconPath = path.join(projectDir, 'electron', 'icon.ico');
  const exePath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  if (!fs.existsSync(iconPath) || !fs.existsSync(exePath)) return;

  const rcedit = findRcedit();
  if (!rcedit) {
    console.warn('[afterPack] rcedit-x64.exe não encontrado no cache; mantendo ícone padrão no .exe.');
    return;
  }

  const ver = context.packager.appInfo.version || '5.0.11';
  execFileSync(rcedit, [
    exePath,
    '--set-icon', iconPath,
    '--set-file-version', ver,
    '--set-product-version', ver,
    '--set-version-string', 'ProductName', 'BRMATCHED Beta 5.0',
    '--set-version-string', 'FileDescription', 'BRMATCHED — Arena Oficial (16 Heróis, 8 Arenas & Salas Online 24h)',
    '--set-version-string', 'CompanyName', 'BRMATCHED',
  ], { stdio: 'inherit' });
  console.log(`  • [afterPack] Ícone oficial aplicado com sucesso em: ${exePath}`);
};
