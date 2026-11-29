/* V98.4.5 — conferência de imagens e som no navegador; sem alterar regras. */
(()=>{'use strict';
const assets=[
 ['Habilidade Robin Hood',['HABILIDADES/robinhood_habilidade','HABILIDADES/robin_hood_habilidade']],
 ['Marcador Robin Hood',['LAYOUT/MARCADORES/robinhood_marcador']],
 ['Ícone Robin Hood',['LAYOUT/ICONES DOS HEROIS/robin_hood','LAYOUT/ICONES DOS HEROIS/robinhood']],
 ['Ícone Fora da Lei',['LAYOUT/ICONES DOS HEROIS/Fora_da_lei','LAYOUT/ICONES DOS HEROIS/fora_da_lei']],
 ['Verso Robin Hood',['LAYOUT/VERSO DO BARALHO/verso_robinhood','LAYOUT/VERSO DO BARALHO/verso_robin_hood']]
];
function probe(src){return new Promise(resolve=>{const img=new Image();let ended=false;const done=ok=>{if(ended)return;ended=true;clearTimeout(t);resolve(ok);};const t=setTimeout(()=>done(false),1800);img.onload=()=>done(true);img.onerror=()=>done(false);img.src=encodeURI(src);});}
async function check(){const out=document.getElementById('cfg-all-assets-result');if(!out)return;
out.hidden=false;out.textContent='Verificando imagens do Robin Hood...';const lines=[];let ok=0;
for(const [label,bases] of assets){let hit=null;for(const base of bases){for(const ext of ['png','webp','jpg','jpeg','svg']){const path=base+'.'+ext;if(await probe(path)){hit=path;break;}}if(hit)break;}
lines.push((hit?'OK: ':'FALTA: ')+label+(hit?' — '+hit:''));if(hit)ok++;}
lines.unshift('Imagens localizadas: '+ok+'/'+assets.length);
out.textContent=lines.join('\n')+'\n\nVerificando áudios...';
if(window.BRMatchedAudio?.checkLocalAudioAssets){try{const a=await window.BRMatchedAudio.checkLocalAudioAssets();out.textContent=lines.join('\n')+'\n\nÁudios: '+a.ok+'/'+a.total+'\n'+(a.missing||[]).join('\n');}catch(e){out.textContent=lines.join('\n')+'\nFalha no diagnóstico de áudio: '+e.message;}}
}
document.addEventListener('DOMContentLoaded',()=>{document.getElementById('cfg-all-assets-check')?.addEventListener('click',check);});
window.BRMatchedResourceCheck=check;
})();
