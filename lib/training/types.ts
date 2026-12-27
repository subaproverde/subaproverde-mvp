export type Module = { id: string; title: string; minutes: number; firstPage: number; lastPage: number; summary: string; points: string[]; example: string; quiz: { question: string; options: string[]; correct: number; explanation: string } };
export type Course = { title: string; modules: Module[] };
export type PublicModule = Omit<Module,'quiz'> & {quiz: Omit<Module['quiz'],'correct'|'explanation'>};
export type Question = { id:string; module_id:string; question:string; status:'processing'|'answered'|'needs_review'|'outside'|'resolved'; answer:string|null; proof_module:string|null; created_at:string; updated_at:string };
const str=(x:unknown,max:number):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
export function validateCourse(x:unknown): x is Course {
 const c=x as Course;
 if(!c || !str(c.title,120)||!Array.isArray(c.modules)||c.modules.length<1||c.modules.length>20) return false;
 const ids=new Set<string>();
 return c.modules.every(m=>{
  if(!m||!str(m.id,40)||!/^[a-z0-9-]+$/.test(m.id)||ids.has(m.id))return false;
  ids.add(m.id);
  const q=m.quiz;
  return str(m.title,100)&&Number.isInteger(m.minutes)&&m.minutes>=1&&m.minutes<=90&&Number.isInteger(m.firstPage)&&Number.isInteger(m.lastPage)&&m.firstPage>=1&&m.lastPage>=m.firstPage&&m.lastPage<=100&&str(m.summary,2000)&&Array.isArray(m.points)&&m.points.length>=1&&m.points.length<=15&&m.points.every(p=>str(p,900))&&str(m.example,2000)&&q&&str(q.question,700)&&Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=5&&q.options.every(p=>str(p,400))&&Number.isInteger(q.correct)&&q.correct>=0&&q.correct<q.options.length&&str(q.explanation,1200);
 });
}
export function publicModules(modules:Module[]):PublicModule[]{
 return modules.map(m=>({...m,quiz:{question:m.quiz.question,options:m.quiz.options}}));
}
export function grade(module:Module,selected:unknown) {
 if(typeof selected!=='number'||!Number.isInteger(selected)||selected<0||selected>=module.quiz.options.length)return null;
 const correct=selected===module.quiz.correct;
 return {correct,explanation:correct?module.quiz.explanation:'Revise o módulo e tente novamente. A resposta certa será exibida quando acertar.'};
}

export function validTrainingUsername(value:string){
 return /^[a-z0-9._-]{3,40}$/.test(value)||(value.length<=254&&/^[a-z0-9._+%-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(value));
}
