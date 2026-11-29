'use strict';
const assert=require('node:assert/strict');const fs=require('node:fs'),path=require('node:path');const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'online.html'),'utf8');const controller=fs.readFileSync(path.join(root,'online_v96_3.js'),'utf8');const client=fs.readFileSync(path.join(root,'online_v69.js'),'utf8');const css=fs.readFileSync(path.join(root,'online_v96_3.css'),'utf8');
assert.match(html,/online_v96_3\.css/);assert.match(html,/online_v96_3\.js/);assert.match(client,/BRMatchedOnlineFX\?\.update\(state,s\.seat\)/);assert.match(controller,/p\.seat===seat&&handDelta>0/);assert.match(controller,/p\.seat===seat&&handDelta<0/);assert.match(controller,/state\.revision<=previous\.revision/);assert.match(controller,/motionAllowed/);assert.match(css,/prefers-reduced-motion/);
for(let n of [1,2])for(let id of [`online-deck-p${n}`,`online-discard-p${n}`,`online-deck-count-p${n}`,`online-discard-count-p${n}`])assert.ok(html.includes(`id="${id}"`),id);
console.log('V96.3: IDs de pilhas online, integração, sigilo das mãos, deduplicação e redução de movimento OK');
