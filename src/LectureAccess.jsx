import React, {useState, useEffect} from 'react';
import {request} from './api';
import './lecture-access.css';

const messages = {
  NONE: ['Request lecture access', 'The owner reviews access to the full LLD library. Your account email and ID will be shared with the owner through Resend.'],
  PENDING: ['Waiting for approval', 'Your request is saved. Check back here for the decision. You can keep practicing in the meantime.'],
  DENIED: ['Request declined', 'Contact the owner if you think this decision was a mistake.'],
  REVOKED: ['Lecture access removed', 'Contact the owner to discuss restoring access.']
};

export function LectureGate({user, children, onSignOut}) {
  const [state,setState]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  async function check(method='GET') {
    setBusy(true);
    setError('');
    setFeedback('Checking access…');
    try {
      const result=await request('/api/lectures/access',{method});
      if(result.status!=='APPROVED'&&!messages[result.status])throw new Error();
      setState(result.status);
      const time=new Date().toLocaleTimeString();
      setFeedback(method==='POST'?'Request received.':('Checked at '+time+' · '+(result.status==='PENDING'?'Still waiting for approval.':messages[result.status]?.[0]||'Approved')));
    }
    catch { setFeedback('');setError('Could not check lecture access. Try again.'); }
    finally { setBusy(false); }
  }
  useEffect(()=>{if(user.role!=='ADMIN') check()},[user.id]);
  if(user.role==='ADMIN') return <><ReviewRequests/>{children}</>;
  if(new URLSearchParams(location.search).get('review')==='lectures')return <section className="lecture-access">
    <h2>Administrator sign-in required</h2>
    <p>You’re signed in as {user.email}, a learner. Switch accounts to review lecture requests.</p>
    <button onClick={onSignOut}>Sign out and switch accounts</button>
  </section>;
  if(state==='APPROVED') return children;
  const [title,detail]=messages[state]||['Checking access…',''];
  return <section className="lecture-access">
    <small>LLD VIDEO LIBRARY</small><h2>{title}</h2>
    <p>{detail}</p>{state==='PENDING'&&<p>Account ID · {user.id}</p>}
    <p role="status">{feedback}</p>
    {error&&<p role="alert">{error}</p>}
    {state==='NONE'?<button disabled={busy} onClick={()=>check('POST')}>Request access</button>:
      <button disabled={busy} onClick={()=>check()}>{busy?'Checking…':'Check status'}</button>}
  </section>;
}

function ReviewRequests(){
  const [rows,setRows]=useState([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  function explain(e){
    if(e.status===404)return 'Connect to Tailscale and open the private review link in your email. Public signup cannot manage access.';
    if(e.status===403)return 'Administrator session could not be verified. Reload this page and sign in with the admin account.';
    if(e.status===409)return 'Another decision was already recorded. Refresh to see the latest status.';
    return e.message||'Could not reach PrepTrack. Please retry.';
  }
  async function refresh(message=''){
    setBusy(true);setNotice('Refreshing requests…');
    setError('');
    try {
      const result=await request('/api/admin/lectures');
      setRows(result);
      setNotice(message||('Updated at '+new Date().toLocaleTimeString()+(result.length?'':' · No requests yet.')));
    } catch(e) { setNotice(message);setError(explain(e)); }
    finally {setBusy(false)}
  }
  useEffect(()=>{refresh()},[]);
  async function decide(row,decision){
    const action={APPROVED:'Grant full lecture access to',DENIED:'Decline the request from',REVOKED:'Revoke lecture access for'}[decision];
    if(!window.confirm(action+' '+row.email+'?')) return;
    setBusy(true);setError('');setNotice('Saving decision…');
    try {
      await request('/api/admin/lectures/'+row.id+'/'+decision,{method:'POST'});
      await refresh(row.email+' · '+decision.toLowerCase());
    } catch(e) {setNotice('');setError(explain(e));}
    finally { setBusy(false); }
  }
  return <section className="lecture-access">
    <small>ADMIN · {rows.filter(r=>r.status==='PENDING').length} PENDING</small>
    <h2>Lecture requests</h2>
    <p>Check the learner’s identity before granting access to all published lectures.</p>
    <button disabled={busy} onClick={()=>refresh()}>Refresh</button>
    <p role="status">{notice}</p>
    {error&&<p role="alert">{error}</p>}
    {rows.map(row=><div className="lecture-row" key={row.id}>
      <div><strong>{row.email}</strong><p>{row.emailVerified?'Email verified':'Unverified'} · {row.status} · {new Date(row.requestedAt).toLocaleDateString()}
      {row.status==='PENDING'&&(row.notified?' · Email accepted by Resend':' · Notification queued')}</p><small>{row.id}</small></div>
      {row.status==='PENDING'&&<><button disabled={busy} onClick={()=>decide(row,'APPROVED')}>Approve</button>
      <button disabled={busy} onClick={()=>decide(row,'DENIED')}>Decline</button></>}
      {row.status==='APPROVED'&&<button disabled={busy} onClick={()=>decide(row,'REVOKED')}>Revoke</button>}
    </div>)}
  </section>;
}
