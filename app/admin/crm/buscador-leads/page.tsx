"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authFetch } from "@/lib/authFetch";
import { colors, type Prospect, type Level } from "@/lib/crm/prospecting";

export default function BuscadorLeads() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState<Level | "">("");
  const [items, setItems] = useState<Prospect[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  async function run(params: string, offset: number) {
    setBusy(true); setError(false); setNote(""); setNext(null);
    if (!offset) setItems([]);
    try {
      const res = await authFetch("/api/admin/crm/buscador-leads?" + params + "&offset=" + offset);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Falha ao buscar.");
      setItems((previous) => [...new Map([...(offset ? previous : []), ...body.profiles as Prospect[]].map((p) => [p.id,p])).values()]);
      setNext(body.nextOffset);
      setNote(`Nesta página: ${body.checked} de ${body.candidates} lojas consultadas, ${body.profiles.length} no filtro, ${body.unavailable} indisponíveis. Atualização: ${new Date(body.checkedAt).toLocaleString("pt-BR")}.`);
    } catch (e) { setError(true); setNote(e instanceof Error ? e.message : "Falha ao buscar."); if (offset) setNext(offset); }
    finally { setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams({ q, category, level }).toString();
    setQuery(params); void run(params, 0);
  }
  const badges = { "1_red": "text-red-300", "2_orange": "text-orange-300", "3_yellow": "text-yellow-300" };
  return <main className="space-y-5">
    <Link href="/admin/crm" className="underline">Voltar ao CRM</Link>
    <header><h1 className="text-2xl font-semibold">Buscador de leads</h1><p className="mt-1">Encontre lojas com termômetro amarelo, laranja ou vermelho. A busca cobre amostras do Mercado Livre, não todos os vendedores.</p></header>
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3 rounded-xl border border-spv-line p-4">
      <label className="grid gap-1">Produto ou termo<input className="rounded border border-spv-line bg-transparent p-2" maxLength={100} value={q} onChange={e=>setQ(e.target.value)} placeholder="Ex.: caixa organizadora" /></label>
      <label className="grid gap-1">Categoria (opcional)<input className="rounded border border-spv-line bg-transparent p-2" value={category} onChange={e=>setCategory(e.target.value)} placeholder="Código MLB" maxLength={15} /></label>
      <label className="grid gap-1">Termômetro<select className="rounded border border-spv-line bg-transparent p-2 [color-scheme:dark]" value={level} onChange={e=>setLevel(e.target.value as Level | "")}><option value="">Amarelo, laranja e vermelho</option>{Object.entries(colors).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button disabled={busy || (!q.trim() && !category.trim())} className="rounded bg-emerald-300 px-4 py-2 font-semibold text-zinc-950 disabled:opacity-50">{busy ? "Consultando…" : "Buscar lojas"}</button>
    </form>
    {note && <p role={error ? "alert" : "status"}>{note}</p>}
    {items.length > 0 && <ul className="grid gap-2 sm:grid-cols-2">{items.map(p=><li key={p.id} className="rounded border border-spv-line p-3">
      <div className="flex justify-between gap-3"><strong>{p.nickname}</strong><span className={badges[p.level]}>{colors[p.level]}</span></div>
      <div>{[p.city,p.state].filter(Boolean).join(" / ") || "Região não informada"} · ID {p.id}</div>
      {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="underline">Abrir perfil no Mercado Livre</a>}
      <div>Contato comercial não verificado</div>
    </li>)}</ul>}
    {next !== null && <button disabled={busy} className="rounded border border-spv-line px-4 py-2" onClick={()=>void run(query,next)}>{error ? "Tentar novamente" : "Buscar mais lojas"}</button>}
  </main>;
}
