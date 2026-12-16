const zone = "America/Sao_Paulo";
const clockFormatter = new Intl.DateTimeFormat("pt-BR", {timeZone: zone, hour:"2-digit", minute:"2-digit", hourCycle:"h23"});
const dateFormatter = new Intl.DateTimeFormat("pt-BR", {timeZone: zone, day:"2-digit", month:"short"});
export const clock = (date: Date) => clockFormatter.format(date);
export const localDate = (date: Date) => dateFormatter.format(date);
export function pulseFor(at: number, now: number, status: string) {
  if (status === "done") return { hue: 165, power: .2, depth: 10, tag: "Concluído" };
  const delta = (at-now)/60000;
  if (delta < 0) return { hue: 0, power: 1, depth: 54, tag: "Atrasado" };
  const phase = Math.max(0,1-delta/120);
  const tag = delta < 1 ? "Agora" : delta < 60 ? "em "+Math.ceil(delta)+" min" : delta <= 120 ? "em "+Math.ceil(delta/60)+" h" : "Agendado";
  return { hue: Math.round(168*(1-phase)), power: .25+.75*phase, depth: Math.round(14+40*phase), tag };
}

export function splitAgenda<T extends { status:string; due_at:string }>(items: T[]) {
  const sorted = items.filter(item => item.status !== "cancelled" && Number.isFinite(Date.parse(item.due_at))).sort((a,b) => Date.parse(a.due_at)-Date.parse(b.due_at));
  return { upcoming: sorted.filter(item => item.status !== "done"), completed: sorted.filter(item => item.status === "done").reverse() };
}
