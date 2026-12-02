"use client";

import { useContext, useState } from "react";
import dynamic from "next/dynamic";
import { Files } from "lucide-react";
import { SellerAdminContext } from "../SellerHomeShell";

const ReputationReport = dynamic(() => import("../SellerSummaryPage"));
const ReturnShippingReport = dynamic(() => import("./custos-frete-devolucao/page"));
const DelayReport = dynamic(() => import("../../admin/relatorios/atrasos/DelayReportClient"));
const CrmReport = dynamic(() => import("../../admin/crm/relatorios/ReportsClient"));
const RemovalReport = dynamic(() => import("../../admin/remocoes/RemocoesClient"));

const reports = [
  { key: "reputation", label: "Reputação e recuperação", description: "Selecione a conta do Mercado Livre. O PDF usa a leitura atual e as janelas de cada indicador.", admin: false },
  { key: "shipping", label: "Custos de frete de devolução", description: "Escolha a conta e as vendas com cobrança confirmada para exportar.", admin: false },
  { key: "delays", label: "Atrasos de envio", description: "Selecione a conta e o intervalo de datas de envio previsto.", admin: true },
  { key: "crm", label: "Resultados de remoções no CRM", description: "Escolha o período para consultar volume, resultados e faturamento da operação.", admin: true },
  { key: "removals", label: "Registro e exportação de remoções", description: "Consulte o registro de atendimentos, filtre por cliente, status e tipo de impacto e exporte o relatório.", admin: true },
] as const;

export default function ReportsPage() {
  const isAdmin = useContext(SellerAdminContext);
  const [selected, setSelected] = useState<string>("reputation");
  const available = reports.filter((item) => !item.admin || isAdmin);
  const current = available.find((item) => item.key === selected) ?? available[0];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-12">
      <header className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-spv-line bg-spv-surface text-spv-accent-text"><Files size={22} aria-hidden="true" /></span>
        <h1 className="text-3xl font-semibold text-spv-ink">Relatórios</h1>
      </header>
      <section className="rounded-xl border border-spv-line bg-spv-surface p-5">
        <label htmlFor="report-kind" className="block text-sm font-semibold text-spv-ink">Selecione um relatório</label>
        <select id="report-kind" className="mt-2 h-11 w-full max-w-md rounded-lg border border-spv-line bg-spv-page px-3 text-sm text-spv-ink"
          value={current.key} onChange={(event) => setSelected(event.target.value)}>
          {available.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
        <p className="mt-3 text-sm text-spv-muted">{current.description}</p>
      </section>
      {current.key === "reputation" && <ReputationReport reportOnly />}
      {current.key === "shipping" && <ReturnShippingReport />}
      {current.key === "delays" && <DelayReport />}
      {current.key === "crm" && <CrmReport />}
      {current.key === "removals" && <RemovalReport reportOnly initialClients={[]} initialRemovals={[]} />}
    </div>
  );
}
