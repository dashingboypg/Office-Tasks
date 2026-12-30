// Office data in one JSON file, written safely, with the previous version kept as a backup.
const fs=require('fs'),path=require('path');
const COL=new Set(['facts','inbox','tasks','taskbox']);
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const merge=(a,b)=>{const o={...a};for(const k of Object.keys(b))if(k!=='__proto__')o[k]=plain(b[k])?merge(plain(o[k])?o[k]:{},b[k]):b[k];return o};
module.exports=dir=>{
  const file=path.join(dir,'office-data.json'),bak=file+'.bak';let data=null;
  const load=()=>{if(data)return data;for(const f of [file,bak])try{const d=JSON.parse(fs.readFileSync(f,'utf8'));if(plain(d))return data=d}catch{}return data={}};
  const flush=()=>{fs.mkdirSync(dir,{recursive:true});const t=file+'.tmp';fs.writeFileSync(t,JSON.stringify(data));if(fs.existsSync(file))fs.copyFileSync(file,bak);fs.renameSync(t,file)};
  const check=(c,id)=>{if(!COL.has(c)||(id!==undefined&&!/^[\w-]{1,80}$/.test(id)))throw new Error('bad path')};
  const count=()=>Object.values(load()).reduce((n,t)=>n+Object.keys(t||{}).length,0);
  // Adds what the backup has, or puts the backup in place of everything here. A copy of what was here is kept.
  const restore=(cols,replace)=>{const cur=load();if(count()){fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'before-restore.json'),JSON.stringify(cur))}
    if(replace){data=cols;flush();return Object.values(cols).reduce((n,t)=>n+Object.keys(t).length,0)}
    const sig=d=>String(d.text||(d.title||'')+'|'+(d.repeat||'')).trim().toLowerCase(),groups=[['facts','inbox'],['tasks','taskbox']];let n=0;
    for(const g of groups){const have=new Set(g.flatMap(c=>Object.values(cur[c]||{}).map(sig))),ids=new Set(g.flatMap(c=>Object.keys(cur[c]||{})));
      for(const c of g)for(const [id,d] of Object.entries(cols[c]||{}))if(!ids.has(id)&&!have.has(sig(d))){(cur[c]??={})[id]=d;ids.add(id);have.add(sig(d));n++}}
    flush();return n};
  return{all:()=>load(),count,restore,list(c){check(c);return load()[c]||{}},write(c,id,op,d){check(c,id);const t=load()[c]??={};
    if(op==='delete')delete t[id];else if(op==='set'&&plain(d))t[id]=d;else if(op==='update'&&plain(d)&&t[id])t[id]=merge(t[id],d);else throw new Error('bad write');flush()}};
};
