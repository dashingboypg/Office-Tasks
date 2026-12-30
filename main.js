const {app,BrowserWindow,ipcMain,dialog,clipboard,shell,protocol,safeStorage,session}=require('electron');
const fs=require('fs'),path=require('path');
const {ask,MODELS}=require('./ask');
const {pack,unpack,office}=require('./backup');
const SMOKE=process.argv.includes('--smoke');
if(SMOKE)app.setPath('userData',fs.mkdtempSync(path.join(require('os').tmpdir(),'rf-')));
protocol.registerSchemesAsPrivileged([{scheme:'office',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
if(!SMOKE&&!app.requestSingleInstanceLock())app.quit();
const ROOT=path.join(__dirname,'app'),MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const CSP="default-src 'none'; script-src 'self' 'unsafe-inline'; worker-src 'self' blob:; style-src 'unsafe-inline'; img-src blob: data:; font-src data: blob:; connect-src 'self' blob: data:";
let win,store,claims;
const setFile=()=>path.join(app.getPath('userData'),'settings.json');
const settings=()=>{try{return{mode:'chat',keys:{},models:{},...JSON.parse(fs.readFileSync(setFile(),'utf8'))}}catch{return{mode:'chat',keys:{},models:{}}}};

const change=o=>{const s={...settings(),...o};fs.writeFileSync(setFile(),JSON.stringify(s));return s};

// Automatic backup into a folder the person chose, shortly after each change. An empty program never overwrites it.
const AUTO='Office Tasks backup.json';let timer=null,picked=null;
const autoNow=()=>{clearTimeout(timer);timer=null;const s=settings();if(!s.folder||(!store.count()&&!claims.blob()))return;
  try{const f=path.join(s.folder,AUTO);fs.writeFileSync(f+'.tmp',pack(store.all(),s.office,claims.blob()));fs.renameSync(f+'.tmp',f);change({lastBackup:new Date().toISOString(),backupError:false})}catch{change({backupError:true})}};
const autoSoon=()=>{change({changed:new Date().toISOString()});if(settings().folder&&!timer)timer=setTimeout(autoNow,3000)};
const info=()=>{const s=settings();return{count:store.count()+(claims.blob()?1:0),last:s.lastBackup||'',changed:s.changed||'',folder:s.folder||'',error:!!s.backupError}};
const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return`${p(d.getDate())}-${p(d.getMonth()+1)}-${d.getFullYear()}`};

const on=(name,fn)=>ipcMain.handle(name,(e,...a)=>{if(!e.senderFrame?.url.startsWith('office://app/'))throw new Error('refused');return fn(...a)});
function handlers(){
  on('list',c=>store.list(c));on('write',(c,id,op,d)=>{store.write(c,id,op,d);autoSoon()});
  on('setOffice',o=>{const n=office(o);if(JSON.stringify(n)!==JSON.stringify(settings().office||{})){change({office:n});autoSoon()}});on('backupInfo',info);
  on('backupSave',async()=>{const r=await dialog.showSaveDialog(win,{title:'Save the backup file',defaultPath:path.join(app.getPath('documents'),`Office Tasks backup ${stamp()}.json`),filters:[{name:'Office Tasks backup',extensions:['json']}]});if(r.canceled||!r.filePath)return{};
    try{await fs.promises.writeFile(r.filePath,pack(store.all(),settings().office,claims.blob()))}catch{return{error:'The backup could not be saved there. Choose another place.'}}change({lastBackup:new Date().toISOString()});return{ok:true}});
  on('backupPick',async()=>{const r=await dialog.showOpenDialog(win,{title:'Choose the backup file',properties:['openFile'],filters:[{name:'Office Tasks backup',extensions:['json']}]});if(r.canceled||!r.filePaths[0])return{};
    try{if((await fs.promises.stat(r.filePaths[0])).size>1e8)return{error:'This file is too large to be a backup.'};picked=unpack(await fs.promises.readFile(r.filePaths[0],'utf8'))}catch{return{error:'This file could not be opened.'}}
    if(picked.error){const e=picked.error;picked=null;return{error:e}}return{count:picked.count,saved:picked.saved,register:!!picked.register,have:store.count()+(claims.blob()?1:0)}});
  on('backupRestore',replace=>{if(!picked)return{error:'Choose the backup file again.'};const p=picked;picked=null;try{const n=store.restore(p.cols,!!replace),register=p.register?(claims.restore(p.register,!!replace)?'loaded':'kept'):'';if(Object.keys(p.office).length)change({office:p.office});autoSoon();return{n,register,office:p.office}}catch{return{error:'The backup could not be loaded. Nothing was removed.'}}});
  on('backupFolder',async off=>{if(off){change({folder:'',backupError:false});return info()}const r=await dialog.showOpenDialog(win,{title:'Choose a folder for automatic backup',properties:['openDirectory','createDirectory']});if(r.canceled||!r.filePaths[0])return info();
    const f=path.join(r.filePaths[0],AUTO);let old=false;try{if(fs.existsSync(f)&&r.filePaths[0]!==settings().folder){let k=1,t;do t=path.join(r.filePaths[0],`Office Tasks backup, older ${stamp()}${k>1?' '+k:''}.json`);while(fs.existsSync(t)&&k++<999);fs.renameSync(f,t);old=true}}catch{return{...info(),problem:'That folder cannot be used. Choose another one.'}}
    change({folder:r.filePaths[0]});autoNow();return{...info(),old}});
  on('convert',(b,e,k)=>require('./convert')(b,String(e),String(k)));
  on('reg',(op,...a)=>{if(!['state','close','enter','list','save','remove'].includes(op))throw new Error('refused');const r=claims[op](...a);if(['save','remove'].includes(op)||(op==='enter'&&r.ok))autoSoon();return r??{}});
  on('copy',t=>clipboard.writeText(String(t)));on('openClaude',()=>shell.openExternal('https://claude.ai/new'));
  on('save',async(name,bytes)=>{const f=path.basename(String(name)).replace(/[<>:"/\\|?*]/g,' '),r=await dialog.showSaveDialog(win,{defaultPath:path.join(app.getPath('documents'),f),filters:[/\.pdf$/i.test(f)?{name:'PDF file',extensions:['pdf']}:/\.xlsx$/i.test(f)?{name:'Excel file',extensions:['xlsx']}:{name:'Word file',extensions:['docx']}]});if(r.canceled||!r.filePath)return false;await fs.promises.writeFile(r.filePath,Buffer.from(bytes));return true});
  on('settings',()=>{const s=settings();return{mode:s.mode,has:{claude:!!s.keys.claude,gemini:!!s.keys.gemini},model:{claude:s.models.claude||MODELS.claude,gemini:s.models.gemini||MODELS.gemini}}});
  on('saveSettings',n=>{const s=settings();if(!['chat','claude','gemini'].includes(n.mode))return{error:'Choose how to read.'};s.mode=n.mode;
    if(n.mode!=='chat'){if(n.key){if(!safeStorage.isEncryptionAvailable())return{error:'This computer cannot store the key safely.'};s.keys[n.mode]=safeStorage.encryptString(n.key).toString('base64')}s.models[n.mode]=n.model||MODELS[n.mode]}
    fs.writeFileSync(setFile(),JSON.stringify(s));return{}});
  on('ask',async(prompt,images)=>{const s=settings();let key;try{key=safeStorage.decryptString(Buffer.from(s.keys[s.mode],'base64'))}catch{return{code:'bad_key'}}return ask({mode:s.mode,key,model:s.models[s.mode]},String(prompt),images)});
}
async function smoke(){
  const fx=n=>fs.readFileSync(path.join(__dirname,'test','fixtures',n)).toString('base64');
  const r=await win.webContents.executeJavaScript(`(async()=>{const w=t=>new Promise(r=>setTimeout(r,t)),$=i=>document.getElementById(i);await w(1500);
    const d=await claude.use('db');await d.doc('facts/smoke').set({job:'Reimbursement',kind:'rule',text:'Smoke fact',status:'kept',at:1});await w(200);const learned=$('keptH').textContent;await d.doc('facts/smoke').delete();
    $('toRead').click();await w(100);const dlg=!!document.querySelector('dialog[open]');document.querySelector('dialog').close();
    $('blank').click();await w(200);const form=!!$('insNo');const f=await import('./form.js');const v=Object.fromEntries([...document.querySelectorAll('.f input,.f select')].map(e=>[e.id,e.value]));
    const size=(await docx.Packer.toBlob(f.makeDocx(f.buildPages(v,{nodup:true}),docx))).size;
    const R=office.reg;await R('enter','secret1');const c={worker:'અ',insNo:'1',billNo:'7',claimed:9000};const id=(await R('save',null,c)).id,tw=!!(await R('save',null,c)).twin;await R('close');const reg=!!id&&tw&&!!(await R('list')).locked&&!!(await R('enter','wrong12')).error&&!!(await R('enter','secret1')).ok&&(await (await import('./register.js')).xlsx([c])).size>1500&&!!$('papersL');await R('remove',id);
    const F=await import('./files.js'),B=(n,s)=>new File([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],n);const [w1]=await F.openAll([B('a.doc','${fx('sample.doc')}')]),[x1]=await F.openAll([B('noname','${fx('sample.xls')}')]),t1=await F.settle((await F.openAll([B('b.bin','${fx('two.tif')}')]))[0],'pages');const files={doc:w1.text,xls:x1.text,tif:t1.blobs?.length,office:(await office.convert(x1.src.bytes,'xls','excel')).code||'made'};
    const bk=!!$('bkSave')&&(await office.backupInfo()).count===1;const p=await import('./pdf.js');return{files,bk,reg,learned,dlg,form,size,pdf:p.version,zip:!!window.JSZip}})()`);
  const dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'bk-'));store.write('facts','bk','set',{text:'Backup check'});change({folder:dir});autoNow();
  r.auto=unpack(fs.readFileSync(path.join(dir,AUTO),'utf8')).count===1&&!!info().last&&!info().error;
  console.log('SMOKE',JSON.stringify(r));app.exit(r.learned.includes('(1)')&&r.dlg&&r.form&&r.files.doc.includes('2210')&&r.files.xls.includes('ROUND')&&r.files.tif===2&&r.bk&&r.reg&&r.auto&&r.size>5000&&r.pdf&&r.zip?0:1);
}
app.whenReady().then(async()=>{
  store=require('./store')(app.getPath('userData'));claims=require('./claims')(app.getPath('userData'));handlers();
  protocol.handle('office',async q=>{const u=new URL(q.url),f=path.normalize(path.join(ROOT,u.pathname==='/'?'index.html':decodeURIComponent(u.pathname)));
    if(u.host!=='app'||!f.startsWith(ROOT+path.sep))return new Response('',{status:404});
    try{return new Response(await fs.promises.readFile(f),{headers:{'content-type':MIME[path.extname(f)]||'application/octet-stream','content-security-policy':CSP}})}catch{return new Response('',{status:404})}});
  session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  win=new BrowserWindow({width:1360,height:900,minWidth:700,minHeight:600,backgroundColor:'#e6f4f2',show:!SMOKE,autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
  if(SMOKE){setTimeout(()=>{console.log('SMOKE timeout');app.exit(1)},180000);win.webContents.on('console-message',(...a)=>console.log('PAGE',a[0]?.message??a[2]))}
  await win.loadURL('office://app/');
  if(SMOKE)await smoke().catch(e=>{console.log('SMOKE',e);app.exit(1)});
});
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
app.on('before-quit',()=>{if(timer)autoNow()});
app.on('window-all-closed',()=>app.quit());
