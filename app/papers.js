// Papers check: which required papers are in the patient's scan.
const START=['e-Pehchan card','OPD slip','Referral form','Bill','Bank passbook page','Online eligibility copy'];
const get=()=>{try{const l=(localStorage.getItem('papers')||'').split('\n').map(s=>s.trim()).filter(Boolean);return l.length?l.slice(0,25):START}catch{return START}};
export function initPapers({$,el,say,show}){
  let found={},scanned=false,past=[];
  const missing=()=>get().filter(p=>!found[p]);
  function draw(){
    const m=missing();$('papers').classList.toggle('warn',m.length>0);
    $('papersH').textContent=m.length?`Papers: ${m.length} missing`:'Papers: all here';
    $('papersL').replaceChildren(...get().map((p,i)=>{const c=el('input',{type:'checkbox',id:'paper'+i,checked:!!found[p]});c.onchange=()=>{found[p]=c.checked||undefined;draw()};
      const l=el('label',{className:'inc'},c,p),pg=Number(found[p]),r=el('div',{className:'prow'},l);if(typeof found[p]==='number'&&pg>0){const b=el('button',{type:'button',textContent:'Page '+pg});b.onclick=()=>show(pg-1);r.append(b)}return r}));
    $('papersT').textContent=(scanned?'Ticked papers were found in the scan. ':'Tick the papers you have. ')+(past.length?'Files were returned before for: '+past.join('; ')+'.':'');
  }
  $('papersE').onclick=()=>{const t=$('papersX'),on=t.hidden;if(on){t.value=get().join('\n');t.hidden=false;$('papersE').textContent='Save the list';t.focus()}
    else{const l=[...new Set(t.value.split('\n').map(s=>s.trim().slice(0,80)).filter(Boolean))].slice(0,25);try{localStorage.setItem('papers',l.join('\n'));dispatchEvent(new Event('change'))}catch{}t.hidden=true;$('papersE').textContent='Change the list';draw();say(l.length?'':'The usual list is back.')}};
  return{draw,missing,reset(){found={};scanned=false},past(l){past=l;draw()},ask:()=>get().map(p=>JSON.stringify(p)).join(', '),
    take(r,pages){scanned=true;for(const p of get()){const n=Number(r?.[p]);if(n>=1&&n<=pages)found[p]=n}}};
}
