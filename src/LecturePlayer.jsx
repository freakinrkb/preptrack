import React,{useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronLeft,ChevronRight,Play,X} from 'lucide-react';
import './player.css';

function Stream({lecture}){
 const ref=useRef(null);
 const [state,setState]=useState('loading');
 function start(){
  const video=ref.current;
  if(video.error)video.load();
  setState('loading');
  video.play().catch(error=>{
   if(error.name==='AbortError'||ref.current!==video)return;
   setState(error.name==='NotAllowedError'?'blocked':'error');
  });
 }
 useLayoutEffect(()=>{
  const video=ref.current;
  start();
  return ()=>video.pause();
 },[]);
 return <div className="lecture-screen">
  <video ref={ref} controls playsInline preload="metadata" aria-label={lecture.title}
   src={'/api/media/videos/'+lecture.id+'/stream'}
   onPlaying={()=>setState('ready')} onWaiting={()=>setState('loading')}
   onPause={e=>{if(!e.currentTarget.error)setState('ready')}} onError={()=>setState('error')}/>
  {state==='loading'&&<span role="status">Loading video…</span>}
  {(state==='blocked'||state==='error')&&<div role="status">
   {state==='error'&&<p>Couldn’t play this lecture. Check your connection and access, then retry.</p>}
   <button onClick={start}><Play size={16}/>{state==='blocked'?'Play lecture':'Retry playback'}</button>
  </div>}
 </div>;
}

export default function LecturePlayer({lecture,playlist,select}){
 const dialog=useRef(null),current=useRef(null);
 const index=playlist.findIndex(item=>item.id===lecture.id);
 useLayoutEffect(()=>{
  const el=dialog.current;
  const origin=document.activeElement;
  el.showModal();
  return ()=>{el.close();origin?.focus({preventScroll:true})};
 },[]);
 useLayoutEffect(()=>{current.current?.scrollIntoView({block:'nearest',behavior:'instant'})},[lecture.id]);
 return createPortal(<dialog ref={dialog} className="lecture-player" aria-labelledby="watch-title"
  onCancel={event=>{event.preventDefault();select(null)}}
  onClick={event=>{if(event.target===event.currentTarget)select(null)}}>
  <div className="watch-body">
   <header><div><small>{lecture.module}</small><h2 id="watch-title" title={lecture.title}>{lecture.title}</h2></div>
    <button aria-label="Close video" onClick={()=>select(null)}><X size={20}/></button>
   </header>
   <div className="watch-layout">
    <div className="watch-main">
     <Stream key={lecture.id} lecture={lecture}/>
     <nav aria-label="Lecture navigation">
      <button disabled={index<=0} onClick={()=>select(playlist[index-1])}><ChevronLeft size={17}/>Previous</button>
      <span aria-live="polite">{index+1} / {playlist.length}</span>
      <button disabled={index<0||index===playlist.length-1} onClick={()=>select(playlist[index+1])}>Next<ChevronRight size={17}/></button>
     </nav>
     {(lecture.description||lecture.sourceAttribution)&&<div className="watch-notes">{lecture.description}<small>{lecture.sourceAttribution}</small></div>}
    </div>
    <aside aria-label="Lecture playlist"><h3>Lectures</h3>
     <div className="watch-list">{playlist.map((item,i)=>{
      const active=item.id===lecture.id;
      return <button key={item.id} ref={active?current:null} aria-current={active?'true':undefined} onClick={()=>select(item)}>
       <span>{active?<Play size={15} fill="currentColor"/>:String(i+1).padStart(2,'0')}</span>
       <div><small>{item.module}</small>{item.title}</div>
      </button>
     })}</div>
    </aside>
   </div>
  </div>
 </dialog>,document.body);
}
