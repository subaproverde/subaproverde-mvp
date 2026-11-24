export const shippingLabels = {
  flex: "Mercado Envios Flex",
  agencia_ml: "Mercado Envios Agência",
  full: "Mercado Envios Full",
  coleta: "Mercado Envios Coleta",
  correios: "Correios",
  transportadora: "Transportadora",
  places: "Mercado Envios Agência",
  mercado_envios: "Mercado Envios",
  outro: "Não identificado",
} as const;

export type LogisticKey = keyof typeof shippingLabels;

export function shippingCategory(shipment?: {
  logistic_type?: unknown; shipping_mode?: unknown; mode?: unknown;
  tracking_method?: unknown; carrier_info?: { name?: unknown }; tracking?: { carrier?: unknown };
}, orderShipping?: { logistic_type?: unknown; mode?: unknown }): LogisticKey {
  const logistic = String(shipment?.logistic_type ?? orderShipping?.logistic_type ?? "").toLowerCase();
  const mode = String(shipment?.shipping_mode ?? shipment?.mode ?? orderShipping?.mode ?? "").toLowerCase();
  if (logistic === "fulfillment") return "full";
  if (logistic === "self_service") return "flex";
  if (logistic === "xd_drop_off" || logistic === "places") return "agencia_ml";
  if (logistic === "cross_docking") return "coleta";
  const carrier = String(shipment?.carrier_info?.name ?? shipment?.tracking?.carrier ?? "").trim();
  const method = String(shipment?.tracking_method ?? "");
  if (/\b(?:correios|sedex|pac|ect)\b/i.test(carrier + " " + method)) return "correios";
  if (carrier || /\b(?:transportadora|jadlog|loggi|total express|dhl|fedex|braspress)\b/i.test(method))
    return "transportadora";
  if (mode === "me2") return "mercado_envios";
  return "outro";
}

export function claimImpact(value: unknown) {
  if (value === "affected") return "impacting";
  if (value === "not_affected" || value === "not_applies") return "not_impacting";
  return "unknown";
}

export function claimStatus(value: unknown) {
  if (value === "opened" || value === "open") return "open";
  if (value === "closed") return "closed";
  return "unknown";
}

export function claimResolution(value: unknown) {
  const reason = typeof value === "object" && value && "reason" in value ? value.reason : value;
  if (reason === "payment_refunded" || reason === "reimbursed") return "Reembolso ao comprador";
  if (reason === "partial_refunded") return "Reembolso parcial ao comprador";
  if (reason === "item_returned") return "Produto devolvido";
  if (reason === "already_shipped") return "Produto a caminho";
  if (reason === "not_delivered") return "Produto não entregue";
  if (reason === "return_canceled") return "Devolução cancelada";
  return "";
}

export function claimSituation(status: unknown, resolution: unknown, label = "Reclamação") {
  const state = claimStatus(status);
  if (state === "open") return label + " aberta";
  if (state !== "closed") return "Situação não informada";
  const result = claimResolution(resolution);
  if (result.startsWith("Reembolso")) return label + " encerrada com " + result.toLowerCase();
  return label + " encerrada";
}

export function claimOrderId(claim: { order_id?: unknown; resource?: unknown; resource_id?: unknown }) {
  const id = claim.order_id ?? (claim.resource === "order" ? claim.resource_id : null);
  return /^\d+$/.test(String(id ?? "")) ? String(id) : null;
}

const labels: Record<string, string> = {
  delivered: "Entregue", shipped: "Em trânsito", ready_to_ship: "Pronto para envio",
  handling: "Em preparação", pending: "Pendente", not_delivered: "Não entregue",
  cancelled: "Cancelado", canceled: "Cancelado", paid: "Pago", payment_required: "Aguardando pagamento",
  payment_in_process: "Pagamento em processamento", partially_paid: "Parcialmente pago",
  partially_refunded: "Reembolso parcial", refunded: "Reembolsado", confirmed: "Confirmado",
  open: "Aberta", opened: "Aberta", closed: "Encerrada", claim: "Reclamação",
  dispute: "Em mediação", recontact: "Novo contato", stale: "Prazo encerrado",
  returns: "Devolução", return: "Devolução", mediations: "Reclamação",
  cancel_purchase: "Compra cancelada", cancel_sale: "Venda cancelada",
  receiver_absent: "Destinatário ausente", label_ready: "Etiqueta pronta",
  printed: "Etiqueta impressa", out_for_delivery: "Saiu para entrega",
  ready_to_print: "Pronto para imprimir", waiting_for_withdrawal: "Aguardando retirada",
  self_service: shippingLabels.flex, fulfillment: shippingLabels.full,
  xd_drop_off: shippingLabels.agencia_ml, cross_docking: shippingLabels.coleta,
  drop_off: "Postagem em ponto de envio", me1: "Envio integrado", me2: "Mercado Envios",
  custom: "Envio combinado", not_specified: "Não informado",
  fiscal_document_attached: "Documento fiscal anexado", authorized: "Autorizada",
  rejected: "Rejeitada", issued: "Emitida", uploaded: "Anexada",
};

export function mlLabel(value: unknown, fallback = "Não informado") {
  if (typeof value !== "string") return fallback;
  return Object.hasOwn(labels, value.trim().toLowerCase()) ? labels[value.trim().toLowerCase()] : fallback;
}
