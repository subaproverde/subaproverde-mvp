export type Direction = "inbound" | "outbound";
type Category = "appointment" | "deadline" | "follow_up";
export type Intent = { category: Category; direction: Direction; hasExplicitTime: boolean };

const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function classifyWhatsAppText(body: string, direction: Direction): Intent | null {
  if (!body || body.length > 4096) return null;
  const t = normalize(body);
  const hasExplicitTime =
    /\b(?:hoje|amanha|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|(?:[01]?\d|2[0-3])(?:h(?:[0-5]\d)?|:[0-5]\d)|(?:em|dentro de) \d{1,2} (?:horas?|dias?))\b/u.test(t);
  // Negation/cancellation is deliberately not a creation signal in this pilot.
  if (/\b(?:cancelad[oa]|cancelei|desmarc\w*|nao (?:vou|posso|consigo|precisa|vai|podemos|preciso))\b/u.test(t)) return null;
  const appointment = /\b(?:reuniao|ligacao|call|consulta|atendimento|conversa|demonstracao|videochamada)\b/u.test(t);
  const appointmentAction = /\b(?:marcar|agendar|confirmar|marcado|agendado|confirmado|combinado|podemos|vamos|consegue|pode)\b/u.test(t);
  if (appointment && appointmentAction && hasExplicitTime) return { category: "appointment", direction, hasExplicitTime };
  const workItem = /\b(?:proposta|orcamento|documentos?|relatorio|contrato|link|arquivo|retorno|resposta|comprovante|entrega)\b/u.test(t);
  const action = /\b(?:mando|envio|entrego|retorno|respondo|encaminho|enviar|mandar|entregar|encaminhar|receber|preciso)\b/u.test(t);
  if (hasExplicitTime && workItem && action &&
      (direction === "outbound" || /\b(?:ate|prazo|preciso)\b/u.test(t))) {
    return { category: "deadline", direction, hasExplicitTime };
  }
  if (/\b(?:me (?:da|de|manda|envia) (?:um |uma )?(?:retorno|resposta|posicao)|aguardo (?:o |seu |a |sua )?(?:retorno|resposta)|fico no aguardo|(?:te |lhe )?dou um retorno|vou te retornar|posso te retornar)\b/u.test(t)) {
    return { category: "follow_up", direction, hasExplicitTime };
  }
  return null;
}
