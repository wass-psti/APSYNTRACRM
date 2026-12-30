/**
 * Login, registration-admission and password-recovery presentation. The IDs, field names, and data-action hooks are the
 * existing signed-auth contract; no credentials are processed in this module.
 * @typedef {{message?:string,notice?:string,year?:number,mode?:string,resetReady?:boolean,emailValue?:string,requestAlias?:string,requestReceivedUrl?:string,invitationPending?:boolean}} AuthMarkupOptions
 */
import {formSubmitAction,FORM_SUBMIT_RECIPIENT_ALIAS,REQUEST_RECEIVED_URL} from '../request-access.js';
import {PASSWORD_MIN_LENGTH,PASSWORD_MAX_LENGTH} from './password-policy.js';
import {lucideMarkup} from '../lucide-icons.js?v=cp-chatroom-01a-20261207';

function authIcon(name) {
 return `<svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24"
   fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${lucideMarkup(name)}</svg>`;
}

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,
 char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
/** @param {AuthMarkupOptions} options */
export function renderAuthMarkup({message='',notice='',year=new Date().getFullYear(),mode='login',resetReady=false,emailValue='',requestAlias=FORM_SUBMIT_RECIPIENT_ALIAS,requestReceivedUrl=REQUEST_RECEIVED_URL,invitationPending=false,accountSetup=false}={}){
 const error=message?'<div class="login-error" role="alert">'+escapeHtml(message)+'</div>':'';
 const confirmation=notice?'<div class="auth-message" role="status">'+escapeHtml(notice)+'</div>':'';
 const loginForm=`     <form id="login-form" aria-describedby="auth-login-description">
      <div class="field">
       <label for="email">Work email</label>
       <input id="email" name="email" type="email" placeholder="you@company.com" value="${escapeHtml(emailValue)}" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" maxlength="254" required autofocus/>
      </div>
      <div class="field">
       <label for="password">Password</label>
       <div class="password-wrap">
        <input id="password" name="password" type="password" placeholder="Enter your password" autocomplete="current-password" required minlength="1"/>
        <button type="button" class="eye-btn" data-action="toggle-password" aria-controls="password" aria-label="Show password" aria-pressed="false">Show</button>
       </div>
      </div>
      <button data-aps-dark-skip class="primary wide auth-submit" type="submit" id="login-submit">
       <span>Sign in to workspace</span>
       ${authIcon('arrow-right')}
      </button>
     </form>`;
 const accessAction=formSubmitAction(requestAlias);
 const registerNotice=accessAction?
  '<p class="auth-form-explanation" id="auth-registration-status">Request access from an administrator. This form does not create an account.'+
  (invitationPending?' Keep the original invitation tab open. After your account is activated and your email is verified, return there to sign in and accept.':'')+'</p>':
  '<p class="auth-admission-warning" role="status" id="auth-registration-status">Request collection is awaiting administrator FormSubmit setup. Existing accounts can still sign in.</p>';
 const registerForm=`${registerNotice}
     <form id="register-form" method="POST" ${invitationPending?'target="_blank"':''} ${accessAction?'action="'+escapeHtml(accessAction)+'"':''} aria-describedby="auth-registration-status">
      <div class="field"><label for="register-name">Full name</label><input id="register-name" name="name" type="text" autocomplete="name" minlength="2" maxlength="120" required placeholder="Your full name"/></div>
      <div class="field"><label for="register-email">Email address</label><input id="register-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" required placeholder="you@company.com"/></div>
      <div class="request-access-privacy"><label><input name="consent" value="yes" type="checkbox" required/> I agree to send my name and email to FormSubmit for administrator review.</label><p>FormSubmit may retain requests for 30 days. Sending a request does not create an account. Never submit a password. <a href="https://formsubmit.co/privacy.pdf" target="_blank" rel="noopener noreferrer">Privacy policy</a>.</p></div>
      <div class="request-access-honeypot" aria-hidden="true"><label for="request-website">Leave blank</label><input id="request-website" name="_honey" type="text" tabindex="-1" autocomplete="off"/></div>
      <input type="hidden" name="_subject" value="APSYNTRA CRM account access request"/>
      <input type="hidden" name="_next" value="${escapeHtml(requestReceivedUrl)}"/>
      <button type="submit" data-aps-dark-skip class="primary wide auth-submit" ${accessAction?'':'disabled '}aria-describedby="auth-registration-status">${accessAction?'Submit access request':'Request access — awaiting setup'}</button>
     </form>`;
 const forgotForm=`<form id="forgot-form" aria-describedby="auth-login-description recovery-guidance">
      <p class="auth-form-explanation" id="recovery-guidance">If your email matches an eligible account, you’ll receive a recovery link.</p>
      <div class="field"><label for="recovery-email">Work email</label><input id="recovery-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="254" placeholder="you@company.com" required autofocus/></div>
      <button type="submit" data-aps-dark-skip class="primary wide auth-submit">Send recovery instructions</button>
     </form>`;
 const resetForm=`<form id="reset-form" aria-describedby="reset-guidance">
      <p id="reset-guidance" class="auth-form-explanation">Choose a new password with at least ${PASSWORD_MIN_LENGTH} characters, one letter, and one number. A verified recovery link is required.</p>
      <div class="field"><label for="reset-password">New password</label><div class="password-wrap"><input id="reset-password" name="password" type="password" autocomplete="new-password" minlength="${PASSWORD_MIN_LENGTH}" maxlength="${PASSWORD_MAX_LENGTH}" required placeholder="New password" ${resetReady?'':'disabled'}/><button type="button" class="eye-btn" data-action="toggle-password" data-password-target="reset-password" aria-controls="reset-password" aria-label="Show password" aria-pressed="false" ${resetReady?'':'disabled'}>Show</button></div></div>
      <div class="field"><label for="reset-confirm">Confirm new password</label><div class="password-wrap"><input id="reset-confirm" name="confirmation" type="password" autocomplete="new-password" minlength="${PASSWORD_MIN_LENGTH}" maxlength="${PASSWORD_MAX_LENGTH}" required placeholder="Repeat new password" ${resetReady?'':'disabled'}/><button type="button" class="eye-btn" data-action="toggle-password" data-password-target="reset-confirm" aria-controls="reset-confirm" aria-label="Show password" aria-pressed="false" ${resetReady?'':'disabled'}>Show</button></div></div>
      <button type="submit" data-aps-dark-skip class="primary wide auth-submit" ${resetReady?'':'disabled'}>${accountSetup?'Set password':'Update password'}</button>
      ${resetReady?'':'<p class="auth-form-explanation" role="alert">Your recovery link is unavailable or expired. <a href="#/forgot-password">Request a new link</a>.</p>'}
     </form>`;
 const view=['login','register','forgot','reset'].includes(mode)?mode:'login';
 const copy={
 login:{title:'Welcome to APSYNTRA CRM',description:'Sign in with your work email and password.',note:'Access is managed by your organization. No new account is created on sign in.'},
 register:{title:'Request account access',description:'Send your contact details for manual review. An administrator alone can create APSYNTRA CRM accounts.',note:'Submission is not account approval, activation, or role assignment.'},
 forgot:{title:'Forgot password',description:'Request a time-limited recovery link for your existing APSYNTRA CRM account.',note:'Recovery never modifies roles, memberships, or board permissions.'},
 reset:{title:'Reset password',description:'Verify your recovery link and choose a new password.',note:'Sign in again after changing your password.'}
 }[view];
 // CP-WS-ACCOUNT-INVITE-06: first password for an account a System Admin created.
 if(view==='reset'&&accountSetup){
  copy.title='Set your password';
  copy.description='Welcome to APSYNTRA CRM. Choose a password for your new account.';
  copy.note='Next, sign in with your work email and this password.';
 }
 if(view==='login'&&invitationPending){
  copy.title='Sign in to accept your invitation';
  copy.description='Use the email address that received the invitation. After signing in, you can accept and join the workspace.';
  copy.note='New to APSYNTRA? Request account access in a separate tab and keep this invitation open. Return here after your account is activated and your email is verified.';
 }
 const form=view==='register'?registerForm:view==='forgot'?forgotForm:view==='reset'?resetForm:loginForm;
 const links=[['login','Sign in','#/login'],['register','Request account access','#/register'],['forgot','Forgot password?','#/forgot-password']]
  .map(([key,label,url])=>'<a href="'+url+'"'+
   (invitationPending&&key==='register'?' target="_blank" rel="noopener noreferrer"':'')+
   (view===key?' aria-current="page"':'')+'>'+label+'</a>').join('');
 return `<div class="auth-layout aps-auth-v2" data-auth-layout-mode="${view}">
  <div class="auth-left">
   <header class="auth-brandbar auth-reveal">
    <a href="#/login" class="brand" aria-label="APSYNTRA CRM login">
     <img class="brand-mark" src="./frontend/apsyntra-logo.webp" alt="" width="40" height="40" decoding="async"/>
     <span>APSYNTRA <span class="auth-brand-accent">CRM</span></span>
    </a>
   </header>
   <main class="auth-panel">
    <div class="auth-intro auth-reveal">
     ${invitationPending && view==='login'?'<span class="eyebrow">WORKSPACE INVITATION</span>':''}
     ${view==='login'&&!invitationPending?'<h1>Welcome to<br/><span>APSYNTRA CRM</span></h1>':'<h1>'+escapeHtml(copy.title)+'<span class="auth-heading-stop">.</span></h1>'}
     <p class="muted" id="auth-login-description">${escapeHtml(copy.description)}</p>
    </div>
    <div class="auth-form-card auth-reveal">
     `+error+confirmation+`
     ${form}
     <nav class="auth-access-links" aria-label="Account access options">${links}</nav>
     <div class="auth-access-note">
      ${authIcon('info')}
      <p>${escapeHtml(copy.note)}</p>
     </div>
    </div>
   </main>
   <footer class="auth-bottom">© ${escapeHtml(year)} APSYNTRA CRM <span aria-hidden="true">·</span> Secured by Supabase Authentication</footer>
  </div>
  <div class="auth-right">
   <div class="auth-ambient-scene" data-auth-scene aria-hidden="true"></div>
   <svg class="auth-orbit-art" viewBox="0 0 760 760" fill="none" aria-hidden="true" focusable="false">
    <circle cx="580" cy="200" r="300" stroke="currentColor" stroke-opacity=".13"/>
    <circle cx="580" cy="200" r="380" stroke="currentColor" stroke-opacity=".075"/>
    <path d="M-130 670C80 420 310 500 520 760" stroke="currentColor" stroke-opacity=".12"/>
    <path d="M-70 90C190 260 420 120 740 410" stroke="currentColor" stroke-opacity=".09"/>
    <circle cx="392" cy="142" r="4" fill="#88efff" fill-opacity=".9"/>
    <circle cx="690" cy="434" r="3" fill="#9da7ff" fill-opacity=".8"/>
    <circle cx="124" cy="535" r="3" fill="#9da7ff" fill-opacity=".8"/>
   </svg>
   <section class="auth-pitch" aria-labelledby="auth-pitch-title">
    <h2 id="auth-pitch-title">From kickoff<br/>to <span>handover.</span></h2>
    <p>Follow your team’s assignments, deadlines and approvals in one workspace.</p>
    <div data-aps-dark-skip class="auth-plan" aria-hidden="true">
     <div class="auth-plan-header">${authIcon('calendar')} Project timeline</div>
     <div class="auth-plan-grid">
      <span>Activity</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span>
      <strong>Site survey</strong><i class="auth-plan-survey"></i>
      <strong>Cost estimate</strong><i class="auth-plan-estimate"></i>
      <strong>Client review</strong><i class="auth-plan-review"></i>
      <strong>Approval</strong><i class="auth-plan-approval"></i>
     </div>
     <small>ILLUSTRATIVE PREVIEW</small>
    </div>
   </section>
  </div>
 </div>`;
}
