// The backup file: approved facts, instructions, tasks and office settings, and the claim register still locked with its password. Never API keys.
const APP='office-tasks-backup',COL=['facts','inbox','tasks','taskbox'],OFFICE=['disp','city','branchOffice','rule','device','deviceEn','cap','papers'];
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const office=o=>plain(o)?Object.fromEntries(OFFICE.filter(k=>typeof o[k]==='string').map(k=>[k,o[k].slice(0,k==='papers'?2500:200)])):{};
const {valid}=require('./claims');
const pack=(data,o,register=null,now=new Date())=>JSON.stringify({app:APP,version:1,saved:now.toISOString(),office:office(o),...(register?{register}:{}),data:Object.fromEntries(COL.map(c=>[c,data[c]||{}]))},null,1);
function unpack(text){
  let j;try{j=JSON.parse(String(text).replace(/^\uFEFF/,''))}catch{return{error:'This file is damaged or is not a backup.'}}
  if(!plain(j)||j.app!==APP||!plain(j.data))return{error:'This is not an Office Tasks backup file.'};
  if(j.version>1)return{error:'This backup is from a newer Office Tasks. Install the newest version first.'};
  const cols={};let n=0;
  for(const c of COL){cols[c]={};for(const [id,d] of Object.entries(plain(j.data[c])?j.data[c]:{}))if(/^[\w-]{1,80}$/.test(id)&&id!=='__proto__'&&plain(d)&&typeof(c.startsWith('task')?d.title:d.text)==='string'){cols[c][id]=d;n++}}
  return{cols,register:valid(j.register)?j.register:null,office:office(j.office),saved:String(j.saved||''),count:n};
}
module.exports={pack,unpack,office};
