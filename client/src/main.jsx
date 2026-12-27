import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip,CartesianGrid} from 'recharts';
import './styles.css';

const SLOTS=[['fasting','Morning (fasting)','☀'],['after_breakfast','After breakfast','◷'],['after_lunch','After lunch','◉'],['after_dinner','After dinner','☾']];
function trendSeries(report){
  const values=new Map(report.trend.map(r=>[r.date,r.average]));
  const start=new Date(report.monthToDate.start+'T00:00:00Z');
  const end=new Date(report.monthToDate.end+'T00:00:00Z');
  const result=[];
  for(let d=start;d<=end;d.setUTCDate(d.getUTCDate()+1)){
    const date=d.toISOString().slice(0,10);result.push({date,average:values.get(date)??null});
  }
  return result;
}
const label=(slot)=>SLOTS.find(s=>s[0]===slot)?.[1]??slot;
const today=()=>new Date().toISOString().slice(0,10);
const fmt=(date)=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
async function api(path,method='GET',body){
  const response=await fetch('/api'+path,{method,credentials:'same-origin',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  if(response.status===204)return null;
  const data=await response.json();
  if(!response.ok){const e=new Error(data.error??'Request failed.');e.status=response.status;throw e;}
  return data;
}
function Brand(){return <div className="brand"><span className="brandmark" aria-hidden="true">✳</span><div>Sweety<span>GLUCOSE JOURNAL</span></div></div>}
function Auth({onLogin}){
  const [signup,setSignup]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    try{const form=new FormData(e.target);const data=Object.fromEntries(form);const result=await api('/auth/'+(signup?'register':'login'),'POST',data);onLogin(result.user);}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <main className="auth-layout">
    <section className="auth-hero"><Brand/><div><span className="eyebrow">Your personal health journal</span><h1>A little clarity,<br/>every day.</h1><p>Record your glucose readings and understand your day-to-day patterns in one private journal.</p><div className="hero-art"><span>Morning</span><strong>118 <small>mg/dL</small></strong><div className="spark"><svg viewBox="0 0 300 70" role="img" aria-label="Illustrative glucose trend"><path d="M0 50 L42 33 L84 47 L125 20 L167 34 L208 14 L250 25 L300 7" fill="none" stroke="#9ce3c7" strokeWidth="3" strokeLinecap="round"/></svg></div><span>Illustrative reading · not medical advice</span></div></div><small>Designed for tracking, not diagnosis.</small></section>
    <section className="auth-card"><div className="eyebrow">WELCOME {signup?'TO SWEETY':'BACK'}</div><h2>{signup?'Create your account':'Sign in to your journal'}</h2><p>{signup?'Start your private glucose journal.':'Pick up right where you left off.'}</p><form onSubmit={submit}>
      {signup&&<label>Name<input name="name" autoComplete="name" required maxLength={100} placeholder="Your name"/></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com"/></label>
      <label>Password<input name="password" type="password" autoComplete={signup?'new-password':'current-password'} required minLength={signup?8:undefined} placeholder={signup?'At least 8 characters':'Your password'}/></label>
      {error&&<p className="error" role="alert">{error}</p>}
      <button className="primary wide" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Sign in'}</button>
      </form><p className="switch">{signup?'Already have an account?':'New to Sweety?'} <button className="textbutton" onClick={()=>{setSignup(!signup);setError('')}}>{signup?'Sign in':'Create account'}</button></p></section>
  </main>
}
function StatCard({title,report,selected}){
 return <article className="statcard"><div className="statheading"><span className="eyebrow">{title}</span><span className="badge">{selected?'Selected date':report.count+' readings'}</span></div><p className="range">{fmt(report.start)}{report.start!==report.end?' – '+fmt(report.end):''}</p>{report.count===0?<div className="nostat">No readings yet. Add one to see your summary.</div>:<><div className="average"><strong>{report.average.toFixed(1)}</strong><span>mg/dL <small>average</small></span></div><div className="statbottom"><span>Lowest <b>{report.lowest}</b></span><span>Highest <b>{report.highest}</b></span><span>Readings <b>{report.count}</b></span></div></>}</article>
}
function ReadingForm({date,editing,onCancel,onSaved,available}){
  const [readingDate,setReadingDate]=useState(editing?.date??date),[slot,setSlot]=useState(editing?.slot??available[0]??'fasting'),[value,setValue]=useState(editing?String(editing.value):''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();setError('');setBusy(true);
    try{if(value.trim()==='')throw new Error('Please enter a glucose value.');await api('/readings'+(editing?'/'+editing.id:''),editing?'PUT':'POST',{date:readingDate,slot,value:Number(value)});onSaved(readingDate,editing?'Reading updated.':'Reading added.');}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)onCancel()}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="form-title">
    <div className="modalheader"><div><span className="eyebrow">GLUCOSE LOG</span><h2 id="form-title">{editing?'Edit reading':'Add a reading'}</h2></div><button className="iconbutton" aria-label="Close form" onClick={onCancel} disabled={busy}>×</button></div>
    <form onSubmit={submit} noValidate>
     <label>Date<input autoFocus type="date" value={readingDate} onChange={e=>setReadingDate(e.target.value)} max={today()}/></label>
     <label>Time slot<select value={slot} onChange={e=>setSlot(e.target.value)}>{SLOTS.map(s=><option value={s[0]} key={s[0]}>{s[1]}</option>)}</select></label>
     <label>Glucose value (mg/dL)<input inputMode="numeric" type="number" min="40" max="600" step="1" value={value} onChange={e=>setValue(e.target.value)} placeholder="e.g. 120"/></label>
     <p className="hint">Enter a whole number from 40 to 600. One reading per time slot each day.</p>
     {error&&<p role="alert" className="error">{error}</p>}
     <div className="modalactions"><button type="button" className="secondary" onClick={onCancel} disabled={busy}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving…':editing?'Save changes':'Save reading'}</button></div>
    </form>
  </section></div>
}
function Dashboard({user,onLogout}){
  const [date,setDate]=useState(today()),[report,setReport]=useState(null),[history,setHistory]=useState(null),[page,setPage]=useState(1),[error,setError]=useState(''),[notice,setNotice]=useState(''),[editor,setEditor]=useState(null),[pendingDelete,setPendingDelete]=useState(null),[deleting,setDeleting]=useState(false),[version,setVersion]=useState(0),[section,setSection]=useState('overview');
  const refresh=()=>setVersion(v=>v+1);
  useEffect(()=>{let alive=true;setReport(null);setError('');api('/reports?date='+date).then(r=>alive&&setReport(r)).catch(e=>{if(alive){if(e.status===401)onLogout();else setError(e.message)}});return()=>{alive=false}},[date,version]);
  useEffect(()=>{let alive=true;setHistory(null);api('/readings?page='+page+'&limit=10').then(r=>{if(!alive)return;if(page>1&&!r.readings.length){setPage(page-1);return;}setHistory(r)}).catch(e=>alive&&setError(e.message));return()=>{alive=false}},[page,version]);
  async function logout(){try{await api('/auth/logout','POST',{});onLogout();}catch(e){setError(e.message)}}
  async function remove(){
    setDeleting(true);try{await api('/readings/'+pendingDelete.id,'DELETE');setPendingDelete(null);refresh();setNotice('Reading deleted.');}catch(e){setError(e.message);setPendingDelete(null);}finally{setDeleting(false);}
  }
  const readings=report?.dailyReadings??[],available=SLOTS.filter(s=>!readings.some(r=>r.slot===s[0])).map(s=>s[0]);
  function saved(newDate,message){setEditor(null);setDate(newDate);setPage(1);refresh();setNotice(message);}
  return <div className="shell">
    <aside className="sidebar"><Brand/><div className="navlabel">WORKSPACE</div><nav>
      <button className={section==='overview'?'nav active':'nav'} onClick={()=>setSection('overview')}><span>▦</span> Overview</button>
      <button className={section==='history'?'nav active':'nav'} onClick={()=>setSection('history')}><span>≡</span> Reading history</button></nav>
      <div className="sidefoot"><div className="sidehint">A moment for your health.<br/><span>Record regularly. Review patterns.</span></div><div className="profile"><div className="avatar">{user.name.charAt(0).toUpperCase()}</div><div><b>{user.name}</b><small>Private account</small></div></div><button className="nav" onClick={logout}>↪ Sign out</button></div>
    </aside>
    <main className="content"><header className="topbar"><div><span className="eyebrow">YOUR GLUCOSE JOURNAL</span><h1>{section==='overview'?'Your overview':'Reading history'}</h1><p>{section==='overview'?'Track your daily readings and see the bigger picture.':'Review and manage your recorded glucose readings.'}</p></div><button className="primary" onClick={()=>{setNotice('');setEditor({})}}>＋ Add reading</button></header>
    {error&&<p className="error" role="alert">{error} <button className="textbutton" onClick={refresh}>Retry</button></p>}{notice&&<p className="notice" role="status">{notice}<button className="textbutton" onClick={()=>setNotice('')}>Dismiss</button></p>}
    {section==='overview'?<>
      <div className="datebar"><div><span className="eyebrow">REPORT DATE</span><strong>{fmt(date)}</strong></div><label className="datefield">Select date<input aria-label="Select report date" type="date" max={today()} value={date} onChange={e=>{if(e.target.value&&e.target.value<=today())setDate(e.target.value)}}/></label><button className="secondary" onClick={()=>setDate(today())}>Today</button></div>
      {report?<><div className="stats"><StatCard title="Daily" report={report.daily} selected/><StatCard title="Month-to-date" report={report.monthToDate}/><StatCard title="Previous month" report={report.monthly}/></div>
      <div className="panels"><section className="panel daily"><div className="panelhead"><div><span className="eyebrow">SELECTED DATE · FOUR SLOTS</span><h2>Daily readings</h2></div><span className="count">{readings.length}/4 logged</span></div><div className="progress" aria-label={readings.length+' of four readings'}><div style={{width:readings.length*25+'%'}}/></div>
      <div className="slots">{SLOTS.map(([code,name,icon])=>{const r=readings.find(x=>x.slot===code);return <div className="slot" key={code}><span className="sloticon">{icon}</span><div className="slotname"><b>{name}</b><small>{r?'Recorded':'Not recorded'}</small></div>{r?<><span className="readingvalue">{r.value} <small>mg/dL</small></span><button className="iconbutton" aria-label={'Edit '+name} onClick={()=>setEditor(r)}>✎</button><button className="iconbutton danger" aria-label={'Delete '+name} onClick={()=>setPendingDelete(r)}>×</button></>:<button className="outline-small" onClick={()=>setEditor({slot:code,date})}>＋ Add</button>}</div>})}</div></section>
      <section className="panel chart"><div className="panelhead"><div><span className="eyebrow">MONTH-TO-DATE</span><h2>Average glucose trend</h2></div><span className="badge">mg/dL</span></div><p className="hint">Daily averages of recorded readings. Gaps indicate days without data.</p>{report.trend.length?<div className="chartarea"><ResponsiveContainer width="100%" height="100%"><LineChart data={trendSeries(report)}><CartesianGrid stroke="#e6e9e5" strokeDasharray="4 4" vertical={false}/><XAxis dataKey="date" tickFormatter={d=>d.slice(8)} tick={{fontSize:11,fill:'#687870'}}/><YAxis domain={['auto','auto']} tick={{fontSize:11,fill:'#687870'}} width={39}/><Tooltip labelFormatter={fmt} formatter={v=>[v.toFixed(1)+' mg/dL','Average']}/><Line type="monotone" dataKey="average" stroke="#287c62" strokeWidth={3} dot={{r:3,fill:'#287c62'}} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>:<div className="chartempty">Not enough readings to display a trend yet.</div>}</section></div>
      </>:<p className="loading">Loading report…</p>}</>:<section className="panel history"><div className="panelhead"><div><span className="eyebrow">ALL YOUR READINGS</span><h2>Reading log</h2></div><span className="badge">{history?.total??'…'} entries</span></div>{history?history.readings.length?<><div className="table-scroll"><table><thead><tr><th>Date</th><th>Time slot</th><th>Glucose (mg/dL)</th><th>Actions</th></tr></thead><tbody>{history.readings.map(r=><tr key={r.id}><td>{fmt(r.date)}</td><td>{label(r.slot)}</td><td><b>{r.value}</b></td><td><button className="textbutton" onClick={()=>setEditor(r)}>Edit</button> <button className="textbutton danger" onClick={()=>setPendingDelete(r)}>Delete</button></td></tr>)}</tbody></table></div><div className="pagination"><button className="secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {Math.max(1,Math.ceil(history.total/10))}</span><button className="secondary" disabled={page*10>=history.total} onClick={()=>setPage(p=>p+1)}>Next</button></div></>:<p className="nostat">No readings yet. Add a glucose reading to begin.</p>:<p className="loading">Loading history…</p>}</section>}
    <footer>For personal record-keeping only. This app does not provide medical advice.</footer></main>
    {editor!==null&&<ReadingForm key={editor.id??editor.slot??'new'} date={date} editing={editor.id?editor:null} available={editor.slot?[editor.slot]:available} onCancel={()=>setEditor(null)} onSaved={saved}/>}
    {pendingDelete&&<div className="overlay"><section className="modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">Delete this reading?</h2><p>{label(pendingDelete.slot)} · {fmt(pendingDelete.date)} · {pendingDelete.value} mg/dL</p><p className="hint">This cannot be undone.</p><div className="modalactions"><button className="secondary" onClick={()=>setPendingDelete(null)} disabled={deleting}>Cancel</button><button className="deletebutton" onClick={remove} disabled={deleting}>{deleting?'Deleting…':'Delete reading'}</button></div></section></div>}
  </div>
}
function App(){const[user,setUser]=useState(undefined);useEffect(()=>{api('/auth/me').then(r=>setUser(r.user)).catch(()=>setUser(null))},[]);if(user===undefined)return <div className="splash"><Brand/><p>Opening your journal…</p></div>;return user?<Dashboard user={user} onLogout={()=>setUser(null)}/>:<Auth onLogin={setUser}/>;}
createRoot(document.getElementById('root')).render(<App/>);
