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

export default function Synapses({items,map,select}:{items:Idea[];map?:MapData;select:(idea:Idea)=>void}){
  const [active,setActive]=useState<string|null>(null);
  const links=map?.links??[],cards=new Map(map?.cards.map(c=>[c.id,c]));
  const sorted=layout(items,links);
  const rows=Math.ceil(sorted.length/3);
  const points=new Map(sorted.map((i,index)=>{
    const row=Math.floor(index/3),slot=index%3,count=Math.min(3,sorted.length-row*3);
    const x=count===1?50:count===2?[25,75][slot]:[17,50,83][slot];
    const y=row*110+42+(index%3===1?18:index%3===2?-9:0);
    return [i.id,{x,y}] as const;
  }));
  return <div className={s.network} style={{height:Math.max(145,rows*110+32)}}>
    <svg className={s.wires} aria-hidden="true" viewBox={`0 0 100 ${Math.max(145,rows*110+32)}`} preserveAspectRatio="none">
    {links.map(l=>{
      const a=points.get(l.from),b=points.get(l.to);if(!a||!b)return null;
      const selected=active===l.from||active===l.to;
      const mid=(a.x+b.x)/2, bow=a.x===b.x?12:0;
      const d=`M ${a.x},${a.y} C ${mid+bow},${a.y-22} ${mid+bow},${b.y+19} ${b.x},${b.y}`;
      return <g data-highlight={selected} key={l.from+":"+l.to}><path d={d} vectorEffect="non-scaling-stroke"/><path d={d} pathLength="100" vectorEffect="non-scaling-stroke"/></g>;
    })}
    </svg>
    {sorted.map((i,index)=>{
      const pos=points.get(i.id)!;
      const card=cards.get(i.id);
      const title=card?.title??shortTitle(i.body);
      const related=links.filter(l=>l.from===i.id||l.to===i.id).length;
      const size=related?Math.min(62,40+related*6):[31,40,35][index%3];
      return <button key={i.id} className={s.neuron} style={{left:pos.x+"%",top:pos.y,"--size":size+"px","--phase":(-index*.73)+"s"} as CSSProperties}
        aria-label={title+(related?`, ${related} ${related===1?"conexão":"conexões"}`:"")}
        onMouseEnter={()=>setActive(i.id)} onMouseLeave={()=>setActive(null)} onFocus={()=>setActive(i.id)} onBlur={()=>setActive(null)}
        onClick={()=>select(i)} type="button">
          <span className={s.core} aria-hidden="true"/><span className={s.nodeTitle}>{title}</span>
          <span aria-hidden="true" className={s.nodePreview}>{card?.summary??shortTitle(i.body)}</span>
        </button>;
    })}
  </div>;
}
