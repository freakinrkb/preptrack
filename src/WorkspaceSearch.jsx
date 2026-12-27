import React,{useEffect,useRef,useState} from 'react';
import {ArrowRight,Search,X} from 'lucide-react';
import {request} from './api';

export function WorkspaceSearch({nav,stats,close,open}){
 const ref=useRef(null);
 const [query,setQuery]=useState('');
 const [results,setResults]=useState([]);
 const [status,setStatus]=useState('');
 const term=query.trim().toLowerCase();
 useEffect(()=>{
  const box=ref.current;
  box.showModal();
  return ()=>box.close();
 },[]);
 useEffect(()=>{
  setResults([]);
  if(!term){setStatus('');return}
  let current=true;
  setStatus('Searching questions…');
  const id=setTimeout(async()=>{
   try{
    const questions=await request('/api/catalog/questions?size=5&page=0&q='+encodeURIComponent(term));
    if(current){setResults(questions.map(q=>({...q,track:'DSA'})));setStatus('')}
   }catch{if(current)setStatus('Could not load questions. Try again.')}
  },250);
  return ()=>{current=false;clearTimeout(id)};
 },[term]);
 const pages=nav.filter(n=>n.label.toLowerCase().includes(term));
 const design=term?[...stats.systemItems.map(i=>({...i,track:'SYSTEM_DESIGN'})),...stats.lldItems.map(i=>({...i,track:'LLD'}))].filter(i=>i.title.toLowerCase().includes(term)).slice(0,5):[];
 const matches=[...pages,...results,...design];
 function choose(item){
  if(!item)return;
  open(item.label||(item.track==='DSA'?'DSA library':item.track==='LLD'?'LLD case studies':'System design'),item.label?null:item);
  close();
 }
 return <dialog ref={ref} className="workspace-search" aria-label="Search workspace" onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
  <form onSubmit={e=>{e.preventDefault();choose(matches[0])}}>
   <div><Search size={19}/><input autoFocus value={query} onChange={e=>setQuery(e.target.value)} aria-label="Search workspace" placeholder="Find a page, question or case…"/><button type="button" aria-label="Close search" onClick={close}><X size={18}/></button></div>
   <section>{matches.map(m=><button type="button" key={m.label||m.track+m.id} onClick={()=>choose(m)}>{m.label||m.title}<small>{m.label?'Page':m.track==='SYSTEM_DESIGN'?'System design':m.track}</small><ArrowRight size={15}/></button>)}
   <p role="status">{status||(matches.length?'Enter opens the first match · Esc closes search':'No matches. Try a different title.')}</p></section>
  </form>
 </dialog>
}
