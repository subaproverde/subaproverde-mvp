"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, Clock3, Headphones, RefreshCw } from "lucide-react";
import { authFetch } from "@/lib/authFetch";

type Task = {
  id: string; title: string; due_at: string | null; completed_at: string | null; status: string;
  contact: { name?: string; company_name?: string } | null;
};
type Seller = { id: string; name: string; ml_user_id?: string; token?: { status?: string } };
type Item = {
  id: string; title?: string; claimId?: string; orderId?: string;
  statusPill?: string; reputationImpact?: string;
};
type Reading = { items: Item[]; totalPages: number; partial: boolean };
type Session = { startedAt: number; endedAt?: number; sellerId?: string };
type Category = "reclamacoes" | "atrasos";

const primary = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-spv-accent px-4 text-sm font-semibold text-spv-on-accent disabled:opacity-50";
const secondary = "inline-flex min-h-10 items-center gap-2 rounded-lg border border-spv-line bg-spv-surface px-3 text-sm font-medium text-spv-ink disabled:opacity-50";
const statusLabels: Record<string, string> = { impacting: "Afeta a reputação", not_impacting: "Sem impacto", unknown: "Impacto a confirmar" };
const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

async function api(path: string, options?: RequestInit) {
  const response = await authFetch(path, { ...options, cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) throw new Error(data?.error || "Não foi possível acessar os dados.");
  return data;
}

function duration(start: number, end: number) {
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0")).join(":");
}

export default function AttendanceClient({ taskId, startOnLoad }: { taskId: string; startOnLoad: boolean }) {
  const [task, setTask] = useState<Task | null>(null);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [storageKey, setStorageKey] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [now, setNow] = useState(Date.now);
  const [category, setCategory] = useState<Category>("reclamacoes");
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [reading, setReading] = useState<Reading | null>(null);
  const [loading, setLoading] = useState(Boolean(taskId));
  const [loadingReading, setLoadingReading] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState("");
  const [readingError, setReadingError] = useState("");
  const sellerId = session?.sellerId;
  const sellerValid = sellers.some((seller) => seller.id === sellerId);

  useEffect(() => {
    if (!taskId) return;
    const controller = new AbortController();
    Promise.all([
      api(`/api/admin/crm/agenda?taskId=${encodeURIComponent(taskId)}`, { signal: controller.signal }),
      api("/api/admin/sellers/list", { signal: controller.signal }),
    ]).then(([agenda, accounts]) => {
      if (controller.signal.aborted) return;
      setTask(agenda.task);
      const available = ((accounts.items ?? []) as Seller[])
        .filter((seller) => ["connected", "expiring"].includes(seller.token?.status ?? ""));
      const links = new Set<string>(agenda.linkedAccountIds ?? []);
      const linked = available.filter((seller) => links.has(seller.id) || Boolean(seller.ml_user_id && links.has(seller.ml_user_id)));
      const choices = links.size ? linked : available;
      setSellers(choices);
      const key = `spv:attendance:${agenda.operatorId}:${taskId}`;
      setStorageKey(key);
      let saved: Session | null = null;
      try {
        const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
        if (Number.isFinite(value?.startedAt)) saved = value;
      } catch {
        // Browser storage can be unavailable.
      }
      const canStart = ["pending", "in_progress"].includes(agenda.task.status);
      if (canStart && saved?.endedAt) saved = null;
      if (!saved && startOnLoad && canStart) {
        saved = { startedAt: Date.now() };
      }
      if (saved) {
        const remembered = choices.find((seller) => seller.id === saved?.sellerId);
        const next = { ...saved, sellerId: remembered?.id ?? (linked.length === 1 ? linked[0].id : undefined) };
        setNow(Date.now());
        setSession(next);
        try { sessionStorage.setItem(key, JSON.stringify(next)); } catch {}
      }
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Não foi possível abrir o atendimento.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [taskId, startOnLoad]);

  useEffect(() => {
    if (!session || session.endedAt || task?.status === "done" || task?.status === "cancelled") return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [session, task?.status]);

  useEffect(() => {
    if (!sellerId || !sellerValid) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ sellerId, type: category, page: String(page), limit: "15" });
    const timer = window.setTimeout(() => {
      setLoadingReading(true);
      setReading(null);
      setReadingError("");
      api(`/api/ml/cases?${query}`, { signal: controller.signal })
        .then((data) => {
          if (controller.signal.aborted) return;
          const count = category === "reclamacoes" ? data.counts?.reclamacoes : data.counts?.atrasos;
          setReading({ items: data.items ?? [], totalPages: data.totalPages ?? 1,
            partial: Boolean(data.claimsTruncated) || (typeof count === "number" && count > data.total) });
        })
        .catch((failure) => {
          if (!controller.signal.aborted) setReadingError(failure instanceof Error ? failure.message : "Falha ao consultar o Mercado Livre.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingReading(false);
        });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [sellerId, sellerValid, category, page, attempt]);

  function save(next: Session) {
    setSession(next);
    try { if (storageKey) sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  }

  function start() {
    if (session || !task || !["pending", "in_progress"].includes(task.status)) return;
    const startedAt = Date.now();
    setNow(startedAt);
    save({ startedAt });
  }

  function changeReading(nextCategory: Category, nextPage = 1) {
    setReading(null);
    setCategory(nextCategory);
    setPage(nextPage);
    setAttempt((value) => value + 1);
  }

  async function finish() {
    if (!session || !task || finishing) return;
    setFinishing(true); setError("");
    try {
      const data = await api("/api/admin/crm/agenda", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, attendanceFinish: true }),
      });
      save({ ...session, endedAt: Date.parse(data.task.completed_at) || Date.now() });
      setTask((current) => current && { ...current, status: "done" });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível concluir.");
    } finally { setFinishing(false); }
  }

  const closed = task?.status === "done" || task?.status === "cancelled";
  const endedAt = session?.endedAt ?? (task?.completed_at ? Date.parse(task.completed_at) : null);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <Link href="/admin/crm/agenda" className={secondary}><ArrowLeft size={16} /> Agenda do CRM</Link>
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-spv-line bg-spv-surface p-5 sm:p-6">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-spv-ink"><Headphones size={20} className="text-spv-accent-text" /> Atendimento</h1>
          {task && <p className="mt-2 text-sm text-spv-muted">{task.contact?.company_name || task.contact?.name || "Sem cliente vinculado"} · {task.title}{task.due_at && ` · ${dateFormat.format(new Date(task.due_at))}`}</p>}
        </div>
        {task && <div className="flex flex-wrap items-center gap-3">
          {session && (!closed || endedAt) && <span className="inline-flex items-center gap-2 text-lg font-semibold tabular-nums text-spv-ink" aria-label="Duração do atendimento"><Clock3 size={18} />{duration(session.startedAt, endedAt ?? now)}</span>}
          {!closed && (session ? <button className={primary} disabled={finishing} onClick={() => void finish()}>{finishing ? "Finalizando..." : "Finalizar atendimento"}</button>
            : <button className={primary} onClick={start}>Iniciar atendimento</button>)}
          {closed && <span className="text-sm font-semibold text-spv-muted">{task.status === "done" ? "Atendimento concluído" : "Compromisso cancelado"}</span>}
        </div>}
      </header>
      {loading && <p role="status" className="text-sm text-spv-muted">Carregando compromisso...</p>}
      {error && <p role="alert" className="rounded-lg border border-spv-line p-3 text-sm text-rose-300">{error}</p>}
      {!taskId && <p className="text-sm text-spv-muted">Abra um compromisso do tipo Atendimento na Agenda do CRM.</p>}
      {task && session && <section className="space-y-4 rounded-xl border border-spv-line bg-spv-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="block w-full max-w-sm text-sm font-semibold text-spv-ink">
            Conta do Mercado Livre
            <select className="mt-2 h-11 w-full rounded-lg border border-spv-line bg-spv-page px-3 text-sm" value={sellerValid ? sellerId : ""} disabled={closed}
              onChange={(event) => { save({ ...session, sellerId: event.target.value }); changeReading("reclamacoes"); }}>
              <option value="">{sellers.length ? "Selecione a conta deste cliente" : "Nenhuma conta conectada disponível"}</option>
              {sellers.map((seller) => <option key={seller.id} value={seller.id}>{seller.name}</option>)}
            </select>
          </label>
          <Link className={secondary} href="/admin/bia">Abrir central da Bia <ArrowUpRight size={15} /></Link>
        </div>
        {sellerValid && <>
          <div className="flex flex-wrap items-center gap-2" aria-label="Tipo de impacto">
            {([["reclamacoes", "Reclamações"], ["atrasos", "Atrasos"]] as const).map(([id, label]) =>
              <button key={id} className={category === id ? primary : secondary} aria-pressed={category === id}
                onClick={() => changeReading(id)}>{label}</button>
            )}
            <button type="button" className={secondary} onClick={() => changeReading(category, page)} aria-label="Atualizar leitura"><RefreshCw size={16} /></button>
          </div>
          <p className="text-xs text-spv-muted">Abra a venda no perfil do Chrome da conta selecionada.</p>
          {loadingReading && <p role="status" className="text-sm text-spv-muted">Consultando o Mercado Livre...</p>}
          {readingError && <p role="alert" className="text-sm text-rose-300">{readingError}</p>}
          {reading?.partial && <p className="text-sm text-amber-300">A leitura disponível pode estar parcial. Confira o painel oficial antes de fechar a análise.</p>}
          {reading && (reading.items.length ? <ul className="divide-y divide-spv-line rounded-lg border border-spv-line bg-spv-page px-4">
            {reading.items.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <strong className="text-sm text-spv-ink">{item.claimId ? `Reclamação ${item.claimId}` : item.orderId ? `Venda ${item.orderId}` : item.title || "Ocorrência"}</strong>
                <p className="mt-1 text-xs text-spv-muted">{item.claimId && item.orderId ? `Venda ${item.orderId} · ` : ""}{[item.statusPill, statusLabels[item.reputationImpact || "unknown"]].filter(Boolean).join(" · ")}</p>
              </div>
              {item.orderId && /^\d+$/.test(item.orderId) && <a className={secondary} href={`https://www.mercadolivre.com.br/vendas/${item.orderId}/detalhe`} target="_blank" rel="noreferrer">Abrir venda <ArrowUpRight size={15} /></a>}
            </li>)}
          </ul> : <p className="text-sm text-spv-muted">Nenhum registro retornado para esta conta na consulta.</p>)}
          {reading && reading.totalPages > 1 && <div className="flex flex-wrap items-center gap-3 text-sm text-spv-muted">
            <button className={secondary} disabled={page <= 1} onClick={() => changeReading(category, page - 1)}>Anterior</button>
            Página {page} de {reading.totalPages}
            <button className={secondary} disabled={page >= reading.totalPages} onClick={() => changeReading(category, page + 1)}>Próxima</button>
          </div>}
        </>}
      </section>}
    </div>
  );
}
