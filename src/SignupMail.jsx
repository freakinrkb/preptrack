import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {request} from './api';

const path='/api/admin/signup-mail';
export default function SignupMail({close}){
 const modal=useRef(null);
 const [config,setConfig]=useState(null),[sender,setSender]=useState('');
 const [verify,setVerify]=useState(false),[busy,setBusy]=useState(false),[note,setNote]=useState('');
 useEffect(()=>{
  modal.current.showModal();
  request(path).then(data=>{setConfig(data);setSender(data.sender||data.inbox)})
   .catch(()=>setNote('Open the private administrator site to configure signup.'));
 },[]);
 async function run(action,body){
  setBusy(true);setNote('');
  try{
   await request(path+'/'+action,{method:'POST',body});
   if(action==='test'){setVerify(true);return}
   setVerify(false);
   setConfig({...config,sender:action==='confirm'?sender:''});
   setNote(action==='confirm'?'Email verified. Registration is open.':'Registration paused. Sender credentials removed.');
  }catch(e){
   setNote(e.status===429?'Email limit reached. Try later.':e.status===422?'Code incorrect or expired. Check your inbox or start again.':
    'Could not complete setup. Check your Brevo API key, verified sender and transactional email access.');
  }finally{setBusy(false)}
 }
 function submit(e){
  e.preventDefault();
  const fields=new FormData(e.currentTarget);
  if(verify)return run('confirm',{code:fields.get('code')});
  const key=fields.get('key').trim();
  e.currentTarget.elements.namedItem('key').value='';
  run('test',{sender:sender.trim(),key});
 }
 return createPortal(<dialog className="practice-options signup-mail" ref={modal} aria-label="Signup email" onClose={close}>
  <section><header>ADMINISTRATOR<button aria-label="Close email settings" onClick={()=>modal.current.close()}><X size={18}/></button></header>
   <h2>{verify?'Confirm delivery':'Signup email'}</h2>
   {config&&<form onSubmit={submit} autoComplete="off">
    {verify?<><p>Enter the six-digit code sent to {config.inbox}. It expires in 10 minutes.</p>
     <label>Confirmation code<input key="otp" required name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"/></label>
    </>:<>
     <p>{config.sender?'Active sender · '+config.sender:'Registration paused. Use a verified Brevo sender and a Brevo API key. Your lecture notifications stay separate.'}</p>
     <label>Sender email<input required type="email" value={sender} onChange={e=>setSender(e.target.value)} disabled={busy}/></label>
     <label>Brevo API key<input key="key" required type="password" name="key" autoComplete="off" minLength={20} maxLength={512}/></label>
     <small>We’ll send a test code to {config.inbox}. Confirm it to enable public signup.</small>
    </>}
    <button className="timed-choice" disabled={busy}>{busy?'Please wait…':verify?'Verify and open signup':'Send test code'}</button>
    {verify&&<button type="button" disabled={busy} onClick={()=>{setNote('');setVerify(false)}}>Start again</button>}
    {!verify&&config.sender&&<button type="button" disabled={busy} onClick={()=>{if(window.confirm('Pause signup and remove the saved sender?'))run('pause')}}>Pause registration</button>}
   </form>}
   <div role="status">{note}</div>
  </section></dialog>,document.body);
}
