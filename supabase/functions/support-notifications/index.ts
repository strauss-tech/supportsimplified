import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import nodemailer from 'npm:nodemailer@7.0.11';
Deno.serve(async request=>{
 const secret=Deno.env.get('SUPPORT_WORKER_SECRET');
 if(!secret||request.headers.get('x-worker-secret')!==secret)return new Response('Unauthorized',{status:401});
 if(request.method!=='POST')return new Response('Method not allowed',{status:405});
 const host=Deno.env.get('SMTP_HOST'),user=Deno.env.get('SMTP_USER'),pass=Deno.env.get('SMTP_PASS'),from=Deno.env.get('SMTP_FROM');
 if(!host||!user||!pass||!from)return Response.json({configured:false});
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:settings,error}=await db.from('support_settings').select('*').eq('id',true).single();
 if(error)return new Response('Settings unavailable',{status:500});
 if(!settings.notifications_enabled){const {error:cancelError}=await db.from('support_email_jobs').update({status:'cancelled'}).eq('status','pending');if(cancelError)return new Response('Queue unavailable',{status:500});return Response.json({enabled:false})}
 const {data:recipients,error:recipientsError}=await db.from('support_manager_notifications').select('email').eq('enabled',true);
 if(recipientsError)return new Response('Notification recipients unavailable',{status:500});
 if(!recipients.length){const {error:cancelError}=await db.from('support_email_jobs').update({status:'cancelled'}).eq('status','pending');if(cancelError)return new Response('Queue unavailable',{status:500});return Response.json({sent:0,reason:'No manager recipients enabled'})}
 const transport=nodemailer.createTransport({host,port:Number(Deno.env.get('SMTP_PORT')||465),secure:Deno.env.get('SMTP_PORT')!=='587',requireTLS:true,auth:{user,pass},connectionTimeout:10000,socketTimeout:15000});
 const claimed=await db.rpc('claim_support_email_jobs');
 if(claimed.error)return new Response('Queue unavailable',{status:500});
 let sent=0;
 for(const job of claimed.data){
  try{
   await transport.sendMail({from,to:'undisclosed-recipients:;',bcc:recipients.map(recipient=>recipient.email),subject:'New Northbridge customer message',text:'A customer has sent a new support message.\nConversation: '+job.conversation_id+'\n\n'+(settings.admin_url?'Open the inbox: '+settings.admin_url:'Sign in to your Northbridge manager inbox to reply.'),messageId:'<northbridge-'+job.id+'@'+from.split('@').at(-1)?.replace(/[^a-zA-Z0-9.-]/g,'')+'>'});
   await db.from('support_email_jobs').update({status:'sent',sent_at:new Date().toISOString(),last_error:null}).eq('id',job.id);sent++;
  }catch{
   await db.from('support_email_jobs').update({status:job.attempts>=5?'failed':'pending',last_error:'Email delivery failed. Check the sender mailbox configuration.',available_at:new Date(Date.now()+Math.min(60,2**job.attempts)*60000).toISOString()}).eq('id',job.id);
  }
 }
 transport.close();return Response.json({sent});
});
