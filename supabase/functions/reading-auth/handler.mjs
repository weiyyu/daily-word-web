const DENIED_PROJECT='krwbizpvcefqugmyapsy';
export const accountEmail=username=>`${username.toLowerCase()}@weiyyu.github.io`;
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');
export function createAuthHandler({makeClient,env}) {
 return async function handle(req){
  const origin=req.headers.get('origin');
  const allowed=(env.ALLOWED_ORIGINS??'').split(',').map(x=>x.trim()).filter(Boolean);
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(origin&&allowed.includes(origin))headers['Access-Control-Allow-Origin']=origin;
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(!env.SUPABASE_URL||new URL(env.SUPABASE_URL).hostname.split('.')[0]===DENIED_PROJECT)return reply(503,{error:'拒絕連接禱告祭壇；請使用日同行獨立專案'});
  if(origin&&!allowed.includes(origin))return reply(403,{error:'網站來源未允許'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply(405,{error:'請使用 POST'});
  if(!env.READING_SECRET_KEY&&!env.SUPABASE_SERVICE_ROLE_KEY)return reply(503,{error:'雲端服務尚未設定'});
  try {
   const raw=await req.text();if(raw.length>12000)return reply(413,{error:'輸入過長'});
   let body;try{body=JSON.parse(raw)}catch{return reply(400,{error:'輸入格式不正確'})}
   if(!body||typeof body!=='object'||Array.isArray(body))return reply(400,{error:'輸入格式不正確'});
   const admin=makeClient(env.SUPABASE_URL,env.READING_SECRET_KEY??env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
   const path=new URL(req.url).pathname.split('/').filter(Boolean).at(-1);
   const ip=req.headers.get('x-real-ip')??req.headers.get('x-forwarded-for')?.split(',')[0]??'unknown';
   const rate=await admin.rpc('dw_rate_limit',{p_key:await digest('auth:'+ip),p_limit:30});
   if(rate.error) return reply(503,{error:'雲端資料庫尚未完成設定'});
   if(rate.data!==true)return reply(429,{error:'嘗試次數較多，請稍後再試'});
   if(path==='register'){
    const {username,password,name,leaderCode}=body;
    if(typeof username!=='string'||!/^[A-Za-z0-9_]{4,32}$/.test(username)||typeof name!=='string'||!name.trim()||name.length>60||typeof password!=='string'||password.length<10||password.length>128)return reply(400,{error:'請填寫名字、4–32 字元英數帳號及至少 10 字元密碼'});
    const byName=await admin.rpc('dw_rate_limit',{p_key:await digest('signup:'+username.toLowerCase()),p_limit:5});
    if(byName.error)return reply(503,{error:'雲端資料庫尚未完成設定'});
    if(byName.data!==true)return reply(429,{error:'嘗試次數較多，請稍後再試'});
    // Reject invalid management code before creating any account.
    if(leaderCode&&(!env.LEADER_SETUP_CODE||await digest(String(leaderCode))!==await digest(env.LEADER_SETUP_CODE)))return reply(403,{error:'小組長授權碼不正確'});
    const created=await admin.auth.admin.createUser({email:accountEmail(username),password,email_confirm:true,user_metadata:{name:name.trim(),dw_username:username.toLowerCase()}});
    if(created.error||!created.data.user)return reply(409,{error:'帳號已使用或無法建立，請檢查資料後再試'});
    if(leaderCode){const update=await admin.from('dw_profiles').update({role:'leader'}).eq('id',created.data.user.id);if(update.error)return reply(503,{error:'帳號已建立，但小組長資格未完成；請先登入再啟用資格'})}
    return reply(200,{ok:true});
   }
   const authorization=req.headers.get('Authorization')??'';
   if(!authorization.startsWith('Bearer '))return reply(401,{error:'請先登入'});
   const verified=await admin.auth.getUser(authorization.slice(7));
   if(verified.error||!verified.data.user)return reply(401,{error:'登入已過期，請重新登入'});
   if(path==='leader'){
    const byUser=await admin.rpc('dw_rate_limit',{p_key:await digest('leader:'+verified.data.user.id),p_limit:8});
    if(byUser.error)return reply(503,{error:'雲端資料庫尚未完成設定'});
    if(byUser.data!==true)return reply(429,{error:'嘗試次數較多，請稍後再試'});
    if(!env.LEADER_SETUP_CODE||await digest(String(body.code??''))!==await digest(env.LEADER_SETUP_CODE))return reply(403,{error:'小組長授權碼不正確'});
    const result=await admin.from('dw_profiles').update({role:'leader'}).eq('id',verified.data.user.id);
    if(result.error)return reply(503,{error:'資格更新失敗，請稍後再試'});
    return reply(200,{ok:true});
   }
   if(path==='text'){
    if(!['cuv','nlt'].includes(body.version))return reply(400,{error:'譯本不存在'});
    const downloaded=await admin.storage.from('dw-bible-texts').download(body.version+'.json');
    if(downloaded.error){const status=Number(downloaded.error.statusCode??downloaded.error.status);if(status===404||status===400)return reply(200,{});return reply(503,{error:'經文載入失敗，請稍後重試'})}
    const text=JSON.parse(await downloaded.data.text());return reply(200,text);
   }
   return reply(404,{error:'找不到此功能'});
  } catch {return reply(500,{error:'暫時無法完成，請稍後再試'})}
 }
}
