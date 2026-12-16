"use client";
import {useEffect,useRef,useState} from "react";
import {authFetch} from "@/lib/authFetch";
import type {Lane} from "./idea-command";
import s from "./board.module.css";

export type SavedIdea={id:string;lane:Lane;body:string};
type Call={peer:RTCPeerConnection; stream?:MediaStream; channel?:RTCDataChannel; timer?:number; network:AbortController; seen:Set<string>};
type FunctionCall={type?:string;name?:string;call_id?:string;arguments?:string};
const endpoint="/api/admin/crm/ideas/realtime";

export default function RealtimeIdeas({disabled,onSaved,onRunning}:{disabled:boolean;onSaved:(idea:SavedIdea)=>void;onRunning:(on:boolean)=>void}){
  const [available,availability]=useState<boolean|null>(null),[consent,setConsent]=useState(false);
  const [phase,setPhase]=useState<"idle"|"starting"|"connected">("idle"),[info,note]=useState(""),[caption,say]=useState(""),[blocked,block]=useState(false);
  const current=useRef<Call|null>(null),audio=useRef<HTMLAudioElement>(null);
  const notify=useRef(onRunning);notify.current=onRunning;
  function close(msg?:string) {
    const call=current.current;current.current=null;
    if(call){
      clearTimeout(call.timer);call.network.abort(); if(call.channel){call.channel.onclose=null;call.channel.onmessage=null;call.channel.close();}
      call.peer.onconnectionstatechange=null;call.peer.close();call.stream?.getTracks().forEach(track=>track.stop());
    }
    if(audio.current){audio.current.pause();audio.current.srcObject=null;}
    setPhase("idle");notify.current(false);block(false);
    if(msg)note(msg);
  }
  useEffect(()=>{
    const request=new AbortController();
    void authFetch(endpoint,{signal:request.signal,cache:"no-store"}).then(async res=>{
      if(!request.signal.aborted)availability(res.ok&&(await res.json()).available===true);
    }).catch(()=>{if(!request.signal.aborted)availability(false);});
    const stop=()=>{if(current.current)close("Conversa encerrada porque você saiu da tela.");};
    const visibility=()=>{if(document.hidden)stop();};
    window.addEventListener("pagehide",stop);document.addEventListener("visibilitychange",visibility);
    return ()=>{request.abort();window.removeEventListener("pagehide",stop);document.removeEventListener("visibilitychange",visibility);if(current.current)close();};
  },[]);
  const send=(call:Call,event:object)=>{if(current.current===call&&call.channel?.readyState==="open")call.channel.send(JSON.stringify(event));};
  async function finish(call:Call,items:FunctionCall[]){
    let answered=false;
    for(const item of items.slice(0,10)){
      const id=item.call_id;
      if(item.type!=="function_call"||typeof id!=="string"||call.seen.has(id)||current.current!==call)continue;
      call.seen.add(id);answered=true;
      let result:{ok:boolean;lane?:Lane;error?:string}={ok:false,error:"Não foi possível validar a ideia."};
      try{
        const args=JSON.parse(item.arguments||"{}");
        if(item.name==="salvar_ideia"&&(args.lane==="personal"||args.lane==="suba")&&typeof args.body==="string"&&args.body.trim()&&args.body.length<=1600){
          const res=await authFetch("/api/admin/crm/ideas",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:crypto.randomUUID(),lane:args.lane,body:args.body})});
          const data=await res.json();
          if(res.ok&&data.idea?.id){onSaved(data.idea);result={ok:true,lane:data.idea.lane};}
          else result={ok:false,error:"A Suba não confirmou a gravação da ideia."};
        }
      }catch{result={ok:false,error:"Não consegui confirmar o salvamento. Confira o painel antes de repetir."};}
      send(call,{type:"conversation.item.create",item:{type:"function_call_output",call_id:id,output:JSON.stringify(result)}});
    }
    if(answered)send(call,{type:"response.create",response:{tool_choice:"none",output_modalities:["audio"]}});
  }
  async function start(){
    if(current.current||disabled)return;
    setConsent(false);say("");note("");
    if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==="undefined"){note("Seu navegador não oferece conversa ao vivo aqui. Use o ditado simples ou digite.");return;}
    const call:Call={peer:new RTCPeerConnection(),network:new AbortController(),seen:new Set()};
    current.current=call;setPhase("starting");notify.current(true);
    call.timer=window.setTimeout(()=>{if(current.current===call)close("A conexão de voz demorou. Confira a permissão do microfone e tente de novo.");},24000);
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(current.current!==call){stream.getTracks().forEach(track=>track.stop());return;}
      call.stream=stream; stream.getAudioTracks().forEach(track=>call.peer.addTrack(track,stream));
      call.peer.ontrack=e=>{
        if(!audio.current||current.current!==call)return;
        audio.current.srcObject=e.streams[0]??new MediaStream([e.track]);
        void audio.current.play().catch(()=>{if(current.current===call)block(true);});
      };
      call.peer.onconnectionstatechange=()=>{
        if(current.current===call&&(call.peer.connectionState==="failed"||call.peer.connectionState==="closed"))close("A conexão de voz caiu. Você ainda pode digitar ou tentar novamente.");
      };
      const channel=call.peer.createDataChannel("oai-events");call.channel=channel;
      channel.onopen=()=>{
        if(current.current!==call)return;
        clearTimeout(call.timer);setPhase("connected");note("Microfone ligado. Pode falar.");
        call.timer=window.setTimeout(()=>{if(current.current===call)close("Sessão encerrada após 3 minutos. Você pode iniciar outra.");},180000);
      };
      channel.onclose=()=>{if(current.current===call)close("A conversa foi encerrada.");};
      channel.onmessage=e=>{
        if(current.current!==call||typeof e.data!=="string")return;
        try{
          const v=JSON.parse(e.data);
          if(v.type==="response.output_audio_transcript.done"&&typeof v.transcript==="string")say(v.transcript.slice(0,1600));
          if(v.type==="response.done"&&v.response?.status==="completed"&&Array.isArray(v.response.output))void finish(call,v.response.output);
          if(v.type==="error")note("A conversa não respondeu a esse turno. Confira o painel antes de repetir o pedido.");
        }catch{}
      };
      const offer=await call.peer.createOffer();await call.peer.setLocalDescription(offer);
      const res=await authFetch(endpoint,{method:"POST",body:offer.sdp,headers:{"Content-Type":"application/sdp"},signal:call.network.signal});
      if(!res.ok){const data=await res.json().catch(()=>({}));throw Error(data.error||"A conversa com IA não está disponível agora.");}
      const answer=await res.text();
      if(current.current===call)await call.peer.setRemoteDescription({type:"answer",sdp:answer});
    }catch(e){
      if(current.current!==call)return;
      close(e instanceof DOMException&&e.name==="NotAllowedError"?"Autorize o microfone no navegador pra conversar.":e instanceof Error&&!(e instanceof DOMException)?e.message:"Não foi possível iniciar a voz. Tente o ditado simples.");
    }
  }

  if(!available)return null;
  return <section className={s.live} aria-label="Conversa por voz com IA">
    <div><strong>✦ Conversar com a Dot</strong><p>Peça uma ideia, responda se ela tiver dúvida e escute a confirmação.</p></div>
    {phase==="idle"?<button type="button" disabled={disabled} onClick={()=>setConsent(true)}>Conversar por voz</button>:<button type="button" aria-pressed onClick={()=>close("Microfone desligado.")}>{phase==="starting"?"Cancelar conexão":"Encerrar e desligar microfone"}</button>}
    {consent?<div className={s.notice}>A OpenAI processa o áudio para a conversa. A Suba salva apenas o texto das ideias que você pedir. <button type="button" disabled={disabled} onClick={()=>void start()}>Ligar microfone</button> <button type="button" onClick={()=>setConsent(false)}>Agora não</button></div>:null}
    {info?<p role="status">{info}</p>:null}{caption?<p className={s.caption}><strong>Dot:</strong> {caption}</p>:null}
    {blocked?<button type="button" onClick={()=>void audio.current?.play().then(()=>block(false)).catch(()=>{})}>Ativar som da resposta</button>:null}
    <audio ref={audio} autoPlay/>
  </section>;
}
