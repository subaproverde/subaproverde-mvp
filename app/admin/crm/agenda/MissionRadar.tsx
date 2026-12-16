"use client";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Crosshair, Orbit, ScanLine } from "lucide-react";
import styles from "./MissionRadar.module.css";
import { clock, pulseFor } from "./agenda3d-model";

type Mission = { id:string; title:string; due_at:string; status:string };
export default function MissionRadar<T extends Mission>({ items, nextId, now, onOpen }: { items:T[]; nextId?:string; now:Date; onOpen:(item:T)=>void }) {
  const [manual,setManual] = useState<string|null>(null);
  const [tick,setTick] = useState<number|null>(null);
  const gesture = useRef<number|null>(null);
  const selector = useRef<HTMLDivElement>(null);
  useEffect(()=>{const id=window.setInterval(()=>setTick(Date.now()),1000);return ()=>window.clearInterval(id);},[]);
  const current = tick ?? now.getTime();
  const next = items.find(i=>Date.parse(i.due_at)>=current) ?? items.find(i=>i.id===nextId);
  const fromManual = items.findIndex(i=>i.id===manual);
  const index = fromManual >= 0 ? fromManual : Math.max(0,items.findIndex(i=>i.id===next?.id));
  const nodes = items.slice(Math.max(0,index-3),Math.max(0,index-3)+7).map((mission,j,list) => {
    const absolute = Math.max(0,index-3)+j; const angle = (absolute-index)*2*Math.PI/Math.max(list.length,3)-Math.PI/2;
    return {mission, x:50+36*Math.cos(angle), y:50+36*Math.sin(angle)};
  });
  const item = items[index];
  function navigate(direction:number) {
    if(!items.length)return;
    const target=(index+direction+items.length)%items.length;
    const it=items[target]; setManual(it.id);
    const button=selector.current?.querySelector<HTMLElement>(`[data-index="${target}"]`);
    if(button && selector.current) selector.current.scrollTo({left:button.offsetLeft - selector.current.offsetLeft - 10,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  function moveOrbit(event:PointerEvent<HTMLDivElement>) {
    const node=event.currentTarget; const rect=node.getBoundingClientRect();
    node.style.setProperty("--mx", (event.clientX-rect.left)/rect.width*100+"%");
    node.style.setProperty("--my", (event.clientY-rect.top)/rect.height*100+"%");
    if(gesture.current!==null) node.style.setProperty("--drag", Math.max(-32,Math.min(32,(event.clientX-gesture.current)/3))+"deg");
  }
  function swipe(event:PointerEvent<HTMLDivElement>) {
    const initial=gesture.current; gesture.current=null;event.currentTarget.style.removeProperty("--drag");
    if(initial!==null&&Math.abs(event.clientX-initial)>34)navigate(event.clientX<initial?1:-1);
  }
  const due = item ? Date.parse(item.due_at) : current;
  const diff = Math.max(0,Math.ceil((due-current)/1000));
  const countdown = [Math.floor(diff/3600),Math.floor(diff/60)%60,diff%60].map(n=>String(n).padStart(2,"0")).join(":");
  const approach = !manual && item ? -Math.min(180,Math.max(0,Math.ceil((due-current)/60000))*6) : 0;
  const pulse=pulseFor(due,current,item?.status ?? "done");
  return <section className={styles.command} aria-label="Central holográfica">
    <div className={styles.bar}><span><Orbit size={17}/> CENTRAL HOLOGRÁFICA</span><span className={styles.sync}>● AO VIVO</span></div>
    <div className={styles.deck}>
      <div className={styles.portal} aria-label="Radar. Arraste para trocar de compromisso" onPointerDown={e=>{if(e.isPrimary&&e.button===0&&!(e.target as Element).closest("button")){gesture.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);}}} onPointerMove={moveOrbit} onPointerUp={swipe} onPointerCancel={e=>{gesture.current=null;e.currentTarget.style.removeProperty("--drag");}}>
        <div aria-hidden="true" className={styles.axes}/>
        <div aria-hidden="true" className={styles.orb} style={{"--hue":pulse.hue} as CSSProperties}><i/><i/><i/><b/><em/><Crosshair size={28}/></div>
        <div className={styles.orbitNodes} data-following={!manual&&!!item} style={{"--approach":approach+"deg"} as CSSProperties} aria-label="Compromissos no radar">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="36" fill="none" stroke="currentColor" strokeWidth=".35"/>{nodes.map(({mission,x,y})=><line key={mission.id} x1="50" y1="50" x2={x} y2={y} data-focused={mission.id===item?.id}/>)}</svg>
          {nodes.map(({mission,x,y})=><button key={mission.id} type="button" className={styles.node} style={{"--x":x+"%","--y":y+"%"} as CSSProperties} aria-pressed={mission.id===item?.id} aria-label={"Selecionar no radar: "+mission.title} onClick={()=>setManual(mission.id)}><span aria-hidden="true"/> {clock(new Date(mission.due_at))}</button>)}
        </div>
        <div className={styles.portalMeta}>{manual ? "EXPLORANDO · VOLTE PARA SEGUIR O RELÓGIO" : "ÓRBITA AO VIVO · TOQUE OU ARRASTE"}</div>
      </div>
      <div className={styles.readout} key={item?.id ?? "empty"} style={{"--hue":pulse.hue} as CSSProperties}>
        <span className={styles.sequence}><ScanLine size={15}/> {item?(item.id===next?.id?"PRÓXIMO COMPROMISSO":"SONDANDO A FILA"):"SEM COMPROMISSOS ABERTOS"}</span>
        <h3>{item?.title ?? "Radar em espera"}</h3>
        {item && <><div className={styles.countdown} aria-label={due<current?"Prazo passado":"Contagem regressiva"}>{due<current?"ATRASADO":countdown}</div><p>Horário marcado: {clock(new Date(due))}</p></>}
        <div className={styles.actions}>
          <button type="button" onClick={()=>navigate(-1)} disabled={items.length<2} aria-label="Compromisso anterior no radar"><ChevronLeft size={21}/></button>
          {item && <button type="button" onClick={()=>onOpen(item)}>Abrir compromisso</button>}
          <button type="button" onClick={()=>navigate(1)} disabled={items.length<2} aria-label="Próximo compromisso no radar"><ChevronRight size={21}/></button>
          {manual && <button type="button" onClick={()=>setManual(null)}>Voltar ao próximo</button>}
        </div>
      </div>
    </div>
    {!!items.length && <div className={styles.selector} ref={selector} aria-label="Explorar compromissos">
      {items.map((t,i)=><button key={t.id} type="button" data-index={i} aria-pressed={t.id===item?.id} onClick={()=>setManual(t.id)}>{clock(new Date(t.due_at))}<span>{t.title}</span></button>)}
    </div>}
  </section>;
}
