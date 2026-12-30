const {app,BrowserWindow,ipcMain,dialog,clipboard,shell,protocol,safeStorage,session}=require('electron');
const fs=require('fs'),path=require('path');
const {ask,MODELS}=require('./ask');
const SMOKE=process.argv.includes('--smoke');
if(SMOKE)app.setPath('userData',fs.mkdtempSync(path.join(require('os').tmpdir(),'rf-')));
protocol.registerSchemesAsPrivileged([{scheme:'office',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
if(!SMOKE&&!app.requestSingleInstanceLock())app.quit();
const ROOT=path.join(__dirname,'app'),MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const CSP="default-src 'none'; script-src 'self' 'unsafe-inline'; worker-src 'self' blob:; style-src 'unsafe-inline'; img-src blob: data:; font-src data: blob:; connect-src 'self' blob: data:";
let win,store;
const setFile=()=>path.join(app.getPath('userData'),'settings.json');
const settings=()=>{try{return{mode:'chat',keys:{},models:{},...JSON.parse(fs.readFileSync(setFile(),'utf8'))}}catch{return{mode:'chat',keys:{},models:{}}}};

const on=(name,fn)=>ipcMain.handle(name,(e,...a)=>{if(!e.senderFrame?.url.startsWith('office://app/'))throw new Error('refused');return fn(...a)});
function handlers(){
  on('list',c=>store.list(c));on('write',(c,id,op,d)=>store.write(c,id,op,d));
  on('copy',t=>clipboard.writeText(String(t)));on('openClaude',()=>shell.openExternal('https://claude.ai/new'));
  on('save',async(name,bytes)=>{const f=path.basename(String(name)).replace(/[<>:"/\\|?*]/g,' '),r=await dialog.showSaveDialog(win,{defaultPath:path.join(app.getPath('documents'),f),filters:[{name:'Word file',extensions:['docx']}]});if(r.canceled||!r.filePath)return false;await fs.promises.writeFile(r.filePath,Buffer.from(bytes));return true});
  on('settings',()=>{const s=settings();return{mode:s.mode,has:{claude:!!s.keys.claude,gemini:!!s.keys.gemini},model:{claude:s.models.claude||MODELS.claude,gemini:s.models.gemini||MODELS.gemini}}});
  on('saveSettings',n=>{const s=settings();if(!['chat','claude','gemini'].includes(n.mode))return{error:'Choose how to read.'};s.mode=n.mode;
    if(n.mode!=='chat'){if(n.key){if(!safeStorage.isEncryptionAvailable())return{error:'This computer cannot store the key safely.'};s.keys[n.mode]=safeStorage.encryptString(n.key).toString('base64')}s.models[n.mode]=n.model||MODELS[n.mode]}
    fs.writeFileSync(setFile(),JSON.stringify(s));return{}});
  on('ask',async(prompt,images)=>{const s=settings();let key;try{key=safeStorage.decryptString(Buffer.from(s.keys[s.mode],'base64'))}catch{return{code:'bad_key'}}return ask({mode:s.mode,key,model:s.models[s.mode]},String(prompt),images)});
}
async function smoke(){
  const r=await win.webContents.executeJavaScript(`(async()=>{const w=t=>new Promise(r=>setTimeout(r,t)),$=i=>document.getElementById(i);await w(1500);
    const d=await claude.use('db');await d.doc('facts/smoke').set({job:'Reimbursement',kind:'rule',text:'Smoke fact',status:'kept',at:1});await w(200);const learned=$('keptH').textContent;await d.doc('facts/smoke').delete();
    $('toRead').click();await w(100);const dlg=!!document.querySelector('dialog[open]');document.querySelector('dialog').close();
    $('blank').click();await w(200);const form=!!$('insNo');const f=await import('./form.js');const v=Object.fromEntries([...document.querySelectorAll('.f input,.f select')].map(e=>[e.id,e.value]));
    const size=(await docx.Packer.toBlob(f.makeDocx(f.buildPages(v,{nodup:true}),docx))).size;
    const p=await import('./pdf.js');return{learned,dlg,form,size,pdf:p.version,zip:!!window.JSZip}})()`);
  console.log('SMOKE',JSON.stringify(r));app.exit(r.learned.includes('(1)')&&r.dlg&&r.form&&r.size>5000&&r.pdf&&r.zip?0:1);
}
app.whenReady().then(async()=>{
  store=require('./store')(app.getPath('userData'));handlers();
  protocol.handle('office',async q=>{const u=new URL(q.url),f=path.normalize(path.join(ROOT,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname)));
    if(u.host!=='app'||!f.startsWith(ROOT+path.sep))return new Response('',{status:404});
    try{return new Response(await fs.promises.readFile(f),{headers:{'content-type':MIME[path.extname(f)]||'application/octet-stream','content-security-policy':CSP}})}catch{return new Response('',{status:404})}});
  session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  win=new BrowserWindow({width:1360,height:900,minWidth:700,minHeight:600,show:!SMOKE,autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
  if(SMOKE){setTimeout(()=>{console.log('SMOKE timeout');app.exit(1)},60000);win.webContents.on('console-message',(...a)=>console.log('PAGE',a[0]?.message??a[2]))}
  await win.loadURL('office://app/');
  if(SMOKE)await smoke().catch(e=>{console.log('SMOKE',e);app.exit(1)});
});
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
app.on('window-all-closed',()=>app.quit());
