export const MINUTE=60_000;
export const SLOT=30*MINUTE;
export type AgendaEntry={id:string;title:string;due_at:string;status:string;task_type:string;description?:string;contact?:{name?:string;company_name?:string;phone?:string}|null};
export type Decision={kind:"dismissed"|"snoozed";until:number;expires:number};
export type Decisions=Record<string,Decision>;
const keyFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});
export const dayKey=(value:Date)=>keyFormat.format(value);
export const dayStart=(key:string)=>Date.parse(key+"T00:00:00-03:00");
export const isOpen=(item:AgendaEntry)=>item.status==="pending"||item.status==="in_progress";
export const isAppointment=(item:AgendaEntry)=>["appointment","anydesk"].includes(item.task_type);
export const reminderKey=(item:AgendaEntry)=>item.id+"@"+Date.parse(item.due_at);
export function chooseReminder<T extends AgendaEntry>(items:T[], now:number, state:Decisions):T|undefined {
 return items.filter(item=>{
  const due=Date.parse(item.due_at);
  if(!isOpen(item)||!isAppointment(item)||!Number.isFinite(due))return false;
  const d=state[reminderKey(item)];
  if(d?.kind==="dismissed")return false;
  if(d?.kind==="snoozed")return now>=d.until&&now<=d.expires;
  return due-now<=15*MINUTE&&due>=now;
 }).sort((a,b)=>Date.parse(a.due_at)-Date.parse(b.due_at))[0];
}
export function saveDecision(previous:Decisions,item:AgendaEntry,now:number,snooze:boolean):Decisions {
 const clean=Object.fromEntries(Object.entries(previous).filter(([,d])=>d.expires>=now));
 return {...clean,[reminderKey(item)]:{kind:snooze?"snoozed":"dismissed",until:now+(snooze?5*MINUTE:0),expires:Math.max(Date.parse(item.due_at)+5*MINUTE,now+6*MINUTE)}};
}
export function whatsAppPhone(raw:string|undefined){
 const d=(raw||"").replace(/\D/g,"");
 return /^55\d{10,11}$/.test(d)?d:/^\d{10,11}$/.test(d)?"55"+d:null;
}
export function timeGrid<T extends AgendaEntry>(items:T[], day:string, now:number){
 const from=dayStart(day), end=from+24*60*MINUTE;
 const blocks=items.filter(isOpen).map(item=>({item,start:Date.parse(item.due_at),lane:0,conflict:false})).filter(x=>x.start<end&&x.start+SLOT>from).sort((a,b)=>a.start-b.start);
 const lanes:number[]=[];
 for(let i=0;i<blocks.length;i++){
  const b=blocks[i];let lane=lanes.findIndex(free=>free<=b.start);
  if(lane<0)lane=lanes.length;lanes[lane]=b.start+SLOT;b.lane=lane;
  for(let j=i-1;j>=0&&blocks[j].start+SLOT>b.start;j--){blocks[j].conflict=true;b.conflict=true;}
 }
 const officeEnd=from+18*60*MINUTE;
 let free=Math.max(from+8*60*MINUTE,Math.ceil(now/(5*MINUTE))*5*MINUTE);
 for(const b of blocks){
  if (b.start+SLOT<=free)continue;
  if (free+SLOT<=b.start)break;
  free=b.start+SLOT;
 }
 return {blocks,lanes:lanes.length,free:free+SLOT<=officeEnd?free:null,from,end};
}
