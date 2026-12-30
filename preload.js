const {contextBridge,ipcRenderer:r}=require('electron');
contextBridge.exposeInMainWorld('office',{
  list:c=>r.invoke('list',c),write:(c,id,op,d)=>r.invoke('write',c,id,op,d),save:(n,b)=>r.invoke('save',n,b),copy:t=>r.invoke('copy',t),
  settings:()=>r.invoke('settings'),saveSettings:s=>r.invoke('saveSettings',s),ask:(p,i)=>r.invoke('ask',p,i),openClaude:()=>r.invoke('openClaude')
});
