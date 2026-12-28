import React,{useEffect,useId,useState} from 'react';
import {ArrowRight,ChevronDown,CircleCheck} from 'lucide-react';
import {request} from './api';

function Completions({row,onOpen}){
  const [page,setPage]=useState(0);
  const [items,setItems]=useState(null);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const count=Number(row.completed), total=Number(row.activeItems);
  const dsa=row.track==='DSA';
  useEffect(()=>{
    if(!count)return;
    const controller=new AbortController();
    const params=new URLSearchParams({track:row.track,topic:row.topicSlug,page:String(page)});
    setItems(null);
    setError('');
    request('/api/learning/insights/completed?'+params,{signal:controller.signal})
      .then(list=>{if(!controller.signal.aborted)setItems(list)})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)});
    return ()=>controller.abort();
  },[row.track,row.topicSlug,page,count,retry]);
  const scored=Number(row.ratedSampleSize);
  const description=dsa?'how independently you solved each question':'how confidently you explained each design';
  return <div className="topic-details">
    <strong>{count.toLocaleString()} of {total.toLocaleString()} completed · {(total-count).toLocaleString()} remaining</strong>
    {count===0?<p>Completed {dsa?'questions':'designs'} will appear here after you save your first completion.</p>:<>
      <p>{scored>0?<><b>{Number(row.averageRating).toFixed(1)} / 5</b> is your average for {description}. Only the latest rating for each completed {dsa?'question':'design'} counts.</>:'No ratings recorded yet.'}</p>
      {error?<div role="alert">{error} <button onClick={()=>setRetry(n=>n+1)}>Retry</button></div>:
        !items?<p role="status">Loading completed items…</p>:
        items.map(item=><button className="completed-item" key={item.id} onClick={()=>onOpen(item)}>
          <CircleCheck size={17} aria-hidden="true"/>
          <span>{item.title}</span>
          <small>{item.rating==null?'Not rated':item.rating+' / 5'}</small>
          <ArrowRight size={16} aria-hidden="true"/>
        </button>)}
      {count>20&&<div className="pager">
        <button disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
        <span>Page {page+1} of {Math.ceil(count/20)}</span>
        <button disabled={(page+1)*20>=count} onClick={()=>setPage(page+1)}>Next</button>
      </div>}
    </>}
  </div>;
}

export default function TopicBreakdown({row,trackName,onOpen,children}){
  const [expanded,setExpanded]=useState(false);
  const panelId=useId();
  const total=Number(row.activeItems),done=Number(row.completed);
  const pct=total?done/total*100:0;
  return <article className="topic-entry">
    <button className="topic-insight" aria-expanded={expanded} aria-controls={panelId}
      onClick={e=>{
        const button=e.currentTarget;
        if(!expanded)requestAnimationFrame(()=>button.scrollIntoView({block:'start'}));
        setExpanded(!expanded);
      }}>
      <span className="topic-identity"><b>{row.topic}</b><span>{trackName}</span></span>
      <span className="topic-progress"><span style={{width:pct+'%',minWidth:pct?3:0}}/></span>
      <small>{done.toLocaleString()} / {total.toLocaleString()}</small>
      <span className="topic-rating">{children}</span>
      <ChevronDown size={18} aria-hidden="true"/>
    </button>
    <div id={panelId} hidden={!expanded}>
      {expanded&&<Completions row={row} onOpen={onOpen}/>}
    </div>
  </article>;
}
