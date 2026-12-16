"use client";
import { useEffect,useId,useState } from "react";
import Link from "next/link";
import { BellRing, CalendarClock, Check, Clock3, ExternalLink, X } from "lucide-react";
import { clock } from "./agenda3d-model";
import { chooseReminder, reminderKey, saveDecision, whatsAppPhone, isOpen, type AgendaEntry,type Decisions } from "./agenda-extras-model";
import styles from "./AgendaExtras.module.css";
const STORE="spv.agenda.readiness.v1";
function readState():Decisions{
 try{const d=JSON.parse(localStorage.getItem(STORE)||"{}");return Object.fromEntries(Object.entries(d).filter((entry):entry is [string, Decisions[string]]=>{const x=entry[1] as Decisions[string];return !!x&&["dismissed","snoozed"].includes(x.kind)&&Number.isFinite(x.until)&&Number.isFinite(x.expires);}));}
 catch{return {};}
}
export default function AttendanceReady<T extends AgendaEntry>({ items, now, blocked, onOpen }: {items:T[];now:Date;blocked:boolean;onOpen:(item:T)=>void}){
 const [decisions,setDecisions]=useState<Decisions|null>(null);
 const [active,setActive]=useState<string|null>(null);
 const aid=useId();
 useEffect(()=>{const initialize=window.setTimeout(()=>setDecisions(readState()),0);const sync=(e:StorageEvent)=>{if(e.key===STORE)setDecisions(readState());};window.addEventListener("storage",sync);return()=>{window.clearTimeout(initialize);window.removeEventListener("storage",sync);};},[]);
 const selected=items.find(i=>reminderKey(i)===active&&isOpen(i));
 const pending=!blocked&&!selected&&decisions!==null?chooseReminder(items,now.getTime(),decisions):undefined;
 function resolve(item:T,action:"ready"|"snooze"|"dismiss"){
  const next=saveDecision(decisions??{},item,Date.now(),action==="snooze");setDecisions(next);
  try{localStorage.setItem(STORE,JSON.stringify(next));}catch{}
  if(action==="ready")setActive(reminderKey(item));
 }
 const phone=whatsAppPhone(selected?.contact?.phone);
 return <>
  {pending && <aside className={styles.alert} aria-labelledby={aid}>
   <div className={styles.signal}><BellRing size={20}/></div>
   <div><div className={styles.tag}>PRÉ-ATENDIMENTO · {clock(new Date(pending.due_at))}</div><h2 id={aid}>Pronto para atender?</h2><p>{pending.title} · {Math.max(0,Math.ceil((Date.parse(pending.due_at)-now.getTime())/60000)) || "Agora"}{Date.parse(pending.due_at)>now.getTime()?" min":""}</p></div>
   <div className={styles.actions}><button type="button" className={styles.primary} onClick={()=>resolve(pending,"ready")}><Check size={17}/> Estou pronto</button><button type="button" onClick={()=>resolve(pending,"snooze")}><Clock3 size={16}/> Adiar 5 min</button><button type="button" onClick={()=>resolve(pending,"dismiss")}>Dispensar aviso</button></div>
  </aside>}
  {selected && <aside className={styles.ready} aria-label="Modo Atendimento">
   <button className={styles.close} type="button" aria-label="Sair do modo atendimento" onClick={()=>setActive(null)}><X size={18}/></button>
   <div className={styles.tag}><CalendarClock size={17}/> MODO ATENDIMENTO · {clock(new Date(selected.due_at))}</div>
   <h2>{selected.title}</h2><p>{selected.contact?.name||selected.contact?.company_name||"Sem cliente vinculado"}</p>
   {!!selected.description&&<p className={styles.description}>{selected.description}</p>}
   <div className={styles.actions}>
    <button type="button" onClick={()=>onOpen(selected)}>Abrir detalhes</button>
    {phone && <a href={"https://wa.me/"+phone} target="_blank" rel="noreferrer"><ExternalLink size={16}/> WhatsApp</a>}
    {selected.task_type==="appointment"&&<Link className={styles.primary} href={"/admin/atendimento?taskId="+encodeURIComponent(selected.id)}>Abrir estação de atendimento</Link>}
   </div>
  </aside>}
 </>;
}
