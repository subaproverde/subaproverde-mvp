import type { ReactNode } from "react";
import { greenRecoveryLimits, recoveryForLimit, recoveryLimits } from "@/lib/medalRecovery";
import s from "./seller-home.module.css";

export type RecoveryMetric = {
  label: string;
  count: number | null;
  rate: number | null;
  estimated?: boolean;
};

const formatRate = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 4 });
const formatPoints = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });
const formatCount = new Intl.NumberFormat("pt-BR");

function RecoveryTarget({ title, metric, limit, inclusive }: {
  title: string;
  metric: RecoveryMetric;
  limit: number;
  inclusive: boolean;
}) {
  const result = recoveryForLimit(metric.count, metric.rate, limit, inclusive);
  let status = "Dados indisponíveis";
  if (result.state === "reached") {
    status = metric.estimated ? "Dentro da meta estimada" : "JÁ ALCANÇADO";
  } else if (result.state === "above") {
    status = result.removals === null
      ? "Quantidade indisponível"
      : `≈ ${formatCount.format(result.removals)} ${result.removals === 1 ? "remoção" : "remoções"}`;
  }

  return (
    <dd className={s.recoveryResult} data-status={result.state}>
      <span>{title}</span>
      <small>Meta {inclusive ? "até" : "abaixo de"} {formatRate.format(limit)}</small>
      <strong>{status}</strong>
      {result.state === "above" && (
        <small>{result.reduction < 0.0001
          ? `Reduzir para ${inclusive ? "até" : "abaixo de"} ${formatRate.format(limit)}`
          : `Reduzir ${inclusive ? "" : "mais de "}${formatPoints.format(result.reduction)} p.p.`}</small>
      )}
    </dd>
  );
}

export default function SellerRecoveryPanel({
  metrics,
  medalBadge,
}: {
  metrics: Record<keyof typeof recoveryLimits, RecoveryMetric>;
  medalBadge: ReactNode;
}) {
  const keys = Object.keys(recoveryLimits) as (keyof typeof recoveryLimits)[];

  return (
    <section className={`${s.commercePanel} ${s.recoveryPanel}`} aria-labelledby="recovery-title">
      <header className={s.recoveryHeader}><div>
        <h2 id="recovery-title">Panorama de Recuperação</h2>
        <p>Impactos a remover para atingir as metas de cor verde e de medalha.</p>
        </div>
        {medalBadge}
      </header>

      <dl className={`${s.commerceStats} ${s.recoveryStats}`}>
        {keys.map((key) => {
          const metric = metrics[key];
          const rateAvailable = metric.rate !== null && metric.rate >= 0 && metric.rate <= 1;

          return (
            <div key={key}>
              <dt>{metric.label}</dt>
              <dd className={s.recoveryRate}>{rateAvailable ? formatRate.format(metric.rate!) : "—"}</dd>
              {rateAvailable && metric.estimated && <dd className={s.recoveryDetail}>Taxa estimada</dd>}
              <RecoveryTarget title="Recuperar cor verde" metric={metric} limit={greenRecoveryLimits[key]} inclusive />
              <RecoveryTarget title="Recuperar Medalha" metric={metric} limit={recoveryLimits[key]} inclusive={false} />
            </div>
          );
        })}
      </dl>
      <p>As remoções são estimadas pela taxa e pelos impactos de cada indicador. A medalha também depende dos demais critérios do Mercado Livre.</p>
    </section>
  );
}