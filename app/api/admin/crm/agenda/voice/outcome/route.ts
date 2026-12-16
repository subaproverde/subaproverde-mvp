import {createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {authErrorResponse,requireAdminRequest,supabaseApiAdmin} from "@/lib/apiAuth";
import {getCrmWorkspace} from "@/lib/crm/server";

const noStore={"Cache-Control":"no-store"};
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers:noStore});

export async function POST(req:Request){
  const auth=await requireAdminRequest(req);
  if(!auth.ok)return authErrorResponse(auth);
  const body=await req.json().catch(()=>null);
  const contactId=typeof body?.contactId==="string"?body.contactId.trim():"";
  const protocol=typeof body?.protocol==="string"?body.protocol.trim().toUpperCase():"";
  const count=body?.count;
  if(body?.confirmed!==true||!contactId||contactId.length>100||!/^[A-Z0-9][A-Z0-9._/-]{2,63}$/.test(protocol)||!/[0-9]/.test(protocol)||!Number.isSafeInteger(count)||count<1||count>10_000) {
    return reply({error:"Confirme o cliente, o protocolo real e uma quantidade válida."},400);
  }
  const {workspace}=await getCrmWorkspace();
  if(!workspace)return reply({error:"CRM indisponível."},404);
  const {data:contact,error:contactError}=await supabaseApiAdmin.from("crm_contacts").select("id,name,company_name").eq("workspace_id",workspace.id).eq("id",contactId).maybeSingle();
  if(contactError)return reply({error:"Falha ao validar cliente."},500);
  if(!contact)return reply({error:"Este cliente não está no CRM."},404);
  const key="voice-outcome:"+createHash("sha256").update(JSON.stringify([contact.id,protocol])).digest("hex");
  const activity={
    workspace_id:workspace.id,contact_id:contact.id,activity_type:"attendance_outcome",
    title:"Resultado de atendimento registrado",
    description:count+" impacto"+(count===1?" removido":"s removidos")+" · Protocolo "+protocol,
    actor_type:"user",actor_id:auth.user.id,source_event_id:key,
    metadata:{protocol,removed_impact_count:count,source:"agenda_assistant",verification:"operator_reported"}
  };
  const result=await supabaseApiAdmin.from("crm_activities").upsert(activity,{onConflict:"workspace_id,source_event_id",ignoreDuplicates:true}).select("id").maybeSingle();
  if(result.error)return reply({error:"Não foi possível registrar o resultado."},500);
  if(result.data)return reply({ok:true,id:result.data.id,duplicate:false},201);
  const previous=await supabaseApiAdmin.from("crm_activities").select("id,metadata").eq("workspace_id",workspace.id).eq("source_event_id",key).maybeSingle();
  if(previous.error||!previous.data)return reply({error:"Não consegui confirmar se o registro já existia."},500);
  if(previous.data.metadata?.removed_impact_count!==count)return reply({error:"Esse protocolo já tem outra quantidade registrada para este cliente. Nenhum dado foi alterado."},409);
  return reply({ok:true,id:previous.data.id,duplicate:true});
}
