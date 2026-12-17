"use client";
import {useState} from "react";
import type {CSSProperties} from "react";
import type {Lane} from "./idea-command";
import s from "./board.module.css";

export type Idea={id:string;lane:Lane;body:string};
export type Card={id:string;title:string;summary:string;steps:string[]};
export type MapData={cards:Card[];links:{from:string;to:string;why:string}[]};
export function shortTitle(body:string){
  const first=body.trim().split(/\n/)[0] || "Sem título";
  return first.length<=56?first:first.slice(0,56).replace(/\s+\S*$/,"")+"…";
}
function layout(ideas:Idea[], links:MapData["links"]){
  const byId=new Map(ideas.map(i=>[i.id,i]));
  const seen=new Set<string>(), sorted:Idea[]=[];
  const visit=(id:string)=>{
    const item=byId.get(id);
    if(!item||seen.has(id))return;
    seen.add(id);sorted.push(item);
    for(const l of links){ if(l.from===id)visit(l.to); else if(l.to===id)visit(l.from); }
  };
  ideas.forEach(i=>visit(i.id));
  return sorted;
}

function Neuron({id}:{id:string}){
  const seed=Array.from(id).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),17)>>>0;
  const rnd=(n:number)=>((Math.imul(seed^(n+1),2654435761)>>>0)%997)/997;
  const count=6+Math.floor(rnd(0)*3);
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
    {branches.map((b,i)=><g className={s.dendrite} key={i}>
      <path d={b.trunk}/><path d={b.split}/><path d={b.filament}/>
    </g>)}
    <path className={s.soma} d={soma}/>
    <path className={s.somaLight} d="M -4 2 Q -6 -1 -2 -4 Q 1 -6 4 -2 Q 6 1 2 4 Q -2 6 -4 2 Z"/>
  </svg>;
}

export default function Synapses({items,map,select}:{items:Idea[];map?:MapData;select:(idea:Idea)=>void}){
  const [active,setActive]=useState<string|null>(null);
  const links=map?.links??[],cards=new Map(map?.cards.map(c=>[c.id,c]));
  const sorted=layout(items,links);
  const rows=Math.ceil(sorted.length/3);
  const points=new Map(sorted.map((i,index)=>{
    const row=Math.floor(index/3),slot=index%3,count=Math.min(3,sorted.length-row*3);
    const x=count===1?50:count===2?[25,75][slot]:[18,50,82][slot];
    const y=row*138+52+(index%3===1?22:index%3===2?-10:0);
    return [i.id,{x,y}] as const;
  }));
  return <div className={s.network} style={{height:Math.max(145,rows*138+42)}}>
    <svg className={s.wires} aria-hidden="true" viewBox={`0 0 100 ${Math.max(145,rows*138+42)}`} preserveAspectRatio="none">
    {links.map(l=>{
      const a=points.get(l.from),b=points.get(l.to);if(!a||!b)return null;
      const selected=active===l.from||active===l.to;
      const dx=b.x-a.x,dy=b.y-a.y,bend=dx===0?14:Math.sign(dx)*4;
      const cx=(a.x+b.x)/2+bend,cy=(a.y+b.y)/2;
      const d=`M ${a.x},${a.y} C ${a.x+dx*.18+bend},${a.y-31} ${cx-bend*.3},${cy+19} ${cx},${cy} S ${b.x-dx*.16+bend},${b.y+28} ${b.x},${b.y}`;
      return <g data-highlight={selected} key={l.from+":"+l.to}><path d={d} vectorEffect="non-scaling-stroke"/><path d={d} pathLength="100" vectorEffect="non-scaling-stroke"/></g>;
    })}
    </svg>
    {sorted.map((i,index)=>{
      const pos=points.get(i.id)!;
      const card=cards.get(i.id);
      const title=card?.title??shortTitle(i.body);
      const related=links.filter(l=>l.from===i.id||l.to===i.id).length;
      const size=related?Math.min(142,109+related*8):[98,112,105][index%3];
      return <button key={i.id} className={s.neuron} style={{left:pos.x+"%",top:pos.y,"--size":size+"px","--phase":(-index*.73)+"s"} as CSSProperties}
        aria-label={title+(related?`, ${related} ${related===1?"conexão":"conexões"}`:"")}
        onMouseEnter={()=>setActive(i.id)} onMouseLeave={()=>setActive(null)} onFocus={()=>setActive(i.id)} onBlur={()=>setActive(null)}
        onClick={()=>select(i)} type="button">
          <Neuron id={i.id}/><span className={s.nodeTitle}>{title}</span>
          <span aria-hidden="true" className={s.nodePreview}>{card?.summary??shortTitle(i.body)}</span>
        </button>;
    })}
  </div>;
}
