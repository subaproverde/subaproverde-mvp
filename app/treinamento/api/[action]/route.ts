import { db,headers,reply,unavailable,unauth,learnerSession,courseFor,sameOrigin,login,logout,activate,limiter,qFields } from '@/lib/training/server';
import { publicModules,grade } from '@/lib/training/types';
import { answerTutor,reviewResult } from '@/lib/training/model';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=40;
type Ctx={params:Promise<{action:string}>};
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function GET(req:Request,{params}:Ctx) {
 const {action}=await params;
 try{
 const learner=await learnerSession();if(!learner)return unauth();
 if(action==='pdf'){
 const r=await db.from('spv_training_courses').select('pdf_base64').eq('id',learner.course_id).maybeSingle();
 if(r.error||!r.data?.pdf_base64)return unavailable();
 const bytes=Buffer.from(r.data.pdf_base64,'base64');
 if(bytes.subarray(0,5).toString()!=='%PDF-')return unavailable();
 return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'inline; filename="formacao-spv.pdf"'}});
 }
 if(action==='questions'){
 const r=await db.from('spv_training_questions').select(qFields).eq('learner_id',learner.id).order('created_at',{ascending:false}).limit(80);
 if(r.error)return unavailable();
 return reply({questions:r.data??[]});
 }
 if(action!=='data')return reply({error:'Não encontrado.'},404);
 const course=await courseFor(learner.course_id);if(!course)return unavailable();
 const p=await db.from('spv_training_progress').select('module_id').eq('learner_id',learner.id);
 if(p.error)return unavailable();
 return reply({name:learner.display_name,title:course.title,modules:publicModules(course.modules),completed:(p.data??[]).map(x=>x.module_id),tutorConfigured:!!(process.env.SPV_TRAINING_OPENAI_API_KEY||process.env.OPENAI_API_KEY)});
 }catch{return unavailable();}
}
export async function POST(req:Request,{params}:Ctx) {
 if(!sameOrigin(req))return reply({error:'Origem inválida.'},403);
 if(Number(req.headers.get('content-length')||0)>10000)return reply({error:'Pedido grande demais.'},413);
 const {action}=await params;
 if(action==='login')return login(req);
 if(action==='activate')return activate(req);
 if(action==='logout')return logout();
 try{
 const learner=await learnerSession();if(!learner)return unauth();
 const body=await req.json().catch(()=>null);
 const course=await courseFor(learner.course_id);if(!course)return unavailable();
 const module=course.modules.find(m=>m.id===body?.moduleId);
 if(!module)return reply({error:'Módulo inválido.'},400);
 if(action==='quiz'){
 const result=grade(module,body?.selected);if(!result)return reply({error:'Selecione uma opção.'},400);
 if(result.correct){const r=await db.from('spv_training_progress').upsert({learner_id:learner.id,module_id:module.id},{onConflict:'learner_id,module_id',ignoreDuplicates:true});if(r.error)return unavailable();}
 return reply(result);
 }
 if(action!=='tutor')return reply({error:'Não encontrado.'},404);
 const id=body?.id;
 const question=typeof body?.question==='string'?body.question.trim():'';
 if(typeof id!=='string'||!uuid.test(id)||!question||question.length>1500)return reply({error:'Informe uma dúvida de até 1.500 caracteres.'},400);
 // Persist exactly once before making a model call. Status processing is also visible in Bruno's inbox if runtime dies.
 const prior=await db.from('spv_training_questions').select(qFields).eq('id',id).eq('learner_id',learner.id).maybeSingle();
 if(prior.error)return unavailable();
 if(prior.data)return prior.data.question===question?reply({question:prior.data}):reply({error:'Identificador já utilizado.'},409);
 if(!await limiter('tutor:'+learner.id,20,10))return reply({error:'Muitas dúvidas em pouco tempo. Aguarde alguns minutos.'},429);
 const inserted=await db.from('spv_training_questions').insert({id,learner_id:learner.id,module_id:module.id,question,status:'processing'});
 if(inserted.error)return reply({error:'Não confirmei a gravação da dúvida. Tente novamente.'},503);
 const approved=await db.from('spv_training_questions').select('question,answer').eq('learner_id',learner.id).eq('status','resolved').order('updated_at',{ascending:false}).limit(30);
 const recent=await db.from('spv_training_questions').select('question,answer').eq('learner_id',learner.id).eq('module_id',module.id).in('status',['answered','resolved']).order('updated_at',{ascending:false}).limit(5);
 const result=body?.askBruno===true?reviewResult():await answerTutor(question,module.id,course.modules,approved.data??[],recent.data??[]);
 const update=await db.from('spv_training_questions').update({...result,updated_at:new Date().toISOString()}).eq('id',id).eq('learner_id',learner.id).eq('status','processing').select(qFields).maybeSingle();
 if(update.error||!update.data){
 // Leave processing durable; owner can review stalled questions.
 const saved=await db.from('spv_training_questions').select(qFields).eq('id',id).eq('learner_id',learner.id).maybeSingle();
 return saved.data?reply({question:saved.data}):reply({error:'Dúvida registrada, mas o resultado ainda não foi confirmado.'},503);
 }
 return reply({question:update.data});
 }catch{return unavailable();}
}
