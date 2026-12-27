"use client";
import {useEffect,useState,useRef, type FormEvent} from 'react';
import Image from 'next/image';
import {BookOpen,CheckCircle2,Clock,Download, GraduationCap,Lock,MessageCircle,Send,ShieldCheck,LogOut,ChevronRight} from 'lucide-react';
import type {PublicModule,Question} from '@/lib/training/types';
import s from './training.module.css';
type Data={name:string;title:string;modules:PublicModule[];completed:string[];tutorConfigured:boolean};
const endpoint='/treinamento/api/';
async function request(action:string,body?:object){
 const r=await fetch(endpoint+action,{cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 const data=await r.json().catch(()=>({error:'A central não respondeu.'}));
 if(!r.ok)throw new Error(data.error||'Não consegui completar a operação.');
 return data;
}
export default function Training(){
 const [activation,setActivation]=useState(''),[confirmPass,setConfirmPass]=useState(''),[notice,setNotice]=useState('');
 const [data,setData]=useState<Data|null>(null),[loading,setLoading]=useState(true),[user,setUser]=useState(''),[pass,setPass]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [selected,setSelected]=useState(''),[quiz,setQuiz]=useState<number|null>(null),[feedback,setFeedback]=useState<{correct:boolean;explanation:string}|null>(null),[questions,setQuestions]=useState<Question[]>([]),[draft,setDraft]=useState(''),[sending,setSending]=useState(false),[questionError,setQuestionError]=useState('');
 const [pending,setPending]=useState<{id:string;question:string;moduleId:string;askBruno:boolean}|null>(null);
 const chatEnd=useRef<HTMLDivElement>(null);
 async function load(){
  setLoading(true);try{const d=await request('data');setData(d);setSelected(d.modules.find((m:PublicModule)=>!d.completed.includes(m.id))?.id??d.modules[0]?.id);setError('');}catch{setData(null)}finally{setLoading(false)}
 }
 useEffect(()=>{const params=new URLSearchParams(window.location.hash.slice(1));const token=params.get('activate')||'';if(/^[a-zA-Z0-9_-]{43}$/.test(token)){setActivation(token);setUser(params.get('user')||'');window.history.replaceState(null,'',window.location.pathname+window.location.search);setLoading(false);}else void load()},[]);
 useEffect(()=>{
  if(!data)return;
  let active=true;
  const refresh=async()=>{try{const d=await request('questions');if(active)setQuestions(d.questions)}catch{/* do not erase existing history */}};
  void refresh();const timer=setInterval(refresh,15000);
  return()=>{active=false;clearInterval(timer)};
 },[data?.name]);
 const current=data?.modules.find(m=>m.id===selected)??data?.modules[0];
 const complete=data?.completed??[];
 const minutes=data?.modules.reduce((sum,m)=>sum+m.minutes,0)??0;
 const progress=data?.modules.length?Math.round(100*complete.length/data.modules.length):0;
 const history=[...questions].filter(q=>q.module_id===current?.id).reverse();
 async function signIn(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{await request('login',{username:user,password:pass});setPass('');await load()}catch(e){setError(e instanceof Error?e.message:'Falha ao entrar.')}finally{setBusy(false)}}
 async function setupPassword(e:FormEvent){e.preventDefault();setError('');if(pass!==confirmPass){setError('As senhas não coincidem.');return;}setBusy(true);try{await request('activate',{username:user,token:activation,password:pass});setActivation('');setPass('');setConfirmPass('');setNotice('Senha definida. Entre com seu e-mail e a nova senha.');}catch(e){setError(e instanceof Error?e.message:'Não confirmei a ativação.')}finally{setBusy(false)}}
 async function signOut(){setBusy(true);try{await request('logout',{});setData(null);setQuestions([]);setPending(null)}catch(e){setQuestionError(String(e))}finally{setBusy(false)}}
 async function checkQuiz(){if(!current||quiz===null)return;setBusy(true);try{const r=await request('quiz',{moduleId:current.id,selected:quiz});setFeedback(r);if(r.correct&&data)setData({...data,completed:Array.from(new Set([...data.completed,current.id]))})}catch(e){setFeedback({correct:false,explanation:e instanceof Error?e.message:'Não confirmado. Tente novamente.'})}finally{setBusy(false)}}
 function choose(id:string){setSelected(id);setQuiz(null);setFeedback(null);setQuestionError('');setDraft('')}
 async function ask(askBruno=false){
  if(!current||(!draft.trim()&&!pending)||sending)return;const payload=pending??{id:crypto.randomUUID(),question:draft.trim(),moduleId:current.id,askBruno};
  setPending(payload);setSending(true);setQuestionError('');
  try{const r=await request('tutor',payload);setQuestions(old=>[r.question,...old.filter(q=>q.id!==r.question.id)]);setDraft('');setPending(null);chatEnd.current?.scrollIntoView({behavior:'smooth',block:'nearest'})}
  catch(e){setQuestionError(e instanceof Error?e.message:'Não consegui confirmar.');}
  finally{setSending(false)}
 }
 if(loading)return <main className={s.login}><p>Carregando academia...</p></main>;
 if(!data)return <main className={s.login}><section className={s.loginCard}>
  <Image src="/brand/suba-logo.png" width={190} height={65} alt="Suba Pro Verde" priority className={s.logo}/>
  <div className={s.eyebrow}><Lock size={15}/> ACESSO INDIVIDUAL</div>
  <h1>{activation?'Defina sua senha':'Academia SPV'}</h1><p>{activation?'Ativação individual. Escolha uma senha exclusiva para a Academia.':'Seu espaço de formação. Entre com as credenciais fornecidas pelo responsável.'}</p>
  {notice&&<p className={s.success} role="status">{notice}</p>}
  {activation?<form onSubmit={setupPassword}><label>E-mail ou usuário<input autoComplete="username" required value={user} onChange={e=>setUser(e.target.value)} maxLength={254}/></label><label>Nova senha<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={pass} onChange={e=>setPass(e.target.value)}/></label><label>Confirme a senha<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmPass} onChange={e=>setConfirmPass(e.target.value)}/></label><button className={s.primary} disabled={busy}>{busy?'Salvando…':'Ativar acesso'}</button></form>:<form onSubmit={signIn}><label>Usuário<input autoComplete="username" required value={user} onChange={e=>setUser(e.target.value)} maxLength={254}/></label><label>Senha<input autoComplete="current-password" required type="password" value={pass} onChange={e=>setPass(e.target.value)} maxLength={128}/></label><button className={s.primary} disabled={busy}>{busy?'Entrando…':'Entrar no treinamento'}<ChevronRight size={18}/></button></form>}
  {error&&<p className={s.alert} role="alert">{error}</p>}
  <small><ShieldCheck size={15}/> Acesso exclusivo à academia. Não concede acesso ao CRM, sellers ou finanças.</small>
 </section></main>;
 if(!current)return <main className={s.login}>Treinamento ainda não configurado.</main>;
 return <main className={s.root}>
  <header className={s.header}><div><Image src="/brand/suba-logo.png" width={160} height={52} alt="Suba Pro Verde" className={s.logo}/><span className={s.badge}>ACADEMIA INTERNA</span></div><button onClick={signOut} className={s.ghost} disabled={busy}><LogOut size={17}/> Sair</button></header>
  <section className={s.hero}><div><div className={s.eyebrow}><GraduationCap size={18}/> FORMAÇÃO EXPRESS • {minutes} MIN</div><h1>Vamos evoluir, {data.name}.</h1><p>{data.title}. Estude cada módulo, pratique e tire dúvidas com a tutora.</p><a className={s.primary} href={endpoint+'pdf'} target="_blank" rel="noopener noreferrer"><BookOpen size={18}/> Abrir PDF completo <Download size={15}/></a></div><div className={s.progress}><strong>{progress}%</strong><span>{complete.length} de {data.modules.length} módulos</span><div className={s.track}><div style={{width:progress+'%'}}/></div><small>O progresso é salvo nesta conta.</small></div></section>
  <div className={s.columns}>
   <nav className={s.nav} aria-label="Módulos"><h2>Trilha de estudo</h2>{data.modules.map((m,i)=><button key={m.id} type="button" className={selected===m.id?s.active:''} onClick={()=>choose(m.id)}><span className={s.number}>{complete.includes(m.id)?<CheckCircle2 size={21}/>:String(i+1).padStart(2,'0')}</span><span><strong>{m.title}</strong><small><Clock size={12}/> {m.minutes} min</small></span><ChevronRight size={16}/></button>)}</nav>
   <section className={s.lesson} aria-label="Módulo atual">
    <div className={s.eyebrow}>MÓDULO {data.modules.indexOf(current)+1} • {current.minutes} MIN</div><h2>{current.title}</h2><p>{current.summary}</p>
    <div className={s.lessonCard}><h3>O que levar para a prática</h3><ul>{current.points.map((p,i)=><li key={i}><CheckCircle2 size={18}/><span>{p}</span></li>)}</ul></div>
    <div className={s.example}><span>CASO DIDÁTICO</span><p>{current.example}</p></div>
    <a className={s.ghost} href={endpoint+'pdf#page='+current.firstPage} target="_blank" rel="noopener noreferrer"><BookOpen size={17}/> PDF: páginas {current.firstPage}–{current.lastPage}</a>
    <section className={s.quiz}><h3>Confirme o aprendizado</h3><p>{current.quiz.question}</p>{current.quiz.options.map((opt,i)=><label key={i} className={quiz===i?s.chosen:''}><input type="radio" name="quiz" checked={quiz===i} onChange={()=>{setQuiz(i);setFeedback(null)}}/> {opt}</label>)}<button className={s.primary} disabled={quiz===null||busy} onClick={checkQuiz}>Verificar resposta</button>{feedback&&<p role="status" className={feedback.correct?s.success:s.alert}>{feedback.explanation}</p>}{complete.includes(current.id)&&<p className={s.success}>Módulo concluído.</p>}</section>
   </section>
   <aside className={s.tutor} aria-label="Tutora de treinamento"><div className={s.eyebrow}><MessageCircle size={15}/> DOT • TUTORA SPV</div><h2>Pergunte à tutora</h2><p>Tutora IA com a base privada deste curso, sem acesso às conversas pessoais do ChatGPT. Se faltar base, a dúvida fica registrada para o responsável. Não envie dados de clientes.</p>
    {!data.tutorConfigured&&<p className={s.alert}>A conexão de IA ainda não está configurada. Você pode encaminhar dúvidas ao responsável.</p>}
    <div className={s.chat} aria-live="polite">{!history.length&&<div className={s.bubble}>Oi, {data.name}! Qual ponto deste módulo você quer entender melhor?</div>}{history.map(q=><div key={q.id}><p className={s.studentBubble}>{q.question}</p><div className={s.bubble}>{q.status==='needs_review'?<>Dúvida registrada para o responsável. Aguardando orientação.</>:q.status==='processing'?<>Dúvida registrada. A resposta ainda não foi confirmada.</>:<>{q.status==='resolved'&&<small>Orientação do responsável</small>}{q.answer||'Resposta indisponível.'}{q.proof_module&&<small>Base: {data.modules.find(m=>m.id===q.proof_module)?.title}</small>}</>}</div></div>)}<div ref={chatEnd}/></div>
    <form onSubmit={e=>{e.preventDefault();void ask(false)}}><label htmlFor="question">Sua dúvida</label><textarea id="question" rows={3} maxLength={1500} placeholder="Ex.: Quando devo abrir uma mediação?" value={draft} onChange={e=>setDraft(e.target.value)} disabled={sending||!!pending}/><button type="submit" className={s.primary} disabled={sending||(!draft.trim()&&!pending)}>{sending?'Consultando…':pending?'Tentar novamente':'Enviar pergunta'} <Send size={16}/></button>{!pending&&<button type="button" className={s.ghost} disabled={sending||!draft.trim()} onClick={()=>ask(true)}>Solicitar orientação do responsável</button>}</form>
    {questionError&&<p className={s.alert} role="alert">{questionError}</p>}
   </aside>
  </div><footer>Suba Pro Verde • Ambiente de treinamento, separado da operação comercial.</footer>
 </main>
}
