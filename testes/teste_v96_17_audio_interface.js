"use strict";
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),js=fs.readFileSync(path.join(root,'audio_v96_12.js'),'utf8');
assert.match(html,/id="cfg-audio-check"/);assert.match(html,/id="cfg-audio-check-result"/);
assert.match(js,/checkLocalAudioAssets/);assert.match(js,/loadedmetadata/);assert.match(js,/encodeURIComponent\(name\)/);
const catalog=require('node:fs').readFileSync(path.join(root,'audio_catalogo_v96_12.js'),'utf8');
for(const name of ['menu_theme.mp3','marmoreal_theme.mp3','sarpedon_theme.mp3','alice_atack.mp3','merlin_atack.mp3'])assert.ok(catalog.includes(name));
console.log('V96.17: diagnósticos de áudio e interface OK');
