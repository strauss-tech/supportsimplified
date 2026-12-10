import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async request=>{
 if(request.method==='OPTIONS')return new Response(null,{headers});
 if(request.method!=='POST')return respond({error:'Method not allowed'},405);
 let stage='authenticate';
 try{
  const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const token=request.headers.get('Authorization')?.replace(/^Bearer /i,'');
  if(!token)return respond({error:'Sign in required'},401);
  const {data:auth,error:authError}=await admin.auth.getUser(token);
  if(authError||!auth.user)return respond({error:'Sign in required'},401);
  const membership=await admin.from('support_staff').select('role').eq('user_id',auth.user.id).maybeSingle();
  if(membership.error||membership.data?.role!=='admin')return respond({error:'Admin access required'},403);
  const body=await request.json();
  if(body.action==='email-status')return respond({configured:!!(Deno.env.get('SMTP_HOST')&&Deno.env.get('SMTP_USER')&&Deno.env.get('SMTP_PASS')&&Deno.env.get('SMTP_FROM'))});
  if(body.action!=='create-manager')return respond({error:'Unknown action'},400);
  stage='validate-manager';
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  const name=typeof body.name==='string'?body.name.trim():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||name.length>100)return respond({error:'Enter a valid email and a name under 100 characters.'},400);
  const recent=await admin.from('support_managed_users').select('user_id',{count:'exact',head:true}).eq('created_by',auth.user.id).gte('created_at',new Date(Date.now()-3600000).toISOString());
  if(recent.error)throw recent.error;
  if((recent.count||0)>=30)return respond({error:'Please wait before creating more accounts.'},429);
  const bytes=crypto.getRandomValues(new Uint8Array(24));
  const password=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')+'Aa1!';
  const notificationsEnabled=body.notifications_enabled===true;
  stage='create-auth-account';
  const created=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:name,temporary_password:true,role:'manager'}});
  if(created.error)return respond({error:created.error.message},400);
  stage='save-manager-profile';
  const recorded=await admin.from('support_managed_users').insert({user_id:created.data.user.id,email,display_name:name,created_by:auth.user.id});
  if(recorded.error){await admin.auth.admin.deleteUser(created.data.user.id);throw recorded.error;}
  stage='assign-manager-role';
  const staffRecord=await admin.from('support_staff').insert({user_id:created.data.user.id,role:'manager'});
  if(staffRecord.error){await admin.auth.admin.deleteUser(created.data.user.id);throw staffRecord.error;}
  stage='save-notification-recipient';
  const notification=await admin.from('support_manager_notifications').insert({user_id:created.data.user.id,email,enabled:notificationsEnabled});
  if(notification.error){await admin.auth.admin.deleteUser(created.data.user.id);throw notification.error;}
  return respond({user:{id:created.data.user.id,email,name},temporary_password:password},201);
 }catch{console.error('support-admin manager request failed at stage: '+stage);return respond({error:'The request could not be completed. Please try again.'},500)}
});
