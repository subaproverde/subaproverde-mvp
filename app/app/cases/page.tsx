"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Eye,
  Hash,
  MessageSquareText,
  Package,
  Search,
  Truck,
  UserRound,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabaseClient";
import { isAdminEmail } from "@/lib/adminEmails";
import { authFetch } from "@/lib/authFetch";
import { mlLabel, shippingLabels, type LogisticKey } from "@/lib/mlCasePresentation";

const ML_DEFENSE_HELP_URL = "https://www.mercadolivre.com.br/ajuda/hub/25040";

type ImpactType = "reclamacoes" | "atrasos" | "cancelamentos" | "mediacoes";
type CaseStatus = "open" | "closed" | "unknown";
type ReputationImpact = "impacting" | "not_impacting" | "unknown";
type RemovalEligibility = "eligible" | "not_eligible" | "unknown";

type ImpactItem = {
  id: string;
  type: ImpactType;
  title: string;
  reason: string;
  createdAt: string;
  updatedAt: string;
  ageLabel: string;
  buyerName: string;
  statusPill?: string;
  statusGroup?: CaseStatus;
  reputationImpact?: ReputationImpact;
  removalEligible?: RemovalEligibility;
  logisticKey?: LogisticKey;
  logisticType?: string;
  chip?: string;
  source?: string;
  claimId?: string | null;
  orderId?: string | null;
  shipmentId?: string | null;

  itemTitle?: string;
  itemId?: string | null;
  variationId?: string | null;
  quantity?: number;
  unitPrice?: number;
  currencyId?: string;
  thumbnail?: string;

  buyerNickname?: string;
  buyerFirstName?: string;
  buyerLastName?: string;
  buyerPhone?: string;
  buyerEmail?: string;

  orderStatus?: string;
  packId?: string | null;

  shippingMode?: string;
  trackingNumber?: string;
  shippingStatus?: string;
  shippingSubstatus?: string;
  dateDelivered?: string;
  dateEstimatedDelivery?: string;
  dateShipped?: string;
  expectedDispatchDate?: string;
  shippedAt?: string;
  invoiceIssued?: boolean;
  invoiceStatus?: string;
  invoiceIssuedAt?: string;
  invoiceNumber?: string;
};

type FilterCounts = {
  status?: Record<"all" | CaseStatus, number>;
  impact?: Record<"all" | ReputationImpact, number>;
  removal?: Record<RemovalEligibility, number>;
  logistics?: Record<"all" | LogisticKey, number>;
};

type Message = {
  id: string;
  from: "seller" | "buyer" | "mercadolivre";
  text: string;
  time: string;
  name?: string;
};

type CaseDetails = {
  claim?: {
    id?: string | null;
    type?: string;
    stage?: string;
    reason?: string;
    status?: string;
    resolution?: string;
    situation?: string;
    description?: string;
    players?: any;
    dateCreated?: string;
    lastUpdated?: string;
  };
  order?: {
    id?: string | null;
    packId?: string | null;
    status?: string;
    statusDetail?: string;
    dateCreated?: string;
    dateClosed?: string;
    totalAmount?: number;
    paidAmount?: number;
    currencyId?: string;
    tags?: string[];
  };
  item?: {
    title?: string;
    itemId?: string | null;
    variationId?: string | null;
    categoryId?: string | null;
    quantity?: number;
    unitPrice?: number;
    fullUnitPrice?: number;
    thumbnail?: string;
  };
  buyer?: {
    id?: string | null;
    nickname?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    docType?: string;
    docNumber?: string;
  };
  shipment?: {
    id?: string | null;
    status?: string;
    substatus?: string;
    shippingMode?: string;
    logisticType?: string;
    trackingNumber?: string;
    trackingMethod?: string;
    lastUpdated?: string;
    dateCreated?: string;
    dateShipped?: string;
    expectedDispatchDate?: string;
    shippedAt?: string;
    dateDelivered?: string;
    estimatedDelivery?: string;
    receiverAddress?: any;
    senderAddress?: any;
  };
  invoice?: {
    issued?: boolean;
    status?: string;
    issuedAt?: string;
    number?: string;
  };
};

const ROUTES = {
  dashboard: "/app",
};

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function displayText(v: any, fallback = "-") {
  if (v === null || v === undefined || v === "" || v === "—") return fallback;
  return String(v);
}

function hasUsefulValue(v: any) {
  return v !== null && v !== undefined && v !== "" && v !== "-" && v !== "â€”" && v !== "—";
}

function firstUseful(...values: any[]) {
  return values.find(hasUsefulValue) ?? null;
}

function shortText(value: any, max = 120) {
  const text = displayText(value, "").replace(/\s+/g, " ").trim();
  if (!text) return "-";
  return text.length > max ? `${text.slice(0, max - 1).trim()}...` : text;
}

function displayMoney(value?: number, currencyId?: string) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  const n = Number(value);

  try {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: currencyId || "BRL",
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currencyId || "R$"} ${n.toFixed(2)}`;
  }
}

function displayDateTime(value: any, fallback = "-") {
  const raw = displayText(value, "");
  if (!raw) return fallback;

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;

  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function invoiceStatusLabel(issued?: boolean, status?: string) {
  if (issued) return "NF emitida";
  const raw = displayText(status, "").toLowerCase();
  if (!raw) return "NF não identificada";
  if (raw.includes("cancel")) return "NF cancelada";
  if (raw.includes("error") || raw.includes("rejected") || raw.includes("rejeit")) return "NF com erro";
  return "NF não identificada";
}

function invoiceTone(issued?: boolean, status?: string) {
  const raw = displayText(status, "").toLowerCase();
  if (issued) return "border-emerald-300/30 bg-emerald-400/10 text-spv-accent-text";
  if (raw.includes("cancel") || raw.includes("error") || raw.includes("rejected") || raw.includes("rejeit")) {
    return "border-rose-300/30 bg-rose-400/10 text-rose-100";
  }
  return "border-amber-300/25 bg-amber-400/10 text-amber-100";
}

function joinName(first?: string, last?: string) {
  const a = displayText(first, "").trim();
  const b = displayText(last, "").trim();
  return `${a} ${b}`.trim() || "-";
}

function impactLabel(type?: ImpactType | string | null) {
  const labels: Record<string, string> = {
    reclamacoes: "Reclamação",
    atrasos: "Atraso",
    cancelamentos: "Cancelamento",
    mediacoes: "Mediação",
  };

  return labels[String(type ?? "")] ?? "Caso";
}

function impactTone(type?: ImpactType | string | null) {
  const tones: Record<string, string> = {
    reclamacoes: "border-emerald-400/25 bg-emerald-400/10 text-spv-accent-text",
    atrasos: "border-amber-400/25 bg-amber-400/10 text-amber-100",
    cancelamentos: "border-rose-400/25 bg-rose-400/10 text-rose-100",
    mediacoes: "border-sky-400/25 bg-sky-400/10 text-sky-100",
  };

  return tones[String(type ?? "")] ?? "border-spv-line bg-spv-surface text-spv-ink";
}

function statusGroupLabel(value?: CaseStatus) {
  const labels: Record<CaseStatus, string> = {
    open: "Aberta",
    closed: "Encerrada",
    unknown: "Status indefinido",
  };

  return labels[value ?? "unknown"];
}

function reputationImpactLabel(value?: ReputationImpact) {
  const labels: Record<ReputationImpact, string> = {
    impacting: "Impactando reputação",
    not_impacting: "Não impacta reputação",
    unknown: "Impacto não informado pelo Mercado Livre",
  };

  return labels[value ?? "unknown"];
}

function reputationImpactTone(value?: ReputationImpact) {
  const tones: Record<ReputationImpact, string> = {
    impacting: "border-rose-300/30 bg-rose-400/10 text-rose-100",
    not_impacting: "border-sky-300/25 bg-sky-400/10 text-sky-100",
    unknown: "border-amber-300/25 bg-amber-400/10 text-amber-100",
  };

  return tones[value ?? "unknown"];
}

function logisticLabel(value?: LogisticKey | string) {
  return shippingLabels[value as LogisticKey] ?? shippingLabels.outro;
}

function caseSituation(item: ImpactItem) {
  if (item.source === "claim" && item.statusPill) return item.statusPill;
  return mlLabel(item.statusPill, statusGroupLabel(item.statusGroup));
}

function MetricCard({
  labelTop,
  value,
  labelBottom,
  tint,
}: {
  labelTop: string;
  value: number;
  labelBottom: string;
  tint: "green" | "amber" | "rose" | "sky";
}) {
  const tintMap = {
    green: "bg-spv-surface border-spv-line text-spv-accent-text",
    amber: "bg-spv-surface border-spv-line text-amber-300",
    rose: "bg-spv-surface border-spv-line text-rose-300",
    sky: "bg-spv-surface border-spv-line text-sky-300",
  } as const;

  return (
    <div
      className={cn(
        "rounded-xl border px-4 py-3 shadow-none",
        tintMap[tint]
      )}
    >
      <div className="text-[11px] font-semibold opacity-80">{labelTop}</div>
      <div className="mt-1 text-2xl font-extrabold leading-none">{value}</div>
      <div className="mt-1 text-[12px] font-semibold opacity-90">{labelBottom}</div>
    </div>
  );
}

function SmallPill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-spv-line bg-spv-surface px-2 py-0.5 text-[11px] font-semibold text-spv-ink">
      {children}
    </span>
  );
}

function ButtonPrimary({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center justify-center rounded-xl bg-spv-accent px-4 py-2 text-sm font-semibold text-spv-on-accent hover:brightness-110"
    >
      {children}
    </button>
  );
}

function ButtonGhost({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center justify-center rounded-xl border border-spv-line bg-spv-surface px-4 py-2 text-sm font-semibold text-spv-ink hover:bg-spv-raised"
    >
      {children}
    </button>
  );
}

function TabButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-xl px-4 py-2 text-[13px] font-extrabold transition",
        active
          ? "bg-spv-surface border border-spv-line text-spv-ink shadow-none"
          : "text-spv-muted hover:text-spv-ink"
      )}
    >
      {children}
    </button>
  );
}

function FilterChip({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-[11px] font-extrabold transition",
        active
          ? "border-emerald-300/45 bg-spv-accent-soft text-spv-accent-text shadow-none"
          : "border-spv-line bg-spv-page text-spv-muted hover:border-spv-line hover:text-spv-ink"
      )}
    >
      <span>{label}</span>
      {typeof count === "number" && (
        <span className="rounded-full border border-spv-line bg-spv-surface px-1.5 py-0.5 text-[10px]">
          {count}
        </span>
      )}
    </button>
  );
}

function ImpactRow({
  item,
  selected,
  onSelect,
  onOpenDetails,
}: {
  item: ImpactItem;
  selected: boolean;
  onSelect: () => void;
  onOpenDetails: () => void;
}) {
  const buyer = firstUseful(joinName(item.buyerFirstName, item.buyerLastName), item.buyerName, item.buyerNickname);
  const product = firstUseful(item.itemTitle, impactLabel(item.type));
  const order = item.orderId ? "Pedido " + item.orderId : item.claimId ? "Reclamação " + item.claimId : "";
  const shipping = [logisticLabel(item.logisticKey), mlLabel(item.shippingStatus, "")]
    .filter(Boolean).join(" · ");
  const impact = item.reputationImpact;

  return (
    <article className={cn(
      "flex items-start gap-2 rounded-xl border transition-colors",
      selected ? "border-spv-accent bg-spv-accent-soft" : "border-spv-line bg-spv-surface hover:bg-spv-raised"
    )}>
      <button type="button" onClick={onSelect} aria-pressed={selected}
        className="min-w-0 flex-1 rounded-xl px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-spv-accent sm:px-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-semibold text-spv-accent-text">{caseSituation(item)}</span>
          {impact && impact !== "unknown" && (
            <span className={cn("rounded-full border px-2 py-0.5", reputationImpactTone(impact))}>
              {reputationImpactLabel(impact)}
            </span>
          )}
        </div>
        <p className="mt-1 break-words text-sm font-semibold leading-snug text-spv-ink">{product}</p>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-spv-muted">
          <span>Comprador: {displayText(buyer, "Não informado")}</span>
          {order && <span>{order}</span>}
          <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" />{shipping}</span>
        </div>
      </button>
      <button type="button" onClick={onOpenDetails} aria-label="Abrir detalhes do caso"
        className="mr-2 mt-2 inline-flex shrink-0 items-center gap-1 rounded-lg border border-spv-line bg-spv-surface px-2 py-1.5 text-xs font-semibold text-spv-ink hover:bg-spv-raised">
        <Eye className="h-4 w-4" /><span className="hidden sm:inline">Detalhes</span>
      </button>
    </article>
  );
}

function ChatBubble({ msg }: { msg: Message }) {
  const isSeller = msg.from === "seller";
  const isMercadoLivre = msg.from === "mercadolivre";

  return (
    <div className={cn("flex", isSeller ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[78%] flex items-end gap-2", isSeller ? "flex-row-reverse" : "flex-row")}>
        <div
          className={cn(
            "h-9 w-9 rounded-xl border shrink-0",
            isSeller
              ? "bg-emerald-500/15 border-emerald-400/20"
              : isMercadoLivre
              ? "bg-sky-500/15 border-sky-400/20"
              : "bg-spv-surface border-spv-line"
          )}
        />

        <div className={cn("min-w-0", isSeller ? "text-right" : "text-left")}>
          <div className={cn("text-[11px] font-semibold text-spv-muted", isSeller ? "pr-2" : "pl-2")}>
            {msg.name ?? (isSeller ? "Você" : isMercadoLivre ? "Mercado Livre" : "Comprador")} • {msg.time}
          </div>

          <div
            className={cn(
              "mt-1 rounded-xl px-4 py-3 text-[13px] leading-relaxed border",
              isSeller
                ? "bg-emerald-700 text-spv-ink border-emerald-800/30 shadow-none"
                : isMercadoLivre
                ? "bg-sky-500/10 text-sky-50 border-sky-400/20 shadow-none"
                : "bg-spv-surface text-spv-ink border-spv-line shadow-none"
            )}
          >
            {msg.text}
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-spv-line bg-spv-page px-3 py-3">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-spv-muted">
        {icon}
        {label}
      </div>
      <div className="mt-1 truncate text-[12px] font-semibold text-spv-ink">{value}</div>
    </div>
  );
}

function MessagePreview({
  loading,
  buyerMessages,
  mediationMessages,
}: {
  loading: boolean;
  buyerMessages: Message[];
  mediationMessages: Message[];
}) {
  const lastBuyer = buyerMessages[buyerMessages.length - 1];
  const lastMediation = mediationMessages[mediationMessages.length - 1];

  if (loading) {
    return (
      <div className="rounded-xl border border-spv-line bg-spv-page p-4 text-[12px] text-spv-muted">
        Carregando comunicação...
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-spv-line bg-spv-page p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] font-semibold text-spv-ink">
          <MessageSquareText className="h-4 w-4 text-sky-200" />
          Comunicação
        </div>
        <div className="flex gap-1.5 text-[10px] font-bold">
          <span className="rounded-full border border-spv-line bg-spv-surface px-2 py-1 text-spv-muted">
            comprador {buyerMessages.length}
          </span>
          <span className="rounded-full border border-sky-400/20 bg-sky-500/10 px-2 py-1 text-sky-100/75">
            mediação {mediationMessages.length}
          </span>
        </div>
      </div>

      <div className="mt-3 space-y-2 text-[12px]">
        <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
          <div className="font-bold text-spv-muted">Última com comprador</div>
          <div className="mt-1 leading-relaxed text-spv-ink">
            {lastBuyer ? shortText(`${lastBuyer.name}: ${lastBuyer.text}`, 150) : "Sem mensagem carregada."}
          </div>
        </div>
        <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
          <div className="font-bold text-spv-muted">Última mediação</div>
          <div className="mt-1 leading-relaxed text-spv-ink">
            {lastMediation
              ? shortText(`${lastMediation.name}: ${lastMediation.text}`, 150)
              : "Sem interação de mediação carregada."}
          </div>
        </div>
      </div>
    </div>
  );
}

function CaseSidePanel({
  selected,
  details,
  loadingDetails,
  loadingMessages,
  buyerMessages,
  mediationMessages,
  onOpenDetails,
}: {
  selected?: ImpactItem | null;
  details: CaseDetails | null;
  loadingDetails: boolean;
  loadingMessages: boolean;
  buyerMessages: Message[];
  mediationMessages: Message[];
  onOpenDetails: () => void;
}) {
  if (!selected) {
    return (
      <aside className="rounded-xl border border-spv-line bg-spv-surface p-5 text-[13px] text-spv-muted">
        Selecione um caso para ver a leitura operacional.
      </aside>
    );
  }

  const itemTitle = displayText(details?.item?.title, selected.itemTitle || selected.title);
  const thumbnail = displayText(details?.item?.thumbnail, selected.thumbnail);
  const buyerName = firstUseful(
    joinName(details?.buyer?.firstName, details?.buyer?.lastName),
    joinName(selected.buyerFirstName, selected.buyerLastName),
    selected.buyerName,
    details?.buyer?.nickname,
    selected.buyerNickname
  );
  const claimStatus = details?.claim?.situation || caseSituation(selected);
  const shipmentStatus = mlLabel(firstUseful(details?.shipment?.status, selected.shippingStatus));
  const shipmentModality = firstUseful(details?.shipment?.logisticType, logisticLabel(selected.logisticKey));

  return (
    <aside className="sticky top-28 space-y-4">
      <div className="rounded-xl border border-spv-line bg-spv-page p-5 shadow-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("rounded-full border px-2 py-1 text-[10px] font-semibold", impactTone(selected.type))}>
                {impactLabel(selected.type)}
              </span>
            </div>
            <div className="mt-3 text-[18px] font-semibold leading-tight text-spv-ink">{itemTitle}</div>
            <div className="mt-2 text-[12px] leading-relaxed text-spv-muted">
              {shortText(displayText(details?.claim?.description, selected.reason), 220)}
            </div>
          </div>

          {/^https?:\/\//i.test(thumbnail) ? (
            <img
              src={thumbnail}
              alt={itemTitle}
              className="h-16 w-16 shrink-0 rounded-xl border border-spv-line object-cover"
            />
          ) : (
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-spv-line bg-spv-surface">
              <Package className="h-6 w-6 text-spv-muted" />
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <InfoTile icon={<UserRound className="h-3.5 w-3.5" />} label="Comprador" value={displayText(buyerName)} />
          <InfoTile icon={<Hash className="h-3.5 w-3.5" />} label="Pedido" value={displayText(details?.order?.id, selected.orderId)} />
          <InfoTile icon={<AlertTriangle className="h-3.5 w-3.5" />} label="Reclamação" value={displayText(details?.claim?.id, selected.claimId)} />
          <InfoTile icon={<Truck className="h-3.5 w-3.5" />} label="Envio" value={displayText(details?.shipment?.id, selected.shipmentId)} />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {selected.reputationImpact && selected.reputationImpact !== "unknown" && (
            <span className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold", reputationImpactTone(selected.reputationImpact))}>
              {reputationImpactLabel(selected.reputationImpact)}
            </span>
          )}
          {selected.type === "atrasos" && (
            <span className={cn("rounded-full border px-2.5 py-1 text-[10px] font-semibold", invoiceTone(selected.invoiceIssued, selected.invoiceStatus))}>
              {invoiceStatusLabel(selected.invoiceIssued, selected.invoiceStatus)}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 text-[12px]">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-spv-line bg-spv-page px-3 py-2">
            <span className="text-spv-muted">Situação</span>
            <span className="truncate font-semibold text-spv-ink">{displayText(claimStatus)}</span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-spv-line bg-spv-page px-3 py-2">
            <span className="text-spv-muted">Rastreio</span>
            <span className="truncate font-semibold text-spv-ink">
              {displayText(details?.shipment?.trackingNumber, selected.trackingNumber)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-spv-line bg-spv-page px-3 py-2">
            <span className="text-spv-muted">Envio</span>
            <span className="truncate font-semibold text-spv-ink">{shipmentModality} · {shipmentStatus}</span>
          </div>
          {selected.type === "atrasos" && (
            <>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-spv-line bg-spv-page px-3 py-2">
                <span className="text-spv-muted">Prazo despacho ML</span>
                <span className="truncate font-semibold text-spv-ink">
                  {displayDateTime(details?.shipment?.expectedDispatchDate || selected.expectedDispatchDate)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-spv-line bg-spv-page px-3 py-2">
                <span className="text-spv-muted">Despacho realizado</span>
                <span className="truncate font-semibold text-spv-ink">
                  {displayDateTime(details?.shipment?.shippedAt || selected.shippedAt || selected.dateShipped)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-spv-line bg-spv-page px-3 py-2">
                <span className="text-spv-muted">Nota fiscal</span>
                <span className="truncate font-semibold text-spv-ink">
                  {invoiceStatusLabel(details?.invoice?.issued ?? selected.invoiceIssued, details?.invoice?.status ?? selected.invoiceStatus)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-spv-line bg-spv-page px-3 py-2">
                <span className="text-spv-muted">Emissão NF</span>
                <span className="truncate font-semibold text-spv-ink">
                  {displayDateTime(details?.invoice?.issuedAt || selected.invoiceIssuedAt)}
                </span>
              </div>
            </>
          )}
        </div>

        {loadingDetails && (
          <div className="mt-4 rounded-xl border border-spv-line bg-spv-surface p-3 text-[12px] text-spv-muted">
            Atualizando dados completos...
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <ButtonPrimary onClick={onOpenDetails}>
            <span className="inline-flex items-center gap-2">
              <Eye className="h-4 w-4" />
              Detalhe completo
            </span>
          </ButtonPrimary>
        </div>
      </div>

      <MessagePreview
        loading={loadingMessages}
        buyerMessages={buyerMessages}
        mediationMessages={mediationMessages}
      />
    </aside>
  );
}

function normalizeCasesResponse(json: any): ImpactItem[] {
  const rawList =
    (json?.cases as any[]) ||
    (json?.items as any[]) ||
    (Array.isArray(json) ? json : []);

  return (rawList ?? []).map((c: any, idx: number) => {
    const kind = String(c?.kind ?? c?.type ?? "").toLowerCase();

    let type: ImpactType = "reclamacoes";

    if (
      kind.includes("reclamacoes") ||
      kind.includes("reclamação") ||
      kind.includes("reclamacao") ||
      kind.includes("claim")
    ) {
      type = "reclamacoes";
    } else if (
      kind.includes("atrasos") ||
      kind.includes("atraso") ||
      kind.includes("delay") ||
      kind.includes("late")
    ) {
      type = "atrasos";
    } else if (
      kind.includes("cancelamentos") ||
      kind.includes("cancelamento") ||
      kind.includes("cancel")
    ) {
      type = "cancelamentos";
    } else if (
      kind.includes("mediacoes") ||
      kind.includes("mediações") ||
      kind.includes("mediacao") ||
      kind.includes("mediação") ||
      kind.includes("mediation")
    ) {
      type = "mediacoes";
    }

    const id = String(c?.id ?? c?.external_ref ?? c?.claim_id ?? idx);

    return {
      id,
      type,
      chip: c?.external_ref
        ? String(c.external_ref)
        : c?.claim_id
        ? `#${c.claim_id}`
        : c?.chip
        ? String(c.chip)
        : undefined,
      title: String(c?.title ?? c?.reason ?? c?.type ?? "Caso"),
      reason: String(c?.note ?? c?.description ?? c?.details ?? c?.reason ?? "—"),
      createdAt: String(c?.createdAt ?? c?.created_at ?? c?.date_created ?? "—"),
      updatedAt: String(c?.updatedAt ?? c?.updated_at ?? c?.last_updated ?? "—"),
      ageLabel: String(c?.ageLabel ?? c?.age_label ?? c?.time_ago ?? "—"),
      buyerName: String(c?.buyerName ?? c?.buyer_name ?? c?.buyer?.nickname ?? "Comprador"),
      statusPill: String(c?.statusPill ?? c?.status ?? c?.status_pill ?? "—"),
      statusGroup: (c?.statusGroup ?? c?.status_group ?? "unknown") as CaseStatus,
      reputationImpact: (c?.reputationImpact ?? c?.reputation_impact ?? "unknown") as ReputationImpact,
      removalEligible: (c?.removalEligible ?? c?.removal_eligible ?? "unknown") as RemovalEligibility,
      logisticKey: (c?.logisticKey ?? c?.logistic_key ?? "outro") as LogisticKey,
      logisticType: c?.logisticType ? String(c.logisticType) : undefined,
      source: c?.source ? String(c.source) : undefined,
      claimId: c?.claimId ? String(c.claimId) : null,
      orderId: c?.orderId ? String(c.orderId) : null,
      shipmentId: c?.shipmentId ? String(c.shipmentId) : null,

      itemTitle: c?.itemTitle ? String(c.itemTitle) : "—",
      itemId: c?.itemId ? String(c.itemId) : null,
      variationId: c?.variationId ? String(c.variationId) : null,
      quantity: Number(c?.quantity ?? 0),
      unitPrice: Number(c?.unitPrice ?? 0),
      currencyId: c?.currencyId ? String(c.currencyId) : "BRL",
      thumbnail: c?.thumbnail ? String(c.thumbnail) : "—",

      buyerNickname: c?.buyerNickname ? String(c.buyerNickname) : "Comprador",
      buyerFirstName: c?.buyerFirstName ? String(c.buyerFirstName) : "—",
      buyerLastName: c?.buyerLastName ? String(c.buyerLastName) : "—",
      buyerPhone: c?.buyerPhone ? String(c.buyerPhone) : "—",
      buyerEmail: c?.buyerEmail ? String(c.buyerEmail) : "—",

      orderStatus: c?.orderStatus ? String(c.orderStatus) : "—",
      packId: c?.packId
        ? String(c.packId)
        : c?.pack_id
        ? String(c.pack_id)
        : c?.raw?.pack_id
        ? String(c.raw.pack_id)
        : null,

      shippingMode: c?.shippingMode ? String(c.shippingMode) : "—",
      trackingNumber: c?.trackingNumber ? String(c.trackingNumber) : "—",
      shippingStatus: c?.shippingStatus ? String(c.shippingStatus) : "—",
      shippingSubstatus: c?.shippingSubstatus ? String(c.shippingSubstatus) : "—",
      dateDelivered: c?.dateDelivered ? String(c.dateDelivered) : "—",
      dateEstimatedDelivery: c?.dateEstimatedDelivery ? String(c.dateEstimatedDelivery) : "—",
      dateShipped: c?.dateShipped ? String(c.dateShipped) : "—",
      expectedDispatchDate: c?.expectedDispatchDate ? String(c.expectedDispatchDate) : "—",
      shippedAt: c?.shippedAt ? String(c.shippedAt) : "—",
      invoiceIssued: Boolean(c?.invoiceIssued),
      invoiceStatus: c?.invoiceStatus ? String(c.invoiceStatus) : "—",
      invoiceIssuedAt: c?.invoiceIssuedAt ? String(c.invoiceIssuedAt) : "—",
      invoiceNumber: c?.invoiceNumber ? String(c.invoiceNumber) : "—",
    };
  });
}

export default function CasesPage() {
  const [activeTab, setActiveTab] = useState<ImpactType>("reclamacoes");
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [authorizationMessage, setAuthorizationMessage] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("ml_access");
    if (!result) return;
    if (result === "blocked") {
      setAuthorizationMessage("A SPV recebeu a autorização, mas o Mercado Livre ainda recusou o acesso a pedidos ou reclamações.");
    } else if (result === "unavailable") {
      setAuthorizationMessage("A SPV recebeu a autorização, mas a consulta de pedidos e reclamações não respondeu durante a verificação.");
    } else if (result === "verified") {
      setAuthorizationMessage("O Mercado Livre confirmou o acesso a pedidos e reclamações.");
    }
    url.searchParams.delete("ml_access");
    url.searchParams.delete("ml_connected");
    window.history.replaceState(window.history.state, "", url);
  }, []);
  const [reconnecting, setReconnecting] = useState(false);
  const [items, setItems] = useState<ImpactItem[]>([]);
  const [sellerId, setSellerId] = useState<string | null>(null);
  const [sellerName, setSellerName] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closed">("all");
  const [impactFilter, setImpactFilter] = useState<"all" | ReputationImpact>("all");
  const [logisticFilter, setLogisticFilter] = useState<"all" | LogisticKey>("all");
  const [delayReadIncomplete, setDelayReadIncomplete] = useState(false);
  const [claimsTruncated, setClaimsTruncated] = useState(false);
  const [filterCounts, setFilterCounts] = useState<FilterCounts | null>(null);

  const [apiCounts, setApiCounts] = useState<{
    reclamacoes: number;
    atrasos: number;
    cancelamentos: number;
    mediacoes: number;
  } | null>(null);

  async function reconnectSeller() {
    if (!sellerId || reconnecting) return;
    setReconnecting(true);
    try {
      const params = new URLSearchParams({ sellerId, json: "1" });
      const res = await authFetch(`/api/ml/connect?${params}`);
      const result = await res.json();
      if (!res.ok || !result?.authUrl) throw new Error("Não foi possível iniciar a reconexão desta conta.");
      window.location.assign(result.authUrl);
    } catch {
      setReconnecting(false);
      setError("Não foi possível iniciar a reconexão desta conta.");
    }
  }

  const [buyerMessages, setBuyerMessages] = useState<Message[]>([]);
  const [mediationMessages, setMediationMessages] = useState<Message[]>([]);
  const [messageTab, setMessageTab] = useState<"buyer" | "mediation">("buyer");
  const [details, setDetails] = useState<CaseDetails | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  function openDetails(itemId: string) {
    setSelectedId(itemId);
    setDetailsOpen(true);
  }

  function closeDetails() {
    setDetailsOpen(false);
  }

  const counts = useMemo(() => {
    if (apiCounts) return apiCounts;

    const base = { reclamacoes: 0, atrasos: 0, cancelamentos: 0, mediacoes: 0 };
    for (const it of items) base[it.type] = (base[it.type] ?? 0) + 1;
    return base;
  }, [items, apiCounts]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;

    return items.filter((item) =>
      [
        item.title,
        item.reason,
        item.chip,
        item.buyerName,
        item.buyerNickname,
        item.orderId,
        item.claimId,
        item.shipmentId,
        item.statusPill,
        item.itemTitle,
        item.statusGroup,
        item.reputationImpact,
        item.removalEligible,
        item.logisticType,
        item.expectedDispatchDate,
        item.shippedAt,
        item.invoiceStatus,
        item.invoiceIssuedAt,
        item.invoiceNumber,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [items, query]);

  const selected = useMemo(
    () => visibleItems.find((x) => x.id === selectedId) ?? visibleItems[0] ?? items[0],
    [items, selectedId, visibleItems]
  );

  useEffect(() => {
    if (!visibleItems.length) return;
    if (!visibleItems.some((item) => item.id === selectedId)) {
      setSelectedId(visibleItems[0].id);
    }
  }, [selectedId, visibleItems]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError(null);
        setNeedsReconnect(false);

        const { data } = await supabaseBrowser.auth.getUser();
        const user = data?.user;

        if (!user?.id) throw new Error("Você não está logado. Faça login novamente.");

        const requestedSellerId =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("sellerId")?.trim()
            : "";

        let canUseRequestedSeller = false;
        if (requestedSellerId) {
          const adminByEmail = isAdminEmail(user.email);
          let adminRpc = false;
          try {
            const { data: adminData } = await supabaseBrowser.rpc("is_admin");
            adminRpc = !!adminData;
          } catch {
            adminRpc = false;
          }
          canUseRequestedSeller = adminByEmail || !!adminRpc;
        }

        let sidBackend = "";
        let resolvedSellerName = "";

        if (requestedSellerId && canUseRequestedSeller) {
          sidBackend = requestedSellerId;
        } else {
          const rSeller = await authFetch(`/api/me/seller?userId=${encodeURIComponent(user.id)}`, {
            cache: "no-store",
          });

          const jSeller = await rSeller.json().catch(() => ({}));

          if (!rSeller.ok || !jSeller?.sellerId) {
            throw new Error(jSeller?.error ?? "Não foi possível identificar o seller desta conta.");
          }

          sidBackend = String(jSeller.sellerId);
          resolvedSellerName = String(jSeller.nickname ?? "").trim();
        }

        try {
          const sidLocal = localStorage.getItem("activeSellerId");

          if (sidLocal !== sidBackend) {
            localStorage.setItem("activeSellerId", sidBackend);
          }
        } catch {}

        const sid = sidBackend;

        setSellerId(sid);
        setSellerName(resolvedSellerName);

        const params = new URLSearchParams({
          sellerId: sid,
          page: String(page),
          limit: "10",
          type: activeTab,
          statusFilter,
          impactFilter,
          logisticFilter,
        });

        const res = await authFetch(
          `/api/ml/cases?${params.toString()}`,
          { cache: "no-store" }
        );

        const json = await res.json().catch(() => ({}));
        if (json?.totalPages) {
          setTotalPages(json.totalPages);
        }
        if (json?.nickname) {
          setSellerName(String(json.nickname));
        }
        if (json?.counts) {
          setApiCounts({
            reclamacoes: Number(json.counts.reclamacoes ?? 0),
            atrasos: Number(json.counts.atrasos ?? 0),
            cancelamentos: Number(json.counts.cancelamentos ?? 0),
            mediacoes: Number(json.counts.mediacoes ?? 0),
          });
        }
        if (!res.ok || json?.ok === false) {
          if (alive) setNeedsReconnect(json?.code === "PA_UNAUTHORIZED_RESULT_FROM_POLICIES");
          throw new Error(json?.error ?? `Falha ao buscar casos (${res.status})`);
        }

        const norm = normalizeCasesResponse(json);

        if (!alive) return;

        setFilterCounts(json?.filterCounts ?? null);
        setClaimsTruncated(json?.claimsTruncated === true);
        setDelayReadIncomplete(json?.delayReadIncomplete === true);
        setItems(norm);
        setSelectedId(norm[0]?.id ?? "");
      } catch (e: any) {
        if (!alive) return;
        setError(e?.message ?? "Erro desconhecido");
        setItems([]);
        setFilterCounts(null);
        setClaimsTruncated(false);
        setDelayReadIncomplete(false);
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
}, [page, activeTab, statusFilter, impactFilter, logisticFilter]);
useEffect(() => {
  setPage(1);
}, [activeTab, statusFilter, impactFilter, logisticFilter]);

useEffect(() => {
  setStatusFilter("all");
  setImpactFilter("all");
  setLogisticFilter("all");
}, [activeTab]);

  useEffect(() => {
    let alive = true;

    (async () => {
      if (!sellerId || !selected) {
        setDetails(null);
        return;
      }

      try {
        setDetails(null);
        setLoadingDetails(true);

        const params = new URLSearchParams();
        params.set("sellerId", sellerId);

        if (selected.orderId) params.set("orderId", selected.orderId);
        if (selected.shipmentId) params.set("shipmentId", selected.shipmentId);
        if (selected.claimId) params.set("claimId", selected.claimId);

        const res = await authFetch(`/api/ml/cases/details?${params.toString()}`, {
          cache: "no-store",
        });

        const json = await res.json().catch(() => ({}));

        if (!alive) return;

        if (!res.ok || json?.ok === false) {
          setDetails(null);
          return;
        }

        setDetails(json?.details ?? null);
      } catch {
        if (!alive) return;
        setDetails(null);
      } finally {
        if (!alive) return;
        setLoadingDetails(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [sellerId, selected]);

  useEffect(() => {
    let alive = true;

    (async () => {
      if (!sellerId || !selected) {
        setBuyerMessages([]);
        setMediationMessages([]);
        return;
      }

      try {
        setLoadingMessages(true);

        const params = new URLSearchParams();
        params.set("sellerId", sellerId);

        if (selected.packId) {
          params.set("packId", selected.packId);
        }

        if (selected.orderId) {
          params.set("orderId", selected.orderId);
        }

        if (selected.claimId) {
          params.set("caseId", selected.claimId);
        }

        if (!selected.packId && !selected.claimId && !selected.orderId) {
          setBuyerMessages([]);
          setMediationMessages([]);
          return;
        }

        const res = await authFetch(`/api/ml/cases/messages?${params.toString()}`, {
          cache: "no-store",
        });

        const json = await res.json().catch(() => ({}));

        if (!alive) return;

        if (!res.ok || json?.ok === false) {
          setBuyerMessages([]);
          setMediationMessages([]);
          return;
        }

        const buyerMsgs: Message[] = (json?.buyerMessages ?? []).map((m: any, i: number) => {
          const from: "seller" | "buyer" =
            m?.from === "seller" ? "seller" : "buyer";

          return {
            id: "b-" + String(m?.id ?? i),
            from,
            text: String(m?.message ?? m?.text ?? "—"),
            time: m?.date_created
              ? new Date(m.date_created).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "--:--",
            name: from === "seller" ? "Você" : "Comprador",
          };
        });

        const mediationMsgs: Message[] = (json?.mediationMessages ?? []).map((m: any, i: number) => {
          const from: "seller" | "buyer" | "mercadolivre" =
            m?.from === "seller"
              ? "seller"
              : m?.from === "buyer"
              ? "buyer"
              : "mercadolivre";

          return {
            id: "m-" + String(m?.id ?? i),
            from,
            text: String(m?.message ?? m?.text ?? "—"),
            time: m?.date_created
              ? new Date(m.date_created).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "--:--",
            name:
              from === "seller"
                ? "Você"
                : from === "buyer"
                ? "Comprador"
                : "Mercado Livre",
          };
        });

        setBuyerMessages(buyerMsgs);
        setMediationMessages(mediationMsgs);
      } catch {
        if (!alive) return;
        setBuyerMessages([]);
        setMediationMessages([]);
      } finally {
        if (!alive) return;
        setLoadingMessages(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [sellerId, selected]);

  useEffect(() => {
    if (detailsOpen) setMessageTab("buyer");
  }, [selectedId, detailsOpen]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDetailsOpen(false);
      }
    }

    if (detailsOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", onKeyDown);
    }

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [detailsOpen]);

  const detailItemTitle = displayText(details?.item?.title, selected?.itemTitle || selected?.title || "-");
  const detailThumbnail = displayText(details?.item?.thumbnail, selected?.thumbnail);
  const detailBuyerNickname = displayText(details?.buyer?.nickname, selected?.buyerNickname || selected?.buyerName);
  const detailBuyerName = joinName(
    details?.buyer?.firstName ?? selected?.buyerFirstName,
    details?.buyer?.lastName ?? selected?.buyerLastName
  );

  return (
    <div className="mx-auto max-w-[1480px] px-6 lg:px-8 py-8">
      <div className="flex items-start justify-between gap-6">
        <div>
          <Link
            href={ROUTES.dashboard}
            className="inline-flex items-center gap-2 text-[12px] font-semibold text-spv-accent-text hover:text-spv-accent-text"
          >
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
            Voltar ao Dashboard
          </Link>

          <h1 className="mt-2 text-[34px] leading-tight font-extrabold text-spv-ink">
            Casos e Reclamações
          </h1>

          <p className="mt-1 text-[13px] text-spv-ink">
            {loading
              ? "Carregando dados..."
              : "Visualize impactos por categoria e abra detalhes da venda + mensagens."}
          </p>

          {!!sellerId && (
            <p className="mt-1 text-[12px] text-spv-muted">
              Conta: <span className="font-semibold text-spv-ink">{sellerName || "Mercado Livre"}</span>
              <span className="mx-1 text-spv-muted">•</span>
              ID: <span className="font-mono">{sellerId}</span>
            </p>
          )}

          {authorizationMessage && (
            <p role="status" className="mt-3 text-sm text-spv-ink">{authorizationMessage}</p>
          )}
          {error && (
            <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[12px] text-rose-200">
              <p>{error}</p>
              {needsReconnect && sellerId && (
                <button type="button" className="mt-2 font-semibold underline" disabled={reconnecting} onClick={reconnectSeller}>
                  {reconnecting ? "Abrindo autorização..." : "Reconectar esta conta ao Mercado Livre"}
                </button>
              )}
            </div>
          )}
        </div>

        <a
          href={ML_DEFENSE_HELP_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center rounded-xl border border-emerald-300/25 bg-emerald-500/15 px-3 py-2 text-[11px] font-extrabold uppercase tracking-wide text-spv-accent-text shadow-none hover:bg-emerald-500/22 sm:px-4 sm:py-3 sm:text-[12px]"
        >
          Abrir defesa no ML
        </a>

        <div className="hidden sm:flex items-center gap-3 rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none px-4 py-3 shadow-none">
          <div className="h-10 w-10 rounded-xl bg-spv-surface border border-spv-line" />
          <div className="leading-tight">
            <div className="text-[13px] font-extrabold text-spv-ink">{sellerName || "Conta Mercado Livre"}</div>
            <div className="text-[11px] text-spv-accent-text font-semibold">
              Reputação • ações & sugestões
            </div>
          </div>
        </div>
      </div>

      <section className="mt-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <MetricCard labelTop="Reclamações" value={counts.reclamacoes} labelBottom="impactos" tint="green" />
          <MetricCard labelTop="Atrasos" value={counts.atrasos} labelBottom="impactos" tint="amber" />
          <MetricCard labelTop="Cancelamentos" value={counts.cancelamentos} labelBottom="impactos" tint="rose" />
          <MetricCard labelTop="Mediações" value={counts.mediacoes} labelBottom="impactos" tint="sky" />
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-spv-line bg-spv-surface shadow-none">
        <div className="border-b border-spv-line px-5 py-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <TabButton active={activeTab === "reclamacoes"} onClick={() => setActiveTab("reclamacoes")}>
              Reclamações
            </TabButton>
            <TabButton active={activeTab === "atrasos"} onClick={() => setActiveTab("atrasos")}>
              Atrasos
            </TabButton>
            <TabButton active={activeTab === "cancelamentos"} onClick={() => setActiveTab("cancelamentos")}>
              Cancelamentos
            </TabButton>
            <TabButton active={activeTab === "mediacoes"} onClick={() => setActiveTab("mediacoes")}>
              Mediações
            </TabButton>
          </div>

            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center xl:w-auto">
              <a
                href={ML_DEFENSE_HELP_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-300/25 bg-emerald-500/18 px-4 text-[12px] font-extrabold uppercase tracking-wide text-spv-accent-text shadow-none hover:bg-emerald-500/26"
              >
                <MessageSquareText className="h-4 w-4" />
                Abrir chamado no ML
              </a>

              <label className="relative block min-w-0 sm:w-[360px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-spv-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar por pedido, comprador, reclamação ou situação"
                  className="h-11 w-full rounded-xl border border-spv-line bg-spv-page pl-10 pr-4 text-[13px] font-semibold text-spv-ink outline-none placeholder:text-spv-muted focus:border-emerald-300/50"
                />
              </label>
            </div>
        </div>

          <div className="mt-4 space-y-3">
            {(activeTab === "reclamacoes" || activeTab === "mediacoes") && (
              <div>
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-spv-muted">
                  Situação
                </div>
                <div className="flex flex-wrap gap-2">
                  <FilterChip
                    active={statusFilter === "all"}
                    label="Todas"
                    count={filterCounts?.status?.all}
                    onClick={() => setStatusFilter("all")}
                  />
                  <FilterChip
                    active={statusFilter === "open"}
                    label="Abertas"
                    count={filterCounts?.status?.open}
                    onClick={() => setStatusFilter("open")}
                  />
                  <FilterChip
                    active={statusFilter === "closed"}
                    label="Encerradas"
                    count={filterCounts?.status?.closed}
                    onClick={() => setStatusFilter("closed")}
                  />
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-spv-muted">
                Reputação
              </div>
              <div className="flex flex-wrap gap-2">
                <FilterChip
                  active={impactFilter === "all"}
                  label="Todos"
                  count={filterCounts?.impact?.all}
                  onClick={() => setImpactFilter("all")}
                />
                <FilterChip
                  active={impactFilter === "impacting"}
                  label="Impactando"
                  count={filterCounts?.impact?.impacting}
                  onClick={() => setImpactFilter("impacting")}
                />
                <FilterChip
                  active={impactFilter === "not_impacting"}
                  label="Não impactando"
                  count={filterCounts?.impact?.not_impacting}
                  onClick={() => setImpactFilter("not_impacting")}
                />
              </div>
            </div>

            {activeTab === "atrasos" && (
              <div>
                <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-spv-muted">
                  Logística do atraso
                </div>
                <div className="flex flex-wrap gap-2">
                  <FilterChip active={logisticFilter === "all"} label="Todas"
                    count={filterCounts?.logistics?.all} onClick={() => setLogisticFilter("all")} />
                  {(["flex", "agencia_ml", "full", "coleta", "correios", "transportadora", "mercado_envios", "outro"] as const)
                    .map((key) => <FilterChip key={key} active={logisticFilter === key}
                      label={shippingLabels[key]} count={filterCounts?.logistics?.[key]}
                      onClick={() => setLogisticFilter(key)} />)}
                </div>
              </div>
            )}
          </div>

        </div>

        <div className="grid grid-cols-1 gap-0 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
        <div className="border-spv-line p-5 xl:border-r">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-spv-ink">Casos encontrados</div>
              <div className="mt-1 text-[11px] font-semibold text-spv-muted">
                {loading ? "Atualizando casos..." : `${visibleItems.length} de ${items.length} casos nesta visão`}
              </div>
            </div>
            {selected && (
              <span className="rounded-full border border-spv-line bg-spv-page px-3 py-1.5 text-[11px] font-bold text-spv-muted">
                Selecionado: {selected.chip ?? selected.claimId ?? selected.orderId ?? selected.id}
              </span>
            )}
          </div>
          {activeTab === "reclamacoes" && claimsTruncated && !loading && (
            <p className="mb-3 text-xs text-spv-muted">A consulta cobre as reclamações mais recentes. Os totais de impactos abaixo do título vêm das métricas da conta.</p>
          )}
          {activeTab === "reclamacoes" && !loading && !!filterCounts?.impact?.unknown && (
            <p className="mb-3 text-xs text-spv-muted">O Mercado Livre não confirmou o impacto de {filterCounts.impact.unknown} caso(s) consultado(s).</p>
          )}
          {activeTab === "atrasos" && delayReadIncomplete && !loading && (
            <p className="mb-3 text-xs text-spv-muted">Leitura parcial. A lista detalhada ainda não cobre todos os atrasos do contador oficial do Mercado Livre.</p>
          )}
          <div className="space-y-2">
          {!loading && !error && !delayReadIncomplete && items.length === 0 && (
            <div className="rounded-xl border border-spv-line bg-spv-surface p-5 text-[13px] text-spv-ink">
              Nenhum caso nessa categoria.
            </div>
          )}

          {!loading && items.length > 0 && visibleItems.length === 0 && (
            <div className="rounded-xl border border-spv-line bg-spv-surface p-5 text-[13px] text-spv-ink">
              Nenhum caso encontrado para essa busca.
            </div>
          )}

          {visibleItems.map((it) => (
            <ImpactRow
              key={it.id}
              item={it}
              selected={it.id === selected?.id}
              onSelect={() => setSelectedId(it.id)}
              onOpenDetails={() => openDetails(it.id)}
            />

          ))}
          </div>
          {totalPages > 1 && (
  <div className="flex justify-center gap-2 mt-4 flex-wrap">
    <button
      onClick={() => setPage((p) => Math.max(1, p - 1))}
      disabled={page === 1}
      className="px-3 py-1 rounded-lg border text-sm bg-spv-surface text-spv-ink border-spv-line disabled:opacity-40"
    >
      Anterior
    </button>

    {Array.from({ length: totalPages }, (_, i) => i + 1)
      .filter((p) => {
        if (totalPages <= 7) return true;
        return p === 1 || p === totalPages || Math.abs(p - page) <= 1;
      })
      .map((p, idx, arr) => {
        const prev = arr[idx - 1];
        const showGap = prev && p - prev > 1;

        return (
          <div key={p} className="flex items-center gap-2">
            {showGap ? <span className="text-spv-muted">...</span> : null}
            <button
              onClick={() => setPage(p)}
              className={`px-3 py-1 rounded-lg border text-sm ${
                p === page
                  ? "bg-spv-accent-soft text-spv-accent-text"
                  : "bg-spv-surface text-spv-ink border-spv-line"
              }`}
            >
              {p}
            </button>
          </div>
        );
      })}

    <button
      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
      disabled={page === totalPages}
      className="px-3 py-1 rounded-lg border text-sm bg-spv-surface text-spv-ink border-spv-line disabled:opacity-40"
    >
      Próxima
    </button>
  </div>
)}
        </div>

          <div className="p-5">
            <CaseSidePanel
              selected={selected}
              details={details}
              loadingDetails={loadingDetails}
              loadingMessages={loadingMessages}
              buyerMessages={buyerMessages}
              mediationMessages={mediationMessages}
              onOpenDetails={() => selected && openDetails(selected.id)}
            />
          </div>
        </div>
      </section>

      {detailsOpen && selected && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-none-sm p-4"
          onClick={closeDetails}
        >
          <div
            className="w-full max-w-6xl max-h-[90vh] overflow-auto rounded-xl border border-spv-line bg-spv-page shadow-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-spv-line bg-spv-page backdrop-blur-none px-5 py-4">
              <div>
                <div className="text-[18px] font-extrabold text-spv-ink">Detalhes do caso</div>
                <div className="mt-1 text-[12px] text-spv-muted">
                  {selected.title} {selected.chip ? `• ${selected.chip}` : ""}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={ML_DEFENSE_HELP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center rounded-xl border border-emerald-300/25 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-spv-accent-text hover:bg-emerald-500/22"
                >
                  Abrir defesa no ML
                </a>
                <SmallPill>{selected?.source ? `Fonte: ${selected.source}` : "API (parcial)"}</SmallPill>
                <ButtonGhost onClick={closeDetails}>Fechar</ButtonGhost>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-4 p-5">
              <div className="col-span-12 lg:col-span-4">
                <div className="rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none shadow-none p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[12px] font-extrabold text-spv-ink">Resumo do caso</div>
                    <SmallPill>{selected?.type ?? "-"}</SmallPill>
                  </div>

                  <div className="mt-4 rounded-xl border border-spv-line bg-spv-surface p-4">
                    <div className="flex items-start gap-3">
                      {detailThumbnail && detailThumbnail !== "-" ? (
                        <img
                          src={detailThumbnail}
                          alt={detailItemTitle}
                          className="h-16 w-16 rounded-xl object-cover border border-spv-line"
                        />
                      ) : (
                        <div className="h-16 w-16 rounded-xl bg-spv-surface border border-spv-line" />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-extrabold text-spv-ink">{selected?.chip ?? "#—"}</div>
                        <div className="mt-1 text-[14px] font-bold text-spv-ink">{detailItemTitle}</div>
                        <div className="mt-1 text-[12px] text-spv-muted">
                          {displayText(details?.claim?.description, selected?.reason)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] text-spv-muted">
                      <div>
                        <div className="opacity-75">Criada</div>
                        <div className="font-semibold text-spv-ink">
                          {displayText(details?.claim?.dateCreated, selected?.createdAt)}
                        </div>
                      </div>
                      <div>
                        <div className="opacity-75">Atualização</div>
                        <div className="font-semibold text-spv-ink">
                          {displayText(details?.claim?.lastUpdated, selected?.updatedAt)}
                        </div>
                      </div>
                      <div>
                        <div className="opacity-75">Status</div>
                        <div className="font-semibold text-spv-ink">
                          {details?.claim?.situation || (selected ? caseSituation(selected) : "Não informado")}
                        </div>
                      </div>
                      <div>
                        <div className="opacity-75">Idade</div>
                        <div className="font-semibold text-spv-ink">{displayText(selected?.ageLabel)}</div>
                      </div>
                      <div>
                        <div className="opacity-75">ID da reclamação</div>
                        <div className="font-semibold text-spv-ink break-all">
                          {displayText(details?.claim?.id, selected?.claimId)}
                        </div>
                      </div>
                      <div>
                        <div className="opacity-75">Order ID</div>
                        <div className="font-semibold text-spv-ink break-all">
                          {displayText(details?.order?.id, selected?.orderId)}
                        </div>
                      </div>
                      <div>
                        <div className="opacity-75">Shipment ID</div>
                        <div className="font-semibold text-spv-ink break-all">
                          {displayText(details?.shipment?.id, selected?.shipmentId)}
                        </div>
                      </div>
                      <div>
                        <div className="opacity-75">ID do pacote</div>
                        <div className="font-semibold text-spv-ink break-all">
                          {displayText(details?.order?.packId, selected?.packId)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-spv-line bg-spv-page p-3 text-[12px] leading-relaxed text-spv-muted">
                    Use os blocos ao lado para conferir venda, envio, reclamação e histórico de mensagens antes de decidir a tratativa.
                  </div>

                  {loadingDetails && (
                    <div className="mt-4 rounded-xl border border-spv-line bg-spv-surface p-3 text-[12px] text-spv-ink">
                      Carregando detalhes completos...
                    </div>
                  )}
                </div>
              </div>

              <div className="col-span-12 lg:col-span-8 space-y-4">
                <div className="rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none shadow-none p-5">
                  <div className="text-[12px] font-extrabold text-spv-ink">Dados da venda</div>

                  <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3 text-[12px]">
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Produto</div>
                      <div className="mt-1 font-semibold text-spv-ink">{detailItemTitle}</div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Item ID</div>
                      <div className="mt-1 font-semibold text-spv-ink break-all">
                        {displayText(details?.item?.itemId, selected?.itemId)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Variação</div>
                      <div className="mt-1 font-semibold text-spv-ink break-all">
                        {displayText(details?.item?.variationId, selected?.variationId)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Quantidade</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {details?.item?.quantity ?? selected?.quantity ?? "-"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Valor unitário</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayMoney(
                          details?.item?.unitPrice ?? selected?.unitPrice,
                          details?.order?.currencyId ?? selected?.currencyId
                        )}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Status do pedido</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {mlLabel(firstUseful(details?.order?.status, selected?.orderStatus))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Valor total</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayMoney(details?.order?.totalAmount, details?.order?.currencyId)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Valor pago</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayMoney(details?.order?.paidAmount, details?.order?.currencyId)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Detalhe do status</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {mlLabel(details?.order?.statusDetail)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none shadow-none p-5">
                  <div className="text-[12px] font-extrabold text-spv-ink">Comprador</div>

                  <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3 text-[12px]">
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Nickname</div>
                      <div className="mt-1 font-semibold text-spv-ink">{detailBuyerNickname}</div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Nome</div>
                      <div className="mt-1 font-semibold text-spv-ink">{detailBuyerName}</div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Telefone</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayText(details?.buyer?.phone, selected?.buyerPhone)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3 md:col-span-2">
                      <div className="text-spv-muted">Email</div>
                      <div className="mt-1 font-semibold text-spv-ink break-all">
                        {displayText(details?.buyer?.email, selected?.buyerEmail)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Documento</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayText(details?.buyer?.docType)} {displayText(details?.buyer?.docNumber, "")}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none shadow-none p-5">
                  <div className="text-[12px] font-extrabold text-spv-ink">Envio e rastreio</div>

                  <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3 text-[12px]">
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Modo de envio</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {mlLabel(firstUseful(details?.shipment?.shippingMode, selected?.shippingMode))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Tracking</div>
                      <div className="mt-1 font-semibold text-spv-ink break-all">
                        {displayText(details?.shipment?.trackingNumber, selected?.trackingNumber)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Status do envio</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {mlLabel(firstUseful(details?.shipment?.status, selected?.shippingStatus))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Substatus</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {mlLabel(firstUseful(details?.shipment?.substatus, selected?.shippingSubstatus))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Logística</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayText(details?.shipment?.logisticType, logisticLabel(selected?.logisticKey))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Método tracking</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayText(details?.shipment?.trackingMethod)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Data de envio</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayDateTime(details?.shipment?.dateShipped || selected?.dateShipped)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Prazo despacho ML</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayDateTime(details?.shipment?.expectedDispatchDate || selected?.expectedDispatchDate)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Despacho realizado</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayDateTime(details?.shipment?.shippedAt || selected?.shippedAt || selected?.dateShipped)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Entrega estimada</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayDateTime(details?.shipment?.estimatedDelivery || selected?.dateEstimatedDelivery)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Data entregue</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayDateTime(details?.shipment?.dateDelivered || selected?.dateDelivered)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none shadow-none p-5">
                  <div className="text-[12px] font-extrabold text-spv-ink">Nota fiscal</div>

                  <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-[12px]">
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Situação</div>
                      <div className={cn("mt-1 inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold", invoiceTone(details?.invoice?.issued ?? selected?.invoiceIssued, details?.invoice?.status ?? selected?.invoiceStatus))}>
                        {invoiceStatusLabel(details?.invoice?.issued ?? selected?.invoiceIssued, details?.invoice?.status ?? selected?.invoiceStatus)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Emissão</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayDateTime(details?.invoice?.issuedAt || selected?.invoiceIssuedAt)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Número</div>
                      <div className="mt-1 font-semibold text-spv-ink break-all">
                        {displayText(details?.invoice?.number, selected?.invoiceNumber)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Status API</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {mlLabel(firstUseful(details?.invoice?.status, selected?.invoiceStatus))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none shadow-none p-5">
                  <div className="text-[12px] font-extrabold text-spv-ink">Reclamação</div>

                  <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-3 text-[12px]">
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Tipo</div>
                      <div className="mt-1 font-semibold text-spv-ink">{mlLabel(details?.claim?.type)}</div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Stage</div>
                      <div className="mt-1 font-semibold text-spv-ink">{mlLabel(details?.claim?.stage)}</div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3">
                      <div className="text-spv-muted">Resolution</div>
                      <div className="mt-1 font-semibold text-spv-ink">{displayText(details?.claim?.resolution)}</div>
                    </div>
                    <div className="rounded-xl border border-spv-line bg-spv-surface p-3 md:col-span-3">
                      <div className="text-spv-muted">Descrição detalhada</div>
                      <div className="mt-1 font-semibold text-spv-ink">
                        {displayText(details?.claim?.description, selected?.reason)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-spv-line bg-spv-surface backdrop-blur-none shadow-none p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="h-11 w-11 rounded-xl bg-spv-surface border border-spv-line" />
                      <div className="leading-tight">
                        <div className="text-[13px] font-extrabold text-spv-ink">
                          {selected?.buyerName ?? "Comprador"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-spv-muted font-semibold">
                          Histórico de mensagens
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex items-center rounded-full border border-spv-line bg-spv-surface px-3 py-1.5 text-[11px] font-extrabold text-spv-ink">
                      {selected?.claimId || selected?.packId || selected?.orderId ? "Mensagens reais" : "Sem mensagens"}
                    </span>
                  </div>

                  <div className="mt-5">
                    {loadingMessages ? (
                      <div className="rounded-xl border border-spv-line bg-spv-surface p-4 text-[13px] text-spv-ink">
                        Carregando mensagens...
                      </div>
                    ) : !selected?.claimId && !selected?.packId && !selected?.orderId ? (
                      <div className="rounded-xl border border-spv-line bg-spv-surface p-4 text-[13px] text-spv-ink">
                        Este item não possui reclamação, pacote ou pedido vinculado para carregar mensagens.
                      </div>
                    ) : buyerMessages.length === 0 && mediationMessages.length === 0 ? (
                      <div className="rounded-xl border border-spv-line bg-spv-surface p-4 text-[13px] text-spv-ink">
                        Nenhuma mensagem encontrada para este caso.
                      </div>
                    ) : (
                      <>
                        <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-spv-line bg-spv-page p-2">
                          <button
                            onClick={() => setMessageTab("buyer")}
                            className={cn(
                              "rounded-xl px-4 py-2 text-[12px] font-extrabold transition",
                              messageTab === "buyer"
                                ? "bg-spv-surface text-spv-ink border border-spv-line"
                                : "text-spv-muted hover:text-spv-ink"
                            )}
                          >
                            Mensagens com comprador
                            <span className="ml-2 rounded-full bg-spv-surface px-2 py-0.5 text-[10px]">
                              {buyerMessages.length}
                            </span>
                          </button>

                          <button
                            onClick={() => setMessageTab("mediation")}
                            className={cn(
                              "rounded-xl px-4 py-2 text-[12px] font-extrabold transition",
                              messageTab === "mediation"
                                ? "bg-sky-500/15 text-sky-100 border border-sky-400/20"
                                : "text-spv-muted hover:text-spv-ink"
                            )}
                          >
                            Mediação Mercado Livre
                            <span className="ml-2 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px]">
                              {mediationMessages.length}
                            </span>
                          </button>
                        </div>

                        {messageTab === "buyer" ? (
                          <div className="space-y-3">
                            {buyerMessages.length === 0 ? (
                              <div className="rounded-xl border border-spv-line bg-spv-surface p-4 text-[13px] text-spv-muted">
                                Sem mensagens com comprador.
                              </div>
                            ) : (
                              buyerMessages.map((m) => <ChatBubble key={m.id} msg={m} />)
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {mediationMessages.length === 0 ? (
                              <div className="rounded-xl border border-sky-400/20 bg-sky-500/10 p-4 text-[13px] text-sky-100/80">
                                Sem mensagens de mediação para este caso.
                              </div>
                            ) : (
                              mediationMessages.map((m) => <ChatBubble key={m.id} msg={m} />)
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
