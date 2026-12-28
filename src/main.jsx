import {workspacePage,workspaceUrl} from './navigation';
import ThemePicker from './ThemePicker';
import LecturePlayer from './LecturePlayer';
import {SpeedCheck, startTiming, finishTiming} from './SpeedCheck';
import {LectureGate} from './LectureAccess';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { CircleCheck, CircleDashed, Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, BookOpen, Bookmark, BriefcaseBusiness, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, Compass, Download, ExternalLink, FileText, Film, Flame, HardDrive, Layers3, LayoutDashboard, Lightbulb, MoreHorizontal, Network, Pause, Play, Plus, Save, Search, Settings2, ShieldCheck, Sparkles, Target, Timer, TrendingUp, Upload, Waypoints, Workflow, X } from 'lucide-react';
import { request, uploadRequest } from './api';
import AccountMenu from './AccountMenu';
import './library.css';
import './design.css';
import './progress.css';
import './interaction.css';
import './videos.css';
import './style.css';
import './learner.css';
import './polish.css';
import './controls.css';
import './insights.css';
import './hero-theme.css';
import TopicBreakdown from './TopicBreakdown';
import QuestionPreview from './QuestionPreview';
import {Welcome, LoginPanel} from './Welcome';
import {WorkspaceSearch} from './WorkspaceSearch';

const tracks = [
  { id: 'dsa', name: 'Data structures', sub: 'Company questions', icon: Waypoints, done: 0, total: 0, color: 'mint', tag: 'DSA LIBRARY', next: 'Choose a company', due: 'Live catalogue' },
  { id: 'system', name: 'System design', sub: 'Concepts & practice', icon: Compass, done: 0, total: 0, color: 'blue', tag: 'SOURCE-LINKED', next: 'Explore the concepts', due: 'Design workspace' },
  { id: 'lld', name: 'Low-level design', sub: 'Patterns & case studies', icon: BriefcaseBusiness, done: 0, total: 0, color: 'amber', tag: 'CASE STUDIES', next: 'Choose a case', due: 'Design packet' },
];

const designSourceNames = {
  'system-design-primer': 'System Design Primer',
  'the-weekend-dev-lld': 'The Weekend Dev · LLD',
  'liquidslr-system-design-notes': 'liquidslr · System Design Interview notes',
};

const reviewingLectures = () => new URLSearchParams(location.search).get('review')==='lectures';
const overviewPath='/api/learning/overview';
const firstQuestions='/api/catalog/questions?page=0&size=50&includeDifficulty=true';

// Only the current dashboard owns this cache. Signing out discards it.
function loadPage(cache,path){
 const hit=cache.get(path);
 if(hit?.expires>Date.now())return hit.pending;
 const pending=request(path);
 cache.set(path,{pending,expires:Date.now()+90000});
 if(cache.size>8)cache.delete(cache.keys().next().value);
 pending.catch(()=>{if(cache.get(path)?.pending===pending)cache.delete(path)});
 return pending;
}

function Dashboard({ user, initialQuestions, savingDifficulty, preview, difficulty, onDifficulty, onSignOut }) {
  useEffect(()=>{finishTiming('Open');finishTiming('Login')},[]);
  const setActive=page=>{
    if(page==='DSA library')startTiming('Questions');
    const url=workspaceUrl(page,new URL(location.href));
    if(url.href!==location.href)history.pushState(null,'',url);
    setRoute(url);
    window.scrollTo({top:0,behavior:'instant'});
  };
  const [route,setRoute]=useState(()=>new URL(location.href));
  const active=workspacePage(route,user.role);
  function selectLecture(video){
    const url=new URL(location.href);
    if(video)url.searchParams.set('lecture',video.id);
    else url.searchParams.delete('lecture');
    history.replaceState(history.state,'',url);
    setRoute(url);
  }
  useEffect(()=>{
    function restore(){
      setReviewTarget(null);
      setSearchOpen(false);
      setAccountAnchor(null);
      setRoute(new URL(location.href));
    }
    window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[user.role]);
  const [accountAnchor,setAccountAnchor]=useState(null);
  const [notice, setNotice] = useState('');
  const preload=React.useRef(null);
  if(!preload.current){
    preload.current=new Map();
    if(initialQuestions)preload.current.set(firstQuestions,{pending:Promise.resolve(initialQuestions),expires:Date.now()+90000});
  }
  useEffect(()=>{
    if(active==='Overview')loadPage(preload.current,firstQuestions);
  },[active]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [reviewTarget,setReviewTarget]=useState(null);
  const [weekActivity,setWeekActivity]=useState({days:[],activeDays:0,totalAttempts:0,today: new Date().toISOString().slice(0,10)});
  const [catalogStats,setCatalogStats]=useState({companies:0,questions:0,dsaDone:0,due:0,streak:0,activities:[],systemItems:[],lldItems:[]});
  useEffect(()=>{
    const refresh=active==='Overview'||active==='LLD video library';
    const cache=preload.current;
    // Refresh progress on return. DSA can reuse the in-flight overview request.
    if(refresh)cache.delete(overviewPath);
    loadPage(cache,overviewPath).then(({companies,counts,design,recent,activity,streak})=>{
      setWeekActivity(activity);
      setCatalogStats({companies:companies.length,questions:counts.questions,dsaDone:counts.completed,
        due:counts.due,streak,activities:recent,systemItems:design.filter(i=>i.track==='SYSTEM_DESIGN'),
        lldItems:design.filter(i=>i.track==='LLD')});
    }).catch(()=>toast('Could not refresh progress. Reopen Overview to retry.'));
  },[active]);
  const liveTracks=tracks.map(t=>{if(t.id==='dsa')return{...t,total:catalogStats.questions,done:catalogStats.dsaDone,tag:`${catalogStats.companies} ${catalogStats.companies===1?'COMPANY':'COMPANIES'}`};const items=t.id==='system'?catalogStats.systemItems:catalogStats.lldItems;return{...t,total:items.length,done:items.filter(i=>i.status==='COMPLETED').length,tag:`${items.length} STUDY ITEMS`,next:items.find(i=>i.status!=='COMPLETED')?.title||t.next}});
  useEffect(()=>{
    const key=e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSearchOpen(true)}};
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[]);
  useEffect(()=>{window.scrollTo(0,0)},[active]);
  const nav = [
    { label: 'Overview', icon: LayoutDashboard },
    { label: 'DSA library', icon: BookOpen },
    { label: 'System design', icon: Compass },
    { label: 'LLD case studies', icon: BriefcaseBusiness },
    { label: 'LLD video library', icon: Film },
    { label: 'Review queue', icon: CalendarDays, badge: catalogStats.due ? String(catalogStats.due) : undefined },
    { label: 'Bookmarks', icon: Bookmark },
    { label: 'Insights', icon: TrendingUp },
    ...(user.role==='ADMIN'?[{label:'Catalog corrections',icon:FileText}]:[]),
  ];
  const toast = (message) => { setNotice(message); window.setTimeout(() => setNotice(''), 2600); };
  const todayLabel=new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'}).format(new Date(`${weekActivity.today}T12:00:00`)).toUpperCase();
  const activityDays=weekActivity.days||[];
  const activityMax=Math.max(1,...activityDays.map(day=>Number(day.attempts)||0));
  const todayAttempts=Number(activityDays.find(day=>day.date===weekActivity.today)?.attempts)||0;

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/" onClick={event=>{event.preventDefault();setActive('Overview')}}><span className="brand-mark"><span/><span/><span/><span/></span><span>prep<span className="brand-light">track</span><i>.</i></span></a>
      <div className="sidebar-scroll">
      <button className="workspace" aria-haspopup="dialog" onClick={event=>setAccountAnchor(accountAnchor===event.currentTarget?null:event.currentTarget)}><span className="workspace-avatar">{(user.displayName||user.email)[0].toUpperCase()}</span><span className="workspace-copy"><b>My workspace</b><small>{user.role==='ADMIN'?'Administrator':'Learner'}</small></span><ChevronDown size={16}/></button>
      <div className="side-label">WORKSPACE</div>
      <nav>{nav.map(({label,icon:Icon,badge})=><button key={label} aria-label={label} title={label} aria-current={active===label?"page":undefined} onClick={()=>setActive(label)} className={`nav-item ${active===label?'selected':''}`}><Icon size={17}/><span>{label}</span>{badge&&<em>{badge}</em>}</button>)}</nav>
      <div className="side-label tracks-label">YOUR TRACKS</div>
      <nav className="track-nav">{liveTracks.map(t=>{const label=t.id==='dsa'?'DSA library':t.id==='system'?'System design':'LLD case studies';const pct=t.total?Math.round(t.done/t.total*100):0;return <button key={t.id} className={`nav-item ${active===label?'selected':''}`} onClick={()=>setActive(label)}><span className={`track-dot ${t.color}`}/><span>{t.name}</span><small>{pct}%</small></button>})}</nav>
      <div className="streak-card"><span className="streak-icon"><Flame size={17}/></span><div><b>{catalogStats.streak} day streak</b><small>Based on your recent learning</small></div><ArrowUpRight size={15}/><div className="streak-dots">{[0,1,2,3,4,5,6].map(i=><i key={i} className={i<Math.min(catalogStats.streak,7)?'lit':''}/>)}</div></div></div><div className="sidebar-bottom"><button className="profile" aria-label="Open my profile and account options" aria-haspopup="dialog" onClick={event=>setAccountAnchor(accountAnchor===event.currentTarget?null:event.currentTarget)}><span className="profile-avatar">{(user.displayName||user.email)[0].toUpperCase()}</span><span className="profile-copy"><b title={user.email}>{user.displayName||user.email.split('@')[0]}</b><small>{user.role==='ADMIN'?'Workspace owner':'Learner account'}</small></span><MoreHorizontal size={17}/></button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="crumb"><span>Workspace</span><span className="slash">/</span><b>{active}</b></div><div className="top-actions"><span className="date-label">{todayLabel}</span><ThemePicker/><button className="icon-button search-trigger" onClick={()=>setSearchOpen(!searchOpen)} aria-label="Search" title="Search (Ctrl or ⌘ K)"><Search size={17}/></button><AccountMenu navigate={setActive} anchor={accountAnchor} clearAnchor={()=>setAccountAnchor(null)} user={user} onSignOut={onSignOut}/></div></header>
      {searchOpen&&<WorkspaceSearch nav={nav} stats={catalogStats} close={()=>setSearchOpen(false)} open={(page,item)=>{setReviewTarget(item);setActive(page)}}/>}
      <div className="content">
      {active==='DSA library'?<DsaLibrary preload={preload} savingDifficulty={savingDifficulty} user={user} difficulty={difficulty} onDifficulty={onDifficulty} reviewTarget={reviewTarget} onReviewTargetConsumed={()=>setReviewTarget(null)}/>:active==='System design'?<DesignLibrary key="system" track="SYSTEM_DESIGN" reviewTarget={reviewTarget} onReviewTargetConsumed={()=>setReviewTarget(null)}/>:active==='LLD case studies'?<DesignLibrary key="lld" track="LLD" reviewTarget={reviewTarget} onReviewTargetConsumed={()=>setReviewTarget(null)}/>:active==='LLD video library'?<LectureGate user={user} onSignOut={onSignOut}><VideoLibrary user={user} lectureId={route.searchParams.get('lecture')} setSelected={selectLecture}/></LectureGate>:active==='Review queue'?<ReviewQueue onOpen={item=>{setReviewTarget(item);setActive(item.track==='DSA'?'DSA library':item.track==='LLD'?'LLD case studies':'System design')}}/>:active==='Bookmarks'?<BookmarksLibrary onOpen={item=>{setReviewTarget(item);setActive(item.track==='DSA'?'DSA library':item.track==='LLD'?'LLD case studies':'System design')}}/>:active==='Insights'?<Insights onOpen={item=>{setReviewTarget(item);setActive(item.track==='DSA'?'DSA library':item.track==='LLD'?'LLD case studies':'System design')}}/>:active==='Catalog corrections'&&user.role==='ADMIN'?<CatalogCorrections/>:<>
        <section className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> YOUR DAILY CHECK-IN</div><h1>Your <span>practice</span> overview</h1><p className="welcome-copy">{todayAttempts?`You’ve logged ${todayAttempts} attempt${todayAttempts===1?'':'s'} today.`:'Choose a track to start your first session today.'}</p></div><div className="week-card"><div className="week-head"><span>ACTIVITY · LAST 7 DAYS</span><span>{weekActivity.totalAttempts??0} attempts</span></div><div className="week-number">{weekActivity.activeDays}<span> / 7 days active</span></div><div className="week-bars">{activityDays.map(day=>{const count=Number(day.attempts)||0;const height=count?Math.max(8,Math.round(count/activityMax*62)):3;const weekday=new Intl.DateTimeFormat(undefined,{weekday:'short'}).format(new Date(`${day.date}T12:00:00`));return <div className="bar-col" key={day.date} title={`${count} attempt${count===1?'':'s'} · ${day.date}`}><div className={`bar ${day.date===weekActivity.today?'today':''}`} style={{height:`${height}%`,'--h':`${height}%`}}/><small>{weekday}</small></div>})}</div></div></section>
        <section className="focus-banner surface-action" onClick={()=>setActive(catalogStats.due?'Review queue':'DSA library')}><div className="focus-glow"/><div className="focus-icon"><Sparkles size={19}/></div><div className="focus-copy"><div className="focus-label">{catalogStats.due?'READY FOR REVIEW':'NEXT SESSION'}</div><h2>{catalogStats.due?'Review your saved work':'Choose a question to practice'}</h2><p>{catalogStats.due?`${catalogStats.due} item${catalogStats.due===1?' is':'s are'} waiting in your review queue.`:'Browse questions and choose whether to use a timer.'}</p></div><div className="focus-meta"><span>{catalogStats.streak} day streak</span></div><button className="focus-button" aria-label={catalogStats.due?'Open review queue':'Open DSA library'}><span>{catalogStats.due?'Review now':'Start practice'}</span><ArrowRight size={19}/></button></section>
      <section className="section-head"><div><div className="eyebrow muted">YOUR PREPARATION</div><h2>Study tracks</h2></div><div className="section-tools"><label className="difficulty"><span>Show difficulty</span><button className={`switch ${difficulty?'on':''}`} aria-busy={savingDifficulty} disabled={savingDifficulty} role="switch" aria-label="Show difficulty" aria-checked={difficulty} onClick={()=>onDifficulty(!difficulty)}><i/></button></label></div></section>
        <section className="track-grid">{liveTracks.map((track,idx)=>{
          const Icon=track.icon, pct=track.total?Math.round(track.done/track.total*100):0;
          const label=track.id==='dsa'?'DSA library':track.id==='system'?'System design':'LLD case studies';
          return <button type="button" className={`track-card surface-action ${track.color}`} key={track.id} style={{'--delay':`${idx*40}ms`}} onClick={()=>setActive(label)} aria-label={`Open ${track.name}`}>
            <span className="card-top"><span className="card-icon"><Icon size={20}/></span><span className="card-tag">{track.tag}</span><ArrowUpRight className="track-arrow" size={19}/></span>
            <span className="track-title">{track.name}</span>
            <span className="track-sub">{track.sub}</span>
            <span className="progress-line"><span className="progress-meta"><span>{track.done} of {track.total} completed</span><b>{pct}%</b></span>
              <span className="progress-track"><span style={{width:`${pct}%`,minWidth:pct>0?3:0}}/></span></span>
            <span className="track-next">{track.id==='dsa'?'Filter by topic, company or progress':track.next}</span>
            <span className="card-link">{idx===0?'Browse questions':idx===1?'Explore concepts':'Browse case studies'}<ArrowRight size={16}/></span>
          </button>
        })}</section>
        <section className="bottom-grid"><div className="recent-panel"><div className="panel-heading"><div><div className="eyebrow muted">KEEP THE MOMENTUM</div><h2>Recent activity</h2></div><button onClick={()=>setActive('Insights')}>Open insights <ArrowRight size={14}/></button></div><div className="activity-list">{catalogStats.activities.length?catalogStats.activities.map((a,i)=>{const rating=a.confidence||a.independenceRating;return <div className="activity-row" key={a.id+'-'+i}><span className="activity-symbol mint">{a.outcome==='COMPLETED'?<Check size={15}/>:<BookOpen size={15}/>}</span><div className="activity-title"><b>{a.title}</b><span>{a.track==='SYSTEM_DESIGN'?'System Design':a.track==='LLD'?'LLD':'DSA'} <i>·</i> {a.outcome==='COMPLETED'?'Attempt completed':'In progress'}</span></div>{rating&&<span className="activity-score">{rating}.0 <i>/ 5</i></span>}<small className="activity-time">{new Date(a.occurredAt).toLocaleDateString()}</small></div>}) :<div className="activity-empty">No attempts yet. Start a timed DSA session or save a design draft to begin building your history.</div>}</div></div><aside className="goal-card"><span className="goal-icon"><Target size={18}/></span><div className="eyebrow muted">TODAY'S ACTIVITY</div><h3>{todayAttempts}<br/><span>{todayAttempts===1?'attempt':'attempts'}</span></h3><p>{todayAttempts?'Your practice history is updated as each session is saved.':'Log a DSA attempt or save a design session to record your practice.'}</p><button className="today-insights" onClick={()=>setActive('Insights')}>View insights <ArrowRight size={14}/></button></aside></section>
        <footer className="footer"><span><ShieldCheck size={13}/> Your progress is private to you</span><button onClick={()=>setActive('Insights')}><TrendingUp size={13}/> Learning insights</button><span>PREPTRACK</span></footer>
      </>}
      </div>
    </main>
    {notice&&<div className="toast"><span><Check size={15}/></span>{notice}</div>}
  </div>;
}

function Companies({names}){
 const [expanded,setExpanded]=useState(false);
 if(!names.length)return null;
 return <span className="question-companies">{(expanded?names:names.slice(0,4)).join(' · ')}
   {names.length>4&&<button aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show less':'+'+(names.length-4)+' more'}</button>}
 </span>
}

function QuestionHeading({item,preview}){
 const solved=item.status==='COMPLETED';
 const underway=item.status==='IN_PROGRESS';
 return <div className="question-heading">
   <button type="button" className="question-title" aria-haspopup="dialog" onClick={()=>preview(item)}>{item.title}</button>
   {solved && <span className="result-label"><CircleCheck size={15} aria-hidden="true"/>Solved</span>}
   {underway && <span className="result-label"><CircleDashed size={15} aria-hidden="true"/>In progress</span>}
 </div>;
}

function QuestionActions({item,showDifficulty,preview}){
 const label=item.status==='COMPLETED'?'Practice again':item.status==='IN_PROGRESS'?'Try again':'Practice';
 const level=item.difficulty?.trim()||'Unrated';
 return <>
   {showDifficulty&&<span className={'difficulty-pill '+level.toLowerCase()}>{level}</span>}
   <button className="attempt-action" onClick={()=>preview(item)} aria-haspopup="dialog" aria-label={label+' · Practice options for '+item.title}>
     <span>{label}</span><ArrowRight size={15} aria-hidden="true"/>
   </button>
 </>;
}

function DsaLibrary({preload,savingDifficulty,user,difficulty,onDifficulty,reviewTarget,onReviewTargetConsumed}){
 const [companies,setCompanies]=useState([]),[company,setCompany]=useState(''),[questions,setQuestions]=useState([]),[query,setQuery]=useState(''),[topic,setTopic]=useState(''),[busy,setBusy]=useState(true),[error,setError]=useState(''),[sync,setSync]=useState(null),[syncBusy,setSyncBusy]=useState(false),[page,setPage]=useState(0),[historyId,setHistoryId]=useState(null),[history,setHistory]=useState([]),[catalogRevision,setCatalogRevision]=useState(0),[companiesRevision,setCompaniesRevision]=useState(0);
 useEffect(()=>{if(!busy&&questions.length)finishTiming('Questions')},[busy,questions]);
 const [sort,setSort]=useState('TITLE'),[level,setLevel]=useState(''),[topicList,setTopicList]=useState([]);
 useEffect(()=>{
   let current=true;
   loadPage(preload.current,'/api/catalog/topics').then(rows=>{if(current)setTopicList(rows)}).catch(()=>{});
   return ()=>{current=false};
 },[companiesRevision,catalogRevision]);
 const [preview,setPreview]=useState(null);
 const [progress,setProgress]=useState('');
 const attemptStorageKey=`preptrack:active-attempt:${user.id||user.email}`;
 const [activeAttempt,setActiveAttempt]=useState(()=>{try{return JSON.parse(localStorage.getItem(attemptStorageKey)||'null')}catch{return null}}),[timerNow,setTimerNow]=useState(()=>Date.now()),[attemptSolved,setAttemptSolved]=useState(false),[attemptRating,setAttemptRating]=useState(''),[attemptNote,setAttemptNote]=useState(''),[attemptSaving,setAttemptSaving]=useState(false);
 const [summary,setSummary]=useState({completed:0,tracked:0,due:0});
 useEffect(()=>{
   let current=true;
   loadPage(preload.current,overviewPath).then(({companies,counts})=>{
     if(current){setCompanies(companies);setSummary({completed:counts.completed,due:counts.dsaDue})}
   }).catch(e=>{if(current)setError(e.message)});
   return ()=>{current=false};
 },[companiesRevision]);
 useEffect(()=>{if(reviewTarget?.track==='DSA'){setCompany('');setTopic('');setProgress('');setLevel('');setSort('TITLE');setQuery(reviewTarget.title);setPage(0);onReviewTargetConsumed?.()}},[reviewTarget?.id]);
 useEffect(()=>{
   let current=true;

   const qs=new URLSearchParams({page:String(page),size:'50',includeDifficulty:'true'});
   if(sort!=='TITLE')qs.set('sort',sort);
   if(level)qs.set('difficulty',level);
   if(company)qs.set('company',company);
   if(topic)qs.set('topic',topic);
   if(progress)qs.set('status',progress);
   if(query.trim())qs.set('q',query.trim());
   const path='/api/catalog/questions?'+qs;
   setBusy(true);
   const load=()=>{
     const result=loadPage(preload.current,path);
     result.then(items=>{if(current)setQuestions(items)})
       .catch(e=>{if(current){setQuestions([]);setError(e.message)}})
       .finally(()=>{if(current)setBusy(false)});
   };
   const timer=query.trim()?setTimeout(load,220):null;
   if(!timer)load();
   return ()=>{current=false;clearTimeout(timer)};
 },[company,topic,query,page,progress,catalogRevision,sort,level]);
 useEffect(()=>{try{if(activeAttempt)localStorage.setItem(attemptStorageKey,JSON.stringify(activeAttempt));else localStorage.removeItem(attemptStorageKey)}catch{}}
 ,[activeAttempt,attemptStorageKey]);
 useEffect(()=>{if(!activeAttempt)return;const previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previousOverflow}},[activeAttempt!==null]);
 useEffect(()=>{if(!activeAttempt||activeAttempt.pausedAt)return;const timer=window.setInterval(()=>setTimerNow(Date.now()),250);return()=>window.clearInterval(timer)},[activeAttempt?.startedAt,activeAttempt?.pausedAt]);
 const toggleBookmark=async id=>{try{await request(`/api/learning/items/${id}/bookmark`,{method:'POST'});preload.current.clear();setQuestions(q=>q.map(x=>x.id===id?{...x,bookmarked:!x.bookmarked}:x))}catch(e){setError(e.message)}};
 const startAttempt=item=>{if(activeAttempt){setError('Finish or discard your active timed attempt before starting another.');return}setError('');setAttemptSolved(false);setAttemptRating('');setAttemptNote('');setTimerNow(Date.now());setActiveAttempt({id:item.id,title:item.title,url:item.url,startedAt:Date.now(),pausedAt:null,pausedSeconds:0})};
 const elapsedSeconds=(attempt,now=Date.now())=>Math.max(0,Math.floor(((attempt.pausedAt||now)-attempt.startedAt-attempt.pausedSeconds)/1000));
 const formatDuration=seconds=>{if(seconds==null)return '';const hours=Math.floor(seconds/3600),minutes=Math.floor((seconds%3600)/60),remainder=seconds%60;return [hours?`${hours}h`:null,minutes?`${minutes}m`:null,`${remainder}s`].filter(Boolean).join(' ')};
 const finishAttempt=async()=>{if(!activeAttempt)return;if(attemptSolved&&!attemptRating){setError('Choose an independence rating for a solved question.');return}setAttemptSaving(true);setError('');const durationSeconds=elapsedSeconds(activeAttempt);try{await request(`/api/learning/items/${activeAttempt.id}/attempts`,{method:'POST',body:{completed:attemptSolved,independenceRating:attemptSolved?Number(attemptRating):null,note:attemptNote.trim()||null,durationSeconds}});preload.current.clear();setQuestions(q=>q.map(x=>x.id===activeAttempt.id?{...x,status:attemptSolved?'COMPLETED':x.status==='COMPLETED'?'COMPLETED':'IN_PROGRESS'}:x));if(progress)setCatalogRevision(r=>r+1);setSummary(await request('/api/learning/summary'));setHistory(await request(`/api/learning/items/${activeAttempt.id}/attempts`));setHistoryId(activeAttempt.id);setActiveAttempt(null);setAttemptNote('')}catch(e){setError(e.message)}finally{setAttemptSaving(false)}};
 const discardAttempt=()=>{setActiveAttempt(null);setAttemptNote('');setError('')};
 const toggleAttemptPause=()=>{if(!activeAttempt)return;const now=Date.now();setActiveAttempt(current=>current.pausedAt?{...current,pausedSeconds:current.pausedSeconds+(now-current.pausedAt),pausedAt:null}:{...current,pausedAt:now});setTimerNow(now)};
 const showHistory=async id=>{if(historyId===id){setHistoryId(null);return}try{setHistory(await request(`/api/learning/items/${id}/attempts`));setHistoryId(id)}catch(e){setError(e.message)}};
 const retryCatalog=()=>{setError('');preload.current.clear();setCompaniesRevision(revision=>revision+1);setCatalogRevision(revision=>revision+1)};
 const previewSync=async()=>{setSyncBusy(true);setError('');try{setSync(await request('/api/admin/catalog/sync/preview',{method:'POST'}))}catch(e){setError(e.message)}finally{setSyncBusy(false)}};
 const applySync=async()=>{if(!sync)return;setSyncBusy(true);try{await request('/api/admin/catalog/sync/apply',{method:'POST',body:{fingerprint:sync.fingerprint}});preload.current.clear();setSync(null);setCompanies(await request('/api/catalog/companies'));setPage(0);setCatalogRevision(revision=>revision+1);setError('Catalogue updated successfully.')}catch(e){setError(e.message)}finally{setSyncBusy(false)}};
 const topics=topicList.length?topicList.map(t=>[t.slug,t.name]):[...new Map(questions.flatMap(q=>JSON.parse(q.topics||'[]').map(t=>[t.toLowerCase().replace(/[^a-z0-9]+/g,'-'),t]))).entries()];
 return <div className="library-page"><div className="library-head"><div><div className="eyebrow"><span className="live-dot"/> YOUR LEARNING LIBRARY</div><h1>DSA question library</h1><p>Select a question for practice options. The timer starts only when you choose it.</p></div><label className="difficulty"><span>Show difficulty</span><button className={`switch ${difficulty?'on':''}`} aria-busy={savingDifficulty} disabled={savingDifficulty} role="switch" aria-label="Show difficulty" aria-checked={difficulty} onClick={()=>{
   if(difficulty && (level || sort.endsWith('_FIRST'))){
     setLevel('');if(sort.endsWith('_FIRST'))setSort('TITLE');setPage(0);
   }
   onDifficulty(!difficulty);
 }}><i/></button></label></div>
  <div className="library-stats"><div><small>COMPANIES</small><b>{companies.length}</b></div><div><small>QUESTIONS SOLVED</small><b>{summary.completed}</b></div><div><small>IN YOUR REVIEW QUEUE</small><b>{summary.due}</b></div><div className="library-company"><small>CHOOSE A COMPANY</small><select aria-label="Choose a company" value={company} onChange={e=>{setCompany(e.target.value);setPage(0)}}><option value="">All companies</option>{companies.map(c=><option key={c.slug} value={c.slug}>{c.name} ({c.total})</option>)}</select></div></div>
  {user.role==='ADMIN'&&<div className="sync-panel"><div><b>Source catalogue</b><span>Preview upstream changes before applying them. Personal progress is preserved.</span></div><button disabled={syncBusy} onClick={previewSync}>{syncBusy?'Checking…':'Preview sync'}</button>{sync&&<div className="sync-result"><span>{sync.rows.toLocaleString()} rows · {sync.companies} companies · {sync.newQuestions} new questions · {sync.newCompanyAssociations} new company links · {sync.titleUpdates} title changes · {sync.metadataUpdates} topic/difficulty changes · {sync.removedAssociations} source removals</span><button disabled={syncBusy} onClick={applySync}>{syncBusy?'Applying…':'Apply this revision'}</button><div className="sync-changes">{sync.changes.length?sync.changes.map((c,i)=><div key={i}><i className={`change-kind ${c.type.toLowerCase()}`}>{c.type.replaceAll('_',' ')}</i><b>{c.title}</b><span>{c.company} · {c.detail}</span></div>):<span>No catalogue differences were found.</span>}</div><small>Showing up to 60 changes. Removed source rows are archived; personal learning history is retained.</small></div>}</div>}
  <div className="progress-tabs" role="group" aria-label="Filter questions by progress">
    {[['','All questions'],['NOT_STARTED','Not started'],['IN_PROGRESS','In progress'],['COMPLETED','Solved']].map(([value,label])=>
      <button key={value} aria-pressed={progress===value} onClick={()=>{setProgress(value);setPage(0)}}>{label}</button>)}
  </div>
  <div className="library-toolbar"><div className="library-search"><Search size={16}/><input placeholder="Search questions…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></div><select aria-label="Filter questions by topic" value={topic} onChange={e=>{setTopic(e.target.value);setPage(0)}}><option value="">All topics</option>{topics.map(([slug,name])=><option key={slug} value={slug}>{name}</option>)}</select>
    {difficulty && <select aria-label="Filter by difficulty" value={level} onChange={e=>{setLevel(e.target.value);setPage(0)}}>
      <option value="">All difficulties</option>
      <option value="EASY">Easy</option><option value="MEDIUM">Medium</option><option value="HARD">Hard</option>
    </select>}
    <select aria-label="Sort questions" value={sort} onChange={e=>{setSort(e.target.value);setPage(0)}}>
      <option value="TITLE">Title A–Z</option><option value="TOPIC">Topic A–Z</option>
      {difficulty && <><option value="EASY_FIRST">Easy to hard</option><option value="HARD_FIRST">Hard to easy</option></>}
    </select>
    <span aria-live="polite">{busy?'Loading…':questions.length+' shown'}</span></div>
  {error&&<div className="library-message" role="alert"><span>{error}</span><button onClick={retryCatalog}>Retry</button></div>}
  {busy?<div className="library-empty">Loading your question library…</div>:error&&!questions.length?<div className="library-empty"><Waypoints size={24}/><b>Couldn’t load your question library.</b><span>Check your connection or sign in again, then retry.</span><button onClick={retryCatalog}>Try again</button></div>:questions.length===0?<div className="library-empty"><Waypoints size={24}/><b>{companies.length?'No questions match these filters yet.':'Your catalogue is ready to sync.'}</b><span>{companies.length?'Try another company, topic, or search.':user.role==='ADMIN'?'Use Preview sync to inspect the current public source catalogue.':'Ask the workspace owner to run the first source sync.'}</span>{!companies.length&&user.role==='ADMIN'&&<button onClick={previewSync}>Preview source sync</button>}</div>:<div className="question-list">{questions.map(q=><React.Fragment key={q.id}><article className="question-row" data-progress={q.status} onClick={event=>{if(!event.target.closest('button,a'))setPreview(q)}}><button className={`bookmark-button ${q.bookmarked?'saved':''}`} onClick={()=>toggleBookmark(q.id)} aria-label={q.bookmarked?'Remove bookmark':'Bookmark question'}><Bookmark size={16} fill={q.bookmarked?'currentColor':'none'}/></button><div className="question-info"><QuestionHeading item={q} preview={setPreview}/><div className="question-tags">{JSON.parse(q.topics||'[]').map(t=><button key={t} onClick={()=>{setPage(0);setTopic(topicList.find(item=>item.name===t)?.slug||t.toLowerCase().replace(/[^a-z0-9]+/g,'-'))}}>{t}</button>)}<Companies names={JSON.parse(q.companies||'[]')}/></div></div><div className="question-facts"><QuestionActions item={q} showDifficulty={difficulty} preview={setPreview}/></div><button className="history-button" onClick={()=>showHistory(q.id)}>{historyId===q.id?'Hide':'History'}</button></article>{historyId===q.id&&<div className="attempt-history">{history.length?history.map((a,i)=><div key={i}><b>{a.outcome==='COMPLETED'?'Completed':'In progress'}</b>{a.durationSeconds!=null&&<span><Clock3 size={12}/> {formatDuration(a.durationSeconds)}</span>}{a.independenceRating&&<span>Independence {a.independenceRating}/5</span>}<time>{new Date(a.occurredAt).toLocaleString()}</time>{a.note&&<p>{a.note}</p>}</div>):<span>No attempts recorded for this question.</span>}</div>}</React.Fragment>)}</div>}
  <div className="pager"><button disabled={page===0} onClick={()=>{setPage(page-1);window.scrollTo(0,0)}}>Previous</button><span>Page {page+1}</span><button disabled={questions.length<50} onClick={()=>{setPage(page+1);window.scrollTo(0,0)}}>Next</button></div>
  {preview&&<QuestionPreview item={preview} difficulty={difficulty} close={()=>setPreview(null)} start={()=>startAttempt(preview)} bookmark={()=>toggleBookmark(preview.id)} history={()=>{if(historyId!==preview.id)showHistory(preview.id)}}/>}
  {activeAttempt&&createPortal(<div className="attempt-overlay"><section className="attempt-dialog" role="dialog" aria-modal="true" aria-labelledby="attempt-title"><div className="attempt-modal-head"><div><div className="eyebrow"><span className="live-dot"/> TIMED ATTEMPT</div><h2 id="attempt-title">{activeAttempt.title}</h2><p>Timer continues while you work. Paused time is excluded from the saved duration.</p></div><button className="attempt-close" aria-label="Discard timed attempt" onClick={discardAttempt}><X size={17}/></button></div><div className="attempt-clock"><small>ELAPSED TIME</small><strong>{formatDuration(elapsedSeconds(activeAttempt,timerNow))}</strong><span><i className={activeAttempt.pausedAt?'paused':''}/>{activeAttempt.pausedAt?'Paused':'Timer running'}</span></div><div className="attempt-links"><a href={activeAttempt.url} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Open question</a><button onClick={toggleAttemptPause}>{activeAttempt.pausedAt?<><Play size={14}/> Resume timer</>:<><Pause size={14}/> Pause timer</>}</button></div><label className="attempt-solved"><input type="checkbox" checked={attemptSolved} onChange={e=>setAttemptSolved(e.target.checked)}/><span>I solved this question</span></label>{attemptSolved&&<label className="attempt-rating">How independently did you solve it?<select value={attemptRating} onChange={e=>setAttemptRating(e.target.value)}><option value="">Choose a rating</option><option value="1">1 · Needed the solution</option><option value="2">2 · Needed several hints</option><option value="3">3 · Solved with some help</option><option value="4">4 · Mostly independent</option><option value="5">5 · Fully independent</option></select></label>}<label className="attempt-notes">Notes for this attempt<textarea rows="3" maxLength="2000" value={attemptNote} onChange={e=>setAttemptNote(e.target.value)} placeholder="What worked, or where did you get stuck?"/></label>{error&&<div className="attempt-error" role="alert">{error}</div>}<div className="attempt-modal-actions"><button className="attempt-discard" onClick={discardAttempt} disabled={attemptSaving}>Discard</button><button className="attempt-submit" onClick={finishAttempt} disabled={attemptSaving}><Check size={15}/>{attemptSaving?'Saving attempt…':'Stop timer & save attempt'}</button></div></section></div>,document.body)}
 </div>
}

const SYSTEM_FIELDS = [
  ['requirements','Requirements','What must the system do? What quality targets matter?','Describe the user goals and measurable reliability, latency, or consistency needs.'],
  ['estimates','Scale assumptions','What size and traffic are you planning for?','Capture rough users, reads/writes, storage, and peak load. State assumptions.'],
  ['api','API and data model','What are the key operations and records?','Sketch important endpoints or events and the data they read or change.'],
  ['components','Components','Which services or modules own each responsibility?','Name each component and the responsibility it owns.'],
  ['flows','Key flows','How does a request move through the system?','Walk one important read and write flow from client to storage and back.'],
  ['bottlenecks','Failure and bottlenecks','What becomes slow or unavailable first?','Identify a likely bottleneck, failure mode, and how you would detect it.'],
  ['tradeoffs','Trade-offs','What did you choose, and what did you give up?','Explain an alternative and why your constraints make this choice reasonable.'],
  ['retrospective','Retrospective','What would you revisit after feedback?','Record the part you found hardest and what you want to improve next time.']
];
const LLD_FIELDS = [
  ['requirements','Requirements','What must the design support?','List core user actions plus the important invariants or quality goals.'],
  ['domain','Domain model','Which entities and value objects belong in the model?','Describe identity, lifecycle, and responsibilities without jumping straight to classes.'],
  ['relationships','Relationships and operations','How do the objects collaborate?','Capture key relationships and the operations that cross object boundaries.'],
  ['patterns','Pattern choices and rationale','Which pattern, if any, helps here?','Name the problem it solves, why it fits, and one alternative. A pattern is optional.'],
  ['edgeCases','Edge cases and concurrency','What can go wrong at the boundaries?','Consider duplicate requests, invalid transitions, simultaneous updates, and recovery.'],
  ['diagramUrl','Diagram link (optional)','Paste a private or shareable diagram link','PrepTrack stores the link only; it does not upload or edit the diagram.'],
  ['tradeoffs','Trade-offs','Where did you keep the model simple?','Record the design cost you accepted and what might change at a larger scope.'],
  ['retrospective','Retrospective','What would you change after review?','Capture feedback, open questions, or the next improvement you would make.']
];

const designProgress = {
 NOT_STARTED: { label:'Not started', action:'Start' },
 IN_PROGRESS: { label:'In progress', action:'Continue', icon:CircleDashed },
 COMPLETED: { label:'Completed', action:'Review', icon:CircleCheck }
};

function DesignStatus({status}){
 const {label,icon:Icon}=designProgress[status] || designProgress.NOT_STARTED;
 return <span className="design-status" data-progress={status}>
   {Icon && <Icon size={15} aria-hidden="true"/>}{label}
 </span>;
}

function DesignLibrary({track,reviewTarget,onReviewTargetConsumed}){
 const isLld=track==='LLD';
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[query,setQuery]=useState(''),[category,setCategory]=useState(''),[topic,setTopic]=useState(''),[source,setSource]=useState(''),[selected,setSelected]=useState(null),[responses,setResponses]=useState({}),[confidence,setConfidence]=useState(''),[saving,setSaving]=useState(false),[notice,setNotice]=useState('');
 const [progress,setProgress]=useState('');
 const [opening,setOpening]=useState(false);
 const fields=isLld?LLD_FIELDS:SYSTEM_FIELDS;
 const title=isLld?'Low-level design':'System design';
 const loadItems=()=>{setLoading(true);setError('');request(`/api/design/library?track=${track}`).then(setItems).catch(e=>setError(e.message)).finally(()=>setLoading(false))};
 useEffect(()=>{setSelected(null);loadItems()},[track]);
 const categories=[...new Set(items.map(i=>i.category).filter(Boolean))];
 const sources=[...new Set(items.map(i=>i.sourceSlug).filter(Boolean))].sort((a,b)=>(designSourceNames[a]||a).localeCompare(designSourceNames[b]||b));
 const allTopics=[...new Set(items.flatMap(i=>{try{return JSON.parse(i.topics||'[]')}catch{return []}}))].sort();
 const filtered=items.filter(i=>{const text=`${i.title} ${i.summary} ${i.category} ${designSourceNames[i.sourceSlug]||i.sourceSlug||''}`.toLowerCase();let topics=[];try{topics=JSON.parse(i.topics||'[]')}catch{}return(!progress||i.status===progress)&&(!query||text.includes(query.toLowerCase()))&&(!category||i.category===category)&&(!topic||topics.includes(topic))&&(!source||i.sourceSlug===source)});
 const openItem=async item=>{if(opening)return;setOpening(true);setResponses({});setConfidence('');setNotice('');setError('');try{const workspace=await request(`/api/design/items/${item.id}/workspace`);setResponses(workspace.response||{});setConfidence(workspace.confidence?String(workspace.confidence):'');setSelected(item);window.scrollTo(0,0)}catch(e){setError(e.message)}finally{setOpening(false)}};
 useEffect(()=>{if(reviewTarget?.track===track){const item=items.find(i=>i.id===reviewTarget.id);if(item){openItem(item);onReviewTargetConsumed?.()}}},[reviewTarget?.id,items,track]);
 const toggleBookmark=async(item,e)=>{e.stopPropagation();try{const result=await request(`/api/learning/items/${item.id}/bookmark`,{method:'POST'});setItems(current=>current.map(i=>i.id===item.id?{...i,bookmarked:result.bookmarked}:i))}catch(e){setError(e.message)}};
 const save=async complete=>{if(!selected)return;setSaving(true);setError('');setNotice('');try{const result=await request(`/api/design/items/${selected.id}/workspace`,{method:'PUT',body:{responses,complete,confidence:complete?Number(confidence):null}});setItems(current=>current.map(i=>i.id===selected.id?{...i,status:complete?'COMPLETED':i.status==='COMPLETED'?'COMPLETED':'IN_PROGRESS',workspaceData:JSON.stringify(responses)}:i));setSelected(current=>({...current,status:complete?'COMPLETED':current.status==='COMPLETED'?'COMPLETED':'IN_PROGRESS'}));setNotice(complete?`Completed · next review ${new Date(result.nextReviewAt).toLocaleDateString()}.`:'Draft saved privately to your account.')}catch(e){setError(e.message)}finally{setSaving(false)}};
 if(selected)return <div className="design-page design-workspace">
  <button disabled={saving} className="design-back" onClick={()=>{setSelected(null);setNotice('');setError('')}}><ArrowDownRight size={15}/> Back to {title}</button>
  <div className="design-workspace-head"><div><div className="eyebrow"><span className="live-dot"/> {isLld?'DESIGN PACKET':'SYSTEM DESIGN EXERCISE'}</div><h1>{selected.title}</h1><p>{selected.category} <span>·</span> <Clock3 size={13}/> {selected.estimatedMinutes} min</p></div><DesignStatus status={selected.status}/></div>
  <div className="design-workspace-grid"><aside className="design-brief"><div className="brief-top"><span className="brief-icon">{isLld?<Layers3 size={18}/>:<Network size={18}/>}</span><span>STUDY BRIEF</span></div><h2>Start with the problem.</h2><p>{selected.summary}</p><div className="brief-prompt"><small>YOUR CHALLENGE</small><p>{selected.prompt}</p></div><a href={selected.url} target="_blank" rel="noreferrer">Open original resource <ExternalLink size={14}/></a><small className="brief-attribution">Source: {designSourceNames[selected.sourceSlug]||'External learning resource'}</small></aside>
   <section className="packet-form"><div className="packet-form-head"><div><div className="eyebrow muted">YOUR PRIVATE NOTES</div><h2>{isLld?'Work through the design':'Build your system proposal'}</h2></div><span>Saved only to your account</span></div><div className="packet-fields">{fields.map(([key,label,placeholder,help],index)=><label className="packet-field" key={key}><span><i>{String(index+1).padStart(2,'0')}</i>{label}</span><small>{help}</small>{key==='diagramUrl'?<input value={responses[key]||''} onChange={e=>setResponses(current=>({...current,[key]:e.target.value}))} placeholder={placeholder} maxLength={2000}/>:<textarea value={responses[key]||''} onChange={e=>setResponses(current=>({...current,[key]:e.target.value}))} placeholder={placeholder} maxLength={12000} rows={key==='requirements'?4:3}/>}</label>)}</div>
    <div className="packet-complete"><div><label htmlFor="design-confidence">Confidence in your explanation</label><small>Choose a rating when you mark this session complete.</small></div><select id="design-confidence" value={confidence} onChange={e=>setConfidence(e.target.value)}><option value="">Choose 1–5</option><option value="1">1 · Need more practice</option><option value="2">2 · Getting started</option><option value="3">3 · Can explain with gaps</option><option value="4">4 · Clear explanation</option><option value="5">5 · Confident and thorough</option></select></div>
    {error&&<div className="design-error">{error}</div>}{notice&&<div className="design-notice">{notice}</div>}<div className="packet-actions"><button className="packet-save" disabled={saving} onClick={()=>save(false)}><Save size={15}/> {saving?'Saving…':'Save draft'}</button><button className="packet-done" disabled={saving} onClick={()=>save(true)}><Check size={16}/> Mark session complete</button></div>
   </section></div>
 </div>;
 return <div className={`design-page ${isLld?'lld-page':'system-page'}`}>
  <div className="design-hero"><div className="design-hero-copy"><div className="eyebrow"><span className="live-dot"/> YOUR LEARNING LIBRARY</div><h1>{isLld?'Design the details.':'Think in systems.'}</h1><p>{isLld?'Explore case studies, then capture your model, pattern choices, edge cases, and trade-offs.':'Study the building blocks, then practice requirements, estimates, flows, and trade-offs.'}</p><div className="design-hero-meta"><span><BookOpen size={14}/>{items.length} source-linked items</span><span><ShieldCheck size={14}/>Your notes stay private</span></div></div><div className="design-orbit"><div className="orbit-ring ring-one"/><div className="orbit-ring ring-two"/><div className="orbit-core">{isLld?<Layers3 size={26}/>:<Network size={26}/>}</div><i className="orbit-dot dot-one"/><i className="orbit-dot dot-two"/><i className="orbit-dot dot-three"/></div></div>
  <div className="design-summary"><div><small>STUDY ITEMS</small><b>{items.length}</b></div><div><small>COMPLETED</small><b>{items.filter(i=>i.status==='COMPLETED').length}</b></div><div><small>IN PROGRESS</small><b>{items.filter(i=>i.status==='IN_PROGRESS').length}</b></div><div className="design-principle"><Lightbulb size={17}/><span>{isLld?'Patterns are options. Explain why a choice fits.':'Every design choice depends on its workload and constraints.'}</span></div></div>
  <div className="progress-tabs" role="group" aria-label={title+' progress'}>
    <button aria-pressed={!progress} onClick={()=>setProgress('')}>All items</button>
    {Object.entries(designProgress).map(([key,{label}])=>
      <button key={key} aria-pressed={progress===key} onClick={()=>setProgress(key)}>{label}</button>)}
  </div>
  <div className="design-toolbar"><div className="library-search"><Search size={16}/><input aria-label={`Search ${title}`} placeholder={isLld?'Search cases and patterns…':'Search concepts and exercises…'} value={query} onChange={e=>setQuery(e.target.value)}/></div><select aria-label="Filter by source" value={source} onChange={e=>setSource(e.target.value)}><option value="">All sources</option>{sources.map(slug=><option key={slug} value={slug}>{designSourceNames[slug]||slug}</option>)}</select><select aria-label="Filter by topic" value={topic} onChange={e=>setTopic(e.target.value)}><option value="">All topics</option>{allTopics.map(t=><option key={t}>{t}</option>)}</select><select aria-label="Filter by format" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All formats</option>{categories.map(c=><option key={c}>{c}</option>)}</select><span role="status">{opening?'Opening…':filtered.length+' shown'}</span></div>
  {error&&<div className="library-message">{error}</div>}{loading?<div className="library-empty">Loading your study library…</div>:filtered.length===0?<div className="library-empty"><FileText size={24}/><b>No study items match these filters.</b><span>Clear a filter or try a broader search.</span><button onClick={()=>{setProgress('');setQuery('');setSource('');setCategory('');setTopic('')}}>Clear filters</button></div>:<div className="design-grid">{filtered.map(item=>{let itemTopics=[];try{itemTopics=JSON.parse(item.topics||'[]')}catch{}const action=(designProgress[item.status]||designProgress.NOT_STARTED).action;const Icon=isLld?Layers3:item.kind==='EXERCISE'?Workflow:Lightbulb;return <article data-progress={item.status} className={`design-card ${isLld?'case-card':'concept-card'}`} key={item.id} onClick={()=>openItem(item)}><div className="design-card-top"><span className="design-card-icon"><Icon size={18}/></span><DesignStatus status={item.status}/><button className={`bookmark-button ${item.bookmarked?'saved':''}`} onClick={e=>toggleBookmark(item,e)} aria-label={item.bookmarked?'Remove bookmark':'Bookmark item'}><Bookmark size={16} fill={item.bookmarked?'currentColor':'none'}/></button></div><div className="design-card-category"><span className="design-kind">{item.kind==='CASE_STUDY'?'CASE STUDY':item.kind==='EXERCISE'?'PRACTICE':'CONCEPT'}</span>{item.category && " · "+item.category}</div><div className="design-card-source">{designSourceNames[item.sourceSlug]||'External learning resource'}</div><h2>{item.title}</h2><p>{item.summary}</p><div className="design-topic-list">{itemTopics.map(t=><span key={t}>{t}</span>)}</div><div className="design-card-footer"><button type="button" className="design-action" disabled={opening} aria-label={action+' '+item.title} onClick={e=>{e.stopPropagation();openItem(item)}}>{action}<ArrowRight size={14} aria-hidden="true"/></button><span><Clock3 size={13}/>{item.estimatedMinutes} min</span><a href={item.url} target="_blank" rel="noreferrer" onClick={e=>e.stopPropagation()} aria-label={`Open source for ${item.title}`}><ExternalLink size={15}/></a></div></article>})}</div>}
  <div className="design-source-note">PrepTrack’s practice prompts are original. External notes and diagrams stay at their original sources.</div>
 </div>;
}

function ReviewQueue({onOpen}){
 const [items,setItems]=useState([]),[track,setTrack]=useState('ALL'),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState('');
 const reload=()=>{setLoading(true);setError('');request(`/api/learning/reviews?track=${track}`).then(setItems).catch(e=>setError(e.message)).finally(()=>setLoading(false))};
 useEffect(()=>{reload()},[track]);
 const snooze=async(item,days)=>{setMessage('');try{await request(`/api/learning/items/${item.id}/review-date`,{method:'POST',body:{days}});setMessage(`${item.title} moved to ${days} days from now.`);reload()}catch(e){setError(e.message)}};
 const label=t=>t==='SYSTEM_DESIGN'?'System Design':t==='LLD'?'LLD':'DSA';
 return <div className="progress-page"><div className="progress-hero review-hero"><div><div className="eyebrow"><span className="live-dot"/> NEXT SESSIONS</div><h1>Review while it’s fresh.</h1><p>Complete a question or design and it returns here in 3 days. Choose Review now to practise again, or Snooze for 1, 3 or 7 days.</p></div><div className="review-orb"><CalendarDays size={29}/></div></div>
  <div className="progress-toolbar"><div><span className="eyebrow muted">DUE NOW</span><b>{items.length}</b></div><label>Track<select value={track} onChange={e=>setTrack(e.target.value)}><option value="ALL">All tracks</option><option value="DSA">DSA</option><option value="SYSTEM_DESIGN">System Design</option><option value="LLD">LLD</option></select></label></div>
  {error&&<div className="library-message">{error}</div>}{message&&<div className="progress-message">{message}</div>}{loading?<div className="library-empty">Checking your review dates…</div>:items.length===0?<div className="library-empty"><CalendarDays size={25}/><b>You’re clear for now.</b><span>Completed items will return here when their next review date arrives.</span></div>:<div className="review-list">{items.map(item=>{const due=new Date(item.dueAt);const overdue=Math.max(0,Math.floor((Date.now()-due.getTime())/86400000));let topics=[];try{topics=JSON.parse(item.topics||'[]')}catch{}return <article className="review-row surface-action" onClick={e=>{if(!e.target.closest('button,a,details,input,select,textarea'))onOpen(item)}} key={item.id}><div className={`review-track-mark ${item.track==='LLD'?'amber':item.track==='SYSTEM_DESIGN'?'blue':''}`}>{item.track==='DSA'?<Waypoints size={17}/>:item.track==='LLD'?<Layers3 size={17}/>:<Network size={17}/>}</div><div className="review-row-main"><div className="review-row-meta"><span>{label(item.track)}</span><i>·</i><span>{overdue?'Overdue '+overdue+'d':'Due today'}</span></div><h2>{item.title}</h2><div className="design-topic-list">{topics.map(t=><span key={t}>{t}</span>)}</div></div>{item.rating&&<div className="review-rating"><b>{item.rating}</b><small>last rating</small></div>}<div className="review-actions"><button className="review-open" onClick={()=>onOpen(item)}>Review now <ArrowRight size={14}/></button><details className="snooze-menu"><summary aria-label={`Reschedule ${item.title}`}><Clock3 size={15}/> Snooze</summary><div><span>Remind me in</span>{[1,3,7].map(days=><button key={days} onClick={()=>snooze(item,days)}>{days} day{days>1?'s':''}</button>)}</div></details></div></article>})}</div>}
  <p className="progress-footnote">Snoozing changes only your review date. Your original attempts and ratings stay in your history.</p>
 </div>;
}

function BookmarksLibrary({onOpen}){
 const [items,setItems]=useState([]),[track,setTrack]=useState('ALL'),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const reload=()=>{setLoading(true);request('/api/learning/bookmarks').then(setItems).catch(e=>setError(e.message)).finally(()=>setLoading(false))};
 useEffect(()=>{reload()},[]);
 const visible=items.filter(i=>track==='ALL'||i.track===track);
 const remove=async item=>{try{await request(`/api/learning/items/${item.id}/bookmark`,{method:'POST'});setItems(current=>current.filter(i=>i.id!==item.id))}catch(e){setError(e.message)}};
 return <div className="progress-page"><div className="progress-hero bookmark-hero"><div><div className="eyebrow"><span className="live-dot"/> SAVED FOR LATER</div><h1>Your bookmarks.</h1><p>Use the bookmark icon to save a question or design here. Bookmarks stay until you remove them. Completing an item separately schedules a review.</p></div><div className="review-orb"><Bookmark size={29}/></div></div><div className="progress-toolbar"><div><span className="eyebrow muted">SAVED ITEMS</span><b>{visible.length}</b></div><label>Track<select value={track} onChange={e=>setTrack(e.target.value)}><option value="ALL">All tracks</option><option value="DSA">DSA</option><option value="SYSTEM_DESIGN">System Design</option><option value="LLD">LLD</option></select></label></div>
  {error&&<div className="library-message">{error}</div>}{loading?<div className="library-empty">Loading your bookmarks…</div>:visible.length===0?<div className="library-empty"><Bookmark size={25}/><b>{items.length?'No bookmarks in this track yet.':'Nothing saved yet.'}</b><span>Use the bookmark icon in any learning library to keep an item here.</span></div>:<div className="bookmark-list">{visible.map(item=><article className="bookmark-row surface-action" onClick={e=>{if(!e.target.closest('button,a,details,input,select,textarea'))onOpen(item)}} key={item.id}><div><span className="review-row-meta">{item.track==='SYSTEM_DESIGN'?'System Design':item.track==='LLD'?'LLD':'DSA'} <i>·</i> {item.kind}</span><h2>{item.title}</h2><span className={`design-status ${item.status==='COMPLETED'?'done':''}`}>{item.status==='COMPLETED'?'Completed':item.status==='IN_PROGRESS'?'In progress':'Not started'}</span></div><button className="review-open" onClick={()=>onOpen(item)}>Open library <ArrowRight size={14}/></button><button className="bookmark-remove" onClick={()=>remove(item)} aria-label={`Remove ${item.title} from bookmarks`}><Bookmark size={16} fill="currentColor"/></button></article>)}</div>}
 </div>;
}

function coverage(percent){
 if(percent>0 && percent<1)return '<1%';
 if(percent>99 && percent<100)return '>99%';
 return Math.round(percent)+'%';
}

function ratingCount(row){
 const count=Number(row.ratedSampleSize||0);
 return count.toLocaleString()+(count===1?' rating':' ratings');
}

function InsightRating({row}){
 if(row.averageRating==null)return <small>Not rated</small>;
 return <><b>{Number(row.averageRating).toFixed(1)} / 5</b><small>{ratingCount(row)}</small></>;
}

function Insights({onOpen}){
 const [track,setTrack]=useState('ALL'),[topic,setTopic]=useState(''),[data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[exporting,setExporting]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>{setLoading(true);setError('');const params=new URLSearchParams({track});if(topic)params.set('topic',topic);request(`/api/learning/insights?${params}`).then(setData).catch(e=>setError(e.message)).finally(()=>setLoading(false))},[track,topic]);
 const topics=[...new Map((data?.byTopic||[]).map(t=>[t.topicSlug,t.topic])).entries()];
 const download=async()=>{setExporting(true);setError('');try{const payload=await request('/api/learning/export');const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download='preptrack-learning-export.json';anchor.click();URL.revokeObjectURL(url);setNotice('Your private learning export has been downloaded.')}catch(e){setError(e.message)}finally{setExporting(false)}};
 const metric=(row,key)=>Number(row?.[key]||0);
 const title=t=>t==='SYSTEM_DESIGN'?'System Design':t==='LLD'?'LLD':'DSA';
 const summary=data?.summary||{};
 return <div className="progress-page insights-page"><div className="progress-hero insights-hero"><div><div className="eyebrow"><span className="live-dot"/> YOUR PREPARATION, MEASURED</div><h1>Your learning progress</h1><p>Completion shows coverage. Ratings show only the sessions you actually scored.</p></div><button className="export-button" disabled={exporting} onClick={download}><Download size={15}/>{exporting?'Preparing…':'Export my data'}</button></div>
  <div className="insights-filters"><label>Track<select value={track} onChange={e=>{setTrack(e.target.value);setTopic('')}}><option value="ALL">All tracks</option><option value="DSA">DSA</option><option value="SYSTEM_DESIGN">System Design</option><option value="LLD">LLD</option></select></label><label>Topic<select value={topic} onChange={e=>setTopic(e.target.value)}><option value="">All topics</option>{topics.map(([slug,name])=><option key={slug} value={slug}>{name}</option>)}</select></label><span className="insight-scope">{track==='ALL'?'Ratings remain separate by track':`Showing ${title(track)}${topic?' topic':' performance'}`}</span></div>
  {error&&<div className="library-message">{error}</div>}{notice&&<div className="progress-message">{notice}</div>}{loading?<div className="library-empty">Gathering your learning history…</div>:data&&<><div className="insight-metrics"><article><small>STUDY ITEMS</small><b>{metric(summary,'activeItems').toLocaleString()}</b><span>in the selected catalogue</span></article><article><small>COMPLETED</small><b>{metric(summary,'completed').toLocaleString()}<i> / {metric(summary,'activeItems').toLocaleString()}</i></b><span>{coverage(100*metric(summary,'completed')/(metric(summary,'activeItems')||1))} coverage</span></article><article><small>DUE FOR REVIEW</small><b>{metric(summary,'dueItems')}</b><span>scheduled items due now</span></article><article><small>ACTIVE STREAK</small><b>{data.streakDays}<i> {data.streakDays===1?'day':'days'}</i></b><span>based on your timezone</span></article></div>
   {track!=='ALL'&&<div className="single-track-rating"><span>{track==='DSA'?'Average independence rating':'Average explanation confidence'}</span><b>{summary.averageRating===null?'—':Number(summary.averageRating||0).toFixed(1)} <i>/ 5</i></b><small>{ratingCount(summary)}</small></div>}
   <section className="insight-section"><div className="insight-section-head"><div><div className="eyebrow muted">TRACK BREAKDOWN</div><h2>Progress by track</h2></div><p>Average ratings use the latest completed attempt for each item.</p></div><div className="track-insight-list">{data.byTrack.map(row=>{const total=metric(row,'activeItems'),done=metric(row,'completed'),pct=total?done/total*100:0;return <article className="track-insight" key={row.track}><div className={`track-insight-icon ${row.track==='LLD'?'amber':row.track==='SYSTEM_DESIGN'?'blue':''}`}>{row.track==='DSA'?<Waypoints size={17}/>:row.track==='LLD'?<Layers3 size={17}/>:<Network size={17}/>}</div><div className="track-insight-name"><b>{title(row.track)}</b><span>{done.toLocaleString()} of {total.toLocaleString()} complete</span></div><div className="insight-progress"><div><span style={{width:`${pct}%`,minWidth:pct>0?3:0}}/></div><small>{coverage(pct)}</small></div><div className="track-insight-rating"><InsightRating row={row}/></div></article>})}</div></section>
   <section className="insight-section topic-insight-section"><div className="insight-section-head"><div><div className="eyebrow muted">TOPIC BREAKDOWN</div><h2>{topic?'Selected topic':'Progress by topic'}</h2></div><p>Select a topic to see your completed items and individual ratings.</p></div><div className="topic-insight-list">{data.byTopic.length?data.byTopic.map(row=>
    <TopicBreakdown key={row.track+'-'+row.topicSlug} row={row} trackName={title(row.track)} onOpen={onOpen}>
      <InsightRating row={row}/>
    </TopicBreakdown>):<div className="library-empty"><span>No topic activity is available for this selection yet.</span></div>}</div></section>
  </>}
  <p className="progress-footnote">DSA ratings measure how independently you solved a question. System Design and LLD ratings measure your confidence in explaining a design.</p>
 </div>;
}

function CatalogCorrections(){
 const [query,setQuery]=useState(''),[results,setResults]=useState([]),[selected,setSelected]=useState(null),[correctedTitle,setCorrectedTitle]=useState(''),[evidenceUrl,setEvidenceUrl]=useState(''),[reason,setReason]=useState(''),[history,setHistory]=useState([]),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const search=async event=>{event?.preventDefault();setLoading(true);setError('');try{setResults(await request(`/api/admin/catalog/corrections/search?q=${encodeURIComponent(query)}`));setSelected(null);setHistory([])}catch(e){setError(e.message)}finally{setLoading(false)}};
 const choose=async item=>{setSelected(item);setCorrectedTitle(item.title);setEvidenceUrl('');setReason('');setNotice('');setError('');try{setHistory(await request(`/api/admin/catalog/corrections/history?itemId=${item.id}`))}catch(e){setError(e.message)}};
 const submit=async event=>{event.preventDefault();if(!selected)return;setSaving(true);setError('');setNotice('');try{const result=await request('/api/admin/catalog/corrections',{method:'POST',body:{contentItemId:selected.id,correctedTitle,evidenceUrl,reason}});const updated={...selected,title:result.correctedTitle};setSelected(updated);setResults(rows=>rows.map(row=>row.id===selected.id?updated:row));setHistory(await request(`/api/admin/catalog/corrections/history?itemId=${selected.id}`));setNotice('Correction applied. The original source value remains in the record, with your evidence and reason attached.')}catch(e){setError(e.message)}finally{setSaving(false)}};
 const label=track=>track==='SYSTEM_DESIGN'?'System Design':track==='LLD'?'LLD':'DSA';
 return <div className="progress-page correction-page"><div className="progress-hero correction-hero"><div><div className="eyebrow"><span className="live-dot"/> CATALOGUE ADMIN</div><h1>Correct a catalogue title.</h1><p>Search for a question or design, then edit its display title. We keep the original title and a record of each change.</p></div><div className="review-orb"><FileText size={28}/></div></div>
  <form className="correction-search" onSubmit={search}><div className="library-search"><Search size={16}/><input aria-label="Search catalogue" placeholder="Search by title or source URL…" value={query} onChange={e=>setQuery(e.target.value)}/></div><button className="review-open" disabled={loading}>{loading?'Searching…':'Find item'} <ArrowRight size={14}/></button></form>
  {error&&<div className="library-message">{error}</div>}{notice&&<div className="progress-message">{notice}</div>}
  {results.length>0&&<div className="correction-results">{results.map(item=><button className={`correction-result ${selected?.id===item.id?'active':''}`} key={item.id} onClick={()=>choose(item)}><span>{label(item.track)}</span><b>{item.title}</b><small>{item.url}</small></button>)}</div>}
  {selected&&<div className="correction-editor"><div className="correction-current"><div><small>CURRENT DISPLAY TITLE</small><b>{selected.title}</b></div><a href={selected.url} target="_blank" rel="noreferrer">Open source item <ExternalLink size={13}/></a></div>
   <form className="correction-form" onSubmit={submit}><label>Corrected title<input required maxLength="300" value={correctedTitle} onChange={e=>setCorrectedTitle(e.target.value)} placeholder="Enter verified title"/></label><label>Evidence URL<input required type="url" value={evidenceUrl} onChange={e=>setEvidenceUrl(e.target.value)} placeholder="https://…"/></label><label className="correction-reason">Why is this correction needed?<textarea required minLength="8" maxLength="1000" value={reason} onChange={e=>setReason(e.target.value)} placeholder="Describe what the evidence confirms." rows="3"/></label><button className="packet-done" disabled={saving}>{saving?'Applying…':'Save correction'} <Check size={15}/></button></form>
   <section className="correction-history"><div className="eyebrow muted">CORRECTION HISTORY</div>{history.length?history.map(row=><article key={row.id}><div><small>{new Date(row.createdAt).toLocaleString()} · {row.actor}</small><span className={`correction-state ${row.status==='ACTIVE'?'active':''}`}>{row.status}</span></div><p><del>{row.previousValue}</del><ArrowRight size={13}/><b>{row.correctedValue}</b></p><a href={row.evidenceUrl} target="_blank" rel="noreferrer">Evidence <ExternalLink size={12}/></a><small className="correction-reason-note">{row.reason}</small></article>):<p>No corrections recorded for this item.</p>}</section>
  </div>}
 </div>;
}

function formatVideoBytes(bytes=0){if(bytes<1024)return `${bytes} B`;const units=['KB','MB','GB','TB'];let value=bytes/1024,index=0;while(value>=1024&&index<units.length-1){value/=1024;index++}return `${value.toFixed(value>=10?0:1)} ${units[index]}`}
function formatVideoDuration(seconds){if(!seconds)return '';const h=Math.floor(seconds/3600),m=Math.floor((seconds%3600)/60),s=Math.floor(seconds%60);return h?`${h}h ${m}m`:m?`${m}m ${s}s`:`${s}s`}
function videoTitleFromFilename(name){return name.replace(/\.(mp4|webm)$/i,'').replace(/[_]+/g,' ').trim().slice(0,200)}
function videoOrderFromFilename(name,fallback){const match=name.match(/^\s*\d+[._-](\d+)(?:\D|$)/);const order=match?Number(match[1]):fallback;return Number.isFinite(order)&&order>=0&&order<=100000?order:fallback}

function VideoLibrary({user,lectureId,setSelected}){
 const [videos,setVideos]=useState([]),[storage,setStorage]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[query,setQuery]=useState(''),[moduleFilter,setModuleFilter]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[notice,setNotice]=useState(''),[files,setFiles]=useState([]),[uploadingName,setUploadingName]=useState('');
 const [draft,setDraft]=useState({title:'',module:'',description:'',attribution:'',sortOrder:'0',publish:true,rightsConfirmed:false});
 const selected=videos.find(video=>String(video.id)===lectureId);
 const canManage=user?.role==='ADMIN';
 const refresh=async()=>{setLoading(true);setError('');try{const data=await request('/api/media/videos');setVideos(Array.isArray(data)?data:(data?.items||[]));setStorage(data?.storage||null)}catch(e){setError(e.message||'Could not load the video library.')}finally{setLoading(false)}};
 useEffect(()=>{refresh()},[]);
 const modules=[...new Set(videos.map(video=>video.module).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const visible=videos.filter(video=>{const text=`${video.title} ${video.module} ${video.description||''}`.toLowerCase();return(!query||text.includes(query.toLowerCase()))&&(!moduleFilter||video.module===moduleFilter)});

 const shareUrl=(()=>{if(typeof window==='undefined')return '';return new URL('/videos',window.location.origin).href})();
 const changeDraft=(key,value)=>setDraft(current=>({...current,[key]:value}));
 const selectedBytes=files.reduce((total,file)=>total+file.size,0);
 const upload=async event=>{event.preventDefault();if(!files.length){setError('Choose one or more MP4 or WebM lectures first.');return}if(!draft.module.trim()){setError('Enter the chapter name for these videos.');return}if(!draft.rightsConfirmed){setError('Confirm that you have permission to share these videos.');return}const invalid=files.filter(file=>!(/\.(mp4|webm)$/i.test(file.name))||file.size>8589934592);if(invalid.length){setError(`${invalid.length} selected file${invalid.length===1?' is':'s are'} unsupported or larger than 8 GB. Remove them and retry.`);return}const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});const ordered=[...files].sort((a,b)=>videoOrderFromFilename(a.name,Number.MAX_SAFE_INTEGER)-videoOrderFromFilename(b.name,Number.MAX_SAFE_INTEGER)||collator.compare(a.name,b.name));setBusy(true);setProgress(0);setError('');setNotice('');let completedBytes=0,uploaded=0,duplicates=0;const failed=[];try{for(let i=0;i<ordered.length;i++){const file=ordered[i];setUploadingName(`${file.name} · ${i+1} of ${ordered.length}`);const form=new FormData();form.append('file',file);form.append('title',ordered.length===1&&draft.title.trim()?draft.title.trim():videoTitleFromFilename(file.name));form.append('module',draft.module.trim());form.append('description',draft.description);form.append('attribution',draft.attribution);form.append('sortOrder',String(videoOrderFromFilename(file.name,Number(draft.sortOrder)+i)));form.append('publish',String(draft.publish));form.append('rightsConfirmed',String(draft.rightsConfirmed));try{await uploadRequest('/api/admin/media/videos',form,percent=>setProgress(Math.min(100,Math.round((completedBytes+file.size*percent/100)/Math.max(1,selectedBytes)*100))));uploaded++}catch(e){if(e.status===409)duplicates++;else failed.push(`${file.name}: ${e.message||'upload failed'}`)}completedBytes+=file.size;setProgress(Math.round(completedBytes/Math.max(1,selectedBytes)*100))}await refresh();setFiles([]);setUploadingName('');const input=document.getElementById('video-upload-files');if(input)input.value='';setDraft(current=>({...current,title:'',description:'',attribution:'',rightsConfirmed:false}));setNotice(`${uploaded} lecture${uploaded===1?'':'s'} added${duplicates?`; ${duplicates} duplicate${duplicates===1?' was':'s were'} skipped`:''}${failed.length?`; ${failed.length} failed`:''}.`);if(failed.length)setError(`Could not add: ${failed.slice(0,3).join(' · ')}${failed.length>3?' · See the remaining files and retry them':''}`)}finally{setBusy(false);setProgress(0)}};
 const setPublished=async video=>{setError('');setNotice('');try{await request(`/api/admin/media/videos/${video.id}/${video.status==='PUBLISHED'?'archive':'publish'}`,{method:'POST'});setNotice(video.status==='PUBLISHED'?'Lecture hidden from the video page.':'Lecture visible on the approved learners’ video page.');await refresh();if(selected?.id===video.id&&location.pathname==='/videos')setSelected(null)}catch(e){setError(e.message)}};
 return <div className="video-page">
  <header className="video-hero"><div className="video-hero-copy"><div className="eyebrow"><span className="live-dot"/>YOUR LEARNING LIBRARY · LLD VIDEOS</div><h1>LLD, explained on screen.</h1><p>Choose a chapter to start watching. Lecture access is tied to your account.</p><div className="video-hero-meta"><span><Film size={14}/>{videos.length} {videos.length===1?'lecture':'lectures'}</span><span><ShieldCheck size={14}/>Approved learners only</span></div></div><div className="video-hero-orb"><span className="video-orbit video-orbit-a"/><span className="video-orbit video-orbit-b"/><span className="video-orb-icon"><Play size={27} fill="currentColor"/></span></div></header>
  {canManage&&<div className="video-owner-bar"><div><span className="video-owner-icon"><HardDrive size={17}/></span><div><b>Windows SSD storage</b><small>{storage?`${formatVideoBytes(storage.usedBytes)} used · ${formatVideoBytes(storage.availableBytes)} free · ${formatVideoBytes(storage.maxFileBytes)} maximum per file`:'Media is saved on this laptop.'}</small></div></div>{shareUrl&&<a href={shareUrl} target="_blank" rel="noreferrer">Open lecture page <ExternalLink size={14}/></a>}</div>}
  {canManage&&<details className="video-upload-panel"><summary style={{cursor:"pointer"}}>Add chapter videos</summary><div className="video-section-title"><div><div className="eyebrow muted">OWNER TOOL · LOCAL SSD</div><h2>Add chapter videos</h2><p>Open PrepTrack in a browser on Windows, then upload one chapter per batch. Filenames supply lecture titles and numbered prefixes set the order. Files upload one at a time to this laptop.</p></div><span className="video-upload-mark"><Upload size={18}/></span></div>
   <form className="video-upload-form" onSubmit={upload}>
    <label>Title override (single file only)<input maxLength="200" value={draft.title} onChange={e=>changeDraft('title',e.target.value)} placeholder="Leave blank to use the file name"/></label>
    <label>Chapter name<input required maxLength="120" value={draft.module} onChange={e=>changeDraft('module',e.target.value)} placeholder="e.g. 01 · Object-oriented design"/></label>
    <label>Starting order<input type="number" min="0" max="100000" value={draft.sortOrder} onChange={e=>changeDraft('sortOrder',e.target.value)}/></label>
    <label>Attribution (optional)<input maxLength="500" value={draft.attribution} onChange={e=>changeDraft('attribution',e.target.value)} placeholder="Instructor or source credit"/></label>
    <label className="video-upload-wide">Short description<textarea maxLength="1200" rows="2" value={draft.description} onChange={e=>changeDraft('description',e.target.value)} placeholder="What will this lecture cover?"/></label>
    <label className="video-file-pick video-upload-wide"><span><Upload size={17}/><b>{files.length?`${files.length} video${files.length===1?'':'s'} selected`:'Choose videos from one chapter'}</b><small>{files.length?`${formatVideoBytes(selectedBytes)} total · names set titles and numbered filenames set order`: 'Select multiple MP4 or WebM files · up to 8 GB each'}</small></span><input id="video-upload-files" type="file" multiple accept="video/mp4,video/webm,.mp4,.webm" onChange={e=>setFiles(Array.from(e.target.files||[]))}/></label>
    {files.length>0&&<div className="video-selected-files video-upload-wide">{files.slice(0,4).map((file,index)=><span key={`${file.name}-${file.size}-${index}`}>{file.name}</span>)}{files.length>4&&<span>and {files.length-4} more</span>}</div>}
    <label className="video-check video-upload-wide"><input type="checkbox" checked={draft.rightsConfirmed} onChange={e=>changeDraft('rightsConfirmed',e.target.checked)}/><span>I own these videos or have permission to redistribute them.</span></label>
    <label className="video-check video-upload-wide"><input type="checkbox" checked={draft.publish} onChange={e=>changeDraft('publish',e.target.checked)}/><span>Show this lecture on the approved learners’ video page after upload.</span></label>
    {busy&&<div className="video-progress video-upload-wide"><div><span style={{width:`${progress}%`}}/></div><small>{uploadingName} · {progress}% total</small></div>}
    {error&&<div className="video-error video-upload-wide">{error}</div>}{notice&&<div className="video-notice video-upload-wide"><Check size={14}/>{notice}</div>}
    <button className="video-upload-submit video-upload-wide" disabled={busy||!draft.rightsConfirmed||!draft.module.trim()||!files.length}>{busy?'Adding videos…':'Add videos to library'} <ArrowRight size={15}/></button>
   </form>
  </details>}
  <div className="video-toolbar"><div className="library-search"><Search size={16}/><input aria-label="Search lectures" placeholder="Search lectures or topics…" value={query} onChange={e=>setQuery(e.target.value)}/></div><select aria-label="Filter by module" value={moduleFilter} onChange={e=>setModuleFilter(e.target.value)}><option value="">All modules</option>{modules.map(module=><option key={module}>{module}</option>)}</select><span>{visible.length} shown</span></div>
  {error&&!canManage&&<div className="video-error">{error}</div>}{notice&&!canManage&&<div className="video-notice"><Check size={14}/>{notice}</div>}
  {loading?<div className="video-empty">Loading lectures…</div>:visible.length===0?<div className="video-empty"><Film size={26}/><b>{videos.length?'No lectures match this search.':!canManage?'Lectures are being prepared.':'Your video library is ready.'}</b><span>{videos.length?'Try another title or module.':!canManage?'Published lessons will appear here.':'Choose an MP4 or WebM file above to add your first LLD lecture.'}</span></div>:<div className="video-grid">{visible.map((video,index)=><article className="video-card surface-action" onClick={e=>{if(!e.target.closest('button,a,details,input,select,textarea'))setSelected(video)}} key={video.id}>
   <button className="video-cover" onClick={()=>setSelected(video)} aria-label={`Play ${video.title}`}><span className="video-cover-glow"/><span className="video-card-index">{String(index+1).padStart(2,'0')}</span><span className="video-play"><Play size={20} fill="currentColor"/></span><span className="video-cover-module">{video.module}</span></button>
   <div className="video-card-content"><div className="video-card-meta"><span>{video.module}</span>{video.durationSeconds&&<span><Clock3 size={12}/>{formatVideoDuration(video.durationSeconds)}</span>}{video.status==='ARCHIVED'&&<i>Hidden from viewers</i>}</div><h2>{video.title}</h2><p>{video.description||'Open this lecture to watch and follow along.'}</p>{video.sourceAttribution&&<small className="video-attribution">{video.sourceAttribution}</small>}
    {canManage&&<div className="video-admin-actions"><span>{formatVideoBytes(video.byteSize||0)} · {video.fileName}</span><button onClick={()=>setPublished(video)}>{video.status==='PUBLISHED'?'Hide from viewers':'Show to approved learners'}</button></div>}
    <button className="video-watch" onClick={()=>setSelected(video)}>Watch lecture <ArrowRight size={14}/></button>
   </div></article>)}</div>}
  {selected&&<LecturePlayer lecture={selected} playlist={visible} select={setSelected}/>}
 </div>;
}

function App() {
  if(import.meta.env.VITE_PREPTRACK_ENTRY_ONLY==='true') return <Welcome/>;

  return <><PrepTrackApp/><ReleaseNotice/><SpeedCheck/></>;
}

// Never interrupt an attempt or replace a form while someone is typing.
function ReleaseNotice(){
 const [available,setAvailable]=useState(false);
 useEffect(()=>{
   const current=document.querySelector('script[type=module][src]')?.getAttribute('src');
   if(!current?.startsWith('/assets/'))return;
   let last=Date.now();
   async function check(){
     if(document.hidden||Date.now()-last<60000)return;
     last=Date.now();
     try{
       const response=await fetch('/',{cache:'no-store'});
       if(!response.ok)return;
       const page=new DOMParser().parseFromString(await response.text(),'text/html');
       const latest=page.querySelector('script[type=module][src]')?.getAttribute('src');
       if(latest?.startsWith('/assets/')&&latest!==current)setAvailable(true);
     }catch{/* Try again on the next visit. */}
   }
   const timer=setInterval(check,300000);
   document.addEventListener('visibilitychange',check);
   return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)};
 },[]);
 if(!available)return null;
 return <div className="update-notice" role="status">New version available
   <button onClick={()=>location.reload()}>Refresh</button>
   <button aria-label="Dismiss update" onClick={()=>setAvailable(false)}>×</button>
 </div>;

}

function PrepTrackApp() {
  const [session,setSession]=useState({loading:true,user:null,preview:false});
  const [difficulty,setDifficulty]=useState(false);

  useEffect(()=>{const expireSession=()=>setSession(s=>({...s,initialQuestions:null,user:null}));window.addEventListener('preptrack:session-expired',expireSession);return()=>window.removeEventListener('preptrack:session-expired',expireSession)},[]);
  const firstToken=React.useRef(null);
  useEffect(()=>{
    let active=true;
    request('/api/auth/session').then(({user,signupEnabled,csrf})=>{
      if(!active)return;
      firstToken.current=csrf;
      setDifficulty(!!user?.showDifficulty);
      setSession({loading:false,user,signupEnabled,preview:false});
    }).catch(()=>{if(active)setSession({loading:false,user:null,preview:true})});
    return ()=>{active=false};
  },[]);
  const takeToken=()=>{const token=firstToken.current;firstToken.current=null;return token};
  const signOut=async()=>{try{await request('/api/auth/logout',{method:'POST'})}finally{setSession(s=>({...s,user:null,initialQuestions:null}))}};
  const [savingDifficulty,setSavingDifficulty]=useState(false);
  const saveDifficulty=async value=>{if(savingDifficulty||!session.user)return;setSavingDifficulty(true);setDifficulty(value);try{const u=await request('/api/auth/preferences',{method:'POST',body:{showDifficulty:value,timezone:session.user.timezone||'Asia/Kolkata',theme:session.user.theme||'dark'}});setSession(s=>s.user?.id===u.id?{...s,user:u}:s);setDifficulty(u.showDifficulty)}catch(e){setDifficulty(!value);alert(e.message)}finally{setSavingDifficulty(false)}};
  if(session.loading)return <div className="auth-loading"><span className="brand-mark"><span/><span/><span/><span/></span><p>Preparing your workspace…</p></div>;
  return session.user?<Dashboard initialQuestions={session.initialQuestions} key={session.user.id} savingDifficulty={savingDifficulty} user={session.user} preview={session.preview} difficulty={difficulty} onDifficulty={saveDifficulty} onSignOut={signOut}/>:<AuthScreen takeToken={takeToken} openSignup={!!session.signupEnabled} preview={session.preview} onSignedIn={({firstQuestions:initialQuestions,...user})=>{setDifficulty(!!user.showDifficulty);setSession(s=>({...s,initialQuestions,user,preview:false}))}}/>;
}

function AuthScreen({preview,onSignedIn,openSignup,takeToken}) {
 const ownerSetup=new URLSearchParams(location.search).get('setup')==='owner';
 const [mode,setMode]=useState(ownerSetup?'owner':openSignup&&location.pathname==='/signup'?'signup':'login');
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[secret,setSecret]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [displayName,setName]=useState(''),[confirmation,setConfirmation]=useState('');
 const [sent,setSent]=useState(false),[code,setCode]=useState('');
 useEffect(()=>{finishTiming('Open')},[]);
 const loginPath=workspacePage(new URL(location.href))==='LLD video library'?'/api/auth/login':'/api/auth/login?start=true';
 async function submit(e){
  e.preventDefault();
  if(busy)return;
  setError('');
  if(mode==='signup'&&displayName.trim().length<2)return setError('Enter your name using at least two characters.');
  if(mode==='signup'&&confirmation!==password)return setError('The passwords do not match.');
  startTiming('Login');
  setBusy(true);
  try{
   const body={email:email.trim(),password};
   if(mode==='signup'&&!sent){
     await request('/api/auth/signup/code',{method:'POST',csrfToken:takeToken(),body:{email:body.email}});
     setSent(true);return;
   }
   const user=mode==='signup'?await request('/api/auth/signup',{method:'POST',body:{...body,displayName:displayName.trim(),code}})
     :mode==='owner'?await request('/api/auth/bootstrap',{method:'POST',headers:{'X-PrepTrack-Bootstrap':secret},body})
     :await request(loginPath,{method:'POST',csrfToken:takeToken(),body});
   if(location.pathname==='/signup'||ownerSetup)history.replaceState({},'','/');
   window.scrollTo(0,0);onSignedIn(user);
  }catch(err){
   setError(({400:'Check the form fields and try again.',401:'Check your email and password.',403:'Registration or session unavailable. Refresh the page.',409:'That email is already registered. Sign in instead.',422:'Invalid or expired code. Try again or request a new one.',429:mode==='signup'?'Too many requests or daily email limit reached. Try again later.':'Too many attempts. Try again in 15 minutes.',503:'Email verification is unavailable. Please try later.'})[err.status]||'Could not complete your request. Please try again.');
  }finally{setBusy(false)}
 }
 function change(target){
  setSent(false);setCode('');setConfirmation('');setMode(target);setPassword('');setError('');setSecret('');
  const path=target==='signup'?'/signup':reviewingLectures()?'/?review=lectures':location.pathname==='/signup'?'/':location.pathname+location.search;
  history.replaceState({},'',path);
 }
 return <LoginPanel {...{mode,change,email,setEmail,password,setPassword,secret,setSecret,openSignup,busy,error,preview,submit,displayName,setName,confirmation,setConfirmation,sent,setSent,code,setCode}}/>;
}

 createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
