import { db, user, staff, admin, ensureCustomer, loadChats } from './backend.js';
const $=s=>document.querySelector(s), team=document.body.dataset.view==='team';
const embedded=new URLSearchParams(location.search).has('widget');
document.body.classList.toggle('widget',embedded);document.body.classList.toggle('team',team);
let chats=[],selected=null,ready=false,busy=false,polling=false,filter='open',lastSnapshot='',accountUser=null;
const trackingCache=new Map();
let liveChannel,refreshPending=false,unread=0;
const normalTitle=document.title;
function clearUnread(){unread=0;document.title=normalTitle;}
window.addEventListener('focus',clearUnread);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){clearUnread();sync()}});
async function connectLive(){
 if(liveChannel)await db.removeChannel(liveChannel);
 const {data}=await db.auth.getSession();if(data.session)await db.realtime.setAuth(data.session.access_token);
 liveChannel=db.channel('support-updates-'+crypto.randomUUID()).on('postgres_changes',{event:'INSERT',schema:'public',table:'support_messages'},payload=>{
  if(payload.new.sender_id!==accountUser?.id){unread++;document.title='('+unread+') New message · '+normalTitle;if(embedded)parent.postMessage({type:'support-unread'},location.origin);}
  sync();
 }).on('postgres_changes',{event:'*',schema:'public',table:'support_conversations'},()=>sync()).on('system',{},payload=>{if(payload.status==='ok')sync()}).subscribe(status=>{if(status==='SUBSCRIBED')sync()});
}
$('#chat-app').innerHTML='<div class="masthead"><a class="wordmark" href="/" target="_top">NORTHBRIDGE</a><a class="back-link" href="/" target="_top">Back to website</a></div><div class="page-wrap"><div class="preview-bar"><span role="status">Connecting…</span><button id="logout" hidden>Sign out</button></div><div class="workspace"><aside class="sidebar"><div class="section-label">'+(team?'Team workspace':'Customer care')+'</div><h1>'+(team?'Inbox':'A little help.<br>A clearer journey.')+'</h1><p>'+(team?'Select a conversation to reply.':'Talk to our team about your shipment. No account needed to start.')+'</p>'+(team?'<input class="inbox-search" aria-label="Search conversations" placeholder="Search conversations"><div class="inbox-tabs"><button data-filter="open" class="active">Open</button><button data-filter="resolved">Resolved</button></div><div class="conversation-list"></div>':'')+'<div class="sidebar-bottom"><strong>Northbridge support</strong>People, here to help.</div></aside><section class="chat-pane" aria-label="Support conversation"><div class="conversation-head">'+(team?'<button class="mobile-list-back" aria-label="Back to inbox">‹</button>':'')+'<div class="avatar">N</div><div><h2 id="title">Northbridge support</h2><p id="status">A conversation with our team</p></div><div class="head-action">'+(team?'<button id="resolve" class="outline-btn" disabled>Mark resolved</button>':'<button class="outline-btn" data-account="signin">Sign in</button>')+'</div></div><div class="messages" role="log" aria-label="Messages" aria-live="polite"></div><div class="composer-area"><form class="composer"><textarea id="message-input" aria-label="Message" placeholder="Write your message…" rows="1" maxlength="4000" disabled></textarea><button class="send-button" aria-label="Send message" disabled>➤</button></form>'+(team?'<button id="tracking-toggle" class="outline-btn tracking-toggle" type="button" disabled>＋ Share tracking update</button><form id="tracking-form" class="tracking-form" hidden><input id="tracking-number" aria-label="Tracking number" placeholder="Tracking number" maxlength="120" required><button class="primary-btn" type="submit">Share</button></form>':'')+'<div class="composer-help">Please avoid sharing passwords or payment details.</div></div><section class="account-overlay" aria-label="Account" hidden></section></section></div></div>';
const current=()=>chats.find(c=>c.id===selected);
const passwordButton=document.createElement('button');passwordButton.id='change-password';passwordButton.textContent='Change password';passwordButton.hidden=true;$('.preview-bar').append(passwordButton);
passwordButton.onclick=()=>{
 const panel=$('.account-overlay');panel.hidden=false;if(team)document.body.classList.add('thread-open');
 panel.innerHTML='<button class="account-back">‹ Back to conversation</button><h2>Change password</h2><form class="account-form"><label>Current password<input id="current-password" type="password" autocomplete="current-password" required></label><label>New password<input id="new-password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><button class="primary-btn">Update password</button><p class="account-feedback" role="status" hidden></p></form>';
 $('.account-form').onsubmit=async e=>{e.preventDefault();const feedback=$('.account-feedback'),button=$('.primary-btn');button.disabled=true;feedback.hidden=false;
 try{const auth=await db.auth.signInWithPassword({email:accountUser.email,password:$('#current-password').value});if(auth.error)throw auth.error;const result=await db.auth.updateUser({password:$('#new-password').value,data:{temporary_password:false}});if(result.error)throw result.error;$('#current-password').value='';$('#new-password').value='';feedback.textContent='Password updated.'}catch(error){feedback.textContent=error.message}finally{button.disabled=false}};
};
function notice(text){$('.preview-bar span').textContent=text}
function updateSend(){$('.send-button').disabled=!ready||busy||!current()||!$('#message-input').value.trim();if(team&&$('#tracking-toggle'))$('#tracking-toggle').disabled=!ready||busy||!current()}
function trackingDetails(number){if(!trackingCache.has(number))trackingCache.set(number,fetch('/tracklify-status?number='+encodeURIComponent(number),{cache:'no-store'}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Tracklify status unavailable');return data.shipment}).catch(error=>({error:error.message})));return trackingCache.get(number)}
function trackingRow(label,value){const wrap=document.createElement('div'),name=document.createElement('small'),text=document.createElement('span');name.textContent=label;text.textContent=value||'Not available';wrap.append(name,text);return wrap}
function hydrateTracking(card,number){const live=document.createElement('div');live.className='tracking-live';live.textContent='Fetching latest Tracklify status…';card.append(live);trackingDetails(number).then(s=>{if(!card.isConnected)return;if(s.error){live.textContent='Tracklify status is temporarily unavailable.';return}const latest=s.events?.[0];live.replaceChildren(trackingRow('Status',s.status),trackingRow('Reason',latest?.detail||'No reason recorded'),trackingRow('Latest location',latest?.location||'Not available'),trackingRow('Estimated delivery',s.estimated_delivery_at?new Date(s.estimated_delivery_at).toLocaleString([],{month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Not available'))})}
function closeAccount(){if(team&&!ready)return;$('.account-overlay').hidden=true;$('.account-overlay').replaceChildren();$('#message-input').focus()}
function render(){
 const c=current(),log=$('.messages');log.replaceChildren();
 const previousScrollTop=log.scrollTop,previousScrollHeight=log.scrollHeight;
 const wasAtBottom=previousScrollHeight-previousScrollTop-log.clientHeight<48;
 $('#message-input').disabled=!ready||!c;updateSend();
 $('#title').textContent=team?(c?.name||'Team inbox'):'Northbridge support';
 $('#status').textContent=c?.status==='resolved'?'Conversation resolved':team?'Customer conversations':'A conversation with our team';
 if(team){
  $('#resolve').disabled=!ready||!c;$('#resolve').textContent=c?.status==='resolved'?'Reopen':'Mark resolved';
  const list=$('.conversation-list');list.replaceChildren();const q=$('.inbox-search').value.toLowerCase();
  for(const row of chats.filter(c=>c.status===filter&&c.name.toLowerCase().includes(q))){
   const b=document.createElement('button');b.className='conversation-item'+(row.id===selected?' selected':'');
   const name=document.createElement('strong');name.textContent=row.name;
   const snippet=document.createElement('span');snippet.textContent=row.messages.at(-1)?.text||'New conversation';
   b.append(name,snippet);b.onclick=()=>{selected=row.id;document.body.classList.add('thread-open');render()};list.append(b);
  }
  if(!list.children.length)list.textContent='No conversations here yet.';
 }
 if(!c?.messages.length)log.innerHTML='<div class="welcome"><div class="welcome-icon">N</div><h2>'+(team?'Your team inbox.':'Hi there.<br>How can we help?')+'</h2><p>'+(team?'Choose a customer conversation to get started.':'Tell us what you need help with. Our team can help with tracking, delivery updates or a shipment issue.')+'</p>'+(!team?'<div class="suggestions"><button data-topic="I’d like help tracking my shipment.">Track a shipment</button><button data-topic="I have a question about my delivery.">Delivery update</button><button data-topic="I need help with a shipment issue.">Something else</button></div>':'')+'</div>';
 for(const m of c?.messages||[]){
  const item=document.createElement('div');item.className='message'+((team?m.role==='team':m.role==='customer')?' own':'')+(m.tracking_number?' tracking-message':'');
  const label=document.createElement('span');label.className='message-label';label.textContent=m.role==='automation'?'Northbridge · Automatic reply':m.role==='team'?'Northbridge team':team?c.name:'You';
  const bubble=document.createElement('div');bubble.className='bubble';bubble.textContent=m.text;
  if(m.tracking_number){const card=document.createElement('div');card.className='tracking-card';const title=document.createElement('strong');title.textContent='Shipment tracking';const intro=document.createElement('span');intro.className='tracking-intro';intro.textContent='Live details from Tracklify';const numberLabel=document.createElement('small');numberLabel.textContent='Tracking number';const number=document.createElement('span');number.className='tracking-value';number.textContent=m.tracking_number;const link=document.createElement('a');link.href=m.tracking_url;link.target='_blank';link.rel='noopener';link.textContent='Open full tracking on Tracklify ↗';card.append(title,intro,numberLabel,number);if(m.tracking_update){const noteLabel=document.createElement('small');noteLabel.textContent='Support note';const note=document.createElement('span');note.className='tracking-value';note.textContent=m.tracking_update;card.append(noteLabel,note)}hydrateTracking(card,m.tracking_number);card.append(link);bubble.replaceChildren(card)}
  const time=document.createElement('span');time.className='time';time.textContent=new Date(m.at).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  item.append(label,bubble,time);log.append(item);
 }
 if(c?.status==='resolved'){const box=document.createElement('div');box.className='resolved-box';box.innerHTML='<strong>Conversation resolved</strong>'+(accountUser?.is_anonymous?'<button data-account="signup">Save with email & password</button>':'Send a message to continue this conversation.');log.append(box)}
 if(!team&&accountUser?.is_anonymous&&c?.messages.length&&c.status!=='resolved'){const save=document.createElement('button');save.className='outline-btn';save.dataset.account='signup';save.textContent='Save my conversation';log.append(save)}
 log.scrollTop=wasAtBottom?log.scrollHeight:previousScrollTop+(log.scrollHeight-previousScrollHeight);
}
async function sync(){
 if(!ready)return;if(polling){refreshPending=true;return}polling=true;
 try{const rows=await loadChats();const snapshot=JSON.stringify(rows);if(snapshot!==lastSnapshot){chats=rows;if(!current())selected=rows[0]?.id;lastSnapshot=snapshot;render()}notice('Connected · Messages are saved')}
 catch(e){notice('Connection interrupted: '+e.message)}
 finally{polling=false;if(refreshPending){refreshPending=false;sync()}}
}
async function initialize(){
 ready=false;chats=[];selected=null;lastSnapshot='';render();
 try{
  accountUser=await user();
  if(team){
   if(!accountUser){notice('Staff sign-in required');showAccount('signin');return}
   $('#logout').hidden=false;
   if(!(await staff())){notice('Staff access required');showAccount('signin');return}
  }else{const row=await ensureCustomer();selected=row.id;accountUser=await user()}
  ready=true;$('#logout').hidden=!!accountUser?.is_anonymous;passwordButton.hidden=!!accountUser?.is_anonymous;
  if(!team)document.querySelector('.head-action').hidden=!accountUser?.is_anonymous;
  if(team&&await admin()){const {installAdminSettings}=await import('./admin-settings.js');installAdminSettings()}
  await sync();await connectLive();
  if(accountUser?.user_metadata?.temporary_password)notice('Your account uses a temporary password. Choose Change password to set your own.');
 }catch(e){notice('Unable to connect: '+e.message)}
}
async function send(tracking=null){
 const input=$('#message-input'),text=tracking?.text||input.value.trim(),c=current();if(!ready||busy||!text||!c)return;
 busy=true;updateSend();
 try{const {error}=await db.from('support_messages').insert({id:crypto.randomUUID(),conversation_id:c.id,body:text,tracking_number:tracking?.number||null,tracking_update:tracking?.update||null,tracking_url:tracking?.url||null});if(error)throw error;input.value='';await sync()}
 catch(e){notice('Message not sent: '+e.message);return false}
 finally{busy=false;updateSend();input.focus()}
 return true
}
function showAccount(mode){
 if(team)document.body.classList.add('thread-open');
 const signup=mode==='signup',panel=$('.account-overlay');panel.hidden=false;
 panel.innerHTML='<button class="account-back">'+(team?'‹ Back to inbox':'‹ Back to conversation')+'</button><div class="welcome-icon">N</div><h2>'+(signup?'Keep your conversation.':team?'Staff sign in.':'Welcome back.')+'</h2><p>'+(signup?'Create an account with email and password to keep your chat.':'Sign in to open your saved conversations.')+'</p><form class="account-form"><label>Email address<input id="account-email" type="email" autocomplete="email" required maxlength="254"></label><label>Password<div class="password-row"><input id="account-password" aria-label="Password" type="password" autocomplete="'+(signup?'new-password':'current-password')+'" minlength="'+(signup?8:1)+'" maxlength="128" required><button type="button" class="password-toggle" aria-label="Show password">Show</button></div></label><button class="primary-btn">'+(signup?'Create account & save chat':'Sign in')+'</button><p class="account-hint">Passwords are handled by Supabase. Signing in opens that account’s saved chat.</p><p class="account-feedback" role="status" hidden></p></form><div class="account-switch">'+(signup?'Already have an account?':'New here?')+' <button data-account="'+(signup?'signin':'signup')+'">'+(signup?'Sign in':'Create an account')+'</button></div>';
 $('#account-email').focus();
 $('.account-form').onsubmit=async e=>{
  e.preventDefault();const button=$('.primary-btn'),feedback=$('.account-feedback');button.disabled=true;feedback.hidden=false;feedback.textContent='Please wait…';
  try{
   const email=$('#account-email').value.trim(),password=$('#account-password').value;let result;
   if(signup){const u=await user();result=u?.is_anonymous?await db.auth.updateUser({email,password}):await db.auth.signUp({email,password})}
   else result=await db.auth.signInWithPassword({email,password});
   $('#account-password').value='';if(result.error)throw result.error;
   if(team&&!(await staff())){accountUser=await user();$('#logout').hidden=false;feedback.textContent='Account signed in. Staff access has not been enabled for this account yet.';return}
   panel.hidden=true;panel.replaceChildren();await initialize();
  }catch(error){feedback.textContent=error.message}
  finally{if(button.isConnected)button.disabled=false}
 };
}
document.addEventListener('click',e=>{
 const account=e.target.closest('[data-account]');if(account)showAccount(account.dataset.account);
 const topic=e.target.closest('[data-topic]');if(topic){$('#message-input').value=topic.dataset.topic;updateSend();$('#message-input').focus()}
 if(e.target.closest('.account-back'))closeAccount();
 if(e.target.closest('.password-toggle')){const p=$('#account-password');p.type=p.type==='password'?'text':'password';$('.password-toggle').textContent=p.type==='password'?'Show':'Hide'}
 const f=e.target.closest('[data-filter]');if(f){filter=f.dataset.filter;document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b===f));render()}
});
$('.composer').onsubmit=e=>{e.preventDefault();send()};
$('#message-input').oninput=updateSend;
$('#message-input').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}};
if(team){const toggle=$('#tracking-toggle'),form=$('#tracking-form');toggle.onclick=()=>{form.hidden=!form.hidden;if(!form.hidden)$('#tracking-number').focus()};form.onsubmit=async e=>{e.preventDefault();const number=$('#tracking-number').value.trim().toUpperCase(),url='https://tracklify.live/track/'+encodeURIComponent(number),button=form.querySelector('button[type="submit"]');button.disabled=true;const sent=await send({text:'Tracklify shipment update',number,url});if(sent){form.reset();form.hidden=true;notice('Tracking update shared · Messages are saved')}button.disabled=false}}
$('#logout').onclick=async()=>{ready=false;await db.auth.signOut();location.reload()};
if(team){
 $('.inbox-search').oninput=render;
 $('.mobile-list-back').onclick=()=>document.body.classList.remove('thread-open');
 $('#resolve').onclick=async()=>{const c=current();if(!ready||!c)return;$('#resolve').disabled=true;const {error}=await db.from('support_conversations').update({status:c.status==='open'?'resolved':'open'}).eq('id',c.id);if(error){notice(error.message);$('#resolve').disabled=false}else await sync()};
}
window.addEventListener('message',e=>{
 if(!embedded||e.source!==parent||e.origin!==location.origin)return;
 if(e.data?.type==='open-account'&&['signup','signin'].includes(e.data.mode))showAccount(e.data.mode);
 if(e.data?.type==='compose-message'&&typeof e.data.text==='string'){closeAccount();if(!$('#message-input').value.trim())$('#message-input').value=e.data.text.slice(0,4000);updateSend()}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('.account-overlay').hidden)closeAccount();else if(embedded)parent.postMessage({type:'minimize-chat'},location.origin)}});
await initialize();
const mode=new URLSearchParams(location.search).get('account');if(['signup','signin'].includes(mode))showAccount(mode);
setInterval(()=>{if(!document.hidden)sync()},2500);
