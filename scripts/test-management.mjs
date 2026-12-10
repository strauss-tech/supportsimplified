import {createClient} from '@supabase/supabase-js';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const config=JSON.parse(await readFile('public-config.json','utf8')),creds=await readFile('.admin-setup.txt','utf8');
const make=()=>createClient(config.url,config.key,{auth:{persistSession:false,autoRefreshToken:false}});
const admin=make(),customer=make(),outsider=make();
const login=await admin.auth.signInWithPassword({email:creds.match(/^Email: (.+)$/m)[1],password:creds.match(/^Temporary password: (.+)$/m)[1]});assert.ifError(login.error);
const original=await admin.from('support_settings').select('*').single();assert.ifError(original.error);
const ids=[];
try{
 const settings=await admin.from('support_settings').update({auto_reply_enabled:true,auto_reply_text:'Automated acknowledgement for integration testing.',notifications_enabled:true,notification_email:'recipient@example.com'}).eq('id',true);assert.ifError(settings.error);
 const email='northbridge-managed-test-'+crypto.randomUUID()+'@example.com';
 const created=await admin.functions.invoke('support-admin',{body:{action:'create-user',name:'Disposable customer',email}});if(created.error)throw Error(await created.error.context.text());
 assert.ok(created.data.temporary_password.length>=24);ids.push(created.data.user.id);
 const signed=await customer.auth.signInWithPassword({email,password:created.data.temporary_password});assert.ifError(signed.error);
 const change=await customer.auth.updateUser({password:crypto.randomUUID()+'Aa1!',data:{temporary_password:false}});assert.ifError(change.error);
 const conversation=await customer.from('support_conversations').insert({customer_id:signed.data.user.id}).select().single();assert.ifError(conversation.error);const id=conversation.data.id;
 const first=await customer.from('support_messages').insert({conversation_id:id,body:'Test first message'});assert.ifError(first.error);
 const second=await customer.from('support_messages').insert({conversation_id:id,body:'Test follow-up'});assert.ifError(second.error);
 let messages=await customer.from('support_messages').select('*').eq('conversation_id',id);assert.ifError(messages.error);assert.equal(messages.data.filter(m=>m.role==='automation').length,1);assert.equal(messages.data.find(m=>m.role==='automation').sender_id,null);
 const resolve=await admin.from('support_conversations').update({status:'resolved'}).eq('id',id);assert.ifError(resolve.error);
 const concurrent=await Promise.all(['Reopen A','Reopen B'].map(body=>customer.from('support_messages').insert({conversation_id:id,body})));concurrent.forEach(r=>assert.ifError(r.error));
 messages=await customer.from('support_messages').select('*').eq('conversation_id',id);assert.equal(messages.data.filter(m=>m.role==='automation').length,2);
 const jobs=await admin.from('support_email_jobs').select('*').eq('conversation_id',id);assert.ifError(jobs.error);assert.equal(jobs.data.length,1);
 const denied=await customer.functions.invoke('support-admin',{body:{action:'create-user',email:'denied@example.com'}});assert.ok(denied.error);assert.equal(denied.error.context.status,403);
 const hidden=await customer.from('support_settings').select('*');assert.ifError(hidden.error);assert.equal(hidden.data.length,0);
 const cannotClaim=await customer.rpc('claim_support_email_jobs');assert.ok(cannotClaim.error);
 const mail=await admin.functions.invoke('support-admin',{body:{action:'email-status'}});assert.ifError(mail.error);assert.equal(mail.data.configured,false);
 console.log('PASS: admin-created customer login/password change; automatic reply and concurrent reopen deduplication; alert grouping; customer cannot manage settings, create users or claim email jobs. SMTP still unconfigured.');
}finally{
 const {id,...settings}=original.data;const restored=await admin.from('support_settings').update(settings).eq('id',true);assert.ifError(restored.error);
 if(ids.length){assert.ok(ids.every(id=>/^[0-9a-f-]{36}$/.test(id)));const list=ids.map(id=>"'"+id+"'").join(',');await writeFile('.test-management-cleanup.sql','begin; delete from public.support_conversations where customer_id in ('+list+'); delete from auth.users where id in ('+list+'); commit;');}
 await admin.auth.signOut();await customer.auth.signOut();await outsider.auth.signOut();
}
