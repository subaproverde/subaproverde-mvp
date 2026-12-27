import {requireAdminRequest} from '@/lib/apiAuth';
import {isAdminEmail} from '@/lib/adminEmails';
import {db,reply,unavailable,qFields,sameOrigin} from '@/lib/training/server';
import {generatePassword,hashPassword} from '@/lib/training/crypto';
import {validateCourse,validTrainingUsername} from '@/lib/training/types';
export const dynamic='force-dynamic';
export const runtime='nodejs';
async function owner(req:Request){
 const auth=await requireAdminRequest(req);
 return auth.ok&&isAdminEmail(auth.user.email)?auth:null;
}
export async function GET(req:Request){
 const admin=await owner(req);if(!admin)return reply({error:'Acesso exclusivo do responsável pelo treinamento.'},403);
 if(new URL(req.url).searchParams.get('count')==='1'){
 const r=await db.from('spv_training_questions').select('id',{head:true,count:'exact'}).or('status.eq.needs_review,and(status.eq.processing,created_at.lt.'+new Date(Date.now()-60_000).toISOString()+')');
 return r.error?unavailable():reply({pending:r.count??0});
 }
 const [learners,questions,course,progress]=await Promise.all([
 db.from('spv_training_learners').select('id,username,display_name,enabled,created_at').order('created_at'),
 db.from('spv_training_questions').select(qFields+',learner_id').in('status',['needs_review','processing','resolved']).order('created_at',{ascending:false}).limit(150),
 db.from('spv_training_courses').select('title,modules').eq('id','onboarding-v1').maybeSingle(),
 db.from('spv_training_progress').select('learner_id,module_id,completed_at')
 ]);
 if([learners,questions,course,progress].some(x=>x.error))return unavailable();
 return reply({learners:learners.data??[],questions:questions.data??[],title:course.data?.title??null,modules:course.data?.modules?.length??0,progress:progress.data??[]});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:'Origem inválida.'},403);
 const admin=await owner(req);if(!admin)return reply({error:'Acesso exclusivo do responsável pelo treinamento.'},403);
 if(Number(req.headers.get('content-length')||0)>3_200_000)return reply({error:'Arquivo acima do limite.'},413);
 const b=await req.json().catch(()=>null);
 if(b?.op==='setup'||b?.op==='create-learner'){
 const name=typeof b.name==='string'?b.name.trim():'';
 const user=typeof b.username==='string'?b.username.trim().toLowerCase():'';
 const pdf=typeof b.pdf==='string'?b.pdf:'';
 const supplied=typeof b.password==='string'?b.password:'';
 if(supplied&&(supplied.length<12||supplied.length>128))return reply({error:'A senha deve ter entre 12 e 128 caracteres.'},400);
 if(!name||name.length>100||!validTrainingUsername(user))return reply({error:'Informe nome e usuário ou e-mail válido.'},400);
 const pass=supplied||generatePassword();
 if(b.op==='create-learner'){
 const created=await db.from('spv_training_learners').insert({username:user,display_name:name,password_hash:hashPassword(pass),course_id:'onboarding-v1'}).select('id').single();
 if(created.error)return reply({error:created.error.code==='23505'?'Aluno já existe; não alterei a senha.':'O cadastro não foi confirmado.'},created.error.code==='23505'?409:503);
 return reply({ok:true,username:user,...(!supplied?{password:pass}:{}),id:created.data.id},201);
 }
 if(!validateCourse(b.course)||pdf.length>2_800_000||!/^JVBERi0[A-Za-z0-9+/=]+$/.test(pdf))return reply({error:'Informe usuário, nome, currículo JSON válido e PDF.'},400);
 const res=await db.rpc('spv_training_setup',{p_title:b.course.title,p_modules:b.course.modules,p_pdf:pdf,p_user:user,p_name:name,p_hash:hashPassword(pass)});
 if(res.error)return reply({error:res.error.code==='23505'?'Aluno já existe; não alterei a senha.':'A configuração não foi confirmada no banco.'},res.error.code==='23505'?409:503);
 return reply({ok:true,username:user,...(!supplied?{password:pass}:{}),id:res.data},201);
 }
 if(b?.op==='answer'){
 const answer=typeof b.answer==='string'?b.answer.trim():'';
 if(typeof b.id!=='string'||!answer||answer.length>1800)return reply({error:'Informe uma orientação de até 1.800 caracteres.'},400);
 const result=await db.from('spv_training_questions').update({status:'resolved',answer,approved_by:admin.user.id,updated_at:new Date().toISOString()}).eq('id',b.id).in('status',['needs_review','processing']).select('id').maybeSingle();
 if(result.error||!result.data)return reply({error:'Não confirmei a resposta. Atualize a fila.'},409);
 return reply({ok:true,id:result.data.id});
 }
 if(b?.op==='disable'){
 const result=await db.from('spv_training_learners').update({enabled:false}).eq('id',String(b.id||'')).select('id').maybeSingle();
 if(result.error||!result.data)return reply({error:'Não consegui desativar o acesso.'},409);
 return reply({ok:true});
 }
 return reply({error:'Operação inválida.'},400);
}
