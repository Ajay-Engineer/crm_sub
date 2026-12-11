import React, { useState, useEffect, useRef, useMemo } from 'react';
import suburbLogo from './assets/suburb-logo.gif';
import SignIn from './pages/SignIn.jsx';
import { api, clearTokens, onAuthLost, isSignedIn, hasRefreshToken, setUserSession, getUserSession } from './lib/api.js';
import { loadWorkspace, pingApi } from './lib/live.js';
import { adaptUser, adaptTask } from './lib/adapt.js';
import { AGENTS, CALLS, CONVOS, ENGAGEMENTS, I, NOTIFS, TASKS, ToastCtx, ViewCtx, hrs, setConsentOverride } from './data/seed.js';
import { GROUPS, PAGES, USER_GROUPS, effectivePerms } from './lib/permissions.js';
import { DevicePreview, GlobalSearch, ToastHost, useViewport } from './components/chrome.jsx';
import { COST_MODEL } from './lib/revenue.js';
import { buildContacts } from './lib/contacts.js';
import { Inbox } from './pages/Inbox.jsx';
import { Avatar, Icon } from './components/ui.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { MyDay } from './pages/MyDay.jsx';
import { LeadDetail } from './pages/LeadDetail.jsx';
import { Duplicates } from './pages/Duplicates.jsx';
import { ImportData } from './pages/ImportData.jsx';
import { Pipeline } from './pages/Pipeline.jsx';
import { Contacts } from './pages/Contacts.jsx';
import { Revenue } from './pages/Revenue.jsx';
import { Backups } from './pages/Backups.jsx';
import { Reports } from './pages/Reports.jsx';
import { ReportBuilder } from './pages/ReportBuilder.jsx';
import { FormAdmin } from './pages/FormAdmin.jsx';
import { Templates } from './pages/Templates.jsx';
import { Privacy } from './pages/Privacy.jsx';
import { AuditTrail } from './pages/AuditTrail.jsx';
import { AccessControl } from './pages/AccessControl.jsx';
import { Settings } from './pages/Settings.jsx';
import { BookModal, CallModal, MessageModal, TaskModal } from './components/modals.jsx';


function parseHashRoute() {
  if (typeof window === 'undefined') return { route: 'dashboard', activeId: 'c1' };
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return { route: 'dashboard', activeId: 'c1' };
  const parts = raw.split('/');
  const route = parts[0] || 'dashboard';
  const activeId = parts[1] || 'c1';
  return { route, activeId };
}


/* Shell */
function Workspace({ live, session, onSignOut }) {
  const isSample = !!session?.sample;
  const initialHash = parseHashRoute();
  const [route, setRouteState] = useState(initialHash.route);

  // Live records when signed in, seeded records ONLY in sample mode.
  const [convos, setConvos] = useState(live ? live.convos : (isSample ? CONVOS : []));
  const [activeId, setActiveIdState] = useState(initialHash.activeId);
  const [toasts, setToasts] = useState([]);
  const [groups, setGroups] = useState(live && live.groups && live.groups.length ? live.groups : GROUPS);
  const [userGroups, setUserGroups] = useState(USER_GROUPS);
  const initialMeId = session?.me?.user?._id || session?.user?.id || session?.user?._id || session?.me?.user?.id || 'a1';
  const [meId, setMeId] = useState(initialMeId);
  const [preview, setPreview] = useState(null);
  const vp = useViewport(preview);
  const isMobile = vp.dev==='mobile';
  const isTablet = vp.dev==='tablet';
  const [menuOpen, setMenuOpen] = useState(false);
  const [booking, setBooking] = useState(null);
  const [messaging, setMessaging] = useState(null);
  const [callFor, setCallFor] = useState(null);
  const [costRate, setCostRate] = useState(String(COST_MODEL.agentCostPerHour));
  const [npsCfg, setNpsCfg] = useState({ on:true, days:'14',
    q:'How likely are you to recommend Suburb Experts to a friend or colleague? 0 is not at all likely, 10 is extremely likely.' });
  const [taskFor, setTaskFor] = useState(null);
  const [notifs, setNotifs] = useState(isSample ? NOTIFS : []);
  const [tasks, setTasks]   = useState(live ? live.tasks : (isSample ? TASKS : []));
  const [calls, setCalls]   = useState(isSample ? CALLS : []);
  const [eng, setEng]       = useState(live ? live.engagements : (isSample ? ENGAGEMENTS : []));

  // Sync live props whenever live dataset changes or loads from API
  useEffect(() => {
    if (live && !isSample) {
      setConvos(live.convos || []);
      setTasks(live.tasks || []);
      if (live.engagements) setEng(live.engagements);
      if (live.groups && live.groups.length) setGroups(live.groups);
      if (live.audit) setAuditExtra(live.audit);
    }
  }, [live, isSample]);

  // Real-time automatic background polling every 10s for incoming Meta leads
  useEffect(() => {
    if (isSample) return;
    const interval = setInterval(async () => {
      try {
        const fresh = await loadWorkspace();
        if (fresh && fresh.convos) {
          setConvos(fresh.convos);
          if (fresh.tasks) setTasks(fresh.tasks);
          if (fresh.engagements) setEng(fresh.engagements);
        }
      } catch (e) {
        // quiet background refresh
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [isSample]);
  const updateEng = (id,patch)=>{ setEng(e=>e.map(x=>x.id===id?{...x,...patch}:x));
    logAudit('Write','Updated engagement', Object.keys(patch).join(', ')); };
  const [notes, setNotes]   = useState([{ id:'n1', rec:'c1', by:'a1', at:'3h ago',
    body:'Pre-approved with CBA to $720K. Wants to stay near her parents in Seven Hills.' }]);
  const [consent, setConsent] = useState({});   // overrides on top of the seeded register
  const [auditExtra, setAuditExtra] = useState(live ? live.audit : []);

  const addTask = async (rec, title, due) => {
    const tempId = 't' + Date.now();
    const newTask = { id: tempId, rec, title, due, overdue: false, done: false, who: meId };
    setTasks(t => [...t, newTask]);
    logAudit('Write', 'Created task', title);

    if (!isSample) {
      try {
        let dueAtIso = undefined;
        if (due === 'Tomorrow') dueAtIso = new Date(Date.now() + 86400000).toISOString();
        else if (due === 'Today') dueAtIso = new Date().toISOString();

        const created = await api.addTask({
          title,
          dueAt: dueAtIso,
          contact: (rec && rec.match(/^[0-9a-fA-F]{24}$/)) ? rec : undefined,
          assignee: (meId && meId.match(/^[0-9a-fA-F]{24}$/)) ? meId : undefined
        });

        if (created) {
          const realTask = adaptTask(created);
          setTasks(t => t.map(x => x.id === tempId ? realTask : x));
        }
      } catch (err) {
        console.error('Error saving task to DB:', err);
      }
    }
  };

  const toggleTask = async (id) => {
    let newDone = true;
    setTasks(t => t.map(x => {
      if (x.id === id) {
        newDone = !x.done;
        return { ...x, done: newDone };
      }
      return x;
    }));

    if (!isSample && id && id.match(/^[0-9a-fA-F]{24}$/)) {
      try {
        await api.updateTask(id, { done: newDone });
      } catch (err) {
        console.error('Error updating task in DB:', err);
      }
    }
  };
  const addCall = (rec, dir, mins, note) => {
    setCalls(c=>[{ id:'k'+Date.now(), rec, dir, mins, at:'just now', who:meId, note }, ...c]);
    logAudit('Write','Logged call', dir+' '+mins+' min');
  };
  const addNote = (rec, body) => {
    setNotes(n=>[{ id:'n'+Date.now(), rec, by:meId, at:'just now', body }, ...n]);
    logAudit('Write','Added note', body.slice(0,40));
  };
  const logLost = (id, reason) => {
    logAudit('Write','Marked lead Lost', reason);
    toast('Lead marked Lost', 'Reason recorded: '+reason+'. This is what makes the lost-reason report useful.');
  };
  const setConsentState = (ids, state) => {
    setConsent(c=>{ const n={...c}; ids.forEach(i=>n[i]=state); return n; });
    logAudit('Write','Recorded opt-out', ids.length+' contact'+(ids.length===1?'':'s'));
  };
  function logAudit(type, act, det){
    setAuditExtra(a=>[{ who:meId, act, type, det, at:'just now', flag:type==='Export' }, ...a]);
  }
  const [bellOpen, setBellOpen] = useState(false);
  const searchRef = useRef(null);

  const contactForMessage = id => {
    const c = convos.find(x=>x.id===id);
    if (c) return c;
    const r = buildContacts(convos).find(x=>x.id===id);
    // leads without a thread have no open window, so they are template-only
    return r ? { ...r, expires: Date.now()-1, msgs:[] } : null;
  };

  const sendFromCrm = async (id, data, isTpl) => {
    const isObj = data && typeof data === 'object';
    const text = isObj && data.text ? data.text : (typeof data === 'string' ? data : '');
    const templateName = isObj && data.templateName ? data.templateName : (isTpl ? data : null);
    const variables = isObj && data.variables ? data.variables : [];
      try { const payload = isTpl ? { templateName, variables, body: text } : { body: text }; await api.send(id, payload); } catch (err) { console.error('sendFromCrm error:', err); }
    const msg = { d:'out', t:text, at:Date.now(), status:'sent', tpl:isTpl };
    setConvos(prev => {
      if (prev.some(c=>c.id===id)) {
        return prev.map(c=>c.id!==id ? c : { ...c, last:body, msgs:[...c.msgs, msg] });
      }
      // No thread existed. Create one rather than losing the message.
      const r = buildContacts(prev).find(x=>x.id===id);
      if (!r) return prev;
      return [...prev, { id:r.id, name:r.name, phone:r.phone, channel:r.channel||'whatsapp',
        persona:r.persona, score:r.score, stage:r.stage, agent:r.agent, unread:0,
        expires:Date.now()+hrs(24), suburb:r.suburb, budget:r.budget,
        timeline:'Not set', finance:'Not set', source:r.source||'Not set',
        campaign:'Not set', last:body, msgs:[msg] }];
    });
  };

  setConsentOverride(consent);
  const agentsList = (live && live.agents && live.agents.length) ? live.agents : AGENTS;

  const effectiveUserGroups = useMemo(() => {
    if (live && live.agents && live.agents.length) {
      const map = { ...userGroups };
      for (const a of live.agents) {
        const id = a.id || a._id;
        if (id) map[id] = a.groups || ['g2'];
      }
      return map;
    }
    return userGroups;
  }, [live, userGroups]);

  const sessionUser = session?.me?.user || session?.user;
  const sessionUserId = sessionUser?.id || sessionUser?._id;
  const activeMeId = (meId === 'a1' && sessionUserId) ? sessionUserId : meId;
  const isSessionMe = sessionUser && (activeMeId === sessionUserId || !sessionUserId);

  const me = isSessionMe
    ? sessionUser
    : (agentsList.find(a => a.id === activeMeId || a._id === activeMeId) || { name: sessionUser?.name || 'User', id: activeMeId });

  const meGroups = isSessionMe
    ? (Array.isArray(sessionUser?.groups) ? sessionUser.groups : (session?.me?.isAdmin ? ['g1'] : []))
    : (effectiveUserGroups[activeMeId] || []);

  const isAdmin = (session?.me?.isAdmin ?? false) || meGroups.includes('g1') || meGroups.includes('Administrators');

  const perms = isAdmin
    ? PAGES.reduce((a, p) => { a[p.key] = 'edit'; return a; }, {})
    : (meGroups.length === 0
        ? { dashboard: 'view' }
        : effectivePerms(activeMeId, groups, effectiveUserGroups));

  const can = key => {
    if (isAdmin || perms === '*') return true;
    if (key === 'lead') return !!perms.pipeline || !!perms.contacts;
    return !!perms[key];
  };

  const toast = (title, body) => {
    const id = Date.now()+Math.random();
    setToasts(t=>[...t, { id, title, body }]);
    setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)), 4000);
  };

  const syncHash = (r, id) => {
    if (typeof window !== 'undefined') {
      const targetHash = id && (r === 'inbox' || r === 'lead') ? `/${r}/${id}` : `/${r}`;
      if (window.location.hash !== `#${targetHash}`) {
        window.location.hash = targetHash;
      }
    }
  };

  const setRoute = (r) => {
    setRouteState(r);
    syncHash(r, activeId);
  };

  const setActiveId = (id) => {
    setActiveIdState(id);
    syncHash(route, id);
  };

  const go = (r, id) => {
    setRouteState(r);
    const targetId = id || activeId;
    if (id) setActiveIdState(id);
    syncHash(r, targetId);
    if (id && r === 'inbox' && !convos.some(c => (c.id === id || c._id === id))) {
      toast('No message thread yet',
        'This lead has not messaged on any channel, so there is nothing to open in the Inbox. Open their record instead.');
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      const { route: r, activeId: id } = parseHashRoute();
      setRouteState(r);
      if (id) setActiveIdState(id);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const unread = convos.reduce((n,c)=>n + (c.unread>0?1:0), 0);

  useEffect(()=>{
    const onKey = e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k') {
        e.preventDefault();
        if (searchRef.current) searchRef.current.focus();
        return;
      }
      if (typing) return;
      if (e.key==='?') { toast('Keyboard shortcuts',
        'Ctrl+K search | j and k move between conversations | g then i inbox | g then p pipeline | g then r reports'); return; }
      if (route==='inbox' && (e.key==='j'||e.key==='k')) {
        e.preventDefault();
        const ids = convos.map(c=>c.id);
        const i = ids.indexOf(activeId);
        const next = e.key==='j' ? Math.min(i+1, ids.length-1) : Math.max(i-1, 0);
        setActiveId(ids[next]);
        setConvos(p=>p.map(x=>x.id===ids[next]?{...x,unread:0}:x));
      }
      if (e.key==='g') {
        const second = ev => {
          if (ev.key==='i') setRoute('inbox');
          if (ev.key==='p') setRoute('pipeline');
          if (ev.key==='r') setRoute('reports');
          window.removeEventListener('keydown', second);
        };
        window.addEventListener('keydown', second);
        setTimeout(()=>window.removeEventListener('keydown', second), 1200);
      }
    };
    window.addEventListener('keydown', onKey);
    return ()=>window.removeEventListener('keydown', onKey);
  },[route, activeId, convos]);

  const ICONS = { dashboard:I.home, myday:I.check, inbox:I.inbox, pipeline:I.board,
                  contacts:I.users, duplicates:I.alert, revenue:I.arrowUp, reports:I.chart, builder:I.board, bot:I.file,
                  templates:I.note, privacy:I.lock, audit:I.clock, access:I.users,
                  import:I.arrowDown, settings:I.gear };
  const NAV = PAGES.filter(p=>can(p.key)).map(p=>({
    key:p.key, label:p.label, icon:ICONS[p.key],
    badge: p.key==='inbox' ? unread : 0,
    ro: perms[p.key]==='view'
  }));

  // If the current user loses access to the page they are on, send them somewhere they can reach.
  // Redirect only when the user changes, not on every render, so the explanatory
  // screen is actually reachable when someone follows a stale link.
  useEffect(()=>{
    if (!can(route)) setRoute(NAV.length ? NAV[0].key : 'dashboard');
  },[meId, groups, userGroups]);

  /**
   * The device preview, fixed.
   *
   * Every responsive class in this application is now a container query rather
   * than a viewport query, and the element below is the container. Constraining
   * its width therefore changes the layout for real: the CSS and the JavaScript
   * branches now agree, where before the preview moved only the JavaScript and
   * Tailwind kept reading the browser window.
   *
   * With no preview selected the container is full width, so it behaves exactly
   * as a viewport query would.
   */
  const frame = preview
    ? { width: preview + 'px', margin: '0 auto',
        boxShadow: '0 0 0 1px #D3D1CC, 0 10px 40px rgba(0,0,0,.12)' }
    : null;

  return (
    <ToastCtx.Provider value={toast}>
    <ViewCtx.Provider value={vp}>
    {preview && (
      <p className="fixed top-0 left-0 right-0 z-[60] text-center text-[10px] font-semibold
                    text-white bg-se-primary py-0.5">
        Previewing at {preview}px. Layout, not just behaviour, now matches a real device.
      </p>
    )}
    <div className="@container h-screen flex flex-col overflow-hidden bg-app-surface" style={frame}>
      {/* TOP BAR */}
      <header className="h-14 bg-se-primary border-b-2 border-se-gold flex items-center px-3 @md:px-4 gap-3 @md:gap-6 shrink-0">
        {isMobile && (
          <button onClick={()=>setMenuOpen(o=>!o)} aria-label="Menu"
            className="w-9 h-9 rounded-md grid place-items-center text-white/80 hover:bg-white/10 focus-se shrink-0">
            <Icon d="M3 6h18M3 12h18M3 18h18" cls="w-5 h-5"/>
          </button>
        )}
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={suburbLogo}
            alt="Suburb Experts Logo"
            className="w-9 h-9 object-contain rounded shrink-0"
            style={{ filter: 'url(#remove-white-bg)' }}
          />
          {!isMobile && (
            <div className="leading-tight">
              <p className="text-white font-semibold text-sm">Suburb Experts</p>
              <p className="text-white/80 text-[10px]">CRM</p>
            </div>
          )}
        </div>

        <GlobalSearch convos={convos} go={go} inputRef={searchRef}/>

        <div className="ml-auto flex items-center gap-3">
          <div className="relative">
            <button onClick={()=>setBellOpen(o=>!o)} aria-label="Notifications"
              className="relative w-8 h-8 rounded-md grid place-items-center text-white/70 hover:bg-white/10 focus-se">
              <Icon d={I.alert} cls="w-4 h-4"/>
              {notifs.filter(n=>n.unread).length>0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-se-primary text-white text-[9px] font-bold w-4 h-4 rounded-full grid place-items-center">
                  {notifs.filter(n=>n.unread).length}
                </span>
              )}
            </button>
            {bellOpen && (
              <div className="absolute right-0 top-10 w-80 bg-app-surface border border-line rounded-lg shadow-lg overflow-hidden z-50">
                <div className="px-3 py-2 border-b border-line flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink">Notifications</span>
                  <button onClick={()=>setNotifs(ns=>ns.map(n=>({...n,unread:false})))}
                    className="text-[11px] font-semibold text-se-primary focus-se">Mark all read</button>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifs.map(n=>(
                    <button key={n.id}
                      onClick={()=>{ setNotifs(ns=>ns.map(x=>x.id===n.id?{...x,unread:false}:x));
                                     setBellOpen(false); go('lead', n.rec); }}
                      className={`w-full text-left px-3 py-2.5 border-b border-line last:border-0 hover:bg-app-sunken focus-se
                        ${n.unread?'bg-se-soft':''}`}>
                      <div className="flex items-start gap-2">
                        {n.unread && <span className="w-1.5 h-1.5 rounded-full bg-se-primary mt-1.5 shrink-0"/>}
                        <div className={n.unread?'':'pl-3.5'}>
                          <p className="text-xs font-semibold text-ink">{n.kind}</p>
                          <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">{n.body}</p>
                          <p className="text-[10px] text-ink-subtle mt-0.5">{n.at}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          {/* Always visible: previewing Mobile must not hide the way back to Desktop. */}
          <DevicePreview preview={preview} setPreview={setPreview}/>
          <div className="flex items-center gap-1.5">
            {!isMobile && <span className="text-[10px] text-white/40 uppercase tracking-wide">View as</span>}
            <select value={meId} onChange={e=>setMeId(e.target.value)} aria-label="View as user"
              className="bg-white/10 border border-white/10 rounded-md h-7 px-2 text-xs text-white outline-none focus:border-se-gold max-w-[7.5rem]">
              {agentsList.map(a=><option key={a.id||a._id} value={a.id||a._id} className="text-ink">{a.name}</option>)}
            </select>
          </div>
          {!isMobile && (
            <div className="flex items-center gap-2 pl-3 border-l border-white/10">
              <Avatar name={me?.name || 'User'} size="sm"/>
              <div className="leading-tight">
                <p className="text-white text-xs font-semibold">{me?.name || 'User'}</p>
                <p className="text-white/80 text-[10px]">
                  {isAdmin ? 'Administrator' : 'Standard user'}
                </p>
              </div>
              {onSignOut && (
                <button onClick={onSignOut} title="Sign out"
                  className="ml-2 px-2.5 py-1 bg-se-dark hover:bg-black/40 text-white text-xs rounded-md font-semibold border border-white/20 transition-colors focus-se">
                  Sign out
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* RAIL: hidden on mobile, replaced by a drawer and a bottom bar */}
        <nav className={`${isMobile?'hidden':'flex'} w-16 bg-app-surface border-r border-line flex-col items-center py-3 gap-1 shrink-0 overflow-y-auto`}>
          {NAV.map(n=>(
            <button key={n.key} onClick={()=>setRoute(n.key)} title={n.label}
              className={`relative w-11 h-11 rounded-lg grid place-items-center transition-colors focus-se
                ${route===n.key ? 'bg-se-soft text-se-primary' : 'text-ink-subtle hover:bg-app-sunken hover:text-ink'}`}>
              <Icon d={n.icon} cls="w-5 h-5"/>
              {n.badge > 0 && (
                <span className="absolute top-1 right-1 bg-se-primary text-white text-[9px] font-bold w-4 h-4 rounded-full grid place-items-center">
                  {n.badge}
                </span>
              )}
              {n.ro && <span className="absolute bottom-0.5 right-1.5 w-1 h-1 rounded-full bg-se-gold" title="View only"/>}
            </button>
          ))}
        </nav>

        {/* CONTENT */}
        <main className="flex-1 overflow-hidden">
          {!can(route) ? (
            <div className="h-full grid place-items-center p-8">
              <div className="max-w-md text-center">
                <Icon d={I.lock} cls="w-8 h-8 text-ink-subtle mx-auto"/>
                <p className="font-semibold text-ink mt-3">You do not have access to this page</p>
                <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                  {me?.name || 'User'} is not in a group that includes {(PAGES.find(p=>p.key===route)||{}).label || route}.
                  An administrator can change this in Access control.
                </p>
              </div>
            </div>
          ) : <>
          {route==='dashboard' && <Dashboard convos={convos} go={go} who={(me?.name || 'there').split(' ')[0]} meId={meId} agents={agentsList}/>}
          {route==='myday'     && <MyDay convos={convos} go={go} tasks={tasks}
                                    onToggleTask={toggleTask} onAdd={()=>setTaskFor({})} meId={meId}/>}
          {route==='lead'      && <LeadDetail convos={convos} recordId={activeId} go={go}
                                    onBook={l=>setBooking(l)} onMessage={id=>setMessaging(contactForMessage(id))}
                                    onCall={l=>setCallFor(l)} onTask={l=>setTaskFor(l)}
                                    tasks={tasks} calls={calls} onToggleTask={toggleTask}
                                    notes={notes} onNote={addNote} eng={eng} onEng={updateEng}
                                    costRate={Number(costRate)||95} canEdit={perms.pipeline==='edit'||isAdmin}/>}
          {route==='duplicates'&& <Duplicates convos={convos}/>}
          {route==='import'    && <ImportData/>}
          {route==='inbox'     && <Inbox convos={convos} setConvos={setConvos} activeId={activeId}
                                    setActiveId={setActiveId} notes={notes} onNote={addNote}
                                    canEdit={perms.inbox==='edit'} onLost={logLost}/>}
          {route==='pipeline'  && <Pipeline convos={convos} setConvos={setConvos} go={go} canEdit={perms.pipeline==='edit'||isAdmin}/>}
          {route==='contacts'  && <Contacts convos={convos} go={go}
                                    onBulkAssign={(ids,a)=>setConvos(p=>p.map(c=>ids.includes(c.id)?{...c,agent:a}:c))}
                                    onBulkStage={(ids,st)=>setConvos(p=>p.map(c=>ids.includes(c.id)?{...c,stage:st}:c))}
                                    onMessage={id=>setMessaging(contactForMessage(id))}
                                    onOptOut={ids=>setConsentState(ids,'out')}
                                    onExport={n=>logAudit('Export','Exported contacts CSV', n+' rows')}
                                    canEdit={perms.contacts==='edit'}/>}
          {route==='revenue'   && <Revenue costRate={costRate}/>}
          {route==='backups'   && <Backups/>}
          {route==='reports'   && <Reports meId={meId}/>}
          {route==='builder'   && <ReportBuilder convos={convos} aggregateOnly={!perms.contacts}/>}
          {route==='bot'       && <FormAdmin/>}
          {route==='templates' && <Templates/>}
          {route==='privacy'   && <Privacy convos={convos}/>}
          {route==='audit'     && <AuditTrail extra={auditExtra}/>}
          {route==='access'    && <AccessControl groups={groups} setGroups={setGroups}
                                    userGroups={effectiveUserGroups} setUserGroups={setUserGroups} agents={agentsList}
                                    onUserCreated={created => {
                                      if (live && live.agents) {
                                        const adapted = adaptUser(created);
                                        setLive(prev => ({ ...prev, agents: [...(prev.agents || []), adapted] }));
                                      }
                                    }}/>}
          {route==='settings'  && <Settings costRate={costRate} setCostRate={setCostRate}
                                    nps={npsCfg} setNps={setNpsCfg}/>}
          </>}
        </main>
      </div>
      {/* MOBILE: slide-in drawer with the full menu */}
      {isMobile && menuOpen && (
        <div className="fixed inset-0 z-40 flex" onClick={()=>setMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/40"/>
          <div className="relative w-64 bg-app-surface h-full overflow-y-auto shadow-xl"
            onClick={e=>e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-line">
              <p className="font-semibold text-sm text-ink">{me?.name || 'User'}</p>
              <p className="text-[11px] text-ink-muted">{isAdmin?'Administrator':'Standard user'}</p>
            </div>
            <div className="p-2">
              {NAV.map(n=>(
                <button key={n.key} onClick={()=>{setRoute(n.key); setMenuOpen(false);}}
                  className={`w-full flex items-center gap-3 px-3 h-11 rounded-md text-left focus-se
                    ${route===n.key?'bg-se-soft text-se-primary font-semibold':'text-ink hover:bg-app-sunken'}`}>
                  <Icon d={n.icon} cls="w-4 h-4 shrink-0"/>
                  <span className="text-sm">{n.label}</span>
                  {n.badge>0 && <span className="ml-auto bg-se-primary text-white text-[10px] font-bold px-1.5 rounded-full">{n.badge}</span>}
                  {n.ro && <span className="ml-auto text-[10px] text-ink-subtle">view</span>}
                </button>
              ))}
            </div>

          </div>
        </div>
      )}

      {/* MOBILE: bottom tab bar with the five most used pages the user can reach */}
      {isMobile && (
        <nav className="border-t border-line bg-app-surface flex shrink-0">
          {NAV.slice(0,4).concat(NAV.length>4?[{key:'__more',label:'More',icon:'M4 6h16M4 12h16M4 18h16',badge:0}]:[]).map(n=>(
            <button key={n.key} onClick={()=>n.key==='__more'?setMenuOpen(true):setRoute(n.key)}
              className={`flex-1 h-14 flex flex-col items-center justify-center gap-0.5 relative focus-se
                ${route===n.key?'text-se-primary':'text-ink-subtle'}`}>
              <Icon d={n.icon} cls="w-5 h-5"/>
              <span className="text-[9px] font-semibold">{n.label}</span>
              {n.badge>0 && (
                <span className="absolute top-1.5 right-1/4 bg-se-primary text-white text-[9px] font-bold w-4 h-4 rounded-full grid place-items-center">
                  {n.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      )}

      {booking && <BookModal lead={booking} onClose={()=>setBooking(null)}/>}
      {messaging && <MessageModal contact={messaging} onClose={()=>setMessaging(null)} onSent={sendFromCrm}/>}
      {callFor && <CallModal lead={callFor} onClose={()=>setCallFor(null)}
        onSave={(dir,mins,note)=>{ addCall(callFor.id,dir,mins,note);
          toast('Call logged', dir+' call, '+mins+' min, saved against '+callFor.name+' and added to the timeline.'); }}/>}
      {taskFor && <TaskModal lead={taskFor.id?taskFor:null} onClose={()=>setTaskFor(null)}
        onSave={(title,due)=>{ addTask(taskFor.id||'c1',title,due);
          toast('Task saved', title+', due '+due+'.'); }}/>}
      <ToastHost msgs={toasts}/>
    </div>
    </ViewCtx.Provider>
    </ToastCtx.Provider>
  );
}




/**
 * The gate.
 *
 * Three states and each one says which it is:
 *
 *   loading   asking the API whether it is there
 *   signin    it is, and nobody is signed in
 *   live      signed in, records loaded from the database
 *   sample    the API is not reachable and the person chose to look around
 *
 * Sample mode is never silent. Every screen carries a strip saying the records
 * are not real and nothing is being saved, because a demo that looks like the
 * real system is how someone ends up telling a client a number that came from a
 * seed file.
 */
function App() {
  const [phase, setPhase] = useState('loading');
  const [session, setSession] = useState(null);
  const [live, setLive] = useState(null);
  const [reachable, setReachable] = useState(null);
  const [problems, setProblems] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cached = getUserSession();
      if (cached) {
        setSession(cached);
        setPhase('live');
      }

      if (isSignedIn() || hasRefreshToken()) {
        let me = null;
        let attempts = 0;
        while (attempts < 3) {
          attempts++;
          try {
            me = await api.me();
            break;
          } catch (err) {
            if (err && err.status === 401 && !hasRefreshToken()) {
              clearTokens();
              break;
            }
            if (attempts >= 3) break;
            await new Promise(r => setTimeout(r, 1000));
          }
        }

        if (me) {
          try {
            if (cancelled) return;
            setUserSession({ me });
            const workspace = await loadWorkspace();
            if (cancelled) return;
            setSession({ me });
            setLive(workspace);
            setProblems(workspace.failed);
            setNotifs([]);
            setPhase('live');
            return;
          } catch {
            // Keep phase proceeding if workspace load has partial errors
          }
        }
      }

      if (cached) return;

      const ok = await pingApi();
      if (cancelled) return;
      setReachable(ok);
      if (typeof localStorage !== 'undefined' && localStorage.getItem('se_crm_sample_mode') === 'true') {
        setPhase('sample');
      } else {
        setPhase('signin');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // A refresh that fails anywhere in the application lands back here rather than
  // leaving a screen full of stale records that quietly stop saving.
  useEffect(() => {
    onAuthLost(() => {
      if (typeof localStorage !== 'undefined') localStorage.removeItem('se_crm_sample_mode');
      setSession(null); setLive(null); setPhase('signin');
    });
  }, []);

  async function afterSignIn(data) {
    if (typeof localStorage !== 'undefined') localStorage.removeItem('se_crm_sample_mode');
    setUserSession(data);
    setPhase('loading');
    try {
      const [me, workspace] = await Promise.all([api.me(), loadWorkspace()]);

      if (!isSignedIn()) { setPhase('signin'); return; }

      const sess = { ...data, me };
      setUserSession(sess);
      setSession(sess);
      setLive(workspace);
      setProblems(workspace.failed);
      setPhase('live');
    } catch (e) {
      setProblems([e.message]);
      setSession({ ...data });
      setLive({ convos: [], tasks: [], agents: [], groups: [], engagements: [], audit: [], failed: [e.message] });
      setPhase('live');
    }
  }

  function signOut() {
    api.logout().catch(() => {});
    clearTokens();
    if (typeof localStorage !== 'undefined') localStorage.removeItem('se_crm_sample_mode');
    setSession(null); setLive(null); setPhase('signin');
  }

  if (phase === 'loading') {
    return (
      <div className="min-h-screen grid place-items-center bg-app-bg p-6">
        <div className="text-center space-y-4">
          <img
            src={suburbLogo}
            alt="Suburb Experts Logo"
            className="w-16 h-16 object-contain mx-auto animate-pulse"
            style={{ filter: 'url(#remove-white-bg)' }}
          />
          <div className="flex items-center justify-center gap-2.5">
            <div className="w-4 h-4 border-2 border-se-primary border-t-transparent rounded-full animate-spin"/>
            <p className="text-xs font-semibold text-ink">Connecting to Suburb Experts CRM...</p>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'signin') {
    return <SignIn apiReachable={reachable}
      onSignedIn={afterSignIn}
      onSampleData={() => {
        if (typeof localStorage !== 'undefined') localStorage.setItem('se_crm_sample_mode', 'true');
        setPhase('sample');
      }} />;
  }

  const sample = phase === 'sample';
  return (
    <>
      {sample && (
        <div className="bg-st-warm text-white text-[11px] font-semibold text-center py-1 px-3">
          Sample data. These records are made up, nothing is saved, and no message is sent.
          Start the backend and reload to work with real records.
        </div>
      )}
      {!sample && problems.length > 0 && (
        <div className="bg-amber-50 border-b border-amber-200 text-[11px] text-ink px-3 py-1.5">
          <strong>Some parts did not load:</strong> {problems.join('; ')}
        </div>
      )}
      <Workspace live={sample ? null : live} session={session} onSignOut={sample ? null : signOut} />
    </>
  );
}

export { App, Workspace };
export default App;
