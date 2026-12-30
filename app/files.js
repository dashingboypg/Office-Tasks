// Opens any file by what is inside it, not by its name, and turns it into pages or text.
const xml=s=>new DOMParser().parseFromString(s,'application/xml');
const tags=(n,t)=>[...n.getElementsByTagNameNS('*',t)];
const el=(t,p={})=>Object.assign(document.createElement(t),p);
async function readDocx(z){const d=xml(await z.file('word/document.xml').async('string'));return tags(d,'p').map(p=>tags(p,'*').filter(x=>/^(t|tab|br)$/.test(x.localName)&&(x.localName!=='tab'||x.parentNode.localName==='r')).map(x=>x.localName==='t'?x.textContent:' ').join('')).filter(Boolean).join('\n')}
async function readXlsx(z){
  const S=z.file('xl/sharedStrings.xml'),ss=S?tags(xml(await S.async('string')),'si').map(i=>tags(i,'t').map(t=>t.textContent).join('')):[];
  const rel={};tags(xml(await z.file('xl/_rels/workbook.xml.rels').async('string')),'Relationship').forEach(r=>rel[r.getAttribute('Id')]=r.getAttribute('Target'));
  const out=[];
  for(const s of tags(xml(await z.file('xl/workbook.xml').async('string')),'sheet')){
    const t=rel[s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')]||'',f=z.file(t.startsWith('/')?t.slice(1):'xl/'+t);if(!f)continue;
    out.push('SHEET '+s.getAttribute('name'));
    for(const r of tags(xml(await f.async('string')),'row')){const c=tags(r,'c').map(c=>{const v=tags(c,'v')[0]?.textContent??'',k=c.getAttribute('t'),x=k==='s'?ss[+v]:k==='inlineStr'?tags(c,'t').map(t=>t.textContent).join(''):v,fm=tags(c,'f')[0]?.textContent;return x||fm?c.getAttribute('r')+': '+x+(fm?' [formula ='+fm+']':''):''}).filter(Boolean);if(c.length)out.push(c.join(' | '))}
  }
  return out.join('\n');
}
async function readPptx(z){const o=[],l=Object.keys(z.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>parseInt(a.slice(16))-parseInt(b.slice(16)));for(const n of l){o.push('SLIDE '+(o.length+1));o.push(tags(xml(await z.file(n).async('string')),'p').map(p=>tags(p,'t').map(t=>t.textContent).join('')).filter(Boolean).join('\n'))}return o.join('\n')}
async function readOdf(z){const d=xml(await z.file('content.xml').async('string')),o=[];for(const n of tags(d,'*'))if(n.localName==='table')o.push('SHEET '+(n.getAttribute('table:name')||''));else if(n.localName==='table-row'){const c=tags(n,'table-cell').map(c=>tags(c,'p').map(p=>p.textContent).join(' ')).filter(Boolean);if(c.length)o.push(c.join(' | '))}else if(/^(p|h)$/.test(n.localName)&&!n.closest('*|table-cell')&&n.textContent)o.push(n.textContent);return o.join('\n')}
function readHtml(s){const d=new DOMParser().parseFromString(s,'text/html');d.querySelectorAll('script,style').forEach(x=>x.remove());const rows=[...d.querySelectorAll('tr')].filter(r=>!r.querySelector('tr')).map(r=>[...r.cells].map(c=>c.textContent.trim().replace(/\s+/g,' ')).join(' | '));d.querySelectorAll('table').forEach(x=>x.remove());return[d.body.textContent.replace(/[ \t]+/g,' ').replace(/\n\s*\n+/g,'\n').trim(),...rows].filter(Boolean).join('\n')}
function readRtf(s){
  const SKIP=/^(fonttbl|colortbl|stylesheet|info|pict|object|listtable|listoverridetable|rsidtbl|themedata|generator|header|footer|filetbl|revtbl)$/,st=[];let skip=false,uc=1,eat=0,o='',m;const put=c=>{if(eat>0){eat--;return}if(!skip)o+=c},re=/\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n])/gi;
  while((m=re.exec(s))){
    if(m[5]==='{'){st.push([skip,uc]);eat=0}else if(m[5]==='}'){[skip,uc]=st.pop()||[false,1];eat=0}
    else if(m[1]){const w=m[1],n=+m[2];if(SKIP.test(w))skip=true;else if(w==='uc')uc=n;else if(w==='u'){if(!skip)o+=String.fromCharCode((n+65536)%65536);eat=uc}else if(!skip&&/^(par|line|row|sect|page)$/.test(w))o+='\n';else if(!skip&&/^(tab|cell)$/.test(w))o+=' | ';else if(w==='bin')re.lastIndex+=n||0}
    else if(m[3])put(new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(m[3],16)])));else if(m[4]){if(m[4]==='*')skip=true;else if('\\{}'.includes(m[4]))put(m[4]);else if(m[4]==='~')put(' ')}else if(m[6])put(m[6]);
  }
  return o.trim();
}
// Older Gujarati fonts store English letters, so their text is meaningless unless it is read as a picture.
const NAMES='LMG|TERA ?FONT|GOPIKA|SAUMIL|GHANSHYAM|HARI ?KRISHNA|SHREE-?GUJ|SHREE ?LIPI|BHARATI ?GUJ|GUJRATI ?SARAS|AAKAR ?OLD|AVANTIKA|SULEKH';
const OLD=new RegExp(`(?:typeface|ascii|hAnsi|cs|val|font-name|font-family)="'?((?:${NAMES}|KAP)[^"']*)`,'i'),OLDB=new RegExp(`(?:${NAMES})[\\w -]{0,20}`,'i');
async function oldFont(z){for(const n of ['word/document.xml','word/styles.xml','xl/styles.xml','content.xml','styles.xml']){const f=z.file(n),m=f&&(await f.async('string')).match(OLD);if(m)return m[1]}return''}
const oldRaw=u=>{const L=new TextDecoder('latin1').decode(u);return(L.match(OLDB)||L.replace(/\0/g,'').match(OLDB)||[''])[0].trim()};
const script=src=>new Promise((y,n)=>{const s=el('script',{src});s.onload=y;s.onerror=()=>n(new Error('script'));document.head.append(s)});
async function readSheet(u){if(!window.XLSX)await script('xlsx.js');const w=window.XLSX.read(u,{type:'array',cellFormula:true,cellDates:false}),o=[];
  for(const n of w.SheetNames){o.push('SHEET '+n);const s=w.Sheets[n],rows={};for(const a of Object.keys(s))if(a[0]!=='!'){const c=s[a],t=String(c.w??c.v??'');if(t||c.f)(rows[a.replace(/\D/g,'')]??=[]).push(a+': '+t+(c.f?' [formula ='+c.f+']':''))}for(const r of Object.keys(rows).sort((a,b)=>a-b))o.push(rows[r].join(' | '))}return o.join('\n')}

const conv=()=>window.office?.convert;
const PICS={native:'This picture type can’t be opened on this computer. Save it as JPG and try again.'};
// What a file is. Each item: {name,type:'pdf'|'image'|'native'|'text'|'bad', ...}; office files also carry src for converting to pages.
async function look(name,u,depth=0){
  const h=[...u.subarray(0,16)].map(x=>x.toString(16).padStart(2,'0')).join(''),top=new TextDecoder('latin1').decode(u.subarray(0,1024)),T=(text,o={})=>({name,type:'text',text,...o}),bad=why=>({name,type:'bad',why});
  if(!u.length)return[bad('the file is empty')];
  if(top.includes('%PDF-'))return[{name,type:'pdf',bytes:u}];
  if(/^(ffd8ff|89504e47|47494638|424d)/.test(h)||(h.startsWith('52494646')&&top.slice(8,12)==='WEBP')||(top.slice(4,8)==='ftyp'&&/^avi[fs]/.test(top.slice(8,12))))return[{name,type:'image',blob:new Blob([u])}];
  if(/^(49492a00|4d4d002a|49492b00|4d4d002b)/.test(h))return[{name,type:'native',bytes:u,ext:'tif'}];
  if(top.slice(4,8)==='ftyp'&&/^(hei|hev|mif|msf)/.test(top.slice(8,12)))return[{name,type:'native',bytes:u,ext:'heic'}];
  if(h.startsWith('504b0304')||h.startsWith('504b0506')){
    let z;try{z=await window.JSZip.loadAsync(u)}catch{return[bad('the file is damaged or locked with a password')]}
    if(z.file('word/document.xml'))return[T(await readDocx(z),{old:await oldFont(z),src:{kind:'word',ext:'docx',bytes:u}})];
    if(z.file('xl/workbook.xml'))return[T(await readXlsx(z),{old:await oldFont(z),src:{kind:'excel',ext:'xlsx',bytes:u}})];
    if(z.file('xl/workbook.bin'))return[T(conv()?await readSheet(u).catch(()=>''):'',{src:{kind:'excel',ext:'xlsb',bytes:u}})];
    if(z.file('ppt/presentation.xml'))return[T(await readPptx(z),{src:{kind:'powerpoint',ext:'pptx',bytes:u}})];
    if(z.file('content.xml')){const m=z.file('mimetype')?await z.file('mimetype').async('string'):'',s=/spreadsheet/.test(m);return[T(await readOdf(z),{old:await oldFont(z),src:{kind:s?'excel':/presentation/.test(m)?'powerpoint':'word',ext:s?'ods':/presentation/.test(m)?'odp':'odt',bytes:u}})]}
    if(depth)return[bad('a ZIP inside a ZIP; take the files out first')];
    const out=[],all=Object.values(z.files).filter(f=>!f.dir&&!/(^|\/)(\.|__MACOSX|Thumbs\.db)/.test(f.name));let size=0;
    for(const f of all.slice(0,60)){size+=f._data?.uncompressedSize||0;if(size>3e8){out.push(bad('the ZIP is too large; only part of it was opened'));break}
      try{out.push(...await look(name+' / '+f.name,await f.async('uint8array'),1))}catch{out.push({name:f.name,type:'bad',why:'it is damaged or locked with a password'})}}
    return out.length?out:[bad('the ZIP is empty')];
  }
  if(h.startsWith('d0cf11e0')){
    const has=s=>{const p=[...s].flatMap(c=>[c.charCodeAt(0),0]);outer:for(let i=512;i<u.length-p.length;i+=2){if(u[i]!==p[0]||u[i+2]!==p[2])continue;for(let j=0;j<p.length;j++)if(u[i+j]!==p[j])continue outer;return true}return false};
    if(has('EncryptedPackage'))return[bad('it is locked with a password. Open it, remove the password and try again')];
    if(has('WordDocument')){const r=conv()?await window.office.convert(u,'doc','text'):{};return[T(r.text||'',{old:oldRaw(u),src:{kind:'word',ext:'doc',bytes:u}})]}
    if(has('Workbook')||has('Book'))return[T(conv()?await readSheet(u).catch(()=>''):'',{old:oldRaw(u),src:{kind:'excel',ext:'xls',bytes:u}})];
    if(has('PowerPoint Document'))return[T('',{src:{kind:'powerpoint',ext:'ppt',bytes:u}})];
    return[bad('it is an old Office or mail file that can’t be read. Save it as PDF')];
  }
  if(top.startsWith('{\\rtf')){const s=new TextDecoder('latin1').decode(u);return[T(readRtf(s),{old:(s.match(OLDB)||[''])[0],src:{kind:'word',ext:'rtf',bytes:u}})]}
  let t=null;if(h.startsWith('fffe'))t=new TextDecoder('utf-16le').decode(u);else if(h.startsWith('feff'))t=new TextDecoder('utf-16be').decode(u);else try{t=new TextDecoder('utf-8',{fatal:true}).decode(u)}catch{t=new TextDecoder('windows-1252').decode(u)}
  const odd=(t.slice(0,20000).match(/[\u0000-\u0008\u000e-\u001f\u0080-\u009f]/g)||[]).length;
  if(odd>Math.min(t.length,20000)*.01)return[bad('there is no text or page in it that can be read, such as in a video, sound or program file')];
  if(/<(html|table|body|div)\b/i.test(t.slice(0,5000)))return[T(readHtml(t),{old:(t.match(OLDB)||[''])[0]})];
  return[T(t)];
}
export async function openAll(files){const o=[];for(const f of files)try{o.push(...await look(f.name,new Uint8Array(await f.arrayBuffer())))}catch(e){console.error(e);o.push({name:f.name,type:'bad',why:'it is damaged or locked with a password'})}return o}
// want 'pages': as it would print, for looking at. want 'text': words and formulas, for learning.
export async function settle(it,want){
  if(it.type==='native'){const r=conv()?await window.office.convert(it.bytes,it.ext,'image'):{};return r.files?.length?{name:it.name,type:'images',blobs:r.files.map(b=>new Blob([b],{type:'image/jpeg'}))}:{name:it.name,type:'bad',why:PICS.native}}
  if(it.type!=='text')return it;
  const guj=(it.text.match(/[\u0A80-\u0AFF]/g)||[]).length,fine=it.text.trim()&&!it.old;
  if(want==='text'&&fine)return it;
  if(it.src&&conv()){const r=await window.office.convert(it.src.bytes,it.src.ext,it.src.kind);if(r.files?.length)return{name:it.name,type:'pdf',bytes:r.files[0],made:true}}
  if(it.old&&!guj)return{name:it.name,type:'bad',why:`it uses the old Gujarati font ${it.old}, which is only readable as a page. ${conv()?'Microsoft Office on this computer could not turn it into a PDF. ':''}Save it as PDF and use that`};
  if(it.text.trim())return{...it,warn:it.old?`parts in the old font ${it.old} may be read wrongly. Check them, or use a PDF of it`:''};
  return{name:it.name,type:'bad',why:it.src?`it needs Microsoft Office on this computer to open. Save it as PDF${/^(doc|xls)$/.test(it.src.ext)?' or .'+it.src.ext+'x':''} and use that`:'no text was found in it'};
}
// Plain text drawn as A4 pages, so it can be seen beside the form.
export function textPages(text,max=20){
  const W=1240,H=1754,M=80,LH=34,out=[];let c,g,y=H;
  const page=()=>{c=el('canvas',{width:W,height:H});g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);g.fillStyle='#000';g.font='23px Cambria,"Nirmala UI","Anek Gujarati",serif';g.textBaseline='top';y=M;out.push(c)};
  const put=s=>{if(y+LH>H-M){if(out.length>=max)return false;page()}g.fillText(s,M,y);y+=LH;return true};page();
  for(const line of text.replace(/\t/g,'    ').split(/\r?\n/)){let s='';for(const w of line.split(/(?<=\s)/)){if(g.measureText(s+w).width<=W-2*M){s+=w;continue}if(s&&!put(s))return{pages:out,cut:true};s=w;while(g.measureText(s).width>W-2*M){let n=s.length;while(n>1&&g.measureText(s.slice(0,n)).width>W-2*M)n=Math.floor(n*.9);if(!put(s.slice(0,n)))return{pages:out,cut:true};s=s.slice(n)}}if(!put(s))return{pages:out,cut:true}}
  return{pages:out,cut:false};
}
