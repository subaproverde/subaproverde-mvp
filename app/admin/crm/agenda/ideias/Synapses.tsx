"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import type {CSSProperties,PointerEvent} from "react";
import type {Lane} from "./idea-command";
import s from "./board.module.css";

export type Idea={id:string;lane:Lane;body:string;created_at?:string};
export type Card={id:string;title:string;summary:string;steps:string[]};
export type MapData={cards:Card[];links:{from:string;to:string;why:string}[]};
export function shortTitle(body:string){
  const first=body.trim().split(/\n/)[0] || "Sem título";
  return first.length<=56?first:first.slice(0,56).replace(/\s+\S*$/,"")+"…";
}
function Neuron({id,heart=false}:{id:string;heart?:boolean}){
  const seed=Array.from(id).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),17)>>>0;
  const rnd=(n:number)=>((Math.imul(seed^(n+1),2654435761)>>>0)%997)/997;
  const count=heart?12:6+Math.floor(rnd(0)*3);
  const point=(r:number,a:number)=>[Math.cos(a)*r,Math.sin(a)*r].map(x=>x.toFixed(1)).join(" ");
  const branches=Array.from({length:count},(_,i)=>{
    const angle=(i/count)*Math.PI*2+rnd(i*9+1)*.43;
    const radius=37+rnd(i*9+2)*22;
    const skew=(rnd(i*9+3)-.5)*.55;
    const fork=radius*.60;
    const sign=i%2?1:-1;
    const origin=point(6,angle-.1);
    const joint=point(fork,angle+skew*.6);
    return {origin,trunk:`M ${origin} C ${point(15,angle-.15)} ${point(fork*.88,angle+skew)} ${joint} S ${point(radius*.87,angle+skew*.30)} ${point(radius,angle+skew*.68)}`,
      split:`M ${joint} Q ${point(radius*.72,angle+skew+sign*.15)} ${point(radius*.93,angle+skew+sign*.38)} M ${point(radius*.78,angle+skew+sign*.22)} Q ${point(radius*.89,angle+skew+sign*.48)} ${point(radius*.96,angle+skew+sign*.56)}`,
      filament:`M ${point(radius*.78,angle+skew*.47)} Q ${point(radius*.91,angle+skew-sign*.12)} ${point(radius*1.06,angle+skew-sign*.13)}`};
  });
  const soma=branches.map((_,i)=>{
    const a=i/count*Math.PI*2;
    return `${i===0?"M":"L"} ${point(9+rnd(i+91)*4,a)} L ${point(5.8+rnd(i+101)*3.6,a+Math.PI/count)}`;
  }).join(" ")+" Z";
  return <svg className={s.neuronArt} aria-hidden="true" viewBox="-67 -67 134 134">
    {branches.map((b,i)=><g className={s.dendrite} key={i} style={{"--branch-delay":`${-i*.49}s`,"--branch-time":`${3.1+i%4*.59}s`,"--branch-swing":`${i%2?7:-8}deg`} as CSSProperties}>
      <path d={b.trunk}/><path d={b.split}/><path d={b.filament}/><path className={s.branchSpark} d={b.trunk} pathLength="100"/>
    </g>)}
    <path className={s.soma} d={soma}/>
    <path className={s.somaLight} d="M -4 2 Q -6 -1 -2 -4 Q 1 -6 4 -2 Q 6 1 2 4 Q -2 6 -4 2 Z"/>
  </svg>;
}

type Point={x:number;y:number;z:number};
type Screen={x:number;y:number};
type Bezier=[Screen,Screen,Screen,Screen];
function onWire([a,b,c,d]:Bezier,t:number){
  const u=1-t;
  return {x:u*u*u*a.x+3*u*u*t*b.x+3*u*t*t*c.x+t*t*t*d.x,y:u*u*u*a.y+3*u*u*t*b.y+3*u*t*t*c.y+t*t*t*d.y};
}
function destinationGlow(phase:number){
  const progress=phase-.86;
  return progress>=0&&progress<.14?Math.sin(progress/.14*Math.PI):0;
}

const origin:Point={x:0,y:0,z:0};
const tau=Math.PI*2;
function mix(a:Point,b:Point,t:number):Point{return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};}
function project(p:Point,yaw:number,pitch:number,w:number,h:number,zoom:number){
  const x=p.x*Math.cos(yaw)+p.z*Math.sin(yaw);
  const z=p.z*Math.cos(yaw)-p.x*Math.sin(yaw);
  const y=p.y*Math.cos(pitch)-z*Math.sin(pitch);
  const depth=p.y*Math.sin(pitch)+z*Math.cos(pitch);
  const perspective=3.9/(3.9-depth);
  return {x:w/2+x*w*.35*perspective*zoom,y:h/2+y*h*.31*perspective*zoom,z:depth,scale:perspective};
}
const weave=Array.from({length:28},(_,i)=>{
  const y=1-(i+.5)/14,a=i*2.399963,r=Math.sqrt(1-y*y)*(.63+(i%5)*.083);
  return {x:Math.cos(a)*r,y:y*.77,z:Math.sin(a)*r};
});
const neighbors=weave.flatMap((a,i)=>weave.slice(i+1).map((b,k)=>({a,b,key:i+":"+(i+k+1),distance:Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)}))
  .filter(x=>x.distance<.51).sort((a,b)=>a.distance-b.distance).slice(0,3));
const start={yaw:.24,pitch:-.19,zoom:1};
export default function Synapses({items,maps,select,moving,open,toggleMotion}:{items:Idea[];maps:(MapData|undefined)[];select:(idea:Idea)=>void;moving:boolean;open:boolean;toggleMotion:()=>void}){
  const [active,setActive]=useState<string|null>(null);
  const [camera,setCamera]=useState(start);
  const [time,setTime]=useState(0);
  const [{w,h},setSize]=useState({w:800,h:570});
  const [isDragging,setDragging]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const field=useRef<HTMLDivElement>(null);
  const drag=useRef<{id:number;x:number;y:number;base:typeof start;dragged:boolean}|null>(null);
  const ghost=useRef(0);
  useEffect(()=>{
    const el=field.current;if(!el)return;
    const observer=new ResizeObserver(([entry])=>{const {width,height}=entry.contentRect;if(width&&height)setSize({w:width,h:height});});
    observer.observe(el);return ()=>observer.disconnect();
  },[items.length>0]);
  useEffect(()=>{
    if(!moving||open||isDragging||!items.length||items.length>65)return;
    let frame=0,prior=0,last=0;
    const tick=(time:number)=>{if(!prior)prior=time;if(time-last>=34){const dt=Math.min(100,time-prior);setTime(a=>a+dt*.001);prior=time;last=time;}frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(frame);
  },[moving,open,isDragging,items.length]);
  const cards=new Map(maps.flatMap(x=>x?.cards??[]).map(c=>[c.id,c]));
  const links=maps.flatMap(x=>x?.links??[]);
  const list=useMemo(()=>[...items].sort((a,b)=>a.created_at===b.created_at?a.id.localeCompare(b.id):(b.created_at??"").localeCompare(a.created_at??"")), [items]);
  const anchors=useMemo(()=>new Map(list.map((i,k)=>{
    const t=k/list.length,a=-Math.PI*.87+t*tau;
    const layer=k%2?.85:1;
    const p={x:Math.cos(a)*layer,y:Math.sin(a)*(.83+k%3*.09),z:Math.cos(k*1.97+.3)*(.53+k%3*.16)};
    return [i.id,p];
  })),[list]);
  const points=new Map(list.map((i,k)=>{
    const p=anchors.get(i.id)!;
    if(!moving)return [i.id,p];
    const phase=k*1.79;
    return [i.id,{x:p.x+.066*Math.sin(time*1.22+phase),y:p.y+.089*Math.sin(time*1.48+phase),z:p.z+.13*Math.sin(time*.97+phase)}];
  }));
  const hubPoint=moving?{x:.036*Math.sin(time*.78),y:.061*Math.sin(time*1.12),z:.11*Math.sin(time*.84)}:origin;
  const orbit=moving?time*.102:0;
  const P=(p:Point)=>project(p,camera.yaw+orbit,camera.pitch,w,h,camera.zoom);
  const hub=P(hubPoint);
  const screenXY=(p:Screen)=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  const controls=(a:Point,b:Point,key:number,strength=.20):Bezier=>{
    const u=mix(a,b,.31),v=mix(a,b,.72),s=key%2?1:-1;
    return [P(a),P({x:u.x-b.y*strength*s,y:u.y+b.x*strength*s,z:u.z+.23*s}),P({x:v.x+b.y*.13*s,y:v.y-b.x*.17*s,z:v.z-.20*s}),P(b)];
  };
  const curve=(a:Point,b:Point,key:number,strength=.20)=>{
    const p=controls(a,b,key,strength).map(screenXY);
    return `M ${p[0]} C ${p[1]} ${p[2]} ${p[3]}`;
  };
  const trunkById=new Map(list.map((idea,k)=>[idea.id,controls(hubPoint,points.get(idea.id)!,k)]));
  // These particles illustrate energy, not actual data or inferred relationships.
  const pulses=moving?["personal","suba"].flatMap(lane=>{
    const group=list.filter(i=>i.lane===lane).slice(0,8);
    return group.map((from,k)=>{
      const to=group[(k+1)%group.length];
      const down=trunkById.get(from.id)!,up=trunkById.get(to.id)!;
      const phase=(time/(2.9+(k%3)*.37)+k*.275+(lane==="personal"?.34:0))%1;
      const F=(p:number)=>p<.5?onWire(down,1-p*2):onWire(up,(p-.5)*2);
      const t=Math.min(1,phase/.86);
      const isMoving=phase<.86;
      const track=Array.from({length:7},(_,i)=>F(Math.max(0,t-i*.012)));
      return {key:from.id,lane,to,phase,track,isMoving};
    });
  }):[];
  const glowById=new Map<string,number>();
  for(const pulse of pulses){const glow=destinationGlow(pulse.phase);if(glow>0)glowById.set(pulse.to.id,Math.max(glow,glowById.get(pulse.to.id)??0));}
  function down(e:PointerEvent<HTMLDivElement>){if(e.button!==0||drag.current)return;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,base:camera,dragged:false};}
  function move(e:PointerEvent<HTMLDivElement>){
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.dragged&&Math.hypot(dx,dy)<7)return;
    if(!d.dragged){d.dragged=true;e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);setActive(null);}
    setCamera({...d.base,yaw:d.base.yaw+dx*.009,pitch:Math.max(-1.28,Math.min(1.28,d.base.pitch+dy*.008))});
  }
  function up(e:PointerEvent<HTMLDivElement>){
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    drag.current=null;
    if(d.dragged){ghost.current=performance.now()+220;setDragging(false);if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}
  }
  const zoomBy=(delta:number)=>setCamera(c=>({...c,zoom:Math.min(1.5,Math.max(.69,c.zoom+delta))}));
  const reset=()=>{setTime(0);setCamera(start);};
  if(!items.length)return null;
  return <section className={s.orbital} data-expanded={expanded} aria-label="Rede 3D de ideias">
    <header className={s.orbitalHeader}>
      <div><b>Rede de ideias</b><small>Arraste pra girar. Toque numa ideia pra abrir.</small></div>
      <div className={s.orbitControls}>
        <button type="button" onClick={()=>zoomBy(-.12)} aria-label="Afastar rede">−</button>
        <button type="button" onClick={()=>zoomBy(.12)} aria-label="Aproximar rede">+</button>
        <button type="button" onClick={reset}>Recentralizar</button>
        {expanded?<button type="button" onClick={toggleMotion} aria-pressed={moving}>{moving?"Pausar movimento":"Ativar movimento"}</button>:null}
        <button type="button" onClick={()=>setExpanded(x=>!x)}>{expanded?"Sair da tela cheia":"Tela cheia"}</button>
      </div>
    </header>
    <div className={s.orbitField} ref={field} tabIndex={0} aria-label="Cena 3D. Use as setas para girar"
      data-dragging={isDragging} data-camera={`${camera.yaw.toFixed(3)},${camera.pitch.toFixed(3)},${camera.zoom.toFixed(2)}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
      onPointerLeave={e=>{if(!drag.current?.dragged)up(e);}}
      onKeyDown={e=>{
        if(e.key==="Escape"&&expanded){setExpanded(false);return;}
        if(e.target!==e.currentTarget)return;
        const axis:Record<string,[number,number]>={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,-.1],ArrowDown:[0,.1]};
        const a=axis[e.key];if(!a)return;e.preventDefault();setCamera(c=>({...c,yaw:c.yaw+a[0],pitch:Math.max(-1.28,Math.min(1.28,c.pitch+a[1]))}));
      }}>
      <svg className={s.orbitalLines} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
        <defs>
          <linearGradient id="orbitFiberGradient"><stop stopColor="#91aca0"/><stop offset=".47" stopColor="#628579"/><stop offset="1" stopColor="#b6d6ca"/></linearGradient>
        </defs>
        <g className={s.orbitWeave}>
          {neighbors.map(({a,b,key,distance},k)=><path key={key} d={curve(a,b,k,.07)} opacity={Math.max(.12,.68-distance)}/>)}
          {weave.map((p,k)=>{const q=P(p);return <circle key={k} cx={q.x} cy={q.y} r={.65*q.scale} opacity={Math.max(.23,.57+q.z*.37)}/>;})}
        </g>
        {list.map((item,k)=>{
          const p=points.get(item.id)!;
          const q=P(p),main=curve(hubPoint,p,k);
          const fork=mix(hubPoint,p,.54);
          const twig1={x:fork.x-p.y*.32,y:fork.y+p.x*.32,z:fork.z+.35};
          const twig2={x:twig1.x-p.y*.14,y:twig1.y+p.x*.10,z:twig1.z-.29};
          const path1=curve(fork,twig1,k+1,.09),path2=curve(mix(fork,twig1,.62),twig2,k+2,.06);
          return <g key={item.id} className={s.orbitTract} data-lane={item.lane} data-active={active===item.id} style={{opacity:active===item.id?1:Math.max(.37,.72+q.z*.24)}}>
            <path className={s.orbitMainFiber} d={main}/>
            <path className={s.orbitTwig} d={path1}/>
            <path className={s.orbitTwig} d={path2}/>
            <path className={s.orbitTwigSpark} d={path1} pathLength="100" style={{animationDelay:`${-k*.79}s`}}/>
          </g>;
        })}
        {links.map((l,k)=>{
          const a=points.get(l.from),b=points.get(l.to);if(!a||!b)return null;
          const d=curve(a,b,k,.36);
          return <g className={s.orbitSemantic} data-active={active===l.from||active===l.to} key={l.from+":"+l.to}><path d={d}/><path className={s.orbitPulse} d={d} pathLength="100" style={{animationDelay:`${-k*.63}s`}}/></g>;
        })}
        <g aria-hidden="true" className={s.energyStream}>
          {pulses.map(p=>{
            const [head,...tail]=p.track;
            const opacity=Math.min(1,p.phase*18,(.86-p.phase)*23);
            return p.isMoving?<g key={p.key} data-energy-drop data-lane={p.lane} opacity={Math.max(0,opacity)}>
              <path className={s.energyAura} d={`M ${p.track.map(screenXY).join(" L ")}`}/>
              <path className={s.energyTail} d={`M ${p.track.slice(0,4).map(screenXY).join(" L ")}`}/>
              {tail.filter((_,i)=>i===2||i===4).map((dot,i)=><circle key={i} className={s.energyDust} cx={dot.x} cy={dot.y} r={1.35-i*.45}/>)}
              <circle className={s.energyHalo} cx={head.x} cy={head.y} r="6.8"/>
              <circle className={s.energyHead} cx={head.x} cy={head.y} r="3"/>
            </g>:null;
          })}
        </g>
      </svg>
      <div className={s.orbitHeart} style={{left:hub.x,top:hub.y,"--soma-roll":`${moving?9*Math.sin(time*.74):0}deg`,"--soma-zoom":moving?1+.08*Math.sin(time*1.24):1} as CSSProperties}><Neuron heart id="nucleo-suba-ideias"/></div>
      {list.map((i,k)=>{
        const p=P(points.get(i.id)!);
        const card=cards.get(i.id),title=card?.title??shortTitle(i.body);
        const size=Math.max(65,Math.min(132,w*.19))*p.scale*camera.zoom;
        const depth=Math.round(20+p.z*8);
        const phase=k*1.65;
        const arrive=glowById.get(i.id)??0;
        return <button type="button" key={i.id} data-orbit-note data-lane={i.lane} aria-label={title}
          className={s.orbitNode} style={{left:`${p.x}px`,top:`${p.y}px`,width:size*.87,height:size*.64,zIndex:active===i.id?45:depth,opacity:active===i.id?1:Math.max(.63,Math.min(1,.88+p.z*.16)),"--soma-roll":`${moving?9*Math.sin(time*1.06+phase):0}deg`,"--soma-zoom":moving?1+.075*Math.sin(time*1.54+phase):1} as CSSProperties}
          onPointerEnter={e=>{if(e.pointerType==="mouse"&&!drag.current)setActive(i.id);}}
          onPointerLeave={()=>setActive(null)} onFocus={()=>setActive(i.id)} onBlur={()=>setActive(null)}
          onClick={()=>{if(performance.now()>=ghost.current)select(i);}}>
            <Neuron id={i.id}/>
            <span aria-hidden="true" className={s.energyArrival} style={{opacity:arrive*.86,scale:1+(1-arrive)*.56}}/>
            <span className={s.orbitLabel}>{title}</span>
        </button>;
      })}
    </div>
    <footer className={s.orbitLegend}><span><i/>Pessoal</span><span><i/>Suba Pro Verde</span><span><i/>Ligação por assunto</span></footer>
  </section>;
}
