import { test } from "node:test";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./classify" && context.parentURL?.endsWith("/lib/whatsapp/observer.ts")) {
      return nextResolve("./classify.ts", context);
    }
    return nextResolve(specifier, context);
  },
});
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
const { classifyWhatsAppText, handleObserver, inspectWhatsAppEvents } = await import("../lib/whatsapp/observer.ts");

const config = {
  enabled: true,
  appSecret: "nao-usar-secret-ficticio",
  verifyToken: "nao-usar-verificador-ficticio",
  businessAccountId: "1111111",
  phoneNumberId: "2222222",
  startUnix: 1796472000,
};
const message = (id, body, timestamp = config.startUnix) => ({
  id: "wamid." + id, timestamp: String(timestamp), type: "text", text: { body },
  from: "5500000000000", to: "5500000000001",
});
const change = (field, { phone = config.phoneNumberId, messages = [], extra = {} } = {}) => ({
  field, value: { messaging_product: "whatsapp", metadata: { phone_number_id: phone },
    [field === "smb_message_echoes" ? "message_echoes" : "messages"]: messages, ...extra },
});
const payload = (changes, id = config.businessAccountId) => ({
  object: "whatsapp_business_account", entry: [{ id, changes }],
});
const base = "https://example.test/api/internal/whatsapp/observer";
const sign = (body) => "sha256=" + createHmac("sha256", config.appSecret).update(body).digest("hex");
const post = (body, signature = sign(body)) => new Request(base, {
  method: "POST", body, headers: { "X-Hub-Signature-256": signature },
});

test("detecta compromisso com horário, promessa de proposta e cobrança de retorno", () => {
  assert.equal(classifyWhatsAppText("Podemos marcar a reunião amanhã às 14h?", "inbound")?.category, "appointment");
  assert.equal(classifyWhatsAppText("Te mando a proposta amanhã às 14h.", "outbound")?.category, "deadline");
  assert.equal(classifyWhatsAppText("Aguardo seu retorno.", "inbound")?.category, "follow_up");
});

test("não inventa compromisso, atraso ou alerta a partir de conversa comum", () => {
  for (const text of ["Bom dia!", "Obrigado!", "Não vou mandar o relatório amanhã.", "Reunião cancelada amanhã", "Vocês fazem consultoria?", "Vamos marcar uma reunião algum dia"]) {
    assert.equal(classifyWhatsAppText(text, "outbound"), null, text);
  }
});

test("valida entrada do cliente e eco de saída da equipe", () => {
  const msg = inspectWhatsAppEvents(payload([
    change("messages", { messages: [message("one", "Aguardo seu retorno.")] }),
    change("smb_message_echoes", { messages: [message("two", "Te mando a proposta amanhã.")] }),
  ]), config);
  assert.equal(msg.eligibleTexts, 2);
  assert.deepEqual(msg.suggestions, [
    { category: "follow_up", direction: "inbound", hasExplicitTime: false },
    { category: "deadline", direction: "outbound", hasExplicitTime: true },
  ]);
});

test("ignora histórico, outro número, outro WABA, status, mídias e eventos fora da janela; elimina duplicatas no lote", () => {
  const valid = message("one", "Aguardo seu retorno.");
  const changes = [
    change("history", { messages: [message("history", "Aguardo seu retorno.")] }),
    change("messages", { phone: "3333333", messages: [message("phone", "Aguardo seu retorno.")] }),
    change("messages", { messages: [message("old", "Aguardo seu retorno.", config.startUnix - 1),
      message("future", "Aguardo seu retorno.", config.startUnix + 301), { ...valid, type: "audio" }, valid, valid],
      extra: { statuses: [{ status: "read" }] } }),
    change("smb_message_echoes", { messages: [valid] }),
  ];
  assert.equal(inspectWhatsAppEvents(payload(changes), config, config.startUnix).eligibleTexts, 1);
  assert.equal(inspectWhatsAppEvents(payload(changes, "4444444"), config, config.startUnix).eligibleTexts, 0);
});

test("desabilitado ou sem segredos falha fechado", async () => {
  assert.equal((await handleObserver(post("{}"), { ...config, enabled: false })).status, 404);
  assert.equal((await handleObserver(post("{}"), { ...config, appSecret: "" })).status, 404);
  assert.equal((await handleObserver(post("{}"), { ...config, verifyToken: "" })).status, 404);
});

test("desafio GET só responde com a configuração e o token corretos", async () => {
  const url = (token, challenge = "123") => base + "?" + new URLSearchParams({
    "hub.mode": "subscribe", "hub.verify_token": token, "hub.challenge": challenge,
  });
  const ok = await handleObserver(new Request(url(config.verifyToken)), config);
  assert.equal(await ok.text(), "123");
  assert.equal(ok.headers.get("cache-control"), "no-store");
  assert.equal((await handleObserver(new Request(url("errado")), config)).status, 403);
  assert.equal((await handleObserver(new Request(url(config.verifyToken, "abc")), config)).status, 403);
});

test("POST recusa assinatura ausente ou divergente, JSON inválido e corpo acima do limite", async () => {
  assert.equal((await handleObserver(new Request(base, { method: "POST", body: "{}" }), config)).status, 401);
  assert.equal((await handleObserver(post("{}", sign('{"x":1}')), config)).status, 401);
  assert.equal((await handleObserver(post("{"), config)).status, 400);
  assert.equal((await handleObserver(post("x".repeat(256 * 1024 + 1)), config)).status, 413);
});

test("responde apenas com classificação; não devolve texto, telefone ou ID", async () => {
  const sample = "Aguardo seu retorno. Cliente fictício Joana.";
  const body = JSON.stringify(payload([change("messages", { messages: [message("case1", sample)] })]));
  const response = await handleObserver(post(body), config);
  const result = await response.text();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(JSON.parse(result), {
    ok: true, eligibleTexts: 1,
    suggestions: [{ category: "follow_up", direction: "inbound", hasExplicitTime: false }],
  });
  assert.doesNotMatch(result, /Joana|5500000000000|case1/);
});
