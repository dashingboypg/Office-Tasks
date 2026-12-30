// The claim register holds patient names, so it is one encrypted file. Without the password nobody can read it.
const fs=require('fs'),path=require('path'),cr=require('crypto');
const STATUS=['Prepared','Sent','Returned','Sanctioned'],TEXT=['date','worker','insNo','patient','relation','billNo','billDate','status','statusDate','reason','missing','note'],MONEY=['claimed','recommended','sanctioned'];
const N=1<<15,key=(pw,salt)=>cr.scryptSync(String(pw).normalize('NFC'),salt,32,{N,r:8,p:1,maxmem:1<<27});
const lock=(k,salt,rows)=>{const iv=cr.randomBytes(12),c=cr.createCipheriv('aes-256-gcm',k,iv),data=Buffer.concat([c.update(JSON.stringify(rows),'utf8'),c.final()]);return{v:1,salt:salt.toString('base64'),iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')}};
const valid=b=>b&&b.v===1&&['salt','iv','tag','data'].every(x=>typeof b[x]==='string');
const unlock=(pw,b)=>{const B=x=>Buffer.from(b[x],'base64'),salt=B('salt'),k=key(pw,salt),d=cr.createDecipheriv('aes-256-gcm',k,B('iv'));d.setAuthTag(B('tag'));return{k,salt,rows:JSON.parse(Buffer.concat([d.update(B('data')),d.final()]).toString('utf8'))}};
const clean=c=>{const o={};for(const t of TEXT)o[t]=String(c[t]??'').slice(0,500);for(const m of MONEY)o[m]=Math.max(0,Math.floor(Number(c[m])||0));if(!STATUS.includes(o.status))o.status='Prepared';return o};
const bill=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'').replace(/^0+/,'');
// The same bill twice: same worker with the same bill number, or, when a number is missing, the same bill date and amount.
const twin=(rows,c)=>Object.entries(rows).find(([,r])=>r.insNo&&r.insNo===c.insNo&&(bill(r.billNo)&&bill(c.billNo)?bill(r.billNo)===bill(c.billNo):!!r.billDate&&r.billDate===c.billDate&&r.claimed===c.claimed));
module.exports=(dir,idle=15*60e3)=>{
  const file=path.join(dir,'claim-register.json');let open=null,timer=null;
  const blob=()=>{for(const f of [file,file+'.bak'])try{const b=JSON.parse(fs.readFileSync(f,'utf8'));if(valid(b))return b}catch{}return null};
  const put=b=>{fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(b));if(fs.existsSync(file))fs.copyFileSync(file,file+'.bak');fs.renameSync(file+'.tmp',file)};
  const close=()=>{clearTimeout(timer);open=null};
  const stay=()=>{clearTimeout(timer);timer=setTimeout(close,idle);timer.unref?.()};
  const need=fn=>(...a)=>{if(!open)return{locked:true};stay();return fn(...a)};
  const flush=()=>put(lock(open.k,open.salt,open.rows));
  return{
    state:()=>({exists:!!blob(),open:!!open}),close,blob,
    enter(pw){const b=blob();if(!b){if(String(pw).length<6)return{error:'Use at least 6 characters.'};const salt=cr.randomBytes(16);open={k:key(pw,salt),salt,rows:{}};flush();stay();return{ok:true}}
      try{open=unlock(pw,b)}catch{return{error:'The password is not right.'}}stay();return{ok:true}},
    list:need(()=>({rows:open.rows})),
    save:need((id,c,anyway)=>{const n=clean(c),old=id&&open.rows[id];if(id&&!old)return{error:'This claim is no longer in the register.'};
      if(!old&&!anyway){const t=twin(open.rows,n);if(t)return{twin:{id:t[0],...t[1]}}}
      const k=old?id:'c'+Date.now().toString(36)+cr.randomBytes(3).toString('hex');open.rows[k]=n;flush();return{id:k}}),
    remove:need(id=>{delete open.rows[id];flush();return{ok:true}}),
    // A register from a backup stays locked with the password it was saved with.
    restore(b,replace){if(!valid(b)||(blob()&&!replace))return false;const cur=blob();if(cur)fs.writeFileSync(path.join(dir,'claim-register-before-restore.json'),JSON.stringify(cur));close();put(b);return true}
  };
};
module.exports.valid=valid;
