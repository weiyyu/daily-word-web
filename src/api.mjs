import {createClient} from '@supabase/supabase-js'
import {validateCloudConfig,createCloudApi} from './cloud-api.mjs'
const url=import.meta.env.VITE_SUPABASE_URL?.trim(),key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
let config,error;try{config=validateCloudConfig(url,key)}catch(e){error=e}
const siteUrl=new URL(import.meta.env.BASE_URL,location.origin).href;
const cloud=config?createCloudApi({...config,siteUrl,lineEnabled:import.meta.env.VITE_LINE_ENABLED==='true',client:createClient(config.url,config.key,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}})}):null;
export const asset=path=>import.meta.env.BASE_URL+path;
export async function api(path,body,method){
 if(error)throw error;
 if(cloud)return cloud(path,body,method);
 if(import.meta.env.PROD)throw Error('此網站尚未完成雲端設定，請管理者設定讀經計畫 Supabase 專案');
 const response=await fetch('/api'+path,{method:method??(body?'POST':'GET'),headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await response.json();if(!response.ok)throw Error(data.error||'連線失敗');return data;
}
export async function startLineLogin(){if(cloud)return cloud('/line/start');location.href='/api/line/start'}
