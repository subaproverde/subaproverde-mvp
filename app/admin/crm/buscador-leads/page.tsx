"use client";

import { useState, type FormEvent } from "react";
import { ExternalLink, Search } from "lucide-react";
import { authFetch } from "@/lib/authFetch";
import { colors, mergeProfiles, pageSize, type Level, type scanProspects } from "@/lib/crm/prospecting";
import CrmSectionNav from "../components/CrmSectionNav";

type Page = Awaited<ReturnType<typeof scanProspects>>;
const badges = {
  "1_red": "bg-red-200 text-red-950",
  "2_orange": "bg-orange-200 text-orange-950",
  "3_yellow": "bg-yellow-200 text-yellow-950",
};
const control = "mt-1 h-11 w-full min-w-0 rounded-xl border border-spv-line bg-spv-page px-3 text-spv-ink focus:outline-2 focus:outline-emerald-400";

export default function BuscadorLeads() {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState<Level | "">("");
  const [result, setResult] = useState<(Page & { page: number }) | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const params = new URLSearchParams({ q: q.trim(), category: category.trim().toUpperCase(), level }).toString();
  const changed = query && params !== query;

  async function run(offset: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    if (!offset) {
      setQuery(params);
      setResult(null);
    }
    try {
      const res = await authFetch("/api/admin/crm/buscador-leads?" + params + "&offset=" + offset);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        setError(body?.error || "Não foi possível concluir a busca. Tente novamente.");
        return;
      }
      const data: Page = body;
      setResult(previous => ({
        ...data,
        page: offset / pageSize + 1,
        profiles: mergeProfiles(offset && previous ? previous.profiles : [], data.profiles),
      }));
    } catch {
      setError("Falha de conexão. Confira sua internet e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (q.trim().length === 1) {
      setError("Use pelo menos dois caracteres no termo de busca.");
      return;
    }
    void run(0);
  }

  return <section className="space-y-5 text-spv-ink">
    <CrmSectionNav />
    <header>
      <h1 className="text-2xl font-semibold">Buscador de leads</h1>
      <p className="mt-1 text-sm text-spv-muted">Consulte uma amostra de anúncios do Mercado Livre Brasil por produto ou categoria. A busca não salva leads nem verifica contatos comerciais.</p>
    </header>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 items-end gap-3 rounded-2xl border border-spv-line bg-spv-surface p-4 text-sm sm:grid-cols-2 xl:grid-cols-[1fr_0.7fr_1fr_auto]">
        <label>Produto ou termo
          <input className={control} maxLength={100} value={q} onChange={e => setQ(e.target.value)} placeholder="Ex. caixa organizadora" />
        </label>
        <label>Categoria MLB
          <input className={control} value={category} onChange={e => setCategory(e.target.value)} placeholder="Ex. MLB1574" pattern="[Mm][Ll][Bb][0-9]{2,12}" title="MLB seguido de 2 a 12 números" maxLength={15} />
        </label>
        <label>Termômetro
          <select className={control} value={level} onChange={e => setLevel(e.target.value as Level | "")}>
            <option value="">Amarelo, laranja e vermelho</option>
            {Object.entries(colors).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button disabled={!q.trim() && !category.trim()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-300 px-4 font-semibold text-zinc-950 disabled:opacity-50">
          <Search size={16} aria-hidden />Buscar lojas
        </button>
      </fieldset>
    </form>
    {error && <p role="alert" className="rounded-xl border border-red-400/50 p-3">{error}</p>}
    <div role="status" className="text-sm text-spv-muted">
      {busy ? "Consultando o Mercado Livre…" : changed ? "Filtros alterados. Clique em Buscar lojas para atualizar." : result && <>
        <h2 className="mb-1 text-lg font-semibold text-spv-ink">Lojas únicas no filtro ({result.profiles.length})</h2>
        Lote {result.page} · {result.checked} de {result.candidates} perfis consultados · {result.unavailable} indisponíveis · {new Date(result.checkedAt).toLocaleString("pt-BR")}
        {!result.profiles.length && <p className="mt-3">Nenhuma loja encontrada entre os perfis consultados. {result.nextOffset !== null ? "Consulte o próximo lote ou ajuste o filtro." : "Experimente outro termo ou categoria."}</p>}
      </>}
    </div>
    {!changed && result && <>
      <ul className="grid gap-3 lg:grid-cols-2">
        {result.profiles.map(p => <li key={p.id} className="min-w-0 rounded-2xl border border-spv-line bg-spv-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="break-all">{p.nickname}</strong>
            <span className={"rounded-full px-3 py-1 text-xs font-semibold " + badges[p.level]}>{colors[p.level]}</span>
          </div>
          <p className="mb-3 mt-1 text-sm text-spv-muted">{[p.city, p.state].filter(Boolean).join(" / ") || "Região não informada"} · ID {p.id}</p>
          {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-spv-accent-text hover:underline">Abrir perfil no Mercado Livre <ExternalLink size={14} aria-hidden /></a>}
        </li>)}
      </ul>
      {result.nextOffset !== null && <button disabled={busy} className="rounded-xl border border-spv-line px-4 py-2 hover:bg-spv-raised" onClick={() => void run(result.nextOffset!)}>
        {error ? "Tentar novamente" : "Buscar mais lojas"}
      </button>}
    </>}
  </section>;
}
