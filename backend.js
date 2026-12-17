import { createClient } from '/assets/supabase.js';
const config = await fetch('/config.json').then(r => { if(!r.ok) throw Error('Unable to load connection settings.'); return r.json(); });
export const team = document.body.dataset.view === 'team';
export const db = createClient(config.url, config.key, { auth: { storageKey: team ? 'northbridge-staff' : 'northbridge-customer' } });
export async function user() { const {data,error}=await db.auth.getUser(); if(error) return null; return data.user; }
export async function staff() { const {data,error}=await db.rpc('is_support_staff'); if(error) throw error; return data===true; }
export async function admin() { const {data,error}=await db.rpc('is_support_admin'); if(error) throw error; return data===true; }
export async function ensureCustomer() {
  let u=await user();
  if(!u) { const {data,error}=await db.auth.signInAnonymously(); if(error)throw error; u=data.user; }
  let {data,error}=await db.from('support_conversations').select('*').eq('customer_id',u.id).maybeSingle();
  if(error)throw error;
  if(!data){const result=await db.from('support_conversations').insert({customer_id:u.id}).select().single();if(result.error){if(result.error.code==='23505') return ensureCustomer();throw result.error;}data=result.data;}
  return data;
}
export async function loadChats() {
  if(team && !(await staff())) throw Error('This account does not have staff access.');
  const {data:rows,error}=await db.from('support_conversations').select('*').order('created_at',{ascending:false});
  if(error)throw error;
  const chats=[];
  const names=new Map();
  if(team){const managed=await db.from('support_managed_users').select('user_id,email,display_name');if(managed.error)throw managed.error;for(const u of managed.data)names.set(u.user_id,u.display_name||u.email);}
  for(const row of rows){
    let messages=[],offset=0;
    for(;;){const result=await db.from('support_messages').select('*').eq('conversation_id',row.id).order('created_at').order('id').range(offset,offset+999);if(result.error)throw result.error;messages.push(...result.data);if(result.data.length<1000)break;offset+=1000;}
    chats.push({id:row.id,name:names.get(row.customer_id)||'Customer '+row.customer_id.slice(0,8),status:row.status,messages:messages.map(m=>({id:m.id,text:m.body,role:m.role,at:m.created_at,tracking_number:m.tracking_number,tracking_update:m.tracking_update,tracking_url:m.tracking_url}))});
  }
  return chats;
}
