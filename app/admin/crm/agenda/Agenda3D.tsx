"use client";

import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Box, ChevronLeft, ChevronRight, Clock3, Radar } from "lucide-react";
import styles from "./Agenda3D.module.css";
import { pulseFor, localDate, clock } from "./agenda3d-model";

type Item = { id: string; title: string; due_at: string; status: string; contact: { name: string; company_name: string } | null };

export default function Agenda3D<T extends Item>({ tasks, now, onSelect }: { tasks: T[]; now: Date; onSelect: (task: T) => void }) {
  const rail = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const items = useMemo(() => tasks.filter(t => t.status !== "cancelled" && Number.isFinite(Date.parse(t.due_at))).sort((a,b) => Date.parse(a.due_at)-Date.parse(b.due_at)), [tasks]);
  const next = items.find(t => t.status !== "done" && Date.parse(t.due_at) >= now.getTime());
  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    setTilt({ x: ((event.clientY-bounds.top)/bounds.height-.5)*-9, y: ((event.clientX-bounds.left)/bounds.width-.5)*13 });
  }
  function scroll(direction: number) { rail.current?.scrollBy({ left: Math.min(rail.current.clientWidth * .85, 600) * direction }); }
  function jump() {
    const current = rail.current;
    const target = current?.querySelector<HTMLElement>('[data-next="true"]');
    if (current && target) current.scrollTo({ left: target.offsetLeft - 16 });
  }

  return <section className={styles.control} aria-label="Agenda 3D">
    <header className={styles.hud}>
      <div><span className={styles.kicker}><Radar size={16}/> VISÃO 3D</span><h2>Radar de compromissos</h2><p>O vermelho se intensifica nos últimos 120 minutos.</p></div>
      <button className={styles.jump} type="button" disabled={!next} onClick={jump}><Clock3 size={16}/> Ir ao próximo</button>
    </header>
    <div className={styles.scene} style={{"--rx":tilt.x+"deg","--ry":tilt.y+"deg"} as CSSProperties} onPointerMove={move} onPointerLeave={() => setTilt({x:0,y:0})}>
      <div className={styles.floor} aria-hidden="true" />
      <div className={styles.horizon} aria-hidden="true" />
      <div className={styles.now}><span/> AGORA · {clock(now)}</div>
      {items.length ? <div ref={rail} className={styles.rail} tabIndex={0} role="region" aria-label="Linha do tempo. Deslize para navegar">
        {items.map(task => {
          const date = new Date(task.due_at);
          const pulse = pulseFor(date.getTime(), now.getTime(), task.status);
          const caption = task.contact?.name || task.contact?.company_name || "Operação interna";
          return <button key={task.id} type="button" data-next={next?.id === task.id} className={styles.card} style={{"--hue":pulse.hue,"--power":pulse.power,"--lift":pulse.depth+"px"} as CSSProperties} onClick={() => onSelect(task)}>
            <span className={styles.surface}><span className={styles.dateline}>{localDate(date)}<span>{pulse.tag}</span></span>
            <span className={styles.hour}>{clock(date)}</span><strong>{task.title}</strong><small>{caption}</small>
            <span className={styles.track} aria-hidden="true"><span /></span></span>
          </button>;
        })}
      </div> : <div className={styles.empty}><Box size={34}/><strong>Nenhum compromisso neste período</strong><span>Escolha outro dia, semana ou mês na barra acima.</span></div>}
    </div>
    {items.length > 0 && <footer className={styles.footer}><span>Deslize ou use as setas para navegar</span><div><button type="button" onClick={() => scroll(-1)} aria-label="Voltar na linha do tempo"><ChevronLeft size={20}/></button><button type="button" onClick={() => scroll(1)} aria-label="Avançar na linha do tempo"><ChevronRight size={20}/></button></div></footer>}
  </section>;
}
