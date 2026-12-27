import React,{useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {Timer,ExternalLink,Bookmark,History,X} from 'lucide-react';

export default function QuestionPreview({item,difficulty,close,start,bookmark,history}){
 const dialog=useRef(null);
 useEffect(()=>{
  const box=dialog.current;
  const previous=document.body.style.overflow;
  box.showModal();
  document.body.style.overflow='hidden';
  return ()=>{box.close();document.body.style.overflow=previous};
 },[]);
 const act=callback=>()=>{close();callback()};
 return createPortal(<dialog ref={dialog} className="practice-options" aria-labelledby="practice-name"
   onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
  <section>
   <header><span>DSA PRACTICE</span><button aria-label="Close question options" onClick={close}><X size={19}/></button></header>
   <h2 id="practice-name">{item.title}</h2>
   <p>{[difficulty&&item.difficulty,...JSON.parse(item.topics||'[]')].filter(Boolean).join(' · ')}</p>
   <a href={item.url} target="_blank" rel="noopener noreferrer" onClick={close}><ExternalLink size={20}/><span>Open problem<small>Practice in a new tab without a timer</small></span></a>
   <button className="timed-choice" onClick={act(start)}><Timer size={20}/><span>Start timed attempt<small>Track time, notes and your result</small></span></button>
   <footer><button onClick={act(bookmark)}><Bookmark size={16}/>{item.bookmarked?'Remove bookmark':'Save for later'}</button>
   <button onClick={act(history)}><History size={16}/>Attempt history</button></footer>
  </section>
 </dialog>,document.body);
}
