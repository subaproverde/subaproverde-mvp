import assert from "node:assert/strict";
import test from "node:test";
import { mergeProfiles, MlError, scanProspects } from "./prospecting.ts";

function scan(ids, profile, level = "", offset = 0, total = 300) {
  return scanProspects(async path => {
    if (path.startsWith("/users/")) return profile(Number(path.slice(7)));
    const params = new URL(path, "https://example.org").searchParams;
    assert.equal(params.get("q"), "café & chá");
    assert.equal(params.get("category"), "MLB123");
    assert.equal(params.get("offset"), String(offset));
    return { results: ids.map(id => ({ seller: { id } })), paging: { total } };
  }, "café & chá", "MLB123", offset, level);
}

const user = (id, level = "1_red") => ({ id, site_id: "MLB", seller_reputation: { level_id: level } });

test("deduplica vendedores, restringe site e nível e descarta links externos", async () => {
  const page = await scan([1, 1, 2, 3, 4, 0], id => ({
    ...user(id, id === 2 ? "3_yellow" : "1_red"),
    site_id: id === 3 ? "MLA" : "MLB",
    permalink: id === 1 ? "https://mercadolivre.com.br.example.org" : "http://perfil.mercadolivre.com.br/loja",
  }), "1_red");
  assert.equal(page.candidates, 4);
  assert.deepEqual(page.profiles.map(p => p.id), [1, 4]);
  assert.equal(page.profiles[0].link, null);
  assert.equal(page.profiles[1].link, "https://perfil.mercadolivre.com.br/loja");
});

test("separa falha parcial, indisponibilidade total e busca vazia", async () => {
  const page = await scan([1, 2, 3], id => {
    if (id === 1) throw new MlError(404);
    return user(3);
  });
  assert.equal(page.checked, 1);
  assert.equal(page.unavailable, 2);
  await assert.rejects(scan([1], () => ({})), /NO_PROFILES_AVAILABLE/);
  await assert.rejects(scan([-1], user), /INVALID_SELLERS/);
  assert.equal((await scan([], user)).checked, 0);
});

for (const status of [401, 403, 429]) {
  test("interrompe novos lotes após HTTP " + status, async () => {
    let calls = 0;
    await assert.rejects(scan([1, 2, 3, 4, 5], id => {
      calls++;
      if (id === 1) throw new MlError(status);
      return user(id);
    }), { status });
    assert.equal(calls, 4);
  });
}

test("respeita o total e o limite de dez páginas", async () => {
  const ids = Array.from({ length: 20 }, (_, i) => i + 1);
  assert.equal((await scan(ids, user)).nextOffset, 20);
  assert.equal((await scan(ids, user, "", 20, 40)).nextOffset, null);
  assert.equal((await scan(ids, user, "", 180)).nextOffset, null);
});

test("ordena o conjunto e mantém a versão mais recente de uma loja repetida", () => {
  const profiles = mergeProfiles([{id: 1, level: "3_yellow"}], [{id: 2, level: "1_red"}, {id: 1, level: "2_orange"}]);
  assert.deepEqual(profiles.map(p => p.level), ["1_red", "2_orange"]);
});
