import { createHmac, timingSafeEqual } from 'node:crypto';

const secureEqual = (a,b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x=Buffer.from(a), y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
};
const arr=x=>Array.isArray(x)?x:[];
const digits=x=>typeof x==='string' && /^\d{5,30}$/.test(x);
const res=(status,body=null)=>new Response(body,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
const MAX=256*1024;
const TTL=1800;

// Never persist or output the body, message IDs, contacts, or phone numbers.
export function createReceiver(cfg,{now=()=>Math.floor(Date.now()/1000), receipt=()=>{}}={}){
  return async function receive(req){
    const t=now();
    if(cfg.enabled!==true || typeof cfg.secret!=='string' || cfg.secret.length<16 ||
       typeof cfg.token!=='string' || cfg.token.length<24 ||
       !digits(cfg.account) || !digits(cfg.line) ||
       typeof cfg.testPhone!=='string' || !/^[1-9]\d{9,14}$/.test(cfg.testPhone) ||
       typeof cfg.marker!=='string' || !/^[A-Z0-9]{12,32}$/.test(cfg.marker) ||
       !Number.isSafeInteger(cfg.start)||!Number.isSafeInteger(cfg.end)||
       cfg.end-cfg.start>TTL || t<cfg.start || t>=cfg.end) return res(404);
    const url=new URL(req.url);
    if(url.pathname!=='/api/whatsapp-probe')return res(404);
    if(req.method==='GET'){
      const q=url.searchParams, c=q.get('hub.challenge');
      return q.get('hub.mode')==='subscribe'&&/^\d{1,128}$/.test(c??'')&&secureEqual(q.get('hub.verify_token'),cfg.token)?res(200,c):res(403);
    }
    if(req.method!=='POST')return res(405);
    const sig=req.headers.get('x-hub-signature-256');
    if(!/^sha256=[0-9a-f]{64}$/.test(sig??''))return res(401);
    const reader=req.body?.getReader();
    if(!reader)return res(400);
    let size=0;
    const chunks=[];
    try{
      for(;;){
        const x=await reader.read();
        if(x.done)break;
        size+=x.value.byteLength;
        if(size>MAX){void reader.cancel().catch(()=>{});return res(413);}
        chunks.push(Buffer.from(x.value));
      }
    }catch{return res(400);}finally{reader.releaseLock();}
    const raw=Buffer.concat(chunks);
    const expected='sha256='+createHmac('sha256',cfg.secret).update(raw).digest('hex');
    if(!secureEqual(sig,expected))return res(401);
    let body;
    try{body=JSON.parse(raw.toString('utf8'));}catch{return res(400);}
    if(body?.object!=='whatsapp_business_account')return res(200,'ok');
    const seen=new Set();
    for(const e of arr(body.entry)){
      if(e?.id!==cfg.account)continue;
      for(const c of arr(e.changes)){
        const kind=c?.field==='messages'?'entrada':c?.field==='smb_message_echoes'?'resposta':null;
        const v=c?.value;
        if(!kind||v?.messaging_product!=='whatsapp'||v?.metadata?.phone_number_id!==cfg.line)continue;
        for(const m of arr(kind==='entrada'?v.messages:v.message_echoes)){
          const party=kind==='entrada'?m?.from:m?.to;
          const stamp=Number(m?.timestamp);
          if(party!==cfg.testPhone||!/^\d{10}$/.test(m?.timestamp??'')||stamp<cfg.start||stamp>=cfg.end||stamp>t+30||
             m?.type!=='text'||m?.text?.body!=='SPV TESTE '+cfg.marker+' '+(kind==='entrada'?'IDA':'VOLTA')||
             typeof m?.id!=='string'||!/^wamid\.[A-Za-z0-9+/_=-]{1,200}$/.test(m.id)||seen.has(m.id))continue;
          seen.add(m.id);
          receipt({event:'spv_whatsapp_probe',kind}); // metadata only; no outbound action
        }
      }
    }
    return res(200,'ok');
  };
}
