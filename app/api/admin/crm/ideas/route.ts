import { NextResponse } from "next/server";
import { authErrorResponse, requireAdminRequest, supabaseApiAdmin } from "@/lib/apiAuth";
import { getCrmWorkspace } from "@/lib/crm/server";

export const dynamic = "force-dynamic";
const fields = "id,lane,body,created_at";
function reply(body: object, status = 200) {
  return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}
function dbFailure(error: {code?:string}|null) {
  const missing = error?.code === "42P01" || error?.code === "PGRST205";
  return reply({error: missing ? "A gravação de ideias ainda não está disponível no banco." : "Não foi possível acessar suas ideias."},missing ? 503 : 500);
}
export async function GET(req: Request) {
  const auth = await requireAdminRequest(req);
  if (!auth.ok) return authErrorResponse(auth);
  const {workspace} = await getCrmWorkspace();
  if (!workspace) return reply({error:"Espaço da Suba indisponível."},503);
  // Both lanes are private to their author until sharing is explicitly designed.
  const results = await Promise.all(["personal","suba"].map(lane => supabaseApiAdmin.from("crm_idea_balloons")
    .select(fields).eq("workspace_id",workspace.id).eq("author_id",auth.user.id).eq("lane",lane)
    .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(250)));
  const failure = results.find(r=>r.error)?.error;
  if (failure) return dbFailure(failure);
  return reply({ideas: results.flatMap(r=>r.data ?? [])});
}
export async function POST(req: Request) {
  const auth = await requireAdminRequest(req);
  if (!auth.ok) return authErrorResponse(auth);
  const value = await req.json().catch(()=>null);
  const body = typeof value?.body==="string" ? value.body.trim() : "";
  const lane = value?.lane;
  const id = value?.id;
  if (!body || body.length>1600 || (lane!=="personal" && lane!=="suba") || typeof id!=="string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return reply({error:"Informe o texto e escolha Pessoal ou Suba Pro Verde."},400);
  const {workspace} = await getCrmWorkspace();
  if (!workspace) return reply({error:"Espaço da Suba indisponível."},503);
  const result = await supabaseApiAdmin.from("crm_idea_balloons").insert({ id,lane,body,workspace_id:workspace.id,author_id:auth.user.id }).select(fields).single();
  if (result.error?.code==="23505") {
    const prior = await supabaseApiAdmin.from("crm_idea_balloons").select(fields).eq("id",id).eq("workspace_id",workspace.id).eq("author_id",auth.user.id).maybeSingle();
    if (prior.data?.lane===lane && prior.data?.body===body) return reply({idea:prior.data});
    return reply({error:"Não foi possível confirmar esta gravação. Edite o texto e tente de novo."},409);
  }
  if (result.error || !result.data) return dbFailure(result.error);
  return reply({idea:result.data},201);
}
