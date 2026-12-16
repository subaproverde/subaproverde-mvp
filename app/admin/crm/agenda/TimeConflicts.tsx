"use client";
import { useEffect,useId,useMemo,useState,type CSSProperties } from "react";
import { AlertTriangle, CalendarDays, Clock3 } from "lucide-react";
import { clock } from "./agenda3d-model";
import { dayKey,timeGrid,SLOT,MINUTE,type AgendaEntry } from "./agenda-extras-model";
import styles from "./AgendaExtras.module.css";
const labelTime=(value:number)=>clock(new Date(value));
export default function TimeConflicts<T extends AgendaEntry>({ items, day, now, onOpen, onPickDay }: {items:T[];day:Date;now:Date;onOpen:(item:T)=>void;onPickDay:(day:Date)=>void}){
 const labelId=useId();const [minute,setMinute]=useState<number|null>(null);const [tick,setTick]=useState<number|null>(null);
 useEffect(()=>{const timer=window.setInterval(()=>setTick(Date.now()),1000);return ()=>window.clearInterval(timer);},[]);
 const key=dayKey(day);
 const {blocks,lanes,free,from,end}=useMemo(()=>timeGrid(items,key,now.getTime()),[items,key,now]);
 const current=tick ?? now.getTime();
 const isToday=dayKey(new Date(current))===key;
 const at=minute===null?(isToday?current:from+480*MINUTE):from+minute*MINUTE;
 const conflicts=blocks.filter(b=>b.conflict);
 const here=blocks.filter(b=>b.start<=at&&b.start+SLOT>at);
 const pct=(n:number)=>Math.min(100,Math.max(0,(n-from)/(end-from)*100))+"%";
 return <section className={styles.timeline} aria-labelledby={labelId}>
  <header><div className={styles.tag}><CalendarDays size={16}/> AGENDA EM TEMPO REAL</div><h2 id={labelId}>Linha do tempo do dia</h2><p>{new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"full"}).format(new Date(key+"T12:00:00-03:00"))} · duração estimada: 30 min por item.</p></header>
  <label className={styles.date}>Dia da linha do tempo <input aria-label="Dia da linha do tempo" type="date" value={key} onChange={e=>{if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) onPickDay(new Date(e.target.value+"T12:00:00-03:00"));setMinute(null);}} /></label>
  <label className={styles.slider}>Explorar horário <output>{labelTime(at)}{isToday&&minute===null?" · Agora":""}</output><input aria-label="Explorar horário" type="range" min={0} max={1439} step={1} value={Math.max(0,Math.min(1439,Math.floor((at-from)/MINUTE)))} onChange={e=>setMinute(Number(e.target.value))}/></label>
  {isToday&&minute!==null&&<button className={styles.backLive} type="button" onClick={()=>setMinute(null)}>Voltar ao agora</button>}
  <div className={styles.trackScroll}><div className={styles.track} style={{"--lanes":Math.min(lanes,4)} as CSSProperties}>
   {[0,4,8,12,16,20].map(h=><span key={h} className={styles.tick} style={{left:(h/24*100)+"%"}}>{String(h).padStart(2,"0")}h</span>)}
   {isToday&&<span className={styles.liveCursor} aria-hidden="true" style={{left:pct(current)}}><b>AGORA</b></span>}
   {(!isToday||minute!==null)&&<i aria-hidden="true" className={styles.cursor} style={{left:pct(at)}}/>}
   {free!==null&&<i aria-hidden="true" className={styles.gap} style={{left:pct(free),width:(SLOT/(end-from)*100)+"%"}}/>}
   {blocks.filter(b=>b.lane<4).map(b=><button type="button" key={b.item.id} data-conflict={b.conflict} className={styles.period} title={b.item.title} aria-label={labelTime(b.start)+" "+b.item.title} onClick={()=>onOpen(b.item)} style={{left:pct(b.start),width:(Math.max(0,Math.min(end,b.start+SLOT)-Math.max(from,b.start))/(end-from)*100)+"%",top:(23+b.lane*27)+"px"}}/>)}
  </div></div>
  <p className={styles.findings}>{here.length?here.map(b=>b.item.title).join(" · "):"Sem compromisso neste horário na Agenda Comercial."}</p>
  {!!conflicts.length&&<div className={styles.conflicts}><strong><AlertTriangle size={17}/> Possível conflito</strong><ul>{conflicts.map(b=><li key={b.item.id}><button type="button" onClick={()=>onOpen(b.item)}>{labelTime(b.start)} · {b.item.title}</button></li>)}</ul></div>}
  <div className={styles.suggest}><Clock3 size={17}/>{free!==null?<><strong>Sugestão na agenda: {labelTime(free)}–{labelTime(free+SLOT)}</strong><button type="button" onClick={()=>setMinute((free-from)/MINUTE)}>Mostrar na linha do tempo</button></>:<span>Sem janela de 30 min restante entre 08h e 18h neste dia.</span>}</div>
 </section>;
}
