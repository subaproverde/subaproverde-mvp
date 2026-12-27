import { randomBytes,scryptSync,timingSafeEqual,createHash } from 'node:crypto';
export const hashToken=(s:string)=>createHash('sha256').update(s).digest('hex');
export const generatePassword=()=>randomBytes(18).toString('base64url');
export const makeToken=()=>randomBytes(32).toString('base64url');
export function hashPassword(password:string){
 const salt=randomBytes(16);
 return 's1:'+salt.toString('hex')+':'+scryptSync(password,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024}).toString('hex');
}
export function checkPassword(password:string,encoded:string) {
 if(typeof password!=='string'||password.length>128||!/^s1:[0-9a-f]{32}:[0-9a-f]{128}$/.test(encoded)) return false;
 const [,salt,expected]=encoded.split(':');
 const h=scryptSync(password,Buffer.from(salt,'hex'),64,{N:16384,r:8,p:1,maxmem:64*1024*1024});
 return timingSafeEqual(h,Buffer.from(expected,'hex'));
}
