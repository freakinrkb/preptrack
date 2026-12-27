import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Bookmark,ChevronDown,LogOut,ShieldCheck,UserRound,ChartColumn,Film,X} from 'lucide-react';
import './account.css';
import SignupMail from './SignupMail.jsx';

const openMailSettings=new URLSearchParams(location.search).get('setup')==='signup-email';
export default function AccountMenu({user,onSignOut,anchor,clearAnchor,navigate}){
 const [mail,setMail]=useState(openMailSettings&&user.role==='ADMIN'&&location.port!=='8443');
 const [top,setTop]=useState(false);
 const [profile,setProfile]=useState(false);
 const trigger=useRef(null),menu=useRef(null),details=useRef(null);
 const name=user.displayName||user.email.split('@')[0];
 const role=user.role==='ADMIN'?'Administrator':'Learner';
 const open=!!anchor||top;
 const dismiss=()=>{setTop(false);clearAnchor()};
 useEffect(()=>{
   if(!open)return;
   const origin=anchor||trigger.current;
   const outside=e=>{if(!menu.current?.contains(e.target)&&!origin.contains(e.target))dismiss()};
   const escape=e=>{if(e.key==='Escape'){dismiss();origin.focus()}};
   menu.current.querySelector('button').focus({preventScroll:true});
   document.addEventListener('pointerdown',outside);
   document.addEventListener('keydown',escape);
   return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)};
 },[open,anchor]);
 useEffect(()=>{if(profile)details.current.showModal()},[profile]);
 const go=label=>{dismiss();navigate(label)};
 return <>
  <div className="account-control">
   <button ref={trigger} className="account-trigger" aria-label="Open account profile and actions" aria-haspopup="dialog" aria-expanded={top} onClick={()=>{clearAnchor();setTop(!top)}}>
    <span className="top-avatar">{name[0].toUpperCase()}</span><span className="account-trigger-label">{name}</span><ChevronDown size={14}/>
   </button>
   {open&&createPortal(<section ref={menu} role="dialog" aria-label="Account options" className="account-menu floating-account"
     style={anchor?{left:12,...(anchor.getBoundingClientRect().top>innerHeight/2?{bottom:76}:{top:Math.min(anchor.getBoundingClientRect().bottom+5,innerHeight/3)})}:{right:16,top:60}}>
    <div className="account-menu-head"><strong>{name}</strong><span>{user.email}</span></div>
    <button className="account-action" onClick={()=>{dismiss();setProfile(true)}}><UserRound size={16}/>Profile details</button>
    <button className="account-action" onClick={()=>go('Bookmarks')}><Bookmark size={16}/>Bookmarks</button>
    <button className="account-action" onClick={()=>go('Insights')}><ChartColumn size={16}/>Learning insights</button>
    <button className="account-action" onClick={()=>go('LLD video library')}><Film size={16}/>{user.role==='ADMIN'?'Lecture requests':'Lecture access'}</button>
    {user.role==='ADMIN'&&location.port!=='8443'&&<button className="account-action" onClick={()=>{dismiss();setMail(true)}}><ShieldCheck size={16}/>Signup email</button>}
    <button className="account-signout" onClick={onSignOut}><LogOut size={16}/>Sign out</button>
   </section>,document.body)}
  </div>
  {mail&&<SignupMail close={()=>{setMail(false);trigger.current?.focus()}}/>}
  {profile&&createPortal(<dialog ref={details} className="practice-options" aria-label="Profile details" onClose={()=>{setProfile(false);trigger.current?.focus()}}>
   <section><header>YOUR ACCOUNT<button onClick={()=>details.current.close()} aria-label="Close profile"><X size={18}/></button></header>
   <h2>{name}</h2><p>{user.email}</p><p><ShieldCheck size={15}/> {role} · {user.emailVerified?'Verified email':'Email unverified'}</p>
   <p>Your progress is private. Lecture access is managed separately.</p></section>
  </dialog>,document.body)}
 </>;
}
