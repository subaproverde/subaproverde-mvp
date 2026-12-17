"use client";

import {useEffect,useRef,useState} from "react";
import type {FormEvent} from "react";
import {authFetch} from "@/lib/authFetch";
import {parseIdea,type Lane} from "./idea-command";
import s from "./board.module.css";
import RealtimeIdeas from "./RealtimeIdeas";
import Synapses,{shortTitle,type Idea,type MapData} from "./Synapses";
type Speech={lang:string;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onend:(()=>void)|null;onerror:(()=>void)|null;start():void;abort():void};
const lanes=[["personal","Pessoal","Só você vê"],["suba","Suba Pro Verde","Ideias para a empresa"]] as const;
export default function Board(){
const [ideas,update]=useState<Idea[]>([]),[body,draft]=useState(""),[lane,dest]=useState<Lane|null>(null),[info,note]=useState(""),[error,fail]=useState(""),[busy,pending]=useState(false),[waiting,wait]=useState(true),[listen,setListen]=useState(false),[consent,allow]=useState(false),[selected,select]=useState<Idea|null>(null);
const [liveVoice,setLiveVoice]=useState(false);
const [motion,setMotion]=useState<"system"|"on"|"off">("system");
const [systemReduced,setSystemReduced]=useState(false);
useEffect(()=>{const m=window.matchMedia("(prefers-reduced-motion: reduce)"); const sync=()=>setSystemReduced(m.matches);sync();m.addEventListener("change",sync);try{const old=window.localStorage.getItem("spv-ideas-motion");if(old==="on"||old==="off")setMotion(old);}catch{}return()=>m.removeEventListener("change",sync);},[]);
const moving=motion==="on"||(motion==="system"&&!systemReduced);
function toggleMotion(){const next=moving?"off":"on";setMotion(next);try{window.localStorage.setItem("spv-ideas-motion",next);}catch{}}
const mic=useRef<Speech|null>(null), dialog=useRef<HTMLDialogElement>(null), lock=useRef(false), write=useRef<{key:string;id:string}|null>(null);
useEffect(()=>{const a=new AbortController();void authFetch("/api/admin/crm/ideas",{signal:a.signal,cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);if(!a.signal.aborted)update(old=>[...old,...d.ideas.filter((i:Idea)=>!old.some(x=>x.id===i.id))]);}).catch(e=>{if(!a.signal.aborted)fail(e.message||"Não consegui abrir suas ideias.");}).finally(()=>{if(!a.signal.aborted)wait(false);});return()=>{a.abort();if(mic.current){mic.current.onresult=null;mic.current.onend=null;mic.current.onerror=null;mic.current.abort();}};},[]);
useEffect(()=>{if(selected&&!dialog.current?.open)dialog.current?.showModal();},[selected]);
async function save(text:string, target:Lane){if(lock.current||!text.trim())return;lock.current=true;pending(true);fail("");note("");try{const key=JSON.stringify([target,text]);if(write.current?.key!==key)write.current={key,id:crypto.randomUUID()};const r=await authFetch("/api/admin/crm/ideas",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:write.current.id,body:text,lane:target})});const d=await r.json();if(!r.ok)throw Error(d.error);update(old=>[d.idea,...old.filter(x=>x.id!==d.idea.id)]);draft("");dest(null);write.current=null;note(target==="personal"?"Ideia salva no Pessoal.":"Ideia salva na Suba Pro Verde.");}catch(e){fail(e instanceof Error?e.message:"Não consegui salvar a ideia.");}finally{pending(false);lock.current=false;}}
function submit(e:FormEvent){e.preventDefault();if(lane)void save(body,lane);else note("Onde você quer guardar essa ideia?");}
function start(){const w=window as unknown as {SpeechRecognition?:new()=>Speech;webkitSpeechRecognition?:new()=>Speech};const C=w.SpeechRecognition||w.webkitSpeechRecognition;if(!C){note("O navegador não oferece ditado aqui. Use o microfone do teclado ou digite.");return;}const m=new C();mic.current=m;m.lang="pt-BR";m.onresult=e=>{const i=parseIdea(e.results[0]?.[0]?.transcript||"");draft(i.body);dest(i.lane);if(i.body&&i.lane)void save(i.body,i.lane);else note(i.body?"Onde você quer guardar essa ideia?":"Não ouvi a ideia. Tente de novo ou digite.");};m.onerror=()=>note("O ditado não respondeu. Confira a permissão do microfone ou digite.");m.onend=()=>{mic.current=null;setListen(false);};try{m.start();setListen(true);note("Ouvindo: diga “Dot, anota no Pessoal…” ou “Dot, anota na Suba Pro Verde…”");}catch{mic.current=null;note("O navegador não iniciou o ditado.");}}
const [personalAI,allowPersonal]=useState(false);
const subaStamp=ideas.filter(i=>i.lane==="suba").slice(0,24).map(i=>i.id).join(",");
const personalStamp=ideas.filter(i=>i.lane==="personal").slice(0,24).map(i=>i.id).join(",");
const subaMap=useIdeaMap("suba",subaStamp);
const personalMap=useIdeaMap("personal",personalAI?personalStamp:"");
const activeMap=selected?.lane==="personal"?personalMap.data:subaMap.data;
const activeCard=activeMap?.cards.find(c=>c.id===selected?.id);
const connections=activeMap?.links.filter(l=>l.from===selected?.id||l.to===selected?.id)??[];
return <main className={s.board} data-theme="synapse" data-motion={motion}><div className={s.scene} aria-hidden="true"/><div className={s.stage}><a href="/admin/crm/agenda?view=3d">← Agenda Comercial</a><header><small>✦ MAPA DE IDEIAS</small><h1>Balão de Ideias</h1><p>Guarde o que passa pela cabeça. Veja o que se conecta.</p><div className={s.settings}><button type="button" aria-pressed={moving} onClick={toggleMotion}>{moving?"Pausar movimento":"Ativar movimento"}</button></div></header>
<form className={s.capture} onSubmit={submit}><label htmlFor="idea-enter">O que você quer anotar?</label><textarea id="idea-enter" rows={2} maxLength={1600} disabled={busy||listen} value={body} onChange={e=>draft(e.target.value)} placeholder="Ex.: criar um guia de expedição de fim de ano"/>
<div className={s.controls}>{lanes.map(([id,label])=><button type="button" key={id} disabled={busy||listen} aria-pressed={lane===id} onClick={()=>dest(id)}>{label}</button>)}<button type="button" disabled={busy||liveVoice} onClick={()=>{if(listen)mic.current?.abort();else allow(true);}}>{listen?"Parar de ouvir":"🎙 Ditar ideia"}</button><button className={s.add} disabled={busy||listen||!body.trim()}>{busy?"Salvando…":"＋ Soltar balão"}</button></div>
{consent&&!listen?<div className={s.notice}>O navegador pode processar a fala no serviço de ditado. A Suba salva só o texto. <button type="button" disabled={busy||liveVoice} onClick={()=>{allow(false);start();}}>Iniciar microfone</button> <button type="button" onClick={()=>allow(false)}>Fechar</button></div>:null}
{info?<p role="status" className={s.notice}>{info}</p>:null}{error?<p role="alert" className={s.error}>{error}</p>:null}</form>
<RealtimeIdeas disabled={listen||busy} onRunning={setLiveVoice} onSaved={idea=>{update(old=>[idea,...old.filter(x=>x.id!==idea.id)]);note(idea.lane==="personal"?"Ideia salva no Pessoal.":"Ideia salva na Suba Pro Verde.");}}/>
<div className={s.lanes}>{lanes.map(([id,label,subtitle])=>{
  const items=ideas.filter(i=>i.lane===id);
  const maps=id==="personal"?personalMap:subaMap;
  return <section className={s.lane} data-lane={id} key={id} aria-label={label}>
    <header><h2>{id==="personal"?"◈":"✦"} {label}</h2><small>{subtitle}</small><span className={s.count} aria-label={items.length+" ideias"}>{String(items.length).padStart(2,"0")}</span></header>
    {items.length?<><div className={s.mapStatus}>
      {id==="personal"&&!personalAI?<><button type="button" onClick={()=>allowPersonal(true)}>Organizar Pessoal com IA</button><small>Envia as ideias deste espaço à IA para organizar.</small></>:null}
      {maps.loading?<small role="status">Organizando títulos, tópicos e conexões…</small>:null}
      {maps.error?<><small role="status">{maps.error}</small><button type="button" onClick={maps.retry}>Tentar novamente</button></>:null}
      {!maps.loading&&maps.data?<small>{maps.data.links.length?maps.data.links.length+" conexões por assunto":"Nenhuma conexão relevante encontrada."}{items.length>24?" IA aplicada às 24 ideias mais recentes.":""}</small>:null}
    </div><Synapses items={items} map={maps.data} select={select}/></>:<p className={s.empty}>{waiting?"Carregando…":"O primeiro balão começa com uma ideia."}</p>}
  </section>;
})}</div></div>
<dialog ref={dialog} aria-label="Ideia completa" className={s.dialog} onClose={()=>select(null)} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>{selected?<article>
<header><b>{selected.lane==="personal"?"Pessoal":"Suba Pro Verde"}</b><button type="button" autoFocus onClick={()=>dialog.current?.close()} aria-label="Fechar ideia">×</button></header>
<h2>{activeCard?.title??shortTitle(selected.body)}</h2>
{activeCard?<><p>{activeCard.summary}</p>{activeCard.steps.length>0?<><h3>Tópicos práticos</h3><ul>{activeCard.steps.map((step,n)=><li key={n}>{step}</li>)}</ul></>:null}</>:null}
{connections.length>0?<><h3>Ideias conectadas</h3><ul className={s.related}>{connections.map(l=>{
  const other=ideas.find(i=>i.id===(l.from===selected.id?l.to:l.from)&&i.lane===selected.lane);
  if(!other)return null;
  return <li key={other.id}><button type="button" onClick={()=>select(other)}>{activeMap?.cards.find(c=>c.id===other.id)?.title??shortTitle(other.body)}</button><small>{l.why}</small></li>;
})}</ul></>:null}
{activeCard?<details><summary>Ver anotação original</summary><p>{selected.body}</p></details>:<p>{selected.body}</p>}
</article>:null}</dialog></main>;
}

function useIdeaMap(lane:Lane,stamp:string){
  const [data,setData]=useState<MapData>(),[loading,setLoading]=useState(false),[error,setError]=useState(""),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!stamp)return;
    const controller=new AbortController();
    setLoading(true);setError("");
    void authFetch("/api/admin/crm/ideas/organize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({lane}),signal:controller.signal})
      .then(async response=>{const value=await response.json();if(!response.ok)throw new Error(value.error);if(!controller.signal.aborted)setData(value);})
      .catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Não consegui organizar as ideias.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[lane,stamp,attempt]);
  return {data,loading,error,retry:()=>setAttempt(x=>x+1)};
}
