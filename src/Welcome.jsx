import ThemePicker,{carryPalette} from './ThemePicker';
import React, {useState} from 'react';
import {ArrowRight, ArrowUpRight, Check, Circle, Clock3, Eye, EyeOff, GitBranch, Layers, Network, LockKeyhole, ShieldCheck, Github} from 'lucide-react';
import './welcome.css';

const topics=[
 {name:'DSA',title:'Data structures',icon:GitBranch,color:'var(--mint)',items:['Two Sum','Merge intervals','Course schedule'],hint:'Time a practice attempt and record how independently you solved it.'},
 {name:'System design',title:'System design',icon:Network,color:'#9fcffb',items:['URL shortener','Rate limiter','News feed'],hint:'Work through tradeoffs, keep notes and plan your next review.'},
 {name:'LLD',title:'Low-level design',icon:Layers,color:'#f6c982',items:['Parking lot','Vending machine','Elevator system'],hint:'Model classes and relationships, then revisit the cases you find difficult.'}
];
const host='https://desktop-otbm7k5.taile19751.ts.net:8443';
export function Welcome({children}){
 const [index,select]=useState(0);
 const topic=topics[index], Icon=topic.icon;
 const entry=!children;
 return <main className={'welcome-screen '+(entry?'public-intro':'login-intro')}>
  <header><a className="brand" href="https://preptrack-self.vercel.app/"><span className="brand-mark"><span/><span/><span/><span/></span><span>prep<span className="brand-light">track</span><i>.</i></span></a>
   <div className="welcome-tools"><ThemePicker/><a className="repo" href="https://github.com/freakinrkb/preptrack" target="_blank" rel="noreferrer"><Github size={16}/> GitHub <ArrowUpRight size={14}/></a></div>
  </header>
  <div className="welcome-body">
   <section className="pitch">
    <div className="welcome-label"><span/>Interview preparation</div>
    <h1>Know what to<br/>practice <em>next.</em></h1>
    <p>Time your coding sessions, work through design problems and see what’s due for review.</p>
    {entry?<><div className="welcome-links"><a onClick={carryPalette} href={host+'/?ui=mail1'}>Sign in <ArrowRight size={18}/></a><a onClick={carryPalette} href={host+'/signup?ui=mail1'}>Sign up</a></div>
      <small>New accounts require email verification. Lecture access is separate.</small></>:
     <div className="pitch-topics">{topics.map(({icon:I,name,color})=><span key={name}><I color={color} size={17}/>{name}</span>)}</div>}
   </section>
   {children||<section className="sample-track" style={{'--accent':topic.color}} aria-label="Interactive sample workspace">
    <div className="sample-heading"><span className="welcome-label">Track preview</span><small>Sample session</small></div>
    <div className="sample-tabs">{topics.map((t,i)=><button key={t.name} type="button" aria-pressed={index===i} onClick={()=>select(i)}>{t.name}</button>)}</div>
    <div aria-live="polite">
     <h2><Icon size={24}/>{topic.title}</h2>
     {topic.items.map((item,i)=>{const State=[Check,Clock3,Circle][i];return <div className="sample-item" key={item}><State size={17}/><b>{item}</b><span>{['Completed','In review','Up next'][i]}</span></div>})}
     <p>{topic.hint}</p>
    </div>
   </section>}
  </div>
  <footer><span><ShieldCheck size={15}/> Personal progress for every learner</span><span>Available while the host is online</span></footer>
 </main>
}

export function LoginPanel({mode,change,email,setEmail,password,setPassword,secret,setSecret,openSignup,busy,error,preview,submit,displayName,setName,confirmation,setConfirmation,sent,setSent,code,setCode}){
 const [visible,toggle]=useState(false);
 const login=mode==='login', owner=mode==='owner', signup=mode==='signup';
 const heading={login:'Welcome back',signup:'Create your account',owner:'Set up your workspace',accept:'Accept your invitation'}[mode];
 const action={login:'Sign in',signup:'Create account',owner:'Create owner account',accept:'Accept invitation'}[mode];
 const go=target=>{toggle(false);change(target)};
 return <Welcome><section className="access-panel">
  <h2>{sent?'Check your email':heading}</h2>
  <p>{sent?'Enter the six-digit code sent to '+email+'. It expires in 10 minutes.':login?'Sign in with your PrepTrack email and password.':signup?'First, enter your details. Then verify your email with a one-time code.':'Choose a password for this workspace.'}</p>
  {preview&&<div className="access-alert" role="alert">The server is unavailable. <button onClick={()=>location.reload()}>Try again</button></div>}
  {!openSignup&&!preview&&login&&<div className="registration-note" role="status">New registrations are paused while email verification is being set up. Existing members can sign in below.</div>}
  <form onSubmit={submit}>
   {sent?<><label htmlFor="email-code">Verification code</label>
   <input className="code-field" id="email-code" autoFocus inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,''))}/>
   <button className="change-email" type="button" disabled={busy} onClick={()=>{setCode('');setSent(false)}}>Edit details or request another code</button></>:<>
   {signup&&<><label htmlFor="signup-name">Your name</label><input id="signup-name" autoComplete="name" required minLength={2} maxLength={80} value={displayName} onChange={e=>setName(e.target.value)}/></>}
   <label htmlFor="login-email">Email address</label>
   <input id="login-email" name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username" maxLength={254} placeholder="you@example.com"/>
   <label htmlFor="login-password">Password</label>
   <div className="pw-field"><input id="login-password" name="password" required minLength={login?1:12} maxLength={128} type={visible?'text':'password'} autoComplete={login?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder={login?'Your password':'At least 12 characters'}/>
    <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>toggle(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
   </div>
   {signup&&<><label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" type="password" autoComplete="new-password" required maxLength={128} value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></>}
   </>}
   {owner&&<><label htmlFor="setup-secret">One-time setup secret</label><input id="setup-secret" required type="password" autoComplete="off" value={secret} onChange={e=>setSecret(e.target.value)}/></>}
   {error&&<div className="access-alert" role="alert">{error}</div>}
   <button className="access-submit" disabled={busy||preview}>{busy?'Please wait…':signup?(sent?'Verify and create account':'Send verification code'):action}<ArrowRight size={18}/></button>
  </form>
  <div className="change-mode">{login?openSignup?<>New here? <button disabled={busy} onClick={()=>go('signup')}>Create an account</button></>:null:<button disabled={busy} onClick={()=>go('login')}>Back to sign in</button>}</div>
  <small><LockKeyhole size={14}/> The owner’s server stores your email and progress.</small>
 </section></Welcome>
}
