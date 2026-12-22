export const colors = { "1_red": "Vermelho", "2_orange": "Laranja", "3_yellow": "Amarelo" } as const;
export type Level = keyof typeof colors;
type Raw = { id?: number; nickname?: string; site_id?: string; permalink?: string; address?: { city?: string; state?: string }; seller_reputation?: { level_id?: string } };
export type Prospect = { id: number; nickname: string; level: Level; city: string; state: string; link: string | null };
type Search = { results?: Array<{ seller?: { id?: number }; seller_id?: number }>; paging?: { total?: number } };
export const pageSize = 20;
export const maxOffset = 180;

export class MlError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("Mercado Livre");
    this.status = status;
  }
}

export function mergeProfiles(previous: Prospect[], incoming: Prospect[]) {
  const unique = new Map([...previous, ...incoming].map(profile => [profile.id, profile]));
  return [...unique.values()].sort((a, b) =>
    a.level.localeCompare(b.level) || a.nickname.localeCompare(b.nickname, "pt-BR"));
}

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

type Read = <T>(path: string) => Promise<T>;
export async function scanProspects(read: Read, q: string, category: string, offset: number, wanted: Level | "") {
  const limit = pageSize;
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  const result = await read<Search>("/sites/MLB/search?" + params);
  if (!Array.isArray(result.results)) throw new Error("INVALID_SEARCH_RESPONSE");
  const candidate = new Set<number>();
  for (const row of result.results.slice(0, limit)) {
    const id = row?.seller?.id ?? row?.seller_id;
    if (typeof id === "number" && Number.isSafeInteger(id) && id > 0) candidate.add(id);
  }
  const ids = [...candidate];
  if (result.results.length && !ids.length) throw new Error("INVALID_SELLERS");
  const profiles: Prospect[] = [];
  let unavailable = 0, checked = 0;
  for (let i = 0; i < ids.length; i += 4) {
    const batch = await Promise.allSettled(ids.slice(i, i + 4).map(async (id) => {
      const user = await read<Raw>("/users/" + id);
      if (user.id !== id || !user.seller_reputation || typeof user.seller_reputation !== "object") throw new Error("INCOMPLETE_PROFILE");
      return user;
    }));
    for (const item of batch) {
      if (item.status !== "rejected") continue;
      const error = item.reason;
      if (error instanceof MlError && [401, 403, 429].includes(error.status)) throw error;
      if (error?.name === "TimeoutError" || error?.name === "AbortError") throw error;
    }
    for (const item of batch) {
      if (item.status === "rejected") { unavailable++; continue; }
      checked++;
      const u = item.value;
      const level = u.seller_reputation?.level_id;
      if (u.site_id && u.site_id !== "MLB") continue;
      if (typeof level !== "string" || !Object.hasOwn(colors, level) || (wanted && level !== wanted)) continue;
      let link = null;
      try {
        const url = new URL(u.permalink ?? "");
        if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
            (url.hostname === "mercadolivre.com.br" || url.hostname.endsWith(".mercadolivre.com.br"))) {
          url.protocol = "https:";
          link = url.toString();
        }
      } catch { /* URL opcional */ }
      profiles.push({ id: u.id!, nickname: clean(u.nickname) || "Vendedor " + u.id, level: level as Level, city: clean(u.address?.city), state: clean(u.address?.state), link });
    }
  }
  if (ids.length && !checked) throw new Error("NO_PROFILES_AVAILABLE");
  const total = result.paging?.total;
  const next = offset + limit;
  return { profiles: mergeProfiles([], profiles), candidates: ids.length, checked, unavailable, nextOffset: next <= maxOffset && result.results.length === limit && (typeof total !== "number" || next < total) ? next : null, checkedAt: new Date().toISOString() };
}
