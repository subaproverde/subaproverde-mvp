import { claimImpact, claimOrderId, claimSituation, claimStatus, shippingCategory, shippingLabels, type LogisticKey } from "@/lib/mlCasePresentation";
import { NextRequest, NextResponse } from "next/server";
import { getValidMlAccessToken } from "@/lib/mlToken";
import { getMediationImpactMetric } from "@/lib/mlReputation";
import { authErrorResponse, requireSellerAccess } from "@/lib/apiAuth";

export const maxDuration = 60;

type ImpactType = "reclamacoes" | "atrasos" | "cancelamentos" | "mediacoes";
type CaseStatus = "open" | "closed" | "unknown";
type ReputationImpact = "impacting" | "not_impacting" | "unknown";
type RemovalEligibility = "eligible" | "not_eligible" | "unknown";

const impactCache = new Map<string, { expires: number; value: ReputationImpact }>();

async function readClaimImpact(account: string, id: string, token: string): Promise<ReputationImpact> {
  const key = account + ":" + id;
  const cached = impactCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  const reply = await fetchJson("https://api.mercadolibre.com/post-purchase/v1/claims/" + id + "/affects-reputation", token)
    .catch(() => null);
  const value = claimImpact(reply?.res.ok ? reply.json?.affects_reputation : null);
  if (value !== "unknown") {
    if (impactCache.size >= 2000) impactCache.delete(impactCache.keys().next().value!);
    impactCache.set(key, { expires: Date.now() + 60_000, value });
  }
  return value;
}

function asArray<T = any>(value: any): T[] {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.results)) return value.results;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.items)) return value.items;
  return [];
}

function safeStr(v: any, fallback = "—") {
  if (v === null || v === undefined || v === "") return fallback;
  return String(v);
}

function safeNum(v: any, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toIsoOrDash(v: any) {
  if (!v) return "—";
  return String(v);
}

function firstValue(...values: any[]) {
  return values.find((value) => value !== null && value !== undefined && value !== "");
}

function timeAgo(dateStr?: string | null) {
  if (!dateStr) return "—";
  const t = new Date(dateStr).getTime();
  if (Number.isNaN(t)) return "—";

  const diffMs = Date.now() - t;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 60) return `${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  return `${diffD} d`;
}

function claimTypeOf(claim: { type?: string }): ImpactType {
  if (claim.type === "cancel_purchase" || claim.type === "cancel_sale") return "cancelamentos";
  return "reclamacoes";
}

function orderIsCancelled(o: any) {
  const raw = [o?.status, o?.tags?.join(" "), o?.status_detail]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return raw.includes("cancel");
}

function shipmentLooksDelayed(sh: any) {
  const status = String(sh?.status ?? "").toLowerCase();
  const substatus = String(sh?.substatus ?? "").toLowerCase();

  const raw = [
    status,
    substatus,
    sh?.substatus_history?.map((x: any) => x?.substatus).join(" "),
    sh?.tracking_status,
    sh?.tracking?.status,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (
    raw.includes("delay") ||
    raw.includes("late") ||
    raw.includes("demora") ||
    raw.includes("atras")
  ) {
    return true;
  }

  const created = new Date(sh?.date_created ?? 0).getTime();
  if (!Number.isNaN(created)) {
    const ageDays = (Date.now() - created) / (1000 * 60 * 60 * 24);

    if (
      ageDays >= 2 &&
      ["ready_to_ship", "pending", "handling", "shipped"].includes(status)
    ) {
      return true;
    }
  }

  return false;
}

function valuesText(value: any, depth = 0): string {
  if (value === null || value === undefined || depth > 4) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => valuesText(item, depth + 1)).join(" ");
  }
  if (typeof value === "object") {
    return Object.values(value)
      .slice(0, 80)
      .map((item) => valuesText(item, depth + 1))
      .join(" ");
  }
  return "";
}

function keysAndValuesText(value: any, depth = 0): string {
  if (value === null || value === undefined || depth > 4) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 30).map((item) => keysAndValuesText(item, depth + 1)).join(" ");
  }
  if (typeof value === "object") {
    return Object.entries(value)
      .slice(0, 80)
      .map(([key, item]) => `${key} ${keysAndValuesText(item, depth + 1)}`)
      .join(" ");
  }
  return "";
}

function hasAny(text: string, needles: string[]) {
  return needles.some((needle) => text.includes(needle));
}

function inferCaseStatus(...sources: any[]): CaseStatus {
  const raw = valuesText(sources).toLowerCase();

  if (
    hasAny(raw, [
      "closed",
      "close",
      "resolved",
      "resolution",
      "finished",
      "finalized",
      "cancelled",
      "canceled",
      "encerr",
      "finaliz",
      "resolvid",
      "fechad",
    ])
  ) {
    return "closed";
  }

  if (
    hasAny(raw, [
      "opened",
      "open",
      "pending",
      "active",
      "in_progress",
      "in progress",
      "claim",
      "dispute",
      "mediation",
      "mediacion",
      "mediacao",
      "mediação",
      "reopened",
      "waiting",
      "aguard",
      "abert",
      "andamento",
    ])
  ) {
    return "open";
  }

  return "unknown";
}

function inferShipmentStatus(shipment: any, order: any): CaseStatus {
  const raw = valuesText([
    shipment?.status,
    shipment?.substatus,
    shipment?.tracking_status,
    shipment?.tracking?.status,
    order?.status,
  ]).toLowerCase();

  if (hasAny(raw, ["delivered", "cancelled", "canceled", "not_delivered", "returned"])) {
    return "closed";
  }

  if (
    hasAny(raw, [
      "ready_to_ship",
      "handling",
      "pending",
      "shipped",
      "delay",
      "late",
      "atras",
      "demora",
    ])
  ) {
    return "open";
  }

  return "unknown";
}

function inferReputationImpact(source: any, fallback: ReputationImpact = "unknown"): ReputationImpact {
  const raw = keysAndValuesText(source).toLowerCase();

  if (
    hasAny(raw, [
      "does_not_impact",
      "not_impact",
      "not impact",
      "not_affect",
      "not affect",
      "not affected",
      "protected",
      "excluded",
      "exclusion",
      "sem impacto",
      "nao impact",
      "não impact",
      "nao afeta",
      "não afeta",
    ])
  ) {
    return "not_impacting";
  }

  if (
    hasAny(raw, [
      "affects_reputation",
      "affected_reputation",
      "reputation_impact",
      "impacting",
      "impact",
      "impacto",
      "reputation",
      "reputacao",
      "reputação",
      "claim_rate",
      "delayed_handling_time",
      "cancellations",
    ])
  ) {
    return "impacting";
  }

  return fallback;
}

function inferRemovalEligibility(
  source: any,
  impact: ReputationImpact,
  fallback: RemovalEligibility = "unknown"
): RemovalEligibility {
  const raw = keysAndValuesText(source).toLowerCase();

  if (
    hasAny(raw, [
      "not_removable",
      "cannot_remove",
      "not_eligible",
      "not eligible",
      "sem remoc",
      "sem remoç",
      "nao remov",
      "não remov",
    ])
  ) {
    return "not_eligible";
  }

  if (
    hasAny(raw, [
      "can_be_removed",
      "removable",
      "removal",
      "remove",
      "remoc",
      "remoç",
      "appeal",
      "challenge",
      "defense",
      "defesa",
    ])
  ) {
    return "eligible";
  }

  if (impact === "not_impacting") return "not_eligible";
  if (impact === "impacting") return "eligible";

  return fallback;
}

function normalizeLogistic(order: any, shipment: any): { key: LogisticKey; label: string } {
  const key = shippingCategory(shipment, order?.shipping);
  return { key, label: shippingLabels[key] };
}

function findFirstValueByKey(value: any, keys: string[], depth = 0): any {
  if (value === null || value === undefined || depth > 5) return null;
  if (typeof value !== "object") return null;

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findFirstValueByKey(item, keys, depth + 1);
      if (found !== null && found !== undefined && found !== "") return found;
    }
    return null;
  }

  for (const [key, item] of Object.entries(value)) {
    if (keys.includes(key.toLowerCase()) && item !== null && item !== undefined && item !== "") {
      return item;
    }
  }

  for (const item of Object.values(value)) {
    const found = findFirstValueByKey(item, keys, depth + 1);
    if (found !== null && found !== undefined && found !== "") return found;
  }

  return null;
}

function normalizeInvoice(invoice: any) {
  const invoices = [
    ...(Array.isArray(invoice?.results) ? invoice.results : []),
    ...(Array.isArray(invoice?.data) ? invoice.data : []),
    ...(Array.isArray(invoice?.items) ? invoice.items : []),
    ...(Array.isArray(invoice?.invoices) ? invoice.invoices : []),
    ...(Array.isArray(invoice) ? invoice : []),
  ].filter(Boolean);

  const primary = invoices[0] ?? invoice ?? null;
  const rawStatus = safeStr(
    firstValue(
      primary?.status,
      primary?.transaction_status,
      primary?.authorization_status,
      findFirstValueByKey(primary, ["status", "transaction_status"])
    ),
    "—"
  );
  const statusText = rawStatus.toLowerCase();
  const number = safeStr(
    firstValue(
      primary?.invoice_number,
      primary?.number,
      primary?.id,
      findFirstValueByKey(primary, ["invoice_number", "number", "id"])
    ),
    "—"
  );
  const issuedAt = toIsoOrDash(
    firstValue(
      primary?.issued_date,
      primary?.emission_date,
      primary?.date_issued,
      primary?.date_authorized,
      primary?.authorization_date,
      primary?.date_created,
      primary?.created_at,
      findFirstValueByKey(primary, [
        "issued_date",
        "emission_date",
        "date_issued",
        "date_authorized",
        "authorization_date",
        "date_created",
        "created_at",
      ])
    )
  );

  const issued =
    statusText.includes("authoriz") ||
    statusText.includes("autoriz") ||
    statusText.includes("issued") ||
    statusText.includes("emit") ||
    (number !== "—" && !statusText.includes("cancel") && !statusText.includes("error"));

  return {
    issued,
    status: rawStatus,
    issuedAt,
    number,
  };
}

function normalizeFiscalDocuments(fiscalDocuments: any) {
  const docs = [
    ...(Array.isArray(fiscalDocuments?.fiscal_documents)
      ? fiscalDocuments.fiscal_documents
      : []),
    ...(Array.isArray(fiscalDocuments?.results) ? fiscalDocuments.results : []),
    ...(Array.isArray(fiscalDocuments?.data) ? fiscalDocuments.data : []),
    ...(Array.isArray(fiscalDocuments) ? fiscalDocuments : []),
  ].filter(Boolean);

  const primary = docs[0] ?? null;

  return {
    issued: docs.length > 0,
    status: docs.length > 0 ? "fiscal_document_attached" : "—",
    issuedAt: toIsoOrDash(
      firstValue(
        primary?.date,
        primary?.date_created,
        primary?.created_at,
        findFirstValueByKey(primary, ["date", "date_created", "created_at"])
      )
    ),
    number: safeStr(
      firstValue(
        primary?.id,
        primary?.filename,
        primary?.file_name,
        findFirstValueByKey(primary, ["id", "filename", "file_name"])
      ),
      "—"
    ),
  };
}

function mergeInvoiceData(
  invoice: ReturnType<typeof normalizeInvoice>,
  fiscal: ReturnType<typeof normalizeFiscalDocuments>
) {
  if (fiscal.issued) return fiscal;
  if (invoice.issued) return invoice;
  if (invoice.number !== "—" || invoice.status !== "—" || invoice.issuedAt !== "—") return invoice;
  return fiscal;
}

function historyDate(history: any, needles: string[]) {
  const events = asArray(history).filter(Boolean);
  const found = events.find((event: any) => {
    const raw = [event?.status, event?.substatus].filter(Boolean).join(" ").toLowerCase();
    return needles.some((needle) => raw.includes(needle));
  });

  return found?.date ?? found?.date_created ?? found?.created_at ?? null;
}

function delayDate(delays: any) {
  const items = asArray(delays?.delays ?? delays).filter(Boolean);
  const found =
    items.find((item: any) => {
      const raw = String(item?.type ?? "").toLowerCase();
      return raw.includes("handling") || raw.includes("sla");
    }) ?? items[0];

  return found?.date ?? found?.date_created ?? null;
}

function normalizeDispatchDates(
  shipment: any,
  leadTime: any,
  sla?: any,
  history?: any,
  delays?: any
) {
  return {
    expectedDispatchDate: toIsoOrDash(
      firstValue(
        sla?.expected_date,
        sla?.deadline,
        sla?.handling?.expected_date,
        sla?.estimated_handling_limit?.date,
        leadTime?.estimated_handling_limit?.date,
        leadTime?.estimated_handling_limit,
        leadTime?.sla?.expected_date,
        shipment?.estimated_handling_limit?.date,
        shipment?.estimated_handling_limit,
        shipment?.lead_time?.estimated_handling_limit?.date,
        shipment?.lead_time?.estimated_handling_limit,
        delayDate(delays)
      )
    ),
    shippedAt: toIsoOrDash(
      firstValue(
        shipment?.date_shipped,
        historyDate(history, ["shipped", "delivered"]),
        shipment?.date_first_printed,
        shipment?.shipping_option?.date_shipped
      )
    ),
  };
}

function dedupeById(items: any[]) {
  const seen = new Set<string>();
  const result: any[] = [];

  for (const item of items) {
    const key = String(item?.id ?? item?.resource_id ?? JSON.stringify(item).slice(0, 80));
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }

  return result;
}

function countFilterOptions(items: any[]) {
  return {
    status: {
      all: items.length,
      open: items.filter((x) => x.statusGroup === "open").length,
      closed: items.filter((x) => x.statusGroup === "closed").length,
      unknown: items.filter((x) => x.statusGroup === "unknown").length,
    },
    impact: {
      all: items.length,
      impacting: items.filter((x) => x.reputationImpact === "impacting").length,
      not_impacting: items.filter((x) => x.reputationImpact === "not_impacting").length,
      unknown: items.filter((x) => x.reputationImpact === "unknown").length,
    },
    removal: {
      eligible: items.filter((x) => x.removalEligible === "eligible").length,
      not_eligible: items.filter((x) => x.removalEligible === "not_eligible").length,
      unknown: items.filter((x) => x.removalEligible === "unknown").length,
    },
    logistics: {
      all: items.length,
      full: items.filter((x) => x.logisticKey === "full").length,
      coleta: items.filter((x) => x.logisticKey === "coleta").length,
      transportadora: items.filter((x) => x.logisticKey === "transportadora").length,
      flex: items.filter((x) => x.logisticKey === "flex").length,
      agencia_ml: items.filter((x) => x.logisticKey === "agencia_ml").length,
      correios: items.filter((x) => x.logisticKey === "correios").length,
      places: items.filter((x) => x.logisticKey === "places").length,
      mercado_envios: items.filter((x) => x.logisticKey === "mercado_envios").length,
      outro: items.filter((x) => x.logisticKey === "outro").length,
    },
  };
}

async function fetchJson(url: string, accessToken: string, extraHeaders?: HeadersInit, timeout = 8000) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, ...(extraHeaders ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
  });

  const json = await res.json().catch(() => null);
  return { res, json };
}

function normalizeBuyer(order: any) {
  const buyerName = [order?.buyer?.first_name, order?.buyer?.last_name]
    .filter((name) => typeof name === "string" && name.trim()).join(" ");
  return {
    buyerName: buyerName || safeStr(order?.buyer?.nickname, "Não informado"),
    buyerNickname: safeStr(order?.buyer?.nickname, "Comprador"),
    buyerFirstName: safeStr(order?.buyer?.first_name, "—"),
    buyerLastName: safeStr(order?.buyer?.last_name, "—"),
    buyerPhone: safeStr(
      order?.buyer?.phone?.number,
      "—"
    ),
    buyerEmail: safeStr(order?.buyer?.email, "—"),
  };
}

function normalizeItem(order: any) {
  const orderItem = order?.order_items?.[0] ?? {};
  const item = orderItem?.item ?? {};

  return {
    itemTitle: safeStr(item?.title, "—"),
    itemId: item?.id ? String(item.id) : null,
    variationId: item?.variation_id ? String(item.variation_id) : null,
    quantity: safeNum(orderItem?.quantity, 0),
    unitPrice: safeNum(orderItem?.unit_price, 0),
    currencyId: safeStr(order?.currency_id, "—"),
    thumbnail: safeStr(item?.thumbnail, "—"),
  };
}

function normalizeShipment(
  shipment: any,
  leadTime?: any,
  sla?: any,
  history?: any,
  delays?: any
) {
  const dispatchDates = normalizeDispatchDates(shipment, leadTime, sla, history, delays);

  return {
    shippingStatus: safeStr(shipment?.status, "—"),
    shippingSubstatus: safeStr(shipment?.substatus, "—"),
    shippingMode: safeStr(shipment?.shipping_mode, "—"),
    logisticType: safeStr(shipment?.logistic_type, "—"),
    trackingNumber: safeStr(
      shipment?.tracking_number ?? shipment?.tracking?.id,
      "—"
    ),
    dateDelivered: toIsoOrDash(
      shipment?.date_delivered ?? shipment?.tracking?.date_delivered
    ),
    dateEstimatedDelivery: toIsoOrDash(
      shipment?.estimated_delivery_time?.date ??
        shipment?.estimated_delivery_limit?.date
    ),
    dateShipped: toIsoOrDash(firstValue(shipment?.date_shipped, dispatchDates.shippedAt)),
    expectedDispatchDate: dispatchDates.expectedDispatchDate,
    shippedAt: dispatchDates.shippedAt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit")) || 10));
    const requestedType = url.searchParams.get("type") as ImpactType | null;
    const statusFilter = url.searchParams.get("statusFilter") ?? "all";
    const impactFilter = url.searchParams.get("impactFilter") ?? "all";
    const logisticFilter = url.searchParams.get("logisticFilter") ?? "all";

    const sellerId =
      url.searchParams.get("sellerId") ||
      url.searchParams.get("seller_id") ||
      "";

    if (!sellerId) {
      return NextResponse.json(
        { ok: false, error: "sellerId é obrigatório" },
        { status: 400 }
      );
    }

    const access = await requireSellerAccess(req, sellerId);
    if (!access.ok) return authErrorResponse(access);

    const { accessToken, expiresAt, refreshed } = await getValidMlAccessToken(sellerId);

    const { res: meRes, json: meJson } = await fetchJson(
      "https://api.mercadolibre.com/users/me",
      accessToken
    );

    if (!meRes.ok || !meJson?.id) {
      return NextResponse.json(
        {
          ok: false,
          error: "Falha ao obter /users/me",
          debug: {
            meStatus: meRes.status,
            me: meJson,
          },
        },
        { status: 502 }
      );
    }

    const mlUserId = String(meJson.id);
    const nickname = meJson?.nickname ?? null;

    const officialClaimsCount = Number(
      meJson?.seller_reputation?.metrics?.claims?.value ?? 0
    );

    const officialDelayCount = Number(
      meJson?.seller_reputation?.metrics?.delayed_handling_time?.value ?? 0
    );

    const officialCancelCount = Number(
      meJson?.seller_reputation?.metrics?.cancellations?.value ?? 0
    );

    const officialMediationMetric = await getMediationImpactMetric({
      accessToken,
      me: meJson,
    });
    const officialMediationCount = Number(officialMediationMetric.value ?? 0);
    const officialMediationClaimIds = new Set(officialMediationMetric.affectedClaimIds ?? []);
    const officialMediationSales = new Set(officialMediationMetric.affectedSales ?? []);

    const mlBase = "https://api.mercadolibre.com";
    const deadline = Date.now() + 30_000;
    const shippingHeaders = { "x-format-new": "true" };
    const safeFetch = (path: string, headers?: HeadersInit, timeout?: number) =>
      fetchJson(mlBase + path, accessToken, headers, timeout).catch(() => ({ res: new Response(null, { status: 504 }), json: null }));
    const periodStart = (period: unknown) => {
      const days = Math.min(365, Number(String(period ?? "").match(/\d+/)?.[0]) || 60);
      return new Date(Date.now() - days * 86_400_000).toISOString();
    };
    const failRead = (resource: string, status: number, upstream?: any) => {
      const detail = status === 403 ? "O Mercado Livre negou o acesso a"
        : status === 401 ? "O Mercado Livre recusou a autenticação para"
        : status === 429 ? "O Mercado Livre limitou temporariamente a consulta de"
        : "O Mercado Livre não disponibilizou";
      const policyDenied = upstream?.code === "PA_UNAUTHORIZED_RESULT_FROM_POLICIES";
      return NextResponse.json({
        ok: false,
        error: `${detail} ${resource} (HTTP ${status}).`,
        ...(policyDenied ? {
          code: "PA_UNAUTHORIZED_RESULT_FROM_POLICIES",
          connection: { applicationId: process.env.ML_CLIENT_ID ?? null, expiresAt, refreshed },
        } : {}),
        counts: {
          reclamacoes: officialClaimsCount,
          atrasos: officialDelayCount,
          cancelamentos: officialCancelCount,
          mediacoes: officialMediationCount,
        },
      }, { status: 502 });
    };

    const orders: any[] = [];
    const verifiedDelays = new Map<string, any>();
    let ordersStatus: number | null = null;
    let delayReadStatus: number | null = null;
    const metrics = meJson?.seller_reputation?.metrics;
    if (requestedType === "atrasos" ? officialDelayCount > 0 : requestedType !== "reclamacoes" && requestedType !== "mediacoes") {
      const params = new URLSearchParams({ seller: mlUserId, limit: "50", sort: "date_desc" });
      if (requestedType === "atrasos") {
        params.set("order.date_created.from", periodStart(metrics?.delayed_handling_time?.period ?? metrics?.sales?.period));
        params.set("order.date_created.to", new Date().toISOString());
      }
      const checkedShipments = new Set<string>();
      const seenOrders = new Set<string>();
      let matches = 0;
      for (let offset = 0; offset < 600 && Date.now() < deadline; offset += 50) {
        params.set("offset", String(offset));
        const result = await safeFetch("/orders/search?" + params);
        ordersStatus = result.res.status;
        if (!result.res.ok) {
          if (requestedType === "atrasos" && !orders.length) return failRead("pedidos", ordersStatus, result.json);
          break;
        }
        const pageOrders = asArray(result.json);
        for (const order of pageOrders) {
          if (!order?.id || seenOrders.has(String(order.id))) continue;
          seenOrders.add(String(order.id));
          orders.push(order);
        }
        if (requestedType !== "atrasos") break;
        const shipmentIds = [...new Set<string>(pageOrders
          .map((order) => String(order?.shipping?.id ?? ""))
          .filter((id) => /^\d+$/.test(id) && !checkedShipments.has(id)))];
        for (let i = 0; i < shipmentIds.length && Date.now() < deadline; i += 16) {
          await Promise.all(shipmentIds.slice(i, i + 16).map(async (id) => {
            checkedShipments.add(id);
            const { res, json } = await safeFetch(`/shipments/${id}/delays`, shippingHeaders);
            if ([401, 403, 429, 504].includes(res.status)) delayReadStatus ??= res.status;
            if (res.ok && asArray(json?.delays).some((delay) => ["handling_delayed", "sla_delayed"].includes(delay?.type))) {
              verifiedDelays.set(id, json);
            }
          }));
          if (delayReadStatus !== null) break;
        }
        matches = orders.filter((order) => verifiedDelays.has(String(order?.shipping?.id ?? ""))).length;
        if (delayReadStatus !== null || matches >= officialDelayCount || pageOrders.length < 50 || offset + 50 >= Number(result.json?.paging?.total ?? Infinity)) break;
      }
      if (requestedType === "atrasos" && !verifiedDelays.size && delayReadStatus !== null) {
        return failRead("detalhes dos envios com atraso", delayReadStatus);
      }
    }

    const claimsParams = new URLSearchParams({
      limit: "50",
      offset: "0",
      "players.role": "respondent",
      "players.user_id": mlUserId,
      range: `date_created:after:${periodStart(metrics?.claims?.period ?? metrics?.sales?.period)},before:${new Date().toISOString()}`,
    });

    const claims1: any[] = [];
    const claims2: any[] = [];
    let claims1Status: number | null = null;
    let claims2Status: number | null = null;
    let claimsTruncated = false;
    const claimsPath = "/post-purchase/v1/claims/search?";
    if (requestedType !== "atrasos") {
      if (requestedType !== "mediacoes") {
        for (let offset = 0; offset < 150; offset += 50) {
          claimsParams.set("offset", String(offset));
          const result = await safeFetch(claimsPath + claimsParams);
          claims1Status = result.res.status;
          if (!result.res.ok) {
            if (offset === 0 && (requestedType === "reclamacoes" || !requestedType)) {
              return failRead("reclamações", claims1Status, result.json);
            }
            claimsTruncated = offset > 0;
            break;
          }
          const pageClaims = asArray(result.json);
          claims1.push(...pageClaims);
          const total = Number(result.json?.paging?.total ?? result.json?.total ?? claims1.length);
          claimsTruncated = total > claims1.length;
          if (!claimsTruncated || !pageClaims.length || requestedType === "cancelamentos") break;
        }
      }

      if (!requestedType || requestedType === "mediacoes") {
        claimsParams.set("offset", "0");
        claimsParams.set("stage", "dispute");
        const result = await safeFetch(claimsPath + claimsParams);
        claims2Status = result.res.status;
        if (result.res.ok) claims2.push(...asArray(result.json));
      }
    }

    const claims = dedupeById([...claims1, ...claims2])
      .sort((a, b) => String(b.date_created ?? "").localeCompare(String(a.date_created ?? "")));
    const claimImpacts = new Map<string, ReputationImpact>();
    if (!requestedType || requestedType === "reclamacoes" || requestedType === "mediacoes") {
      for (let offset = 0; offset < claims.length; offset += 10) {
        await Promise.all(claims.slice(offset, offset + 10).map(async (claim) => {
          const id = String(claim.id ?? "");
          if (!/^\d+$/.test(id)) return;
          claimImpacts.set(id, await readClaimImpact(mlUserId, id, accessToken));
        }));
      }
    }

    const operationalOrders = requestedType === "atrasos"
      ? orders.filter((order) => verifiedDelays.has(String(order?.shipping?.id ?? "")))
      : requestedType === "reclamacoes" || requestedType === "mediacoes" ? [] : orders;
    const shipmentIds = Array.from(
      new Set(
        operationalOrders
          .map((o: any) => o?.shipping?.id)
          .filter((v: any) => v !== null && v !== undefined && v !== "")
      )
    );

    const fetchDetail = (path: string, headers?: HeadersInit) => safeFetch(path, headers, 2500);
    const shipmentEntries = await Promise.all(
      shipmentIds.map(async (shipmentId: any) => {
        const shipmentUrl = `/shipments/${shipmentId}`;
        const { res, json } = await fetchDetail(shipmentUrl, { "x-format-new": "true" });
        return [String(shipmentId), res.ok ? json : null] as const;
      })
    );

    const shipmentMap = new Map<string, any>(shipmentEntries);

    const delayedShipmentIds = Array.from(
      new Set(
        operationalOrders
          .map((order: any) => {
            const shipmentId = order?.shipping?.id ? String(order.shipping.id) : "";
            const shipment = shipmentId ? shipmentMap.get(shipmentId) : null;
            return shipment && (requestedType === "atrasos" || shipmentLooksDelayed(shipment)) ? shipmentId : "";
          })
          .filter(Boolean)
      )
    );

    const leadTimeEntries = await Promise.all(
      delayedShipmentIds.map(async (shipmentId: any) => {
        const leadTimeUrl = `/shipments/${shipmentId}/lead_time`;
        const { res, json } = await fetchDetail(leadTimeUrl, {
          "x-format-new": "true",
        });
        return [String(shipmentId), res.ok ? json : null] as const;
      })
    );

    const leadTimeMap = new Map<string, any>(leadTimeEntries);

    const slaEntries = await Promise.all(
      delayedShipmentIds.map(async (shipmentId: any) => {
        const slaUrl = `/shipments/${shipmentId}/sla`;
        const { res, json } = await fetchDetail(slaUrl);
        return [String(shipmentId), res.ok ? json : null] as const;
      })
    );

    const slaMap = new Map<string, any>(slaEntries);

    const historyEntries = await Promise.all(
      delayedShipmentIds.map(async (shipmentId: any) => {
        const historyUrl = `/shipments/${shipmentId}/history`;
        const { res, json } = await fetchDetail(historyUrl);
        return [String(shipmentId), res.ok ? json : null] as const;
      })
    );

    const historyMap = new Map<string, any>(historyEntries);

    const delayEntries = await Promise.all(
      delayedShipmentIds.map(async (shipmentId: any) => {
        if (requestedType === "atrasos") return [String(shipmentId), verifiedDelays.get(String(shipmentId))] as const;
        const delaysUrl = `/shipments/${shipmentId}/delays`;
        const { res, json } = await fetchDetail(delaysUrl);
        return [String(shipmentId), res.ok ? json : null] as const;
      })
    );

    const delayMap = new Map<string, any>(delayEntries);

    const orderMap = new Map<string, any>(
      orders.map((o: any) => [String(o.id), o])
    );

    const invoiceEntries = await Promise.all(
      operationalOrders.slice(0, 50).map(async (order: any) => {
        const orderId = String(order?.id ?? "");
        if (!orderId) return [orderId, null] as const;
        const packId = String(order?.pack_id ?? orderId);

        const invoiceUrl = `/users/${encodeURIComponent(
          mlUserId
        )}/invoices/orders/${encodeURIComponent(orderId)}`;
        const fiscalUrl = `/packs/${encodeURIComponent(
          packId
        )}/fiscal_documents`;
        const [{ res: invoiceRes, json: invoiceJson }, { res: fiscalRes, json: fiscalJson }] =
          await Promise.all([
            fetchDetail(invoiceUrl),
            fetchDetail(fiscalUrl),
          ]);

        return [
          orderId,
          mergeInvoiceData(
            invoiceRes.ok ? normalizeInvoice(invoiceJson) : normalizeInvoice(null),
            fiscalRes.ok
              ? normalizeFiscalDocuments(fiscalJson)
              : normalizeFiscalDocuments(null)
          ),
        ] as const;
      })
    );

    const invoiceMap = new Map<string, ReturnType<typeof normalizeInvoice> | null>(
      invoiceEntries
    );

    const normalizedClaims = claims.map((c: any) => {
      const type = claimTypeOf(c);
      const orderId = claimOrderId(c);

      const order = orderId ? orderMap.get(String(orderId)) : null;
      const shipmentId = order?.shipping?.id ? String(order.shipping.id) : null;
      const shipment = shipmentId ? shipmentMap.get(shipmentId) : null;
      const leadTime = shipmentId ? leadTimeMap.get(shipmentId) : null;
      const sla = shipmentId ? slaMap.get(shipmentId) : null;
      const history = shipmentId ? historyMap.get(shipmentId) : null;
      const delays = shipmentId ? delayMap.get(shipmentId) : null;
      const invoice = orderId ? invoiceMap.get(String(orderId)) : null;

      const buyer = normalizeBuyer(order ?? {});
      const item = normalizeItem(order ?? {});
      const shipping = normalizeShipment(shipment ?? {}, leadTime, sla, history, delays);
      const logistics = normalizeLogistic(order ?? {}, shipment ?? {});
      const statusGroup = claimStatus(c?.status);
      const reputationImpact = claimImpacts.get(String(c.id)) ?? "unknown";
      const removalEligible = "unknown" as RemovalEligibility;

      return {
        id: `claim-${c.id ?? c.resource_id ?? Math.random().toString(36).slice(2)}`,
        type,
        title: type === "cancelamentos" ? "Cancelamento" : "Reclamação",
        reason: "—",
        createdAt: toIsoOrDash(c?.date_created),
        updatedAt: toIsoOrDash(c?.last_updated),
        ageLabel: timeAgo(c?.last_updated ?? c?.date_created),
        buyerName: buyer.buyerName,
        statusPill: claimSituation(c?.status, c?.resolution, type === "cancelamentos" ? "Solicitação" : "Reclamação"),
        statusGroup,
        reputationImpact,
        removalEligible,
        logisticKey: logistics.key,
        logisticType: logistics.label,
        chip: c?.id ? `#${c.id}` : undefined,
        source: "claim",
        claimId: c?.id ? String(c.id) : null,
        orderId: orderId ? String(orderId) : null,
        shipmentId,
        itemTitle: item.itemTitle,
        itemId: item.itemId,
        variationId: item.variationId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        currencyId: item.currencyId,
        thumbnail: item.thumbnail,
        buyerNickname: buyer.buyerNickname,
        buyerFirstName: buyer.buyerFirstName,
        buyerLastName: buyer.buyerLastName,
        buyerPhone: buyer.buyerPhone,
        buyerEmail: buyer.buyerEmail,
        orderStatus: safeStr(order?.status, "—"),
        packId: order?.pack_id ? String(order.pack_id) : null,
        shippingMode: shipping.shippingMode,
        shippingLogisticType: shipping.logisticType,
        trackingNumber: shipping.trackingNumber,
        shippingStatus: shipping.shippingStatus,
        shippingSubstatus: shipping.shippingSubstatus,
        dateDelivered: shipping.dateDelivered,
        dateEstimatedDelivery: shipping.dateEstimatedDelivery,
        dateShipped: shipping.dateShipped,
        expectedDispatchDate: shipping.expectedDispatchDate,
        shippedAt: shipping.shippedAt,
        invoiceIssued: invoice?.issued ?? false,
        invoiceStatus: invoice?.status ?? "—",
        invoiceIssuedAt: invoice?.issuedAt ?? "—",
        invoiceNumber: invoice?.number ?? "—",
        raw: c,
      };
    });

    const normalizedMediationItems = normalizedClaims
      .filter((item: any) => {
        const claimId = item.claimId ? String(item.claimId) : "";
        const orderId = item.orderId ? String(item.orderId) : "";
        return (
          (claimId && officialMediationClaimIds.has(claimId)) ||
          (orderId && officialMediationSales.has(orderId))
        );
      })
      .map((item: any) => ({
        ...item,
        id: `mediation-${item.claimId ?? item.orderId ?? item.id}`,
        type: "mediacoes" as ImpactType,
        title: item.title !== "â€”" ? item.title : "Mediação impactando reputação",
        reason: "Intervenção do Mercado Livre no caso.",
        source: "claim",
        raw: {
          ...item.raw,
          metric: "mediations",
          source: officialMediationMetric.source,
        },
      }));

    const normalizedCancelledOrders = orders
      .filter((o: any) => orderIsCancelled(o))
      .map((o: any) => {
        const shipmentId = o?.shipping?.id ? String(o.shipping.id) : null;
        const shipment = shipmentId ? shipmentMap.get(shipmentId) : null;
        const leadTime = shipmentId ? leadTimeMap.get(shipmentId) : null;
        const sla = shipmentId ? slaMap.get(shipmentId) : null;
        const history = shipmentId ? historyMap.get(shipmentId) : null;
        const delays = shipmentId ? delayMap.get(shipmentId) : null;
        const invoice = o?.id ? invoiceMap.get(String(o.id)) : null;

        const buyer = normalizeBuyer(o);
        const item = normalizeItem(o);
        const shipping = normalizeShipment(shipment ?? {}, leadTime, sla, history, delays);
        const logistics = normalizeLogistic(o, shipment ?? {});
        const reputationImpact = inferReputationImpact(
          { order: o, shipment },
          "unknown"
        );
        const removalEligible = inferRemovalEligibility(
          { order: o, shipment },
          reputationImpact
        );

        return {
          id: `order-cancel-${o.id}`,
          type: "cancelamentos" as ImpactType,
          title: item.itemTitle !== "—" ? item.itemTitle : "Pedido cancelado",
          reason: `Pedido ${safeStr(o?.status)}`,
          createdAt: toIsoOrDash(o?.date_created),
          updatedAt: toIsoOrDash(o?.last_updated),
          ageLabel: timeAgo(o?.last_updated ?? o?.date_created),
          buyerName: buyer.buyerName,
          statusPill: safeStr(o?.status),
          statusGroup: "closed" as CaseStatus,
          reputationImpact,
          removalEligible,
          logisticKey: logistics.key,
          logisticType: logistics.label,
          chip: `#${o.id}`,
          source: "order",
          claimId: null,
          orderId: String(o?.id ?? ""),
          shipmentId,
          itemTitle: item.itemTitle,
          itemId: item.itemId,
          variationId: item.variationId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          currencyId: item.currencyId,
          thumbnail: item.thumbnail,
          buyerNickname: buyer.buyerNickname,
          buyerFirstName: buyer.buyerFirstName,
          buyerLastName: buyer.buyerLastName,
          buyerPhone: buyer.buyerPhone,
          buyerEmail: buyer.buyerEmail,
          orderStatus: safeStr(o?.status, "—"),
          packId: o?.pack_id ? String(o.pack_id) : null,
          shippingMode: shipping.shippingMode,
          shippingLogisticType: shipping.logisticType,
          trackingNumber: shipping.trackingNumber,
          shippingStatus: shipping.shippingStatus,
          shippingSubstatus: shipping.shippingSubstatus,
          dateDelivered: shipping.dateDelivered,
          dateEstimatedDelivery: shipping.dateEstimatedDelivery,
          dateShipped: shipping.dateShipped,
          expectedDispatchDate: shipping.expectedDispatchDate,
          shippedAt: shipping.shippedAt,
          invoiceIssued: invoice?.issued ?? false,
          invoiceStatus: invoice?.status ?? "—",
          invoiceIssuedAt: invoice?.issuedAt ?? "—",
          invoiceNumber: invoice?.number ?? "—",
          raw: o,
        };
      });

    const normalizedDelayedOrders = orders
      .map((o: any) => {
        const shipmentId = o?.shipping?.id ? String(o.shipping.id) : null;
        const shipment = shipmentId ? shipmentMap.get(shipmentId) : null;
        const leadTime = shipmentId ? leadTimeMap.get(shipmentId) : null;
        const sla = shipmentId ? slaMap.get(shipmentId) : null;
        const history = shipmentId ? historyMap.get(shipmentId) : null;
        const delays = shipmentId ? delayMap.get(shipmentId) : null;
        const invoice = o?.id ? invoiceMap.get(String(o.id)) : null;

        if (!shipment || !(requestedType === "atrasos" ? verifiedDelays.has(String(shipmentId)) : shipmentLooksDelayed(shipment))) return null;

        const buyer = normalizeBuyer(o);
        const item = normalizeItem(o);
        const shipping = normalizeShipment(shipment, leadTime, sla, history, delays);
        const logistics = normalizeLogistic(o, shipment);
        const reputationImpact = inferReputationImpact(
          { order: o, shipment },
          "unknown"
        );
        const removalEligible = inferRemovalEligibility(
          { order: o, shipment },
          reputationImpact
        );

        return {
          id: `order-delay-${o.id}`,
          type: "atrasos" as ImpactType,
          title: item.itemTitle !== "—" ? item.itemTitle : "Pedido com atraso",
          reason: `Envio ${safeStr(shipment?.status)}${
            shipment?.substatus ? ` / ${shipment.substatus}` : ""
          }`,
          createdAt: toIsoOrDash(o?.date_created),
          updatedAt: toIsoOrDash(shipment?.last_updated ?? o?.last_updated),
          ageLabel: timeAgo(
            shipment?.last_updated ?? o?.last_updated ?? o?.date_created
          ),
          buyerName: buyer.buyerName,
          statusPill: safeStr(shipment?.status ?? o?.status),
          statusGroup: inferShipmentStatus(shipment, o),
          reputationImpact,
          removalEligible,
          logisticKey: logistics.key,
          logisticType: logistics.label,
          chip: `#${o.id}`,
          source: "shipment",
          claimId: null,
          orderId: String(o?.id ?? ""),
          shipmentId,
          itemTitle: item.itemTitle,
          itemId: item.itemId,
          variationId: item.variationId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          currencyId: item.currencyId,
          thumbnail: item.thumbnail,
          buyerNickname: buyer.buyerNickname,
          buyerFirstName: buyer.buyerFirstName,
          buyerLastName: buyer.buyerLastName,
          buyerPhone: buyer.buyerPhone,
          buyerEmail: buyer.buyerEmail,
          orderStatus: safeStr(o?.status, "—"),
          packId: o?.pack_id ? String(o.pack_id) : null,
          shippingMode: shipping.shippingMode,
          shippingLogisticType: shipping.logisticType,
          trackingNumber: shipping.trackingNumber,
          shippingStatus: shipping.shippingStatus,
          shippingSubstatus: shipping.shippingSubstatus,
          dateDelivered: shipping.dateDelivered,
          dateEstimatedDelivery: shipping.dateEstimatedDelivery,
          dateShipped: shipping.dateShipped,
          expectedDispatchDate: shipping.expectedDispatchDate,
          shippedAt: shipping.shippedAt,
          invoiceIssued: invoice?.issued ?? false,
          invoiceStatus: invoice?.status ?? "—",
          invoiceIssuedAt: invoice?.issuedAt ?? "—",
          invoiceNumber: invoice?.number ?? "—",
          raw: {
            order: o,
            shipment,
            leadTime,
            sla,
            history,
            delays,
          },
        };
      })
      .filter(Boolean);

    const items = [
      ...normalizedClaims,
      ...normalizedMediationItems,
      ...normalizedCancelledOrders,
      ...normalizedDelayedOrders,
    ].filter(Boolean);

    const typeItems = requestedType
      ? items.filter((item: any) => item.type === requestedType)
      : items;

    const filterCounts = countFilterOptions(typeItems);

    const filteredItems = typeItems.filter((item: any) => {
      if (statusFilter !== "all" && item.statusGroup !== statusFilter) return false;
      if (impactFilter !== "all" && item.reputationImpact !== impactFilter) return false;
      if (
        requestedType === "atrasos" &&
        logisticFilter !== "all" &&
        item.logisticKey !== logisticFilter
      ) {
        return false;
      }
      return true;
    });

    const total = filteredItems.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const start = (page - 1) * limit;
    const end = start + limit;

    const ordersForPage = new Map<string, Promise<any>>();
    const shipmentsForPage = new Map<string, Promise<any>>();
    const lookup = (cache: Map<string, Promise<any>>, path: string, id: string) => {
      if (!cache.has(id)) {
        cache.set(id, fetchJson("https://api.mercadolibre.com/" + path + "/" + encodeURIComponent(id), accessToken,
          path === "shipments" ? { "x-format-new": "true" } : undefined)
          .then(({ res, json }) => res.ok ? json : null).catch(() => null));
      }
      return cache.get(id);
    };
    const pagedItems = await Promise.all(filteredItems.slice(start, end).map(async (item) => {
      if (item.source !== "claim" || !item.orderId) return item;
      const order = await lookup(ordersForPage, "orders", item.orderId) ?? orderMap.get(item.orderId);
      if (!order || (order.seller?.id && String(order.seller.id) !== mlUserId)) return item;
      const shipmentId = order.shipping?.id ? String(order.shipping.id) : null;
      const shipment = shipmentId ? shipmentMap.get(shipmentId) ?? await lookup(shipmentsForPage, "shipments", shipmentId) : null;
      const logistics = normalizeLogistic(order, shipment);
      return {
        ...item, ...normalizeBuyer(order), ...normalizeItem(order),
        ...normalizeShipment(shipment ?? {}),
        orderStatus: safeStr(order.status),
        packId: order.pack_id ? String(order.pack_id) : null,
        shipmentId, logisticKey: logistics.key, logisticType: logistics.label,
      };
    }));
    const detectedReclamacoes = items.filter((x: any) => x.type === "reclamacoes").length;
    const detectedMediacoes = items.filter((x: any) => x.type === "mediacoes").length;
    const detectedCancelamentos = items.filter((x: any) => x.type === "cancelamentos").length;
    const detectedAtrasos = items.filter((x: any) => x.type === "atrasos").length;

    return NextResponse.json(
      {
        ok: true,
        sellerId,
        mlUserId,
        nickname,
        counts: {
          orders: orders.length,
          claimsAttempt1: claims1.length,
          claimsAttempt2: claims2.length,
          reclamacoes: officialClaimsCount,
          atrasos: officialDelayCount,
          cancelamentos: officialCancelCount,
          mediacoes: officialMediationCount,
          detectedReclamacoes,
          detectedMediacoes,
          detectedCancelamentos,
          detectedAtrasos,
          officialMediationCount,
          items: items.length,
        },
        filterCounts,
        claimsTruncated,
        delayReadIncomplete: requestedType === "atrasos" && detectedAtrasos < officialDelayCount,
        page,
        limit,
        total,
        totalPages,
        items: pagedItems,
        debug: {
          ordersStatus,
          claims1Status,
          claims2Status,
          delayReadStatus,
          shipmentCount: shipmentIds.length,
          delayedShipmentCount: delayedShipmentIds.length,
          leadTimeCount: leadTimeEntries.filter(([, value]) => value).length,
          slaCount: slaEntries.filter(([, value]) => value).length,
          historyCount: historyEntries.filter(([, value]) => value).length,
          delayCount: delayEntries.filter(([, value]) => value).length,
        },
      },
      { status: 200 }
    );
  } catch (e: any) {
    console.error("[cases] erro =", e);

    return NextResponse.json(
      {
        ok: false,
        error: e?.message ?? "Erro inesperado",
      },
      { status: 500 }
    );
  }
}
