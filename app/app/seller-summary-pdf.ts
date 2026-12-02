import { jsPDF } from "jspdf";
import { greenRecoveryLimits, impactSeverity, recoveryForLimit, recoveryLimits } from "../../lib/medalRecovery";
import { sellerMedals } from "../../lib/sellerMedal";
import type { SellerSummaryViewProps } from "./SellerSummaryView";

export type SellerReportData = Omit<SellerSummaryViewProps, "actions" | "reportOnly">;

const colors = {
  dark: "#122b23", ink: "#183129", muted: "#4d675e", line: "#d8e4dc", pale: "#f3f8f4",
  green: "#237347", lime: "#b8ef75", amber: "#8e4b04", red: "#a82837", violet: "#5b4583",
};
const accent = { good: colors.green, warning: colors.amber, critical: colors.red, unknown: colors.muted };
const fmt = new Intl.NumberFormat("pt-BR");
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 3 });
const points = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const keys = Object.keys(recoveryLimits) as (keyof typeof recoveryLimits)[];
const W = 182;
const margin = 14;

const suggestions = {
  claims: "Revise o motivo e as evidências dos impactos ativos. Priorize pedidos com fundamento para revisão.",
  mediations: "Confira as mediações que afetam a reputação, os prazos e as decisões da plataforma.",
  cancellations: "Separe os cancelamentos atribuídos à loja e confira quais podem ser revisados.",
  delays: "Compare a previsão com o despacho registrado e reúna comprovantes das divergências.",
};

function goal(count: number | null, rate: number | null, limit: number, inclusive: boolean, estimated?: boolean) {
  const result = recoveryForLimit(count, rate, limit, inclusive);
  if (result.state === "unavailable") return "Taxa indisponível";
  if (result.state === "reached") return estimated ? "Dentro da meta estimada" : "Já alcançado";
  const reduction = result.reduction < 0.001
    ? `Reduzir para ${inclusive ? "até" : "abaixo de"} ${percent.format(limit)}`
    : `${inclusive ? "" : "Mais de "}${points.format(result.reduction)} p.p. a reduzir`;
  return [result.removals === null ? "Quantidade indisponível" : `Est. ${fmt.format(result.removals)} ${result.removals === 1 ? "remoção" : "remoções"}`, reduction].join("\n");
}

export function createSellerReport(report: SellerReportData, logo?: Uint8Array, generatedAt = new Date()) {
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const account = report.name === "-" ? "Resumo da conta" : report.name;
  const date = generatedAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  const medalName = report.medal.tier ? sellerMedals[report.medal.tier]
    : report.medal.state === "unavailable" ? "Medalha indisponível" : "Sem medalha ativa";
  const metrics = keys.map((key) => {
    const metric = report.recoveryMetrics[key];
    const green = greenRecoveryLimits[key];
    const medal = recoveryLimits[key];
    return { ...metric, ...impactSeverity(metric.rate, medal, green), key, green, medal };
  });
  const aboveMedal = metrics.some((metric) => !metric.estimated && (metric.tone === "warning" || metric.tone === "critical"));
  const medalDetail = report.medal.state === "active" ? (aboveMedal ? "Ativa · acima da meta em algum indicador" : "Medalha ativa")
    : report.medal.state === "previous" ? "Última medalha registrada"
    : report.medal.state === "none" ? "Categoria anterior sem registro" : "Sem dados do Mercado Livre";
  const medalInk = report.medal.tier === "gold" ? colors.amber : report.medal.tier === "platinum" ? colors.violet : colors.muted;

  function write(value: string, x: number, y: number, size = 10, color = colors.ink, bold = false) {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(color);
    pdf.text(value, x, y);
  }

  function wrap(value: string, x: number, y: number, width: number, size = 10, color = colors.ink, bold = false) {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    const lines: string[] = pdf.splitTextToSize(value, width);
    const lineHeight = size * 0.44;
    lines.forEach((line, i) => write(line, x, y + i * lineHeight, size, color, bold));
    return lines.length * lineHeight;
  }

  function block(x: number, y: number, width: number, height: number, fill = colors.pale) {
    pdf.setFillColor(fill);
    pdf.roundedRect(x, y, width, height, 3, 3, "F");
  }

  function short(value: string, width: number, size: number) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(size);
    if (pdf.getTextWidth(value) <= width) return value;
    let clipped = value;
    while (pdf.getTextWidth(clipped + "...") > width && clipped.length) clipped = clipped.slice(0, -1);
    return clipped + "...";
  }

  function header(section: string, title: string) {
    pdf.setFillColor(colors.dark);
    pdf.rect(0, 0, 210, 40, "F");
    pdf.setFillColor(colors.lime);
    pdf.rect(0, 40, 210, 1.5, "F");
    write(section.toUpperCase(), margin, 11, 9, colors.lime, true);
    write(title, margin, 22, 22, "#ffffff", true);
    write(short(account, 114, 10), margin, 32, 10, "#ffffff", true);
    if (logo?.length) {
      block(150, 10, 46, 20, "#ffffff");
      const image = pdf.getImageProperties(logo);
      const scale = Math.min(40 / image.width, 15 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      pdf.addImage(logo, "PNG", 173 - width / 2, 20 - height / 2, width, height, "spv");
    } else {
      write("SUBA PRO VERDE", 150, 21, 12, colors.lime, true);
    }
  }

  function section(title: string, y: number) {
    write(title, margin, y, 14, colors.dark, true);
  }

  function indicator(label: string, value: string, x: number, y: number, width: number, color = colors.ink) {
    block(x, y, width, 22);
    write(label, x + 4, y + 6, 8, colors.muted, true);
    wrap(value, x + 4, y + 12, width - 8, 11, color, true);
  }

  function gauge() {
    const shades = ["#b11d38", "#eb531f", "#f8b010", "#e3cf22", "#85bf3a", "#20884a"];
    const x = 47, y = 145, radius = 24;
    for (let index = 0; index < shades.length; index++) {
      pdf.setDrawColor(shades[index]);
      pdf.setLineWidth(5);
      for (let degree = 182 + index * 30; degree < 208 + index * 30; degree += 2) {
        const start = degree * Math.PI / 180;
        const end = (degree + 2) * Math.PI / 180;
        pdf.line(x + Math.cos(start) * radius, y + Math.sin(start) * radius, x + Math.cos(end) * radius, y + Math.sin(end) * radius);
      }
    }
    const level = ["vermelho", "laranja", "amarelo", "verde"].indexOf(report.reputation.level);
    if (report.reputation.available && level >= 0) {
      const angle = (198 + level * 48) * Math.PI / 180;
      pdf.setDrawColor(colors.dark);
      pdf.setLineWidth(1.25);
      pdf.line(x, y, x + 21 * Math.cos(angle), y + 21 * Math.sin(angle));
      pdf.setFillColor(colors.dark);
      pdf.circle(x, y, 2.4, "F");
    }
    pdf.setLineWidth(0.2);
  }

  header("Radar SPV · Panorama executivo", "Relatório de reputação");
  write(`Emitido em ${date} (Brasília)`, margin, 48, 9, colors.muted);
  const widths = [41, 39, 41, 52];
  const overview = [
    ["Reputação da conta", report.reputation.available ? report.reputation.label : "Indisponível", colors.ink],
    ["Impactos registrados", report.totalImpact === null ? "Sem dados" : fmt.format(report.totalImpact), colors.ink],
    ["Vendas concluídas", report.commerce.completed, colors.ink],
    ["Medalha da conta", medalName, medalInk],
  ];
  let x = margin;
  overview.forEach(([label, value, color], i) => {
    indicator(label, value, x, 55, widths[i], color);
    x += widths[i] + 3;
  });

  block(margin, 85, 65, 89);
  write("Termômetro da conta", 19, 95, 11, colors.dark, true);
  gauge();
  write(report.reputation.available ? report.reputation.label : "Sem dados", 19, 155, 10, colors.dark, true);
  write(report.reputation.available && report.reputation.score !== null ? `Score ${report.reputation.score}` : "Classificação do Mercado Livre", 19, 161, 8, colors.muted);
  wrap(medalDetail, 19, 168, 55, 7.5, medalInk);

  block(83, 85, 113, 89);
  write("Impactos na reputação", 88, 95, 11, colors.dark, true);
  const status = { good: "Dentro da meta da medalha", warning: "Acima da meta da medalha", critical: "Acima da meta verde", unknown: "Taxa indisponível" };
  metrics.forEach((metric, index) => {
    const y = 103 + index * 17;
    write(metric.label, 88, y, 9, colors.ink, true);
    write(metric.tone === "unknown" || metric.rate === null ? "-" : percent.format(metric.rate), 175, y, 9, accent[metric.tone], true);
    pdf.setFillColor(colors.line);
    pdf.roundedRect(88, y + 2, 103, 2.2, 1, 1, "F");
    const segments = [[0, 38, "#65b94c"], [38, 72, "#e4a440"], [72, 100, "#d85458"]] as const;
    for (const [from, to, color] of segments) {
      if (metric.fill <= from) break;
      pdf.setFillColor(color);
      pdf.rect(88 + from * 1.03, y + 2, (Math.min(metric.fill, to) - from) * 1.03, 2.2, "F");
    }
    const count = metric.count === null ? "Sem contagem" : `${fmt.format(metric.count)} impactos`;
    const period = metric.key === "mediations" && report.mediationsPeriod ? ` · ${report.mediationsPeriod}` : "";
    write(`${status[metric.tone]}${metric.estimated && metric.tone !== "unknown" ? " · estimativa" : ""}`, 88, y + 8, 7, accent[metric.tone], true);
    write(count + period, 158, y + 8, 7, colors.muted);
  });

  section("Onde agir primeiro", 188);
  const candidates = metrics.filter((metric) => !metric.estimated && metric.rate !== null && metric.tone !== "unknown");
  const critical = candidates.filter((metric) => metric.tone === "critical").sort((a, b) => b.rate! / b.green - a.rate! / a.green);
  const near = candidates.filter((metric) => metric.tone === "warning").sort((a, b) => b.rate! / b.medal - a.rate! / a.medal);
  const first = critical[0] ?? near[0];
  const other = (critical.length ? critical : near)[1];
  const actions = first ? [
    [`Prioridade · ${first.label}`, `${percent.format(first.rate!)} ante a meta ${first.tone === "critical" ? "verde de " + percent.format(first.green) : "da medalha de " + percent.format(first.medal)}. ${suggestions[first.key]}`],
    other ? [`Em seguida · ${other.label}`, `${percent.format(other.rate!)} ante a meta ${other.tone === "critical" ? "verde de " + percent.format(other.green) : "da medalha de " + percent.format(other.medal)}. ${suggestions[other.key]}`]
      : ["Acompanhe a meta", "Depois de uma revisão confirmada, atualize a leitura para verificar se a taxa mudou."],
  ] : [
    ["Indicadores disponíveis", candidates.length
      ? "As taxas verificáveis estão dentro da meta da medalha. Continue acompanhando os impactos ativos e as novas ocorrências."
      : "As taxas verificáveis estão indisponíveis. Atualize a conexão com o Mercado Livre antes de priorizar tratativas."],
  ];
  actions.push(["Prioridade por volume no painel", report.priority]);
  let insightY = 195;
  for (const [label, detail] of actions) {
    block(margin, insightY, W, 21, label.startsWith("Prioridade") ? "#e7f4dc" : colors.pale);
    write(label, 19, insightY + 6, 9, colors.green, true);
    wrap(detail, 19, insightY + 11, W - 10, 9, colors.muted);
    insightY += 25;
  }

  pdf.addPage();
  header("Radar SPV · Metas da conta", "Panorama de recuperação");
  write("Remoções estimadas para cada meta, calculadas a partir da leitura da conta.", margin, 51, 9, colors.muted);
  block(margin, 58, W, 12, colors.dark);
  write("Indicador / taxa", 19, 65.5, 9, "#ffffff", true);
  write("Recuperar cor verde", 79, 65.5, 9, "#ffffff", true);
  write("Recuperar medalha", 139, 65.5, 9, "#ffffff", true);
  metrics.forEach((metric, index) => {
    const y = 73 + index * 25;
    block(margin, y, W, 22);
    write(metric.label, 19, y + 7, 10, colors.ink, true);
    write(metric.tone === "unknown" || metric.rate === null ? "Taxa indisponível" : percent.format(metric.rate), 19, y + 13, 9, accent[metric.tone], true);
    if (metric.estimated) write("Taxa estimada", 19, y + 18, 7, colors.muted);
    write(`Até ${percent.format(metric.green)}`, 79, y + 6, 8, colors.green, true);
    wrap(goal(metric.count, metric.rate, metric.green, true, metric.estimated), 79, y + 12, 54, 8);
    write(`Abaixo de ${percent.format(metric.medal)}`, 139, y + 6, 8, medalInk, true);
    wrap(goal(metric.count, metric.rate, metric.medal, false, metric.estimated), 139, y + 12, 52, 8);
  });
  wrap("As estimativas consideram a base atual de cada indicador. Uma venda pode aparecer em mais de uma métrica. A medalha depende também dos demais critérios do Mercado Livre.", margin, 178, W, 8, colors.muted);

  section("Panorama comercial", 197);
  indicator("Avaliações positivas", report.commerce.positive, margin, 203, 58, colors.green);
  indicator("Avaliações neutras", report.commerce.neutral, 76, 203, 58, colors.amber);
  indicator("Avaliações negativas", report.commerce.negative, 138, 203, 58, colors.red);

  section("Detalhes da conta", 240);
  block(margin, 247, W, 25);
  wrap(`Seller ID: ${report.sellerId || "-"}\nUsuário Mercado Livre: ${report.mlUserId || "-"}`, 19, 255, 85, 9, colors.muted);
  wrap(`Experiência ML: ${report.commerce.experience}\nVendas canceladas no histórico: ${report.commerce.canceled}`, 111, 255, 80, 9, colors.muted);

  if (report.alerts.length || report.cases.length) {
    pdf.addPage();
    header("Radar SPV · Acompanhamento", "Atividade da conta");
    let y = 54;
    for (const group of [
      { title: "Alertas recentes", items: report.alerts, empty: "Nenhum alerta listado na leitura do painel." },
      { title: "Chamados em andamento", items: report.cases, empty: "Nenhum chamado em andamento listado na leitura do painel." },
    ]) {
      if (y > 245) { pdf.addPage(); header("Radar SPV · Acompanhamento", "Atividade da conta"); y = 54; }
      section(group.title, y);
      y += 8;
      if (group.items.length === 0) {
        write(group.empty, margin, y, 9, colors.muted);
        y += 12;
      }
      for (const item of group.items) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        const titleHeight = pdf.splitTextToSize(item.title, W - 10).length * 4.4;
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8.5);
        const height = 6.5 + titleHeight + pdf.splitTextToSize(item.meta, W - 10).length * 3.74;
        if (y + height > 275) {
          pdf.addPage();
          header("Radar SPV · Acompanhamento", "Atividade da conta");
          section(group.title, 54);
          y = 62;
        }
        block(margin, y, W, height);
        wrap(item.title, 19, y + 5.5, W - 10, 10, colors.ink, true);
        wrap(item.meta, 19, y + 6.5 + titleHeight, W - 10, 8.5, colors.muted);
        y += height + 3;
      }
      y += 7;
    }
  } else {
    write("Atividade da conta: sem alertas recentes ou chamados em andamento na leitura.", margin, 277, 8, colors.muted);
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setDrawColor(colors.line);
    pdf.line(margin, 281, 196, 281);
    write("SUBA PRO VERDE · Dados exibidos no painel da conta", margin, 287, 8, colors.muted);
    write(`${page} / ${pages}`, 186, 287, 8, colors.muted);
  }
  return pdf;
}
