import test from "node:test";import assert from "node:assert/strict";
import {chooseReminder,saveDecision,timeGrid,dayStart,MINUTE} from "../app/admin/crm/agenda/agenda-extras-model.ts";
const at=dayStart("2026-12-16")+11*60*MINUTE;
const item=(id,start=at,extra={})=>({id,due_at:new Date(start).toISOString(),title:id,status:"pending",task_type:"appointment",...extra});
test("15 minutes, snooze 5 minutes, dismiss only this occurrence",()=>{
 const a=item("a");const now=at-15*MINUTE;
 assert.equal(chooseReminder([a],now-1,{}),undefined);assert.equal(chooseReminder([a],now,{})?.id,"a");
 const later=saveDecision({},a,now,true);
 assert.equal(chooseReminder([a],now+5*MINUTE-1,later),undefined);
 assert.equal(chooseReminder([a],now+5*MINUTE,later)?.id,"a");
 const stop=saveDecision(later,a,now+5*MINUTE,false);
 assert.equal(chooseReminder([a],now+8*MINUTE,stop),undefined);
 assert.equal(chooseReminder([item("a",at+2*MINUTE)],now+8*MINUTE,stop)?.id,"a");
 assert.equal(chooseReminder([item("closed",at,{status:"done"})],now,{}),undefined);
});
test("30-minute overlap is estimated, touching slots do not collide, open window is calculated",()=>{
 const g=timeGrid([item("a"),item("b",at+20*MINUTE),item("c",at+50*MINUTE),item("d",at,{status:"cancelled"})],"2026-12-16",at);
 assert.deepEqual(g.blocks.filter(x=>x.conflict).map(x=>x.item.id),["a","b"]);
 assert.equal(g.lanes,2);assert.equal(g.free,at+80*MINUTE);
 assert.equal(timeGrid([], "2026-12-16",at+8*60*MINUTE).free,null);
});
