// Gives the page the same services it has inside Claude, from this computer: storage, saving files and reading.
{
const os=window.office,subs={};
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
const snap=rows=>({metadata:{fromCache:false},docs:rows.map(([id,d])=>({id,exists:true,data:()=>d}))});
const fire=async c=>{const rows=Object.entries(await os.list(c)).sort((a,b)=>(b[1].at||0)-(a[1].at||0));(subs[c]||[]).forEach(f=>f(snap(rows)))};
const doc=p=>{const[c,id]=p.split('/'),w=op=>async d=>{await os.write(c,id,op,d??null);await fire(c)};return{set:w('set'),update:w('update'),delete:w('delete')}};
const db={doc,collection:c=>{const q={orderBy:()=>q,limit:()=>q,onSnapshot(f){(subs[c]??=[]).push(f);fire(c);return()=>{subs[c]=subs[c].filter(x=>x!==f)}},add:async d=>{const id='d'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);await doc(c+'/'+id).set(d);return{id}}};return q}};
const downloads={async save({filename,data}){const b=new Uint8Array(await new Blob([data]).arrayBuffer());if(!await os.save(filename,b))throw{code:'declined'};return{status:'saved'}}};

const HOW={chat:'Reading is free through your own Claude chat: you attach the PDF there and paste the answer here.',claude:'Page images are sent to Anthropic with your Claude API key, which is charged for each use.',gemini:'Page images are sent to Google with your paid Gemini API key, which is charged for each use.'};
let set={mode:'chat'};
const refresh=async()=>{set=await os.settings();document.getElementById('how').textContent=HOW[set.mode]};

function dialog(title,...body){const d=el('dialog',{className:'dlg'},el('h2',{textContent:title}),...body);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d}
const parse=t=>{for(const x of [t,(t.match(/```(?:json)?\s*([\s\S]*?)```/)||[])[1],t.slice(t.indexOf('{'),t.lastIndexOf('}')+1)])try{const v=JSON.parse(x);if(v&&typeof v==='object')return v}catch{}return null};

// A plain PDF holding the page pictures, for attaching in claude.ai.
async function pdfOf(blobs){
  const enc=new TextEncoder(),parts=[],at=[];let n=0;const w=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);n+=b.length},obj=s=>{at.push(n);w(`${at.length} 0 obj\n${s}`)};
  w('%PDF-1.4\n');obj('<</Type/Catalog/Pages 2 0 R>>\nendobj\n');obj(`<</Type/Pages/Count ${blobs.length}/Kids[${blobs.map((_,i)=>3+i*3+' 0 R').join(' ')}]>>\nendobj\n`);
  for(let i=0;i<blobs.length;i++){const b=blobs[i],p=await createImageBitmap(b),W=595,H=Math.round(595*p.height/p.width),k=3+i*3,d=new Uint8Array(await b.arrayBuffer()),c=`q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    obj(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${k+2} 0 R>>>>/Contents ${k+1} 0 R>>\nendobj\n`);obj(`<</Length ${c.length}>>stream\n${c}\nendstream\nendobj\n`);
    obj(`<</Type/XObject/Subtype/Image/Width ${p.width}/Height ${p.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${d.length}>>stream\n`);w(d);w('\nendstream\nendobj\n')}
  const x=n;w(`xref\n0 ${at.length+1}\n0000000000 65535 f \n${at.map(a=>String(a).padStart(10,'0')+' 00000 n \n').join('')}trailer<</Size ${at.length+1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
// Free reading: the person carries the question to claude.ai and the answer back.
function viaChat(prompt,o){return new Promise((yes,no)=>{
  const imgs=(o.images||[]).length,ask=(imgs?'The pages of the attached file are the images mentioned below. Use the file only for this answer.\n\n':'')+prompt;
  const box=el('textarea',{rows:6,placeholder:'Paste Claude’s whole answer here'}),bad=el('p',{className:'bad'}),copy=el('button',{type:'button',className:'go',textContent:'1. Copy the question'}),web=el('button',{type:'button',textContent:'2. Open claude.ai'}),ok=el('button',{type:'button',className:'go',textContent:'4. Use this answer'}),stop=el('button',{type:'button',textContent:'Cancel'});
  const pages=el('button',{type:'button',textContent:'Save the pages'});pages.onclick=async()=>{pages.disabled=true;try{if(await os.save('Pages for Claude.pdf',await pdfOf(o.images)))pages.textContent='Pages saved'}catch{bad.textContent='The pages could not be saved. Try again.'}pages.disabled=false};
  let done=false;
  const d=dialog(imgs?'Read with your Claude chat':'Ask your Claude chat',el('p',{textContent:imgs?`Start a new chat, paste the question, ${o.original?'attach '+o.original:'save the pages with the button here and attach that PDF'}, and send it.`:'Start a new chat, paste the question and send it. No file is needed.'}),el('div',{className:'btns'},copy,...(imgs&&!o.original?[pages]:[]),web),el('label',{},'3. Copy Claude’s whole answer and paste it here',box),bad,el('div',{className:'btns'},ok,stop));
  copy.onclick=async()=>{await os.copy(ask);copy.textContent='1. Copied'};web.onclick=()=>os.openClaude();
  ok.onclick=()=>{const v=parse(box.value);if(!v){bad.textContent='That is not the whole answer. Copy everything from { to } and paste it again.';return}done=true;d.close();yes(v)};
  stop.onclick=()=>d.close();d.addEventListener('close',()=>{if(!done)no({code:'cancelled'})});o.signal?.addEventListener('abort',()=>d.close());
})}
const sample=async()=>{throw{code:'capability_removed'}};
sample.limits=async()=>({images:set.mode==='chat'?{maxCount:60,whole:true}:{maxCount:20}});
sample.json=async(prompt,o={})=>{
  if(set.mode==='chat')return viaChat(prompt,o);
  const images=await Promise.all([...(o.images||[])].map(async b=>{const a=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode(...a.subarray(i,i+32768));return{type:b.type||'image/jpeg',data:btoa(s)}}));
  if(o.signal?.aborted)throw{code:'cancelled'};
  const r=await Promise.race([os.ask(prompt,images),new Promise((_,n)=>o.signal?.addEventListener('abort',()=>n({code:'cancelled'})))]);
  if(r.code)throw{code:r.code};const v=parse(r.text);if(!v)throw{code:'invalid_json'};return v;
};
window.claude={use:async n=>({db,downloads,sample}[n]??null)};

addEventListener('DOMContentLoaded',()=>{refresh();document.getElementById('toRead').onclick=()=>{
  const mode=el('select',{},...[['chat','My Claude chat (free, copy and paste)'],['claude','Claude API key (automatic, paid)'],['gemini','Gemini API key (automatic, paid)']].map(([v,t])=>el('option',{value:v,textContent:t})));mode.value=set.mode;
  const key=el('input',{type:'password',autocomplete:'off'}),model=el('input',{type:'text'}),tick=el('input',{type:'checkbox'}),note=el('p'),bad=el('p',{className:'bad'}),K=el('label',{},'API key',key),M=el('label',{},'Model',model),T=el('label',{className:'inc'},tick,'Billing is on for this key. Google may use what is sent on the free tier, and people may read it, so patient papers must not go there.');
  const show=()=>{const m=mode.value;note.textContent=HOW[m];K.hidden=M.hidden=m==='chat';T.hidden=m!=='gemini';key.placeholder=set.has?.[m]?'Saved. Leave empty to keep it':'';model.value=set.model?.[m]||''};
  mode.onchange=()=>{tick.checked=false;show()};
  const ok=el('button',{type:'button',className:'go',textContent:'Save'}),no=el('button',{type:'button',textContent:'Close'});
  const d=dialog('How should papers be read?',el('label',{},'Reading',mode),note,K,M,T,bad,el('div',{className:'btns'},ok,no));tick.checked=set.mode==='gemini';show();
  no.onclick=()=>d.close();ok.onclick=async()=>{const m=mode.value;if(m!=='chat'&&!key.value.trim()&&!set.has?.[m]){bad.textContent='Paste the API key.';return}if(m==='gemini'&&!tick.checked){bad.textContent='Tick the box to confirm billing is on.';return}
    const r=await os.saveSettings({mode:m,key:key.value.trim(),model:model.value.trim()});if(r?.error){bad.textContent=r.error;return}await refresh();d.close()};
}});
document.head.append(el('style',{textContent:'.dlg{width:min(620px,92vw);border:1px solid var(--line);border-radius:8px;padding:24px;background:var(--bg);color:var(--ink)}.dlg::backdrop{background:#0008}.dlg h2{font-size:24px;line-height:1.15;margin:0 0 12px}.dlg p{margin:10px 0}.dlg label{display:grid;gap:5px;margin:12px 0;font-weight:500}.dlg label.inc{display:flex;gap:10px}.dlg label[hidden]{display:none}.dlg input:not([type=checkbox]),.dlg select,.dlg textarea{width:100%;min-height:44px;padding:9px 11px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);font:inherit}.dlg .bad{color:light-dark(#b00020,#ff9aa8);font-weight:600}.dlg .btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}'}));

// Backup: save, load, and an automatic copy in a folder the person picks.
const when=t=>{const d=new Date(t);return isNaN(d)?'':d.toLocaleString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})};
const COLS=['facts','inbox','tasks','taskbox'],tell=t=>{const m=document.getElementById('msg');m.hidden=!t;m.textContent=t};
const saved=()=>{let o={};try{o=JSON.parse(localStorage.getItem('office')||'{}');const p=localStorage.getItem('papers');if(p)o.papers=p}catch{}return os.setOffice(o)};
async function status(i){
  const $=x=>document.getElementById(x);i=i||await os.backupInfo();const fresh=i.last&&i.last>=i.changed;
  $('bkNow').textContent=i.error?'The last automatic backup failed. Check that the folder or drive is there.':!i.count?'Nothing learned yet. If you have a backup file, load it now.':!i.last?'Not backed up yet.':(fresh?'Backed up on ':'Changed since the last backup on ')+when(i.last)+'.';
  $('bkNow').classList.toggle('warn',i.error||(i.count>0&&!fresh));
  $('bkAuto').textContent=i.folder?'Automatic backup folder: '+i.folder:'Automatic backup is off. Choose a pen drive or a folder that syncs online, so a computer crash cannot take it too.';
  $('bkFolder').textContent=i.folder?'Change folder':'Back up automatically';$('bkOff').hidden=!i.folder;
}
addEventListener('DOMContentLoaded',async()=>{
  const $=x=>document.getElementById(x);
  $('bkSave').onclick=async()=>{await saved();const r=await os.backupSave();tell(r.error||(r.ok?'Backup saved.':''));status()};
  $('bkFolder').onclick=async()=>{await saved();const i=await os.backupFolder();tell(i.problem||(i.old?'An older backup was in that folder. It was kept under a new name.':''));status(i)};
  $('bkOff').onclick=async()=>status(await os.backupFolder(true));
  $('bkLoad').onclick=async()=>{const r=await os.backupPick();if(r.error){tell(r.error);return}if(r.count===undefined)return;
    const use=async all=>{const x=await os.backupRestore(all);if(x.error){tell(x.error);return}
      if(x.office&&Object.keys(x.office).length)try{const{papers,...o}=x.office;if(Object.keys(o).length)localStorage.setItem('office',JSON.stringify(o));if(papers)localStorage.setItem('papers',papers)}catch{}
      for(const c of COLS)await fire(c);tell(`Backup loaded. ${x.n} ${x.n===1?'item was':'items were'} ${all?'restored':'added'}. ${x.register==='loaded'?'The claim register is back, locked with the password it had. ':x.register==='kept'?'The claim register on this computer was kept. ':''}Office settings apply from the next patient.`);status()};
    if(!r.have){use(true);return}
    const add=el('button',{type:'button',className:'go',textContent:'Add what is missing'}),rep=el('button',{type:'button',textContent:'Replace everything here'}),no=el('button',{type:'button',textContent:'Cancel'});
    const d=dialog('Load this backup?',el('p',{textContent:`The backup${when(r.saved)?' from '+when(r.saved):''} has ${r.count} ${r.count===1?'item':'items'}${r.register?' and a locked claim register':''}. This computer already has ${r.have}.`}),el('p',{textContent:'Adding keeps everything here and brings in only what is not here yet. Replacing removes what is here and uses only the backup.'}),el('div',{className:'btns'},add,rep,no));
    add.onclick=()=>{d.close();use(false)};rep.onclick=()=>{d.close();use(true)};no.onclick=()=>d.close()};
  addEventListener('change',()=>setTimeout(()=>saved().then(()=>status()),200));$('toLearn').addEventListener('click',()=>status());
  await saved();status();setInterval(()=>{if(!$('learn').hidden)status()},4000);
});
}
