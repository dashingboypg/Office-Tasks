// Sends one question, with page images, to the reading service whose key the person saved.
const MODELS={claude:'claude-sonnet-5-6',gemini:'gemini-3.8-flash'};
const code=s=>s===401||s===403?'bad_key':s===429||s===529?'rate_limited':s===413?'prompt_too_large':'upstream_error';
async function ask({mode,key,model},prompt,images,fetcher=fetch){
  const m=model||MODELS[mode];let res,out;
  try{
    if(mode==='claude')res=await fetcher('https://api.anthropic.com/v1/messages',{method:'POST',signal:AbortSignal.timeout(300000),headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'},
      body:JSON.stringify({model:m,max_tokens:16000,messages:[{role:'user',content:[...images.map(i=>({type:'image',source:{type:'base64',media_type:i.type,data:i.data}})),{type:'text',text:prompt}]}]})});
    else if(mode==='gemini')res=await fetcher('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent',{method:'POST',signal:AbortSignal.timeout(300000),headers:{'content-type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({contents:[{role:'user',parts:[...images.map(i=>({inline_data:{mime_type:i.type,data:i.data}})),{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}})});
    else return{code:'not_granted'};
    if(!res.ok)return{code:code(res.status)};out=await res.json();
  }catch{return{code:'upstream_error'}}
  const text=mode==='claude'?(out.content||[]).filter(b=>b.type==='text').map(b=>b.text).join(''):(out.candidates?.[0]?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');
  return text?{text}:{code:'empty_completion'};
}
module.exports={ask,MODELS};
