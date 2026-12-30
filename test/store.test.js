const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),os=require('os'),path=require('path');
const make=require('../store'),{ask}=require('../ask');
test('store keeps, merges, deletes and survives a damaged file',()=>{
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'s-'));let s=make(d);
  s.write('tasks','a','set',{title:'x',done:{}});s.write('tasks','a','update',{done:{'2026-12':'30/12/2026'}});s.write('tasks','a','update',{done:{'2027-01':'02/01/2027'}});
  assert.deepEqual(make(d).list('tasks').a,{title:'x',done:{'2026-12':'30/12/2026','2027-01':'02/01/2027'}});
  fs.writeFileSync(path.join(d,'office-data.json'),'{bad');assert.equal(make(d).list('tasks').a.title,'x');
  s.write('tasks','a','delete');assert.deepEqual(s.list('tasks'),{});
  assert.throws(()=>s.write('../x','a','set',{}));assert.throws(()=>s.write('facts','../a','set',{}));
});
test('ask builds both requests and maps failures',async()=>{
  const img=[{type:'image/jpeg',data:'AA=='}];let seen;
  const f=(status,body)=>async(u,o)=>{seen={u,h:o.headers,b:JSON.parse(o.body)};return{ok:status===200,status,json:async()=>body}};
  assert.deepEqual(await ask({mode:'claude',key:'k'},'hi',img,f(200,{content:[{type:'thinking'},{type:'text',text:'{}'}]})),{text:'{}'});
  assert.equal(seen.b.messages[0].content.length,2);assert.equal(seen.h['x-api-key'],'k');
  assert.deepEqual(await ask({mode:'gemini',key:'k'},'hi',img,f(200,{candidates:[{content:{parts:[{thought:true,text:'no'},{text:'{"a":1}'}]}}]})),{text:'{"a":1}'});
  assert.ok(!seen.u.includes('key='));
  assert.deepEqual(await ask({mode:'claude',key:'k'},'hi',[],f(401,{})),{code:'bad_key'});assert.deepEqual(await ask({mode:'gemini',key:'k'},'hi',[],f(429,{})),{code:'rate_limited'});
  assert.deepEqual(await ask({mode:'chat'},'hi',[]),{code:'not_granted'});
});
