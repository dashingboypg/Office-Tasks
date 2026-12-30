// Office tasks. Each has a first due date and a repeat; "done" is kept per month.
import {local,keepLocal} from './learn.js';
const REP={once:['One time',0],monthly:['Every month',1],quarterly:['Every 3 months',3],half:['Every 6 months',6],yearly:['Every year',12]};
const MON='January February March April May June July August September October November December'.split(' ');
const p2=n=>String(n).padStart(2,'0'),last=(y,m)=>new Date(y,m+1,0).getDate(),key=(y,m)=>y+'-'+p2(m+1);
const parse=s=>{const m=String(s||'').trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);if(!m)return null;const d=new Date(+m[3],m[2]-1,+m[1]);return d.getMonth()===m[2]-1&&d.getDate()===+m[1]?d:null};
const show=d=>[p2(d.getDate()),p2(d.getMonth()+1),d.getFullYear()].join('/');
// The task's due date in a month, or null when it does not fall there.
export function due(t,y,m){const s=parse(t.start);if(!s)return null;const n=(y*12+m)-(s.getFullYear()*12+s.getMonth()),p=(REP[t.repeat]||REP.once)[1];if(n<0||(p?n%p:n))return null;return new Date(y,m,Math.min(s.getDate(),last(y,m)))}
// First due date for a task found in a file: day, and month if it is not monthly.
export function firstDue(day,month,repeat,now=new Date()){const y=now.getFullYear(),d=+day>=1&&+day<=31?+day:31;let m=now.getMonth(),yy=y;if(repeat!=='monthly'&&+month>=1&&+month<=12){m=+month-1;if(m<now.getMonth())yy++}return show(new Date(yy,m,Math.min(d,last(yy,m))))}

export function initTasks({$,el,say,jobs,onCount}){
  const owner=true;let db=null,main=[],box2=[],mine=local('myTasks',[]),dones=local('myDone',{}),tasks=[],late=false;const t0=new Date();let y=t0.getFullYear(),m=t0.getMonth();
  const err=()=>say('That could not be saved. Try again.');
  const today=()=>{const d=new Date();return new Date(d.getFullYear(),d.getMonth(),d.getDate())};
  const kept=()=>tasks.filter(t=>t.status==='kept');
  const isDone=(t,d)=>!!t.done?.[key(d.getFullYear(),d.getMonth())];
  const inMonth=(yy,mm)=>kept().map(t=>({t,d:due(t,yy,mm)})).filter(x=>x.d).sort((a,b)=>a.d-b.d);
  // Months before this one that were left undone, back to one year.
  const overdue=()=>{const n=today(),o=[];for(let i=12;i>=1;i--){const d=new Date(n.getFullYear(),n.getMonth()-i,1);for(const x of inMonth(d.getFullYear(),d.getMonth()))if(!isDone(x.t,x.d))o.push(x)}return o};
  const add=async list=>{if(!db)throw{code:'nodb'};let n=0;const have=new Set(tasks.map(t=>t.title.toLowerCase()+t.repeat));
    for(const t of list){const title=String(t.title||'').trim().slice(0,200),repeat=REP[t.repeat]?t.repeat:'once';if(!title||!parse(t.start)||have.has(title.toLowerCase()+repeat))continue;have.add(title.toLowerCase()+repeat);
      const o={title,repeat,start:t.start,job:jobs.includes(t.job)?t.job:'Whole office',note:String(t.note||'').slice(0,300),from:String(t.from||'').slice(0,140),sure:t.sure!==false,status:t.status||'pending',done:{},at:Date.now()+n};if(owner)await db.collection(o.status==='kept'?'tasks':'taskbox').add(o);else mine.unshift({...o,id:'m'+o.at+Math.random().toString(36).slice(2,6)});n++}if(!owner&&n){keepLocal('myTasks',mine);merge()}return n};
  const merge=()=>{tasks=[...main.map(t=>({...t,col:'tasks',done:owner?t.done:dones[t.id]||{}})),...box2.map(t=>({...t,col:'taskbox'})),...mine.map(t=>({...t,col:'local'}))];draw()};
  const upd=async(t,o)=>{if(t.col==='local'){const x=mine.find(x=>x.id===t.id);if(x)Object.assign(x,o,o.done?{done:{...x.done,...o.done}}:{});keepLocal('myTasks',mine);merge();return}
    if(!owner){if(o.done){dones[t.id]={...dones[t.id],...o.done};keepLocal('myDone',dones);merge()}return}
    if(t.col==='taskbox'&&o.status==='kept'){const{id,col,...r}=t;await db.doc('tasks/'+id).set({...r,...o});await db.doc('taskbox/'+id).delete();return}return db.doc(t.col+'/'+t.id).update(o)};
  const rem=async t=>{if(t.col==='local'){mine=mine.filter(x=>x.id!==t.id);keepLocal('myTasks',mine);merge();return}return db.doc(t.col+'/'+t.id).delete()};
  const sel=(v,list)=>{const s=el('select',{},...list.map(([a,b])=>el('option',{value:a,textContent:b})));s.value=v;return s};
  function row({t,d}){
    const k=d&&key(d.getFullYear(),d.getMonth()),done=d&&isDone(t,d),lateNow=d&&!done&&d<today(),pend=t.status==='pending';
    const save=o=>upd(t,o).catch(err);
    const main=el('button',{type:'button',className:done?'':'go',textContent:pend?'Keep':done?'Not done':'Mark done'});
    main.onclick=()=>pend?save({status:'kept'}):save({done:{[k]:done?'':show(new Date())}});
    const ed=el('div',{className:'ted',hidden:true}),title=el('textarea',{value:t.title,rows:2}),st=el('input',{type:'text',value:t.start}),rp=sel(t.repeat,Object.entries(REP).map(([a,b])=>[a,b[0]])),nt=el('input',{type:'text',value:t.note||'',maxLength:300});
    const L=(x,i)=>el('label',{className:'l'},x,i),ok=el('button',{type:'button',className:'go',textContent:'Save'}),del=el('button',{type:'button',textContent:'Delete'});
    ok.onclick=()=>{if(!parse(st.value)){say('Write the date as dd/mm/yyyy.');return}if(!title.value.trim())return;ed.hidden=true;save({title:title.value.trim().slice(0,200),start:show(parse(st.value)),repeat:rp.value,note:nt.value.trim(),sure:true})};
    let sure=0;del.onclick=()=>{if(!pend&&!sure){sure=1;del.textContent='Delete for good?';setTimeout(()=>{sure=0;del.textContent='Delete'},4000);return}rem(t).catch(err)};
    ed.append(L('Task',title),L('First due date (dd/mm/yyyy)',st),L('Repeat',rp),L('Comment',nt),el('div',{className:'btns'},ok,del));
    const ch=el('button',{type:'button',textContent:'Change',hidden:!owner&&t.col==='tasks'});ch.onclick=()=>{ed.hidden=!ed.hidden;if(ed.hidden&&late)draw()};
    const when=pend?`${REP[t.repeat][0]}, first due ${t.start}`:done?`Done on ${t.done[k]}`:`Due ${show(d)}${lateNow?', overdue':''}`;
    return el('div',{className:'task'+(done?' done':lateNow||(pend&&t.sure===false)?' lateT':'')},el('div',{},el('b',{textContent:t.title}),el('small',{textContent:[when,t.job,pend?t.from+(t.sure===false?'. Check the date':''):''].filter(Boolean).join('. ')}),...(t.note?[el('small',{textContent:t.note})]:[])),el('div',{className:'btns'},main,ch),ed);
  }
  function draw(){
    const n=today(),od=overdue(),cur=inMonth(n.getFullYear(),n.getMonth()),left=cur.filter(x=>!isDone(x.t,x.d)),found=tasks.filter(t=>t.status==='pending');
    onCount({left:left.length+od.length,overdue:od.length+left.filter(x=>x.d<n).length,found:found.length,next:[...od,...left].slice(0,3).map(x=>x.t.title+' ('+show(x.d).slice(0,5)+')')});
    if(document.querySelector('#tasks .ted:not([hidden])')?.contains(document.activeElement)){late=true;return}late=false;
    const list=inMonth(y,m),isNow=y===n.getFullYear()&&m===n.getMonth(),pen=list.filter(x=>!isDone(x.t,x.d)),don=list.filter(x=>isDone(x.t,x.d));
    $('tMonth').textContent=MON[m]+' '+y;
    const fill=(id,l,none)=>$(id).replaceChildren(...(l.length?l.map(row):[el('p',{className:'none',textContent:none})]));
    $('tFoundBox').hidden=!found.length;fill('tFound',found.map(t=>({t,d:null})),'');$('tFoundH').textContent=`Found in your files (${found.length})`;
    $('tOldBox').hidden=!isNow||!od.length;fill('tOld',od,'');$('tOldH').textContent=`Left from earlier months (${od.length})`;
    $('tPenH').textContent=`Pending (${pen.length})`;fill('tPen',pen,kept().length?'Nothing pending in this month.':'No tasks yet. Add one, or feed finished work in Teach the program and tasks found there appear here.');
    $('tDonH').textContent=`Done (${don.length})`;fill('tDon',don,'Nothing marked done yet.');
  }
  const go=n=>{const d=new Date(y,m+n,1);y=d.getFullYear();m=d.getMonth();draw()};$('tPrev2').onclick=()=>go(-1);$('tNext2').onclick=()=>go(1);
  $('tJob').replaceChildren(...jobs.map(j=>el('option',{textContent:j})));$('tRep').replaceChildren(...Object.entries(REP).map(([a,b])=>el('option',{value:a,textContent:b[0]})));$('tRep').value='monthly';
  $('tAdd').onclick=async()=>{const d=parse($('tDate').value);if(!$('tTitle').value.trim()){say('Write the task first.');return}if(!d){say('Write the first due date as dd/mm/yyyy.');return}
    try{const n=await add([{title:$('tTitle').value,start:show(d),repeat:$('tRep').value,job:$('tJob').value,note:$('tNote').value,status:'kept'}]);say(n?'Task added.':'This task is already in the list.');if(n)$('tTitle').value=$('tDate').value=$('tNote').value=''}catch{err()}};
  (async()=>{db=await window.claude?.use?.('db');if(!db){$('tPen').replaceChildren(el('p',{className:'none',textContent:'Tasks can’t be reached here. Open the app from your Claude account.'}));return}
    merge();
    const rows=s=>s.docs.map(d=>({id:d.id,repeat:'once',start:'',job:'',status:'kept',done:{},...d.data()})).filter(t=>t.title&&parse(t.start));
    if(owner)db.collection('taskbox').orderBy('at','desc').limit(500).onSnapshot(s=>{box2=rows(s);merge()},()=>{});
    db.collection('tasks').orderBy('at','desc').limit(1000).onSnapshot(s=>{main=rows(s);merge()},()=>say('Tasks stopped updating. Close the app and open it again.'))})();
  let day=today().getTime();setInterval(()=>{if(today().getTime()!==day){day=today().getTime();draw()}},600000);
  return{add};
}
