"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Mic,Square,Sparkles} from "lucide-react";
import {authFetch} from "@/lib/authFetch";
import styles from "./AgendaVoice.module.css";
type Intent={action:"next"|"today"|"draft"|"outcome"|"unknown";client?:string;protocol?:string;count?:number;title?:string;dueAt?:string;transcript?:string};
type Contact={id:string;name:string;company_name:string};
const key=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
export default function AgendaVoice({onIntent,contacts}:{onIntent:(intent:Intent)=>Promise<string>;contacts:Contact[]}) {
  const [outcome,setOutcome]=useState<{contactId:string;client:string;protocol:string;count:string}|null>(null);
  const [opened,setOpened]=useState(false), [enabled,setEnabled]=useState<{openai:boolean;muse:boolean}|null>(null);
  const [provider,setProvider]=useState("openai"),[command,setCommand]=useState(""),[message,setMessage]=useState(""),[state,setState]=useState<"idle"|"starting"|"recording"|"working">("idle");
  const [needsReload,setNeedsReload]=useState(false);
  const recorder=useRef<MediaRecorder|null>(null), stream=useRef<MediaStream|null>(null), timer=useRef<number|undefined>(undefined), request=useRef<AbortController|null>(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true; return ()=>{
    mounted.current=false;window.clearTimeout(timer.current);request.current?.abort();stream.current?.getTracks().forEach(t=>t.stop());
  };},[]);
  async function toggle(){
    if(opened){setOpened(false);return;}
    setOpened(true);
    try{
      const res=await authFetch("/api/admin/crm/agenda/voice",{cache:"no-store"});
      if(!res.ok)throw new Error();
      const data=await res.json();setEnabled(data);setProvider(data.openai?"openai":"muse");
      setMessage(data.openai||data.muse?"":"O assistente ainda não tem uma chave ativa neste ambiente.");
    }catch{setEnabled(null);setMessage("Não consegui consultar o acesso ao assistente.");}
  }
  async function send(form:FormData){
    setState("working");setMessage("");const controller=new AbortController();request.current=controller;
    try{
      form.set("provider",provider);
      const res=await authFetch("/api/admin/crm/agenda/voice",{method:"POST",body:form,signal:controller.signal});
      const data=await res.json();
      if(data.transcript)setCommand(data.transcript);
      if(!res.ok)throw new Error(data.error||"Não consegui processar o comando.");
      if(data.action==="outcome"){
        const client=String(data.client||"");const matches=contacts.filter(c=>key(client)&&(key(c.name)===key(client)||key(c.company_name)===key(client)));
        setOutcome({client,contactId:matches.length===1?matches[0].id:"",protocol:String(data.protocol||""),count:data.count?String(data.count):""});
        setMessage("Revise o cliente, o protocolo e a quantidade que será registrada.");
      }else{setOutcome(null);setMessage(await onIntent(data));}
    }catch(error){if(!controller.signal.aborted)setMessage(error instanceof Error?error.message:"Não consegui processar o comando.");}
    finally{if(mounted.current)setState("idle");}
  }
  function stop(){if(recorder.current?.state==="recording")recorder.current.stop();}
  async function start(){
    const policy=(document as Document & {featurePolicy?:{allowsFeature:(name:string)=>boolean}}).featurePolicy;
    if(policy&&!policy.allowsFeature("microphone")){setNeedsReload(true);setMessage("Reabra a Agenda para liberar o microfone nesta página.");return;}
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined"){setMessage("Seu navegador não permite gravar aqui. Digite ou use o ditado do teclado.");return;}
    setState("starting");setMessage("");
    try{
      const input=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!mounted.current){input.getTracks().forEach(t=>t.stop());return;}
      stream.current=input;
      const mime=["audio/webm;codecs=opus","audio/mp4","audio/ogg;codecs=opus"].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mime)throw new Error("Formato não suportado.");
      const writer=new MediaRecorder(input,{mimeType:mime});recorder.current=writer;
      const parts:Blob[]=[];
      writer.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
      writer.onerror=()=>{window.clearTimeout(timer.current);input.getTracks().forEach(t=>t.stop());if(mounted.current){setMessage("A gravação parou. Tente novamente.");setState("idle");}};
      writer.onstop=()=>{
        window.clearTimeout(timer.current);input.getTracks().forEach(t=>t.stop());
        if(!mounted.current)return;
        if(!parts.length){setMessage("Não consegui gravar. Tente falar novamente.");setState("idle");return;}
        const form=new FormData();form.set("audio",new Blob(parts,{type:writer.mimeType}),"agenda");void send(form);
      };
      writer.start();setState("recording");timer.current=window.setTimeout(stop,20_000);
    }catch{stream.current?.getTracks().forEach(t=>t.stop());setMessage("Não consegui abrir o microfone. Confira a permissão ou digite o comando.");setState("idle");}
  }
  async function confirmOutcome(e:FormEvent){
    e.preventDefault();if(!outcome)return;
    setState("working");setMessage("");
    try{
      const res=await authFetch("/api/admin/crm/agenda/voice/outcome",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirmed:true,contactId:outcome.contactId,protocol:outcome.protocol,count:Number(outcome.count)})});
      const data=await res.json();if(!res.ok)throw new Error(data.error||"Não consegui registrar.");
      setOutcome(null);setMessage(data.duplicate?"Esse resultado já constava no histórico do CRM.":"Resultado registrado no histórico do CRM. Nenhuma venda ou reclamação foi alterada.");
    }catch(e){setMessage(e instanceof Error?e.message:"Não consegui registrar.");}finally{setState("idle");}
  }
  function speak(){
    if (!("speechSynthesis" in window)||!message) return;
    window.speechSynthesis.cancel();
    const line=new SpeechSynthesisUtterance(message);
    line.lang="pt-BR";
    window.speechSynthesis.speak(line);
  }
  function submit(e:FormEvent){e.preventDefault();if(!command.trim())return;const form=new FormData();form.set("command",command.trim());void send(form);}
  return <section className={styles.voice} aria-label="Assistente da agenda">
    <button type="button" onClick={()=>void toggle()} disabled={state!=="idle"} aria-expanded={opened}><Sparkles size={17}/> Falar com a agenda</button>
    {opened&&<div>
      <p>Ex.: “Qual é meu próximo compromisso?” ou “Registre 36 impactos removidos para o cliente, no protocolo 1234”.</p>
      {!!(enabled?.openai||enabled?.muse)&&<form onSubmit={submit}>
        {enabled.openai&&enabled.muse&&<label>Assistente <select value={provider} onChange={e=>setProvider(e.target.value)} disabled={state!=="idle"}><option value="openai">GPT</option><option value="muse">Muse</option></select></label>}
        <label>Comando <input value={command} onChange={e=>setCommand(e.target.value)} maxLength={800} disabled={state!=="idle"}/></label>
        <button type="submit" disabled={!command.trim()||state!=="idle"}>Enviar comando</button>
        {enabled.openai&&<button type="button" onClick={state==="recording"?stop:()=>void start()} disabled={state==="starting"||state==="working"}>{state==="recording"?<Square size={16}/>:<Mic size={16}/>} {state==="recording"?"Parar e enviar":state==="starting"?"Abrindo microfone…":"Gravar comando"}</button>}
        <small>{provider==="muse"?"O texto é interpretado pelo Muse. ":"O texto é interpretado pela OpenAI. "}{enabled.openai?"O microfone só grava após seu toque; o áudio é enviado à OpenAI para transcrição. ":""}Compromissos e registros de atendimento exigem confirmação.</small>
      </form>}
      {outcome&&<form onSubmit={confirmOutcome} aria-label="Revisar resultado do atendimento">
        <strong>Resultado {outcome.client?"· "+outcome.client:""}</strong>
        <label>Cliente no CRM <select required value={outcome.contactId} onChange={e=>setOutcome({...outcome,contactId:e.target.value})} disabled={state!=="idle"}><option value="">Escolha o cliente</option>{contacts.map(c=><option key={c.id} value={c.id}>{[c.name,c.company_name].filter(Boolean).join(" · ")||c.id}</option>)}</select></label>
        <label>Protocolo <input required maxLength={64} value={outcome.protocol} onChange={e=>setOutcome({...outcome,protocol:e.target.value})} disabled={state!=="idle"}/></label>
        <label>Impactos removidos <input required type="number" min={1} max={10000} value={outcome.count} onChange={e=>setOutcome({...outcome,count:e.target.value})} disabled={state!=="idle"}/></label>
        <button type="submit" disabled={state!=="idle"}>Registrar resultado</button>
        <button type="button" onClick={()=>setOutcome(null)} disabled={state!=="idle"}>Descartar rascunho</button>
      </form>}
      {needsReload&&<button type="button" onClick={()=>window.location.reload()}>Reabrir a Agenda</button>}
      {message&&state==="idle"&&<button type="button" onClick={speak}>Ouvir resposta</button>}
      <p role="status">{state==="recording"?"Gravando…":state==="working"?"Interpretando comando…":message}</p>
    </div>}
  </section>;
}
