import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const allowedOrigins = new Set([
  'capacitor://localhost','https://localhost','http://localhost','http://localhost:5173',
  'https://lin-givo-pro.vercel.app',
  ...(Deno.env.get('APP_ORIGIN') ?? '').split(',').map((value) => value.trim()).filter(Boolean),
]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function cors(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Vary':'Origin',
  };
  if (origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin']=origin;
  return headers;
}
function reply(body: unknown,status: number,origin: string | null): Response {
  return new Response(JSON.stringify(body),{status,headers:{...cors(origin),'Content-Type':'application/json'}});
}
Deno.serve(async (request: Request) => {
  const origin=request.headers.get('Origin');
  if(origin&&!allowedOrigins.has(origin))return reply({error:'Origin is not allowed.'},403,null);
  if(request.method==='OPTIONS')return new Response('ok',{status:204,headers:cors(origin)});
  if(request.method!=='POST')return reply({error:'Method not allowed.'},405,origin);
  if(!request.headers.get('content-type')?.toLowerCase().includes('application/json'))return reply({error:'Content-Type must be application/json.'},415,origin);
  const token=(request.headers.get('Authorization')??'').replace(/^Bearer\s+/i,'');
  if(!token)return reply({error:'Authentication required.'},401,origin);
  const url=Deno.env.get('SUPABASE_URL'),anonKey=Deno.env.get('SUPABASE_ANON_KEY'),serviceRoleKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!anonKey||!serviceRoleKey)return reply({error:'Mystery chest service is not configured.'},503,origin);
  const auth=createClient(url,anonKey,{global:{headers:{Authorization:'Bearer '+token}}});
  const {data:{user},error:authError}=await auth.auth.getUser(token);
  if(authError||!user)return reply({error:'Invalid session.'},401,origin);
  const raw=await request.text();
  if(raw.length>1000)return reply({error:'Request body is too large.'},413,origin);
  let body:Record<string,unknown>;
  try{const value:unknown=JSON.parse(raw);if(!value||typeof value!=='object'||Array.isArray(value))return reply({error:'Invalid request body.'},400,origin);body=value as Record<string,unknown>;}
  catch{return reply({error:'Invalid JSON.'},400,origin);}
  if(typeof body.operation_id!=='string'||!uuidPattern.test(body.operation_id))return reply({error:'Invalid mystery chest claim payload.'},400,origin);
  const admin=createClient(url,serviceRoleKey);
  const {data,error}=await admin.rpc('claim_v51_mystery_chest',{p_user_id:user.id,p_operation_id:body.operation_id});
  if(error){console.error('Could not claim v51 mystery chest:',error.message);return reply({error:'Unable to claim the mystery chest right now.'},503,origin);}
  return reply({ok:true,chest:data},200,origin);
});
