'use strict';
/* ==========================================================================
   BRMATCHED — Publicador de Live Patch (gera manifest.json + files/ no site)
   Uso:
     node ferramentas/publicar_patch.cjs 4.0.1 "Correção X" "Ajuste Y"
     node ferramentas/publicar_patch.cjs 4.0.2 --extra LAYOUT/MARCADORES/novo.png "Nova arte"
     node ferramentas/publicar_patch.cjs 5.0.0 --full "Expansão Beta 5.0"
   ========================================================================== */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const appRoot = path.resolve(__dirname, '..');
const sitePublicUpdates = path.resolve('C:/Users/Dell/.gemini/antigravity/scratch/brmatched-site/client/public/updates');
const filesOutDir = path.join(sitePublicUpdates, 'files');

const pkg = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json'), 'utf8'));
const baseVersion = String(pkg.version || '4.0.0');

const args = process.argv.slice(2);
const patchVersion = args[0] && /^\d+\.\d+\.\d+$/.test(args[0]) ? args.shift() : baseVersion;

let requiresFullInstaller = false;
const extraFiles = [];
const notes = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--full') {
    requiresFullInstaller = true;
  } else if (args[i] === '--extra' && args[i + 1]) {
    extraFiles.push(args[++i].replace(/\\/g, '/').replace(/^\/+/, ''));
  } else if (args[i] === '--notes') {
    continue;
  } else {
    notes.push(args[i]);
  }
}

// Descobre automaticamente index.html + todos os JS/CSS locais referenciados por ele
const indexHtml = fs.readFileSync(path.join(appRoot, 'index.html'), 'utf8');
const refs = [...indexHtml.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)]
  .map(m => m[1])
  .filter(r => !/^https?:/i.test(r));

const relList = [...new Set(['index.html', ...refs, ...extraFiles])];

fs.rmSync(filesOutDir, { recursive: true, force: true });
fs.mkdirSync(filesOutDir, { recursive: true });

const filesManifest = {};
let totalBytes = 0;
const TEXT_EXTS = new Set(['.html', '.htm', '.css', '.js', '.mjs', '.cjs', '.json', '.svg', '.txt', '.md']);

for (const rel of relList) {
  const src = path.join(appRoot, rel);
  if (!fs.existsSync(src) || !fs.statSync(src).isFile()) {
    console.warn('⚠️ Ignorando arquivo ausente:', rel);
    continue;
  }
  let buf = fs.readFileSync(src);
  if (TEXT_EXTS.has(path.extname(rel).toLowerCase())) {
    // Normaliza CRLF -> LF antes do SHA-256 para bater 100% entre Windows e GitHub Actions (Linux)
    const normalized = buf.toString('utf8').replace(/\r\n/g, '\n');
    buf = Buffer.from(normalized, 'utf8');
  }
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
  const dst = path.join(filesOutDir, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, buf);

  const encodedRel = rel.split('/').map(encodeURIComponent).join('/');
  filesManifest[rel] = {
    url: `files/${encodedRel}`,
    sha256,
    size: buf.length,
  };
  totalBytes += buf.length;
}

const manifest = {
  baseVersion,
  patchVersion,
  publishedAt: new Date().toISOString(),
  requiresFullInstaller,
  installerUrl: 'https://brmatched.github.io/downloads',
  notes: notes.length ? notes : [`BRMATCHED v${patchVersion} pronto.`],
  files: filesManifest,
};

fs.mkdirSync(sitePublicUpdates, { recursive: true });
fs.writeFileSync(path.join(sitePublicUpdates, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

console.log(`✅ Manifesto Live Patch v${patchVersion} gerado em: ${sitePublicUpdates}`);
console.log(`   Arquivos: ${Object.keys(filesManifest).length} | Total bruto: ${(totalBytes / 1024).toFixed(1)} KB`);
