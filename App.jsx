import React, { useEffect, useMemo, useState } from 'react'
import { supabase, isSupabaseConfigured } from './lib/supabase'
import { Leaf, LogIn, LogOut, Plus, Search, MapPin, HeartHandshake, UserRound, MessageCircle, X, Check, LoaderCircle, ShieldCheck, RefreshCw } from 'lucide-react'

const categories = ['Home repairs','Learning','Food support','Eco services','Errands','Other']

function App() {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [requests, setRequests] = useState([])
  const [helpers, setHelpers] = useState([])
  const [category, setCategory] = useState('All')
  const [query, setQuery] = useState('')
  const [authOpen, setAuthOpen] = useState(false)
  const [requestOpen, setRequestOpen] = useState(false)
  const [messageOpen, setMessageOpen] = useState(null)
  const [authMode, setAuthMode] = useState('signup')
  const [auth, setAuth] = useState({email:'',password:'',name:'',role:'member'})
  const [form, setForm] = useState({title:'',description:'',category:'Home repairs',area:''})
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState('requests')

  const flash = (s) => { setNotice(s); window.setTimeout(() => setNotice(''), 3500) }

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({data}) => setSession(data.session))
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session || !supabase) { setProfile(null); return }
    loadProfile()
  }, [session?.user?.id])

  useEffect(() => {
    if (!supabase) return
    loadPublicData()
    const channel = supabase.channel('public-changes')
      .on('postgres_changes',{event:'*',schema:'public',table:'help_requests'},loadPublicData)
      .on('postgres_changes',{event:'*',schema:'public',table:'profiles'},loadPublicData)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  async function loadProfile() {
    const {data,error} = await supabase.from('profiles').select('*').eq('id',session.user.id).maybeSingle()
    if (error) flash(error.message)
    setProfile(data)
  }

  async function loadPublicData() {
    const [r,h] = await Promise.all([
      supabase.from('help_requests').select('id,title,description,category,area,status,created_at,user_id').order('created_at',{ascending:false}).limit(60),
      supabase.from('profiles').select('id,full_name,role,area,bio').eq('role','helper').limit(60)
    ])
    if (!r.error) setRequests(r.data || [])
    if (!h.error) setHelpers(h.data || [])
  }

  async function submitAuth(e) {
    e.preventDefault(); setBusy(true)
    try {
      if (authMode === 'signup') {
        const {data,error} = await supabase.auth.signUp({email:auth.email,password:auth.password,options:{data:{full_name:auth.name,role:auth.role}}})
        if (error) throw error
        if (data.session) {
          const {error:pe} = await supabase.from('profiles').upsert({id:data.user.id,full_name:auth.name,role:auth.role})
          if (pe) throw pe
          flash('Account created. Welcome to Shristi 2.0!')
        } else flash('Check your email to confirm your account, then sign in.')
      } else {
        const {error} = await supabase.auth.signInWithPassword({email:auth.email,password:auth.password})
        if (error) throw error
        flash('Signed in successfully.')
      }
      setAuthOpen(false)
    } catch(e) { flash(e.message) } finally { setBusy(false) }
  }

  async function signOut() { await supabase.auth.signOut(); setProfile(null); flash('You are signed out.') }

  async function saveProfile(e) {
    e.preventDefault(); if (!session) return
    setBusy(true)
    const {error} = await supabase.from('profiles').upsert({id:session.user.id,full_name:profile?.full_name || auth.name || 'Community member',role:profile?.role || 'member',area:profile?.area || null,bio:profile?.bio || null})
    setBusy(false); if(error) flash(error.message); else flash('Profile saved.')
    loadProfile()
  }

  async function createRequest(e) {
    e.preventDefault()
    if (!session) { setAuthOpen(true); flash('Please sign in before posting a request.'); return }
    setBusy(true)
    const {error} = await supabase.from('help_requests').insert({...form,user_id:session.user.id,status:'open'})
    setBusy(false)
    if(error) flash(error.message)
    else { setRequestOpen(false); setForm({title:'',description:'',category:'Home repairs',area:''}); flash('Your request is now live.'); loadPublicData() }
  }

  async function changeStatus(id,status) {
    const {error} = await supabase.from('help_requests').update({status}).eq('id',id)
    if(error) flash(error.message); else { flash('Request updated.'); loadPublicData() }
  }

  async function openMessages(requestId) {
    if (!session) { setAuthOpen(true); return }
    setMessageOpen(requestId); setMessages([])
    const {data,error} = await supabase.from('messages').select('id,body,sender_id,created_at').eq('request_id',requestId).order('created_at')
    if(error) flash(error.message); else setMessages(data || [])
  }

  useEffect(() => {
    if (!messageOpen || !supabase) return
    const channel = supabase.channel('messages-'+messageOpen)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:`request_id=eq.${messageOpen}`}, payload => setMessages(prev => [...prev,payload.new]))
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [messageOpen])

  async function sendMessage(e) {
    e.preventDefault()
    if(!message.trim() || !messageOpen || !session) return
    const body = message.trim(); setMessage('')
    const {error} = await supabase.from('messages').insert({request_id:messageOpen,sender_id:session.user.id,body})
    if(error) flash(error.message)
  }

  const visibleRequests = useMemo(() => requests.filter(r =>
    (category === 'All' || r.category === category) &&
    `${r.title} ${r.description} ${r.area || ''}`.toLowerCase().includes(query.toLowerCase())
  ),[requests,category,query])

  if (!isSupabaseConfigured) return <div className="setup-page"><div className="setup-card"><div className="brand"><span className="brand-mark"><Leaf/></span><span>Shristi <b>2.0</b></span></div><h1>Your community app is ready for setup.</h1><p>Connect Supabase to activate accounts, profiles, real requests and live messaging.</p><ol><li>Create a Supabase project.</li><li>Open <code>Project Settings → API</code> and copy the Project URL and publishable/anon key.</li><li>Copy <code>.env.example</code> to <code>.env</code> and paste those two values.</li><li>Run the SQL in <code>supabase/schema.sql</code> in Supabase SQL Editor.</li><li>Restart the dev server using <code>npm run dev</code>.</li></ol><p className="warning"><ShieldCheck size={16}/> Never put a Supabase service-role key in this app or GitHub.</p><p>Full instructions are in README.md.</p></div></div>

  return <div className="app-shell">
    <div className="announcement"><span className="announce-dot"/> Small actions. Stronger communities. <a href="#requests">Discover local support</a></div>
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Leaf size={21}/></span><span>Shristi <span className="brand-light">2.0</span><i>.</i></span></a>
      <nav className="nav-links"><a href="#requests">Find help</a><a href="#helpers">Helpers</a><a href="#safety">Safety</a></nav>
      <div className="nav-actions">{session ? <><span className="signed-in"><UserRound size={15}/>{profile?.full_name || session.user.email}</span><button className="btn btn-outline" onClick={signOut}><LogOut size={15}/> Sign out</button></> : <button className="btn btn-dark" onClick={()=>setAuthOpen(true)}><LogIn size={16}/> Sign in</button>}</div>
    </header>
    <main>
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow">YOUR NEIGHBOURHOOD, CONNECTED</div><h1>Good things<br/>happen <em>locally.</em></h1><p className="hero-sub">Shristi 2.0 connects people who need a hand with neighbours who can help. Ask, offer and build a stronger community.</p>
          <div className="hero-search"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search requests or neighbourhoods"/><button onClick={()=>document.getElementById('requests')?.scrollIntoView({behavior:'smooth'})}>Explore</button></div>
          <div className="hero-proof"><span><strong>{requests.length}</strong> open community requests</span><span className="proof-divider"/><span><strong>{helpers.length}</strong> registered helpers</span></div>
          <div className="hero-buttons"><button className="btn btn-dark" onClick={()=>{if(!session)setAuthOpen(true);else setRequestOpen(true)}}><Plus size={16}/> Post a request</button><button className="btn btn-outline" onClick={()=>setTab('helpers')}>Offer help</button></div>
        </div>
        <div className="hero-visual"><div className="hero-art-card main-art"><div className="art-top"><span className="live-pill">COMMUNITY BOARD</span></div><div className="map-art"><div className="map-park"><Leaf size={30}/><span>GROW TOGETHER</span></div><div className="map-pin pin-a"><HeartHandshake/></div><div className="map-pin pin-b"><MapPin/></div><div className="you-pin"><span/><b>Local help</b></div></div><div className="art-bottom"><div><strong>{requests.length} requests</strong><span>shared by community</span></div><a href="#requests">View board →</a></div></div></div>
      </section>

      <section className="discover section-wrap" id="requests"><div className="section-heading"><div><div className="eyebrow">COMMUNITY BOARD</div><h2>Help starts <em>here.</em></h2></div><p>Browse real requests shared by signed-in community members.</p></div>
        <div className="category-row"><button className={category==='All'?'category active':'category'} onClick={()=>setCategory('All')}>All requests</button>{categories.map(c=><button key={c} className={category===c?'category active':'category'} onClick={()=>setCategory(c)}>{c}</button>)}</div>
        <div className="helper-toolbar"><span className="result-count">{visibleRequests.length} COMMUNITY REQUESTS</span><button className="sort-btn" onClick={loadPublicData}><RefreshCw size={14}/> Refresh</button></div>
        <div className="helper-grid">{visibleRequests.map(r=><article className="helper-card" key={r.id}><div className="helper-card-top"><span className="verified">{r.category}</span><span className="rating">{r.status}</span></div><h3>{r.title}</h3><p className="helper-role">{r.area || 'Area not shared'}</p><p className="helper-detail">{r.description}</p><div className="helper-meta"><span><MapPin size={13}/>{r.area || 'Neighbourhood not specified'}</span></div><button className="card-link" onClick={()=>openMessages(r.id)}><MessageCircle size={15}/> Message about request</button>{session?.user?.id===r.user_id && r.status==='open' && <button className="card-link" onClick={()=>changeStatus(r.id,'completed')}><Check size={15}/> Mark completed</button>}</article>)}{visibleRequests.length===0&&<div className="empty-state">No requests yet. Be the first to post one.</div>}</div>
      </section>

      <section className="discover section-wrap" id="helpers"><div className="section-heading"><div><div className="eyebrow">PEOPLE POWER</div><h2>Meet local <em>helpers.</em></h2></div><p>Community members who have opted in to offer support.</p></div><div className="helper-grid">{helpers.map(h=><article className="helper-card" key={h.id}><div className="helper-card-top"><div className="helper-avatar sage">{(h.full_name||'H').split(' ').map(x=>x[0]).join('').slice(0,2)}</div><span className="verified"><ShieldCheck size={13}/> Community profile</span></div><h3>{h.full_name || 'Community helper'}</h3><p className="helper-role">{h.area || 'Area not provided'}</p><p className="helper-detail">{h.bio || 'Available to support the neighbourhood.'}</p><span className="card-link">{h.role}</span></article>)}{helpers.length===0&&<p>No helpers have registered yet.</p>}</div></section>

      <section className="community-cta" id="safety"><div className="cta-leaf"><ShieldCheck size={38}/></div><div><div className="eyebrow">SAFETY FIRST</div><h2>Kindness with<br/><em>care and respect.</em></h2><p>Share only your general neighbourhood publicly. Do not post home addresses, phone numbers, passwords or sensitive information. Meet in public places and involve a trusted adult when appropriate.</p></div><button className="btn btn-dark" onClick={()=>setRequestOpen(true)}>Post a request <Plus size={16}/></button></section>
    </main>
    <footer className="footer"><a className="brand footer-brand" href="#"><span className="brand-mark"><Leaf/></span><span>Shristi <span className="brand-light">2.0</span></span></a><p>Good things happen locally.</p><span className="copyright">© 2026 Shristi 2.0. Created by Sanzy.</span></footer>

    {authOpen&&<div className="modal-backdrop"><div className="request-modal"><button className="modal-close" onClick={()=>setAuthOpen(false)}><X/></button><div className="modal-icon"><UserRound/></div><div className="eyebrow">JOIN THE COMMUNITY</div><h2>{authMode==='signup'?'Create your account':'Welcome back'}</h2><form onSubmit={submitAuth}>{authMode==='signup'&&<><label>Your name<input required value={auth.name} onChange={e=>setAuth({...auth,name:e.target.value})}/></label><label>How will you participate?<select value={auth.role} onChange={e=>setAuth({...auth,role:e.target.value})}><option value="member">I need / share help</option><option value="helper">I want to offer help</option></select></label></>}<label>Email<input type="email" required value={auth.email} onChange={e=>setAuth({...auth,email:e.target.value})}/></label><label>Password<input type="password" minLength="8" required value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})}/></label><button className="btn btn-dark submit-btn" disabled={busy}>{busy?<LoaderCircle/>:'Continue'}</button></form><p className="switch-auth">{authMode==='signup'?'Already registered?':'New to Shristi 2.0?'} <button onClick={()=>setAuthMode(authMode==='signup'?'login':'signup')}>{authMode==='signup'?'Sign in':'Create account'}</button></p></div></div>}
    {requestOpen&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setRequestOpen(false)}><div className="request-modal"><button className="modal-close" onClick={()=>setRequestOpen(false)}><X/></button><div className="modal-icon"><HeartHandshake/></div><div className="eyebrow">ASK YOUR COMMUNITY</div><h2>What do you <em>need?</em></h2><form onSubmit={createRequest}><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Request title<input required maxLength="90" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="A short description"/></label><label>Details<textarea required maxLength="1200" rows="3" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><label>Neighbourhood (no exact address)<input maxLength="100" value={form.area} onChange={e=>setForm({...form,area:e.target.value})} placeholder="e.g. Siliguri town centre"/></label><button className="btn btn-dark submit-btn" disabled={busy}>{busy?'Publishing…':'Publish request'}</button><small className="privacy-note"><ShieldCheck size={13}/> Your request is visible to the community. Keep personal details private.</small></form></div></div>}
    {messageOpen&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setMessageOpen(null)}><div className="request-modal chat-modal"><button className="modal-close" onClick={()=>setMessageOpen(null)}><X/></button><div className="eyebrow">REQUEST CONVERSATION</div><h2>Community <em>messages</em></h2><div className="message-list">{messages.map(m=><div className={m.sender_id===session?.user?.id?'message mine':'message'} key={m.id}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString()}</small></div>)}{messages.length===0&&<p>No messages yet. Start with a polite introduction.</p>}</div><form onSubmit={sendMessage}><label>Message<textarea rows="2" value={message} onChange={e=>setMessage(e.target.value)} maxLength="1000" required/></label><button className="btn btn-dark submit-btn">Send message</button></form></div></div>}
    {notice&&<div className="toast"><Check size={16}/>{notice}</div>}
  </div>
}
export default App
