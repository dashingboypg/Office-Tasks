const {contextBridge,ipcRenderer:r}=require('electron');
contextBridge.exposeInMainWorld('office',{
  list:c=>r.invoke('list',c),write:(c,id,op,d)=>r.invoke('write',c,id,op,d),save:(n,b)=>r.invoke('save',n,b),copy:t=>r.invoke('copy',t),
  settings:()=>r.invoke('settings'),saveSettings:s=>r.invoke('saveSettings',s),ask:(p,i)=>r.invoke('ask',p,i),convert:(b,e,k)=>r.invoke('convert',b,e,k),reg:(op,...a)=>r.invoke('reg',op,...a),openClaude:()=>r.invoke('openClaude'),
  setOffice:o=>r.invoke('setOffice',o),backupInfo:()=>r.invoke('backupInfo'),backupSave:()=>r.invoke('backupSave'),backupPick:()=>r.invoke('backupPick'),backupRestore:x=>r.invoke('backupRestore',x),backupFolder:x=>r.invoke('backupFolder',x)
});
