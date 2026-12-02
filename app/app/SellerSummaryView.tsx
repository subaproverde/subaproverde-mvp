import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Award, Ban, CheckCheck, CircleAlert, Clock3, Gavel, MessageSquareWarning, ShieldCheck, Truck } from "lucide-react";
import s from "./seller-home.module.css";
import SellerReputationGauge from "./SellerReputationGauge";
import SellerRecoveryPanel from "./SellerRecoveryPanel";
import SellerReportDownload from "./SellerReportDownload";
import type { ComponentProps } from "react";
import { greenRecoveryLimits, recoveryLimits, impactSeverity } from "@/lib/medalRecovery";
import { sellerMedals, type SellerMedal } from "@/lib/sellerMedal";

export type SellerSummaryViewProps = {
  reportOnly?: boolean;
  name: string; sellerId: string; mlUserId: string; actions: ReactNode;
  reputation: { level: string; label: string; score: number | null; available: boolean };
  medal: SellerMedal;
  mediationsPeriod?: string;
  totalImpact: number | null; priority: string;
  recoveryMetrics: ComponentProps<typeof SellerRecoveryPanel>["metrics"];
  commerce: { completed: string; canceled: string; positive: string; neutral: string; negative: string; experience: string };
  alerts: { id: string | number; title: string; meta: string }[];
  cases: { id: string | number; title: string; meta: string }[];
};
const number = (value: number | null) => value === null ? "—" : value.toLocaleString("pt-BR");

export default function SellerSummaryView({ name, sellerId, mlUserId, actions, reputation, medal, mediationsPeriod, totalImpact, priority, recoveryMetrics, commerce, alerts, cases, reportOnly }: SellerSummaryViewProps) {
  const aboveMedalGoal = (Object.keys(recoveryLimits) as ImpactKey[]).some((key) => {
    const { rate, estimated } = recoveryMetrics[key];
    return !estimated && rate !== null && rate >= recoveryLimits[key] && rate <= 1;
  });
  const medalBadge = <MedalBadge medal={medal} aboveMedalGoal={aboveMedalGoal} />;
  const download = <SellerReportDownload data={{ name, sellerId, mlUserId, reputation, medal, mediationsPeriod, totalImpact, priority, recoveryMetrics, commerce, alerts, cases }} />;
  if (reportOnly) {
    return <section className="rounded-xl border border-spv-line bg-spv-surface p-5">
      <h2>Reputação e recuperação</h2>
      <p className="my-3 text-sm text-spv-muted">{reputation.available ? name : "Dados de reputação indisponíveis para esta conta."}</p>
      <div className={s.headingActions}>{actions}{download}</div>
    </section>;
  }
  return <div className={s.summary}>
    <section className={s.heading}>
      <div><p className={s.eyebrow}>SUA OPERAÇÃO, EM PERSPECTIVA</p><h1>{name === "-" ? "Resumo da conta" : name}</h1><p className={s.subtitle}>Uma leitura clara da sua reputação e dos próximos passos.</p></div>
      <div className={s.headingActions}>{actions}{download}</div>
    </section>
    {!reputation.available && <div className={s.notice} role="status"><CircleAlert size={18} /><span>Os dados de reputação não estão disponíveis. Atualize a página ou verifique a conexão com o Mercado Livre.</span></div>}
    <section className={s.metrics} aria-label="Indicadores da conta">
      <div><span>Reputação da conta</span><strong className={s.metricWord} data-level={reputation.available ? reputation.level : "unknown"}><i />{reputation.available ? reputation.label : "Indisponível"}</strong><small>Classificação do Mercado Livre</small></div>
      <div><span>Impactos registrados</span><strong>{number(totalImpact)}</strong><small>Indicadores de reputação</small></div>
      <div><span>Vendas concluídas</span><strong>{commerce.completed}</strong><small>No histórico retornado pelo ML</small></div>
      <div><span>Medalha da conta</span>{medalBadge}</div>
    </section>
    <div className={s.dashboardGrid}>
      <section className={`${s.panel} ${s.reputationPanel}`}>
        <div className={s.sectionHead}><div><span className={s.kicker}>COMO SUA CONTA ESTÁ</span><h2>Reputação do seller</h2></div><ShieldCheck size={20} /></div>
        <div className={s.gauge} data-level={reputation.available ? reputation.level : "unknown"}>
          <SellerReputationGauge level={reputation.level} label={reputation.label} available={reputation.available} />
          <span className={s.reputationBadge}>{reputation.available ? reputation.label : "Sem dados"}</span>
          <p>{reputation.available && reputation.score !== null ? `Score ${reputation.score}` : "Classificação conforme os dados da conta"}</p>
        </div>
        <div className={s.reputationFoot}>{medalBadge}</div>
      </section>
      <section className={s.panel}>
        <div className={s.sectionHead}><div><span className={s.kicker}>ONDE ESTÁ A ATENÇÃO</span><h2>Impactos na reputação</h2></div><span className={s.subtleBadge}>{number(totalImpact)} total</span></div>
        <div className={s.impactList}>
          {(Object.keys(impactIcons) as ImpactKey[]).map((key) => <ImpactRow
            key={key}
            metricKey={key}
            item={recoveryMetrics[key]}
            period={key === "mediations" ? mediationsPeriod : undefined}
          />)}
        </div>
        <div className={s.priorityNote}><CircleAlert size={18} /><p><strong>Prioridade da conta</strong><span>{priority}</span></p></div>
      </section>
    </div>
    <section className={s.commercePanel} aria-labelledby="commerce-title"><div><span className={s.kicker}>PANORAMA COMERCIAL</span><h2 id="commerce-title">Confiança, em números.</h2><p>Avaliações retornadas pelo Mercado Livre.</p></div><dl className={s.commerceStats}><div><dt>Positivas</dt><dd>{commerce.positive}</dd></div><div><dt>Neutras</dt><dd>{commerce.neutral}</dd></div><div><dt>Negativas</dt><dd>{commerce.negative}</dd></div></dl></section>
    <SellerRecoveryPanel metrics={recoveryMetrics} medalBadge={medalBadge} />
    <div className={s.activityGrid}>
      <Activity title="Alertas recentes" subtitle="Últimas ocorrências sincronizadas" empty="Nenhum alerta por enquanto." items={alerts} icon={<CircleAlert size={18} />} />
      <Activity title="Chamados em andamento" subtitle="Últimos casos ainda não finalizados" empty="Nenhum chamado em andamento." items={cases} icon={<Clock3 size={18} />} />
    </div>
    <details className={s.details}><summary>Detalhes da conta <span>Identificadores e informações complementares</span></summary><dl><div><dt>Seller ID</dt><dd>{sellerId}</dd></div><div><dt>Usuário Mercado Livre</dt><dd>{mlUserId || "—"}</dd></div><div><dt>Experiência ML</dt><dd>{commerce.experience}</dd></div><div><dt>Vendas canceladas no histórico</dt><dd>{commerce.canceled}</dd></div></dl></details>
  </div>;
}

function MedalBadge({ medal, aboveMedalGoal }: { medal: SellerMedal; aboveMedalGoal: boolean }) {
  const status = medal.state === "active" ? (aboveMedalGoal ? "Em risco pelas métricas" : "Medalha ativa")
    : medal.state === "previous" ? "Última medalha registrada"
    : medal.state === "none" ? "Sem medalha ativa"
    : "Medalha indisponível";

  return (
    <div className={s.medalBadge} data-tier={medal.tier ?? "unknown"} data-risk={medal.state === "active" && aboveMedalGoal}>
      <div className={s.medalIcon}><Award size={22} aria-hidden="true" /></div>
      <div>
        <strong>{medal.tier ? sellerMedals[medal.tier] : status}</strong>
        <small>{medal.tier ? status : medal.state === "none" ? "Categoria anterior sem registro" : "Dados do Mercado Livre indisponíveis"}</small>
      </div>
    </div>
  );
}

const impactIcons = {
  claims: MessageSquareWarning,
  mediations: Gavel,
  cancellations: Ban,
  delays: Truck,
};

type ImpactKey = keyof typeof impactIcons;
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 3 });
const severityLabels = {
  good: "Dentro da meta da medalha",
  warning: "Acima da meta da medalha",
  critical: "Acima da meta verde",
  unknown: "Taxa indisponível",
};

function ImpactRow({ metricKey, item, period }: {
  metricKey: ImpactKey;
  item: SellerSummaryViewProps["recoveryMetrics"][ImpactKey];
  period?: string;
}) {
  const Icon = impactIcons[metricKey];
  const green = greenRecoveryLimits[metricKey];
  const medal = recoveryLimits[metricKey];
  const { tone, fill } = impactSeverity(item.rate, medal, green);

  return (
    <div className={s.impactRow} data-tone={tone}>
      <div className={s.impactHeading}>
        <strong><Icon size={17} aria-hidden="true" />{item.label}</strong>
        <span>{tone !== "unknown" && item.rate !== null ? percent.format(item.rate) : "—"}</span>
      </div>
      <div className={s.impactTrack} aria-hidden="true" title={`Medalha abaixo de ${percent.format(medal)} · Verde até ${percent.format(green)}`}>
        <i style={{ clipPath: `inset(0 ${100 - fill}% 0 0)` }} />
        <b className={s.medalTick} />
        <b className={s.greenTick} />
      </div>
      <div className={s.impactMeta}>
        <strong>{severityLabels[tone]}{item.estimated && tone !== "unknown" && " · estimativa"}</strong>
        <small>{item.count !== null && `${number(item.count)} ${item.count === 1 ? "impacto" : "impactos"}`}{period && ` · ${period}`}</small>
      </div>
    </div>
  );
}

function Activity({ title, subtitle, empty, items, icon }: { title: string; subtitle: string; empty: string; items: SellerSummaryViewProps["alerts"]; icon: ReactNode }) {
  return <section className={s.panel}><div className={s.sectionHead}><div><span className={s.kicker}>{subtitle}</span><h2>{title}</h2></div>{icon}</div><div className={s.activityList}>{items.length ? items.map((item) => <Link href="/app/cases" key={item.id} className={s.activity}><div><strong>{item.title}</strong><span>{item.meta}</span></div><ArrowUpRight size={16} /></Link>) : <div className={s.empty}><CheckCheck size={25} /><p>{empty}</p></div>}</div><Link className={s.panelLink} href="/app/cases">Acompanhar chamados <ArrowRight size={15} /></Link></section>;
}
