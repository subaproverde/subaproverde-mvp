import { createHmac, timingSafeEqual } from "node:crypto";

import { classifyWhatsAppText, type Direction, type Intent } from "./classify";
export { classifyWhatsAppText } from "./classify";

type ObserverConfig = {
  enabled: boolean;
  appSecret: string;
  verifyToken: string;
  businessAccountId: string;
  phoneNumberId: string;
  startUnix: number;
};
const maxBytes = 256 * 1024;
const isId = (value: string) => /^\d{5,30}$/.test(value);
const obj = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>) : {};
const arr = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

function timing(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function inspectWhatsAppEvents(body: unknown, config: ObserverConfig, nowSeconds = Math.floor(Date.now() / 1000)) {
  const root = obj(body);
  const suggestions: Intent[] = [];
  const seen = new Set<string>();
  let eligibleTexts = 0;
  if (root.object !== "whatsapp_business_account") return { eligibleTexts, suggestions };
  for (const element of arr(root.entry)) {
    const entry = obj(element);
    if (entry.id !== config.businessAccountId) continue;
    for (const element of arr(entry.changes)) {
      const change = obj(element);
      const value = obj(change.value);
      if (value.messaging_product !== "whatsapp" || obj(value.metadata).phone_number_id !== config.phoneNumberId) continue;
      const direction: Direction | null = change.field === "messages" ? "inbound" :
        change.field === "smb_message_echoes" ? "outbound" : null;
      if (!direction) continue; // no history, contacts, status, or other fields
      for (const element of arr(direction === "inbound" ? value.messages : value.message_echoes)) {
        const message = obj(element);
        const id = message.id;
        const timestamp = message.timestamp;
        const text = obj(message.text).body;
        if (message.type !== "text" || typeof text !== "string" || !text.trim() || text.length > 4096 ||
            typeof id !== "string" || id.length > 256 || !id.startsWith("wamid.") ||
            typeof timestamp !== "string" || !/^\d{10}$/.test(timestamp)) continue;
        const ts = Number(timestamp);
        if (ts < config.startUnix || ts > nowSeconds + 300 || seen.has(id)) continue;
        seen.add(id);
        eligibleTexts += 1;
        const category = classifyWhatsAppText(text, direction);
        if (category) suggestions.push(category);
      }
    }
  }
  return { eligibleTexts, suggestions };
}

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function validConfig(config: ObserverConfig) {
  return config.enabled && config.appSecret.length >= 16 && config.verifyToken.length >= 24 &&
    isId(config.businessAccountId) && isId(config.phoneNumberId) &&
    Number.isSafeInteger(config.startUnix) && config.startUnix >= 1_000_000_000;
}

async function boundedBody(request: Request): Promise<Buffer | null> {
  if (!request.body) return Buffer.alloc(0);
  const stream = request.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const result = await stream.read();
      if (result.done) return Buffer.concat(chunks, size);
      size += result.value.byteLength;
      if (size > maxBytes) {
        void stream.cancel().catch(() => {});
        return null;
      }
      chunks.push(Buffer.from(result.value));
    }
  } finally {
    stream.releaseLock();
  }
}

export async function handleObserver(request: Request, config: ObserverConfig) {
  if (!validConfig(config)) return reply({ ok: false }, 404);
  if (request.method === "GET") {
    const q = new URL(request.url).searchParams;
    const token = q.get("hub.verify_token") ?? "";
    const challenge = q.get("hub.challenge") ?? "";
    if (q.get("hub.mode") !== "subscribe" || !/^\d{1,128}$/.test(challenge) || !timing(token, config.verifyToken)) {
      return reply({ ok: false }, 403);
    }
    return new Response(challenge, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
  }
  if (request.method !== "POST") return reply({ ok: false }, 405);
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  if (!/^sha256=[0-9a-f]{64}$/.test(signature)) return reply({ ok: false }, 401);
  const raw = await boundedBody(request).catch(() => null);
  if (raw === null) return reply({ ok: false }, 413);
  const expected = "sha256=" + createHmac("sha256", config.appSecret).update(raw).digest("hex");
  if (!timing(signature, expected)) return reply({ ok: false }, 401);

  let payload: unknown;
  try { payload = JSON.parse(raw.toString("utf8")); }
  catch { return reply({ ok: false }, 400); }
  const { eligibleTexts, suggestions } = inspectWhatsAppEvents(payload, config);
  // Homologação only: no conversation text, contacts, identifiers, storage, outbound messages or external delivery.
  return reply({ ok: true, eligibleTexts, suggestions });
}
