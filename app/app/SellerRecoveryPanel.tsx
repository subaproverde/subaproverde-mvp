import { medalRecovery, recoveryLimits } from "@/lib/medalRecovery";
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

export default function SellerRecoveryPanel({
  metrics,
}: {
  metrics: Record<keyof typeof recoveryLimits, RecoveryMetric>;
}) {
  const indicators = (Object.keys(recoveryLimits) as (keyof typeof recoveryLimits)[]).map((key) => {
    const metric = metrics[key];
    const limit = recoveryLimits[key];
    return { ...metric, key, limit, ...medalRecovery(metric.count, metric.rate, limit) };
  });
  const above = indicators.filter((item) => item.state === "above" && !item.estimated).length;
  const allReached = indicators.every((item) => item.state === "reached" && !item.estimated);
  const hasEstimate = indicators.some((item) => item.removals || item.estimated);

  return (
    <section className={`${s.commercePanel} ${s.recoveryPanel}`} aria-labelledby="recovery-title">
      <header>
        <h2 id="recovery-title">Panorama de Recuperação</h2>
        <p>Impactos a serem removidos para recuperar a reputação.</p>
        <p>{above > 0
          ? `${above} ${above === 1 ? "indicador acima do limite" : "indicadores acima do limite"} para a medalha.`
          : allReached
            ? "Os quatro indicadores atendem às metas de reputação da medalha."
            : "Algumas metas ainda precisam de confirmação."}</p>
      </header>

      <dl className={`${s.commerceStats} ${s.recoveryStats}`}>
        {indicators.map((item) => (
          <div key={item.key}>
            <dt>{item.label}</dt>
            <dd className={s.recoveryRate}>{item.rate !== null && item.state !== "unavailable" ? formatRate.format(item.rate) : "—"}</dd>
            <dd className={s.recoveryDetail}>Meta abaixo de {formatRate.format(item.limit)}{item.estimated && " · Taxa estimada"}</dd>
            <dd className={s.recoveryResult} data-status={item.state}>
              <span>Recuperar Medalha</span>
              <strong>{item.state === "reached"
                ? item.estimated ? "DENTRO DA META ESTIMADA" : "JÁ ALCANÇADO"
                : item.removals !== null
                  ? `≈ ${formatCount.format(item.removals)} ${item.removals === 1 ? "remoção" : "remoções"}`
                  : item.state === "above" ? "Quantidade indisponível" : "Dados indisponíveis"}</strong>
              {item.state === "above" && (
                <small>{item.reduction === 0
                  ? `Reduzir para abaixo de ${formatRate.format(item.limit)}`
                  : `Reduzir mais de ${item.reduction < 0.0001 ? "< 0,0001" : formatPoints.format(item.reduction)} p.p.`.replace("mais de <", "ao menos")}</small>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p>{hasEstimate && "As quantidades estimadas usam a taxa e os impactos de cada indicador. "}A medalha também depende dos demais critérios do Mercado Livre.</p>
    </section>
  );
}
