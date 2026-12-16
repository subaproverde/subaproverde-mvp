import test from "node:test";
import assert from "node:assert/strict";
import { pulseFor,clock,splitAgenda } from "../app/admin/crm/agenda/agenda3d-model.ts";
test("proximity increases depth/intensity and shifts to red",()=>{const t=Date.parse("2026-12-16T14:00Z");const values=[180,120,60,15,0].map(m=>pulseFor(t,t-m*60000,"pending")); for(let i=1;i<values.length;i++){assert.ok(values[i].depth>=values[i-1].depth);assert.ok(values[i].power>=values[i-1].power);assert.ok(values[i].hue<=values[i-1].hue);} assert.equal(values.at(-1).hue,0);});
test("completed never becomes urgent; São Paulo display",()=>{const t=Date.parse("2026-12-16T14:00Z");assert.equal(pulseFor(t,t+60000,"done").tag,"Concluído");assert.equal(pulseFor(t,t+60000,"pending").tag,"Atrasado");assert.equal(clock(new Date(t)),"11:00");});
test("completed leaves the active rail, cancelled is excluded, and the next item remains",()=>{
 const before=[{id:"a",status:"pending",due_at:"2026-12-16T14:00Z"},{id:"b",status:"pending",due_at:"2026-12-16T15:00Z"},{id:"c",status:"cancelled",due_at:"2026-12-16T16:00Z"}];
 assert.deepEqual(splitAgenda(before).upcoming.map(t=>t.id),["a","b"]);
 const after=splitAgenda([{...before[0],status:"done"},...before.slice(1)]);
 assert.deepEqual(after.upcoming.map(t=>t.id),["b"]); assert.deepEqual(after.completed.map(t=>t.id),["a"]);
});
