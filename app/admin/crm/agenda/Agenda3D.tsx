"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Archive, Box, Check, ChevronLeft, ChevronRight, Clock3, Radar } from "lucide-react";
import styles from "./Agenda3D.module.css";
import MissionRadar from "./MissionRadar";
import { pulseFor, localDate, clock, splitAgenda } from "./agenda3d-model";

type Item = { id: string; title: string; due_at: string; status: string; contact: { name: string; company_name: string } | null };
type Props<T> = { tasks: T[]; now: Date; onSelect: (task: T) => void; onComplete: (id: string) => Promise<void>; onCommitted: (id: string) => void };

export default function Agenda3D<T extends Item>({ tasks, now, onSelect, onComplete, onCommitted }: Props<T>) {
  const scene = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const archiveTitle = useRef<HTMLHeadingElement>(null);
  const autoFocusNext = useRef(false);
  const busy = useRef(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const { upcoming, completed } = useMemo(() => splitAgenda(tasks), [tasks]);
  const next = upcoming.find(t => Date.parse(t.due_at) >= now.getTime()) ?? upcoming[0];
  const nextId = next?.id;

  function focusNext() {
    const current = rail.current;
    const target = current?.querySelector<HTMLElement>('[data-next="true"]');
    if (current && target) {
      current.scrollTo({ left: target.offsetLeft - 16 });
      target.querySelector("button")?.focus({ preventScroll: true });
    } else { archiveTitle.current?.focus({ preventScroll: true }); }
  }
  useEffect(() => {
    if (!autoFocusNext.current || !landed) return;
    autoFocusNext.current = false;
    focusNext();
  }, [nextId, landed]);
  function move(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    const el = event.currentTarget;
    const bounds = el.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    el.style.setProperty("--rx", (0.5-y)*22+"deg");
    el.style.setProperty("--ry", (x-0.5)*30+"deg");
    el.style.setProperty("--mx", x*100+"%");
    el.style.setProperty("--my", y*100+"%");
  }
  function moveScene(event: PointerEvent<HTMLDivElement>) {
    const el=scene.current;
    if (!el) return;
    const box=el.getBoundingClientRect();
    el.style.setProperty("--scene-x",((event.clientX-box.left)/box.width-.5)*65+"px");
    el.style.setProperty("--scene-y",((event.clientY-box.top)/box.height-.5)*35+"px");
  }
  function reset(event: PointerEvent<HTMLElement>) {
    for (const prop of ["--rx","--ry","--mx","--my"]) event.currentTarget.style.removeProperty(prop);
  }
  function scroll(direction: number) {
    rail.current?.scrollBy({ left: Math.min(rail.current.clientWidth * .85, 600) * direction });
  }
  async function finish(task: T) {
    if (busy.current) return;
    busy.current = true;
    setSaving(task.id); setError(""); setNotice("");
    try {
      await onComplete(task.id);
      setLeaving(task.id);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await new Promise((resolve) => window.setTimeout(resolve, 420));
      }
      autoFocusNext.current = true;
      setLanded(task.id); onCommitted(task.id);
      setNotice(task.title + " movido para Concluídos.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível concluir. Tente novamente.");
    } finally {
      setLeaving(null); setSaving(null); busy.current = false;
    }
  }
  function card(task: T, archived: boolean) {
    const date = new Date(task.due_at);
    const pulse = pulseFor(date.getTime(), now.getTime(), task.status);
    const caption = task.contact?.name || task.contact?.company_name || "Operação interna";
    const minutes = Math.ceil((date.getTime()-now.getTime())/60_000);
    const timing = archived ? "No histórico" : minutes>0 ? (minutes>=60 ? Math.floor(minutes/60)+"h " : "")+minutes%60+" min restantes" : minutes<0 ? Math.abs(minutes)+" min de atraso" : "Neste minuto";
    return <article key={task.id} data-next={!archived && nextId === task.id} data-motion={leaving === task.id ? "flight" : archived && landed === task.id ? "landed" : !archived && landed && nextId === task.id ? "arrival" : undefined}
      className={styles.card} style={{"--hue":pulse.hue,"--power":pulse.power,"--lift":pulse.depth+"px"} as CSSProperties} onPointerMove={move} onPointerLeave={reset}>
      <div className={styles.surface}>
        <button type="button" className={styles.open} onClick={() => onSelect(task)}>
          <span className={styles.dateline}>{localDate(date)}<span>{pulse.tag}</span></span>
          <span className={styles.hour}>{clock(date)}</span><strong>{task.title}</strong><small>{caption}</small>
          <span className={styles.cardSignal}>{timing} <span>↗ Detalhes</span></span>
          <span className={styles.track} aria-hidden="true"><span /></span>
        </button>
        {!archived && <button type="button" className={styles.finish} disabled={saving !== null} onClick={() => void finish(task)} aria-label={"Concluir " + task.title}><Check size={17}/> {saving === task.id ? "Concluindo…" : "Concluir"}</button>}
      </div>
    </article>;
  }

  return <section className={styles.control} aria-label="Agenda 3D">
    <header className={styles.hud}>
      <div><span className={styles.kicker}><Radar size={16}/> VISÃO 3D</span><h2>Radar de compromissos</h2><p>O vermelho se intensifica nos últimos 120 minutos.</p></div>
      <button className={styles.jump} type="button" disabled={!next} onClick={focusNext}><Clock3 size={16}/> Ir ao próximo</button>
    </header>
    <MissionRadar<T> items={upcoming} nextId={nextId} now={now} onOpen={onSelect} />
    <div className={styles.scene} ref={scene} onPointerMove={moveScene} onPointerLeave={e=>{e.currentTarget.style.removeProperty("--scene-x");e.currentTarget.style.removeProperty("--scene-y");}}>
      <div className={styles.floor} aria-hidden="true" />
      <div className={styles.horizon} aria-hidden="true" />
      <div className={styles.now}><span/> AGORA · <time suppressHydrationWarning>{clock(now)}</time> <strong className={styles.sceneSummary}>{upcoming.length ? upcoming.length+" em aberto" : "Sem compromissos em aberto"}</strong></div>
      {upcoming.length ? <div ref={rail} className={styles.rail} tabIndex={0} role="region" aria-label="Compromissos abertos. Deslize para navegar">
        {upcoming.map(task => card(task,false))}
      </div> : <div className={styles.empty}><Box size={34}/><strong>Nenhum compromisso em aberto</strong><span>Use a barra acima para navegar ou criar um compromisso.</span></div>}
    </div>
    {upcoming.length > 0 && <div className={styles.footer}><span>Deslize ou use as setas para navegar</span><div><button type="button" onClick={() => scroll(-1)} aria-label="Voltar na linha do tempo"><ChevronLeft size={20}/></button><button type="button" onClick={() => scroll(1)} aria-label="Avançar na linha do tempo"><ChevronRight size={20}/></button></div></div>}
    <div className={styles.archive}>
      <h3 ref={archiveTitle} tabIndex={-1}><Archive size={18}/> Concluídos <span>{completed.length}</span></h3>
      <div role="status" className={styles.notice}>{notice}</div>
      {completed.length ? <div className={styles.archiveRail} tabIndex={0} role="region" aria-label="Histórico de concluídos">{completed.map(task => card(task,true))}</div> : <p>Nenhum compromisso concluído neste período.</p>}
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>;
}
