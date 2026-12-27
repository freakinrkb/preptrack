import React,{useEffect,useState} from 'react';

// Opt-in, local-only measurements. No credentials, requests or analytics.
const enabled=new URLSearchParams(location.search).get('timing')==='1';
const starts={};
const elapsed={};
export function startTiming(step){
  if(enabled) starts[step]=performance.now();
}
export function finishTiming(step){
  if(!enabled || starts[step]===undefined || elapsed[step]!==undefined)return;
  const start=starts[step];
  requestAnimationFrame(()=>{
    if(elapsed[step]!==undefined)return;
    elapsed[step]=performance.now()-start;
    window.dispatchEvent(new Event('preptrack:timing'));
  });
}
if(enabled) starts.Open=0;

export function SpeedCheck(){
  const [visible,setVisible]=useState(enabled);
  const [results,show]=useState({...elapsed});
  useEffect(()=>{
    if(!visible)return;
    const update=()=>show({...elapsed});
    window.addEventListener('preptrack:timing',update);
    update();
    return ()=>window.removeEventListener('preptrack:timing',update);
  },[visible]);
  if(!visible)return null;
  return <aside className="update-notice" aria-label="Load times" style={{flexWrap:'wrap',fontVariantNumeric:'tabular-nums'}}>
    {['Open','Login','Questions'].map(step=><span key={step}>{step} {results[step]===undefined?'—':(results[step]/1000).toFixed(2)+'s'}</span>)}
    <button aria-label="Dismiss timings" onClick={()=>setVisible(false)}>×</button>
  </aside>;
}
