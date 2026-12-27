import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {supabaseAdmin} from '@/lib/supabaseAdmin';
import {hashToken,checkPassword,makeToken,checkActivation,hashPassword} from './crypto';
import {validateCourse,validTrainingUsername,type Course} from './types';
export const db=supabaseAdmin;
export const cookieName=process.env.NODE_ENV==='production'?'__Secure-spv-training':'spv-training-local';
export const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex,nofollow','X-Content-Type-Options':'nosniff'};
export const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers});
export const unavailable=()=>reply({error:'A central ainda não está disponível. Peça ao administrador para concluir a configuração.'},503);
export const unauth=()=>reply({error:'Entre na central de treinamento.'},401);
export const sameOrigin=(req:Request)=>{
 const origin=req.headers.get('origin');
 // All browser mutations carry Origin; reject cross-origin or missing.
 if(!origin || req.headers.get('sec-fetch-site')==='cross-site')return false;
 try{const parsed=new URL(origin);const host=req.headers.get('host')??new URL(req.url).host;
 const loopback=/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
 return parsed.host.toLowerCase()===host.toLowerCase()&&(parsed.protocol==='https:'||loopback&&parsed.protocol==='http:');
 }catch{return false;}
};
export const qFields='id,module_id,question,status,answer,proof_module,created_at,updated_at';
export async function limiter(key:string,max:number,minutes:number){
 const r=await db.rpc('spv_training_take_limit',{p_key:key,p_max:max,p_minutes:minutes});
 if(r.error)throw new Error('limit unavailable');
 return r.data===true;
}
export async function learnerSession(){
 const token=(await cookies()).get(cookieName)?.value;
 if(!token||!/^[a-zA-Z0-9_-]{43}$/.test(token))return null;
 const hash=hashToken(token);
 const s=await db.from('spv_training_sessions').select('learner_id').eq('token_hash',hash).gt('expires_at',new Date().toISOString()).maybeSingle();
 if(s.error||!s.data)return null;
 const p=await db.from('spv_training_learners').select('id,username,display_name,course_id').eq('id',s.data.learner_id).eq('enabled',true).maybeSingle();
 return p.error||!p.data?null:{...p.data,hash};
}
export async function courseFor(courseId:string):Promise<Course|null>{
 const q=await db.from('spv_training_courses').select('title,modules').eq('id',courseId).maybeSingle();
 return !q.error&&validateCourse(q.data)?q.data:null;
}
const dummy='s1:'+('0'.repeat(32))+':'+('0'.repeat(128));
export async function login(req:Request){
 const v=await req.json().catch(()=>null); const username=typeof v?.username==='string'?v.username.trim().toLowerCase():'';const password=typeof v?.password==='string'?v.password:'';
 if(!validTrainingUsername(username)||!password||password.length>128)return reply({error:'Usuário ou senha inválidos.'},401);
 const clientIp=(req.headers.get('x-vercel-forwarded-for')||'unknown').split(',')[0].trim();
 try{
 if(!await limiter('login-ip:'+hashToken(clientIp),12,15)||!await limiter('login-account:'+hashToken(username),10,15))return reply({error:'Muitas tentativas. Aguarde alguns minutos.'},429);
 const r=await db.from('spv_training_learners').select('id,password_hash,enabled').eq('username',username).maybeSingle();
 if(r.error)return unavailable();
 const valid=checkPassword(password,r.data?.password_hash??dummy);
 if(!valid||!r.data?.enabled)return reply({error:'Usuário ou senha inválidos.'},401);
 const token=makeToken();
 const exp=new Date(Date.now()+8*3600_000);
 const saved=await db.from('spv_training_sessions').insert({token_hash:hashToken(token),learner_id:r.data.id,expires_at:exp.toISOString()});
 if(saved.error)return unavailable();
 const res=reply({ok:true});
 res.cookies.set(cookieName,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/treinamento',expires:exp});
 return res;
 }catch{return unavailable();}
}
export async function logout(){
 const token=(await cookies()).get(cookieName)?.value;
 if(token&&/^[a-zA-Z0-9_-]{43}$/.test(token)){
 const r=await db.from('spv_training_sessions').delete().eq('token_hash',hashToken(token));
 if(r.error)return unavailable();
 }
 const res=reply({ok:true});res.cookies.set(cookieName,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/treinamento',maxAge:0});return res;
}

export async function activate(req:Request){
 const v=await req.json().catch(()=>null);
 const user=typeof v?.username==='string'?v.username.trim().toLowerCase():'';
 const token=typeof v?.token==='string'?v.token:'';
 const password=typeof v?.password==='string'?v.password:'';
 const invalid=()=>reply({error:'Link inválido, expirado ou já utilizado.'},400);
 if(!validTrainingUsername(user)||!(/^[A-Za-z0-9_-]{43}$/).test(token)||password.length<12||password.length>128)return invalid();
 const ip=(req.headers.get('x-vercel-forwarded-for')||'unknown').split(',')[0].trim();
 try{
 if(!await limiter('activation-ip:'+hashToken(ip),12,15)||!await limiter('activation-user:'+hashToken(user),8,15))return reply({error:'Muitas tentativas. Aguarde alguns minutos.'},429);
 const r=await db.from('spv_training_learners').select('id,password_hash,enabled').eq('username',user).maybeSingle();
 if(r.error)return unavailable();
 if(!r.data?.enabled||!checkActivation(token,r.data.password_hash))return invalid();
 // Compare-and-swap consumes the invitation once; a disabled account cannot be reactivated by a link.
 const saved=await db.from('spv_training_learners').update({password_hash:hashPassword(password)}).eq('id',r.data.id).eq('password_hash',r.data.password_hash).eq('enabled',true).select('id').maybeSingle();
 if(saved.error)return unavailable();
 if(!saved.data)return invalid();
 return reply({ok:true});
 }catch{return unavailable();}
}
