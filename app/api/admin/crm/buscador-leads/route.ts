import { authErrorResponse, requireAdminRequest, supabaseApiAdmin } from "@/lib/apiAuth";
import { getValidMlAccessToken } from "@/lib/mlToken";
import { colors, maxOffset, MlError, pageSize, scanProspects, type Level } from "@/lib/crm/prospecting";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const reply = (data: object, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(req: Request) {
  const auth = await requireAdminRequest(req);
  if (!auth.ok) return authErrorResponse(auth);
  const p = new URL(req.url).searchParams;
  const q = (p.get("q") ?? "").trim();
  const category = (p.get("category") ?? "").trim().toUpperCase();
  const level = p.get("level") ?? "";
  const offset = Number(p.get("offset") ?? 0);
  if ((!q && !category) || (q && q.length < 2) || q.length > 100 || (category && !/^MLB[0-9]{2,12}$/.test(category)) ||
      !Number.isInteger(offset) || offset < 0 || offset > maxOffset || offset % pageSize !== 0 || (level && !Object.hasOwn(colors, level))) {
    return reply({ error: "Informe uma palavra-chave ou categoria MLB e um filtro válido." }, 400);
  }
  // Configuração explícita de uma conta operada pela Suba e autorizada para esta finalidade.
  // Não selecionar contas de clientes nem alternar tokens para contornar restrições.
  let ownerSellerId = process.env.ML_PROSPECTING_SELLER_ID?.trim();
  const nickname = process.env.ML_PROSPECTING_NICKNAME?.trim();
  if (!ownerSellerId && !nickname) return reply({ error: "A conta da Suba para este buscador ainda não foi configurada." }, 503);
  try {
    if (!ownerSellerId && nickname) {
      const pattern = nickname.replace(/[\\%_]/g, "\\$&");
      const { data, error, count } = await supabaseApiAdmin.from("seller_accounts")
        .select("seller_id,nickname", { count: "exact" })
        .ilike("nickname", pattern);
      const ids = new Set(data?.map(row => row.seller_id));
      if (error || !data?.length || data.length !== count || ids.size !== 1 ||
          data.some(row => row.nickname?.toLowerCase() !== nickname.toLowerCase())) {
        return reply({ error: "Não foi possível identificar uma única conexão para a conta autorizada da Suba." }, 503);
      }
      ownerSellerId = data[0].seller_id;
    }
    if (!ownerSellerId) return reply({ error: "A conta autorizada da Suba não foi encontrada." }, 503);
    const { accessToken } = await getValidMlAccessToken(ownerSellerId);
    const deadline = AbortSignal.any([req.signal, AbortSignal.timeout(18_000)]);
    const read = async <T,>(path: string): Promise<T> => {
      const res = await fetch("https://api.mercadolibre.com" + path, { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store", signal: deadline, redirect: "error" });
      if (!res.ok) throw new MlError(res.status);
      return res.json() as Promise<T>;
    };
    return reply(await scanProspects(read, q, category, offset, level as Level | ""));
  } catch(e) {
    if (e instanceof Error && e.name === "TimeoutError") return reply({ error: "O Mercado Livre demorou a responder. Tente novamente." }, 504);
    if (e instanceof MlError && e.status === 429) return reply({ error: "Limite temporário do Mercado Livre. Tente novamente mais tarde." }, 429);
    if (e instanceof MlError && [401,403].includes(e.status)) return reply({ error: "O Mercado Livre negou a busca para a conta configurada." }, 502);
    return reply({ error: "Não foi possível consultar o Mercado Livre com a conta configurada." }, 502);
  }
}
