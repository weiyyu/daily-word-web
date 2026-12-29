import {taipeiDay} from '../server/domain.mjs'
export const OLD_PROJECT='krwbizpvcefqugmyapsy'
export function validateCloudConfig(url,key){
 if(!url&&!key)return null;
 if(!url||!key)throw Error('缺少讀經計畫 Supabase URL 或 publishable key');
 const parsed=new URL(url);
 if(parsed.protocol!=='https:'||!parsed.hostname.endsWith('.supabase.co')||parsed.hostname.split('.')[0]===OLD_PROJECT)throw Error('請使用讀經計畫獨立 Supabase 專案，不能連接禱告祭壇');
 if(!key.startsWith('sb_publishable_')){
  if(!key.startsWith('eyJ'))throw Error('前端只能使用 publishable／anon key，不可使用 secret key');
  try {
   const payload=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
   if(payload.role!=='anon')throw Error('not anon');
  } catch {throw Error('前端只能使用 publishable／anon key，不可使用 secret key')}
 }
 return {url:parsed.origin,key};
}
export function createCloudApi({client,url,key,siteUrl,lineEnabled=false}){
 const unwrap=result=>{if(result.error)throw Error(result.error.message||'雲端操作失敗');return result.data};
 const rpc=async(name,args)=>unwrap(await client.rpc(name,args));
 async function edge(path,body){
  const session=unwrap(await client.auth.getSession()).session;
  const r=await fetch(`${url}/functions/v1/reading-auth/${path}`,{method:'POST',headers:{'Content-Type':'application/json',apikey:key,...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify(body)});
  const result=await r.json();if(!r.ok)throw Error(result.error||'雲端操作失敗');return result;
 }
 async function current(){
  const {session}=unwrap(await client.auth.getSession());if(!session)return null;
  const {user}=unwrap(await client.auth.getUser());
  return unwrap(await client.from('dw_profiles').select('id,name,avatar,role,joined').eq('id',user.id).single());
 }
 async function readChecks(){
  const user=await current();if(!user)throw Error('請先登入');
  const rows=[];for(let offset=0;;offset+=500){const batch=unwrap(await client.from('dw_checks').select('date,part,completed_at').eq('user_id',user.id).order('date').order('part').range(offset,offset+499));rows.push(...batch);if(batch.length<500)break}return rows;
 }
 async function readBible(filename){
  const user=await current();if(!user)throw Error('請先登入');
  const result=await client.storage.from('dw-bible-texts').download(`cuv/${filename}`);
  if(result.error)throw Error('經文載入失敗，請稍後重試');
  return JSON.parse(await result.data.text());
 }
 return async function cloudApi(path,body,method){
  const verb=method??(body?'POST':'GET');
  if(path==='/config')return {demo:false,lineEnabled,today:taipeiDay(),cloud:true};
  if(path==='/me')return {user:await current()};
  if(path==='/bible/manifest')return readBible('manifest.json');
  if(path.startsWith('/bible/books/')){
   const id=path.slice('/bible/books/'.length);
   if(!/^[A-Za-z0-9]{2,8}$/.test(id))throw Error('書卷編號不正確');
   return readBible(`${id}.json`);
  }
  if(path==='/demo')throw Error('正式站不提供示範身份');
  if(path==='/logout'){unwrap(await client.auth.signOut());return {ok:true}}
  if(path==='/line/start'){
   if(!lineEnabled)throw Error('LINE 登入尚未設定');
   unwrap(await client.auth.signInWithOAuth({provider:'custom:line-web',options:{redirectTo:siteUrl,scopes:'openid profile'}}));return {ok:true};
  }
  if(path==='/leader')return edge('leader',body);
  if(path==='/checks'&&verb==='GET')return readChecks();
  if(path==='/checks'&&verb==='PUT'){await rpc('dw_set_check',{p_date:body.date,p_part:body.part,p_done:body.done});return {ok:true}}
  if(path==='/groups'&&verb==='GET')return rpc('dw_my_groups');
  if(path==='/groups'&&verb==='POST'){await rpc('dw_create_group',{p_name:body.name});return {ok:true}}
  if(path==='/groups/join'){await rpc('dw_join_group',{p_code:body.code});return {ok:true}}
  const parsed=new URL(path,'https://placeholder.invalid');const parts=parsed.pathname.split('/').filter(Boolean);
  if(parts[0]==='groups'&&parts.length===2&&verb==='PUT'){await rpc('dw_rename_group',{p_group:parts[1],p_name:body.name});return {ok:true}}
  if(parts[0]==='groups'&&parts.length===2&&verb==='DELETE'){await rpc('dw_delete_group',{p_group:parts[1]});return {ok:true}}
  if(parts[0]==='groups'&&parts[2]==='directory')return rpc('dw_directory',{p_group:parts[1],p_query:parsed.searchParams.get('q')??'',p_page:Number(parsed.searchParams.get('page')??1)});
  if(parts[0]==='groups'&&parts[2]==='members'&&verb==='POST'){await rpc('dw_add_member',{p_group:parts[1],p_user:body.userId});return {ok:true}}
  if(parts[0]==='groups'&&parts[2]==='members'&&verb==='PUT'){if(!['active','remove'].includes(body.status))throw Error('狀態不正確');await rpc(body.status==='remove'?'dw_remove_member':'dw_add_member',{p_group:parts[1],p_user:parts[3]});return {ok:true}}
  if(parts[0]==='groups'&&parts[2]==='membership'&&verb==='DELETE'){const user=await current();if(!user)throw Error('請先登入');await rpc('dw_remove_member',{p_group:parts[1],p_user:user.id});return {ok:true}}
  if(parts[0]==='groups'&&parts[2]==='progress')return rpc('dw_member_progress',{p_group:parts[1],p_user:parts[3]});
  throw Error('找不到此功能');
 }
}
