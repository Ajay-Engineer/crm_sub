import { api } from '../lib/api.js';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AGENTS, CH, ME, STAGES, useView } from '../data/seed.js';
import { relTime, windowState } from '../lib/format.js';
import { Avatar, Badge, EmptyState, ScoreChip, WindowTimer } from '../components/ui.jsx';
import { Composer, ContextPane, MessageBubble } from '../components/conversation.jsx';
import { LostModal } from '../components/modals.jsx';


function Inbox({ convos, setConvos, activeId, setActiveId, notes, onNote, canEdit=true, onLost }) {
  const vp = useView();
  // Tablet is treated like mobile for pane switching: three fixed panes at 768px
  // leaves about 128px for the conversation, which is unusable.
  const mob = vp.dev==='mobile' || vp.dev==='tablet';
  const [pane, setPane] = useState('list');
  const [filter, setFilter] = useState('all');
  const [chans, setChans] = useState([]);
  const scroller = useRef(null);
  const active = convos.find(c=>c.id===activeId) || convos[0];

  const filtered = useMemo(()=>{
    let list = [...convos];
    if (filter==='mine')       list = list.filter(c=>c.agent===ME.id);
    if (filter==='unassigned') list = list.filter(c=>!c.agent);
    if (filter==='unread')     list = list.filter(c=>c.unread>0);
    if (filter==='bot')        list = list.filter(c=>c.formPending===true);
    if (filter==='closing')    list = list.filter(c=>['urgent','closing'].includes(windowState(c.expires,c.channel).s));
    if (chans.length)          list = list.filter(c=>chans.includes(c.channel));
    return list.sort((a,b)=>{
      if ((b.unread>0) !== (a.unread>0)) return (b.unread>0) ? 1 : -1;
      return b.msgs[b.msgs.length-1].at - a.msgs[a.msgs.length-1].at;
    });
  },[convos, filter, chans]);

  useEffect(()=>{ if(scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; },[activeId, active?.msgs.length]);

  const send = async (data, isTpl) => {
    if (!active?.id) return;
    const isObj = data && typeof data === 'object';
    const text = isObj && data.text ? data.text : (typeof data === 'string' ? data : '');
    const templateName = isObj && data.templateName ? data.templateName : (isTpl ? data : null);
    const variables = isObj && data.variables ? data.variables : [];

    const tempMsg = { d:'out', t:text, at:Date.now(), status:'sending', tpl:isTpl };
    setConvos(prev => prev.map(c => c.id !== active.id ? c : {
      ...c, unread:0, last:text,
      msgs:[...c.msgs, tempMsg]
    }));
    try {
      const payload = isTpl ? { templateName, variables, body: text } : { body: text };
      await api.send(active.id, payload);
      setConvos(prev => prev.map(c => c.id !== active.id ? c : {
        ...c,
        msgs: c.msgs.map(m => m === tempMsg ? { ...m, status:'sent' } : m)
      }));
    } catch (err) {
      console.error('Failed to send WhatsApp message via API:', err);
      setConvos(prev => prev.map(c => c.id !== active.id ? c : {
        ...c,
        msgs: c.msgs.map(m => m === tempMsg ? { ...m, status:'failed', error: err.message } : m)
      }));
    }
  };
  const assign = id => setConvos(prev => prev.map(c => c.id!==active.id ? c : { ...c, agent:id }));
  const [lostFor, setLostFor] = useState(null);
  const setStage = (cid, stage) => {
    if (stage==='lost') { setLostFor(cid); return; }   // a reason is mandatory
    setConvos(prev => prev.map(c => c.id!==cid ? c : { ...c, stage }));
  };
  const takeover = () => {
    setConvos(prev => prev.map(c => c.id !== active.id ? c : {
      ...c, formPending:false, agent:ME.id, unread:0,
      msgs:[...c.msgs, { d:'sys', t:'Sarah Mitchell took over. Form cancelled.', at:Date.now() }]
    }));
  };

  const FILTERS = [
    ['all','All'], ['unassigned','Unassigned'], ['mine','Mine'],
    ['unread','Unread'], ['bot','Form pending'], ['closing','Closing']
  ];

  return (
    <div className="flex h-full">
      {/* LIST */}
      <div className={`${mob ? (pane==='list'?'flex w-full':'hidden') : 'flex w-72 @lg:w-80 border-r border-line'}
        bg-app-surface flex-col shrink-0`}>
        <div className="px-3 py-2.5 border-b border-line">
          <div className="flex flex-wrap gap-1">
            {FILTERS.map(([k,l])=>(
              <button key={k} onClick={()=>setFilter(k)}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors focus-se
                  ${filter===k ? 'bg-se-primary text-white' : 'text-ink-muted hover:bg-app-sunken'}`}>{l}</button>
            ))}
          </div>
          <div className="flex items-center gap-1 mt-2 pt-2 border-t border-line">
            <span className="text-[10px] text-ink-subtle uppercase tracking-wide mr-1">Channel</span>
            {Object.entries(CH).map(([k,v])=>{
              const on = chans.includes(k);
              return (
                <button key={k} title={v.label} aria-label={'Filter '+v.label}
                  onClick={()=>setChans(c=>on?c.filter(x=>x!==k):[...c,k])}
                  className={`w-7 h-6 rounded text-[9px] font-bold border transition-colors focus-se
                    ${on?'ring-2 ring-se-primary':''}`}
                  style={{background:v.bg, color:v.fg, borderColor:on?v.fg:'transparent'}}>
                  {v.short}
                </button>
              );
            })}
            {chans.length>0 && (
              <button onClick={()=>setChans([])}
                className="text-[10px] font-semibold text-se-primary ml-1 focus-se">Clear</button>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.length===0
            ? <div className="p-6"><EmptyState title="No conversations match these filters." body="Try clearing a filter."/></div>
            : filtered.map(c=>{
                const w = windowState(c.expires, c.channel);
                const rail = w.s==='urgent' ? 'border-l-st-bad' : w.s==='closing' ? 'border-l-st-warm' : 'border-l-transparent';
                return (
                  <button key={c.id} onClick={()=>{ setActiveId(c.id); if(mob) setPane('thread');
                      setConvos(p=>p.map(x=>x.id===c.id?{...x,unread:0}:x)); }}
                    className={`w-full text-left px-3 py-3 border-b border-line border-l-[3px] ${rail} transition-colors focus-se
                      ${c.id===active.id && !mob ? 'bg-se-soft' : 'hover:bg-app-sunken'}`}>
                    <div className="flex gap-2.5">
                      <Avatar name={c.name} ch={c.channel}/>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-ink truncate">{c.name}</span>
                          <span className="text-[10px] text-ink-subtle shrink-0">{relTime(c.msgs[c.msgs.length-1].at)}</span>
                        </div>
                        <p className="text-xs text-ink-muted truncate mt-0.5">{c.last}</p>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <ScoreChip score={c.score}/>
                          {c.formPending && <Badge tone="brand">Form sent</Badge>}
                          {c.unread>0 && <span className="bg-se-primary text-white text-[10px] font-bold px-1.5 rounded-full ml-auto">{c.unread}</span>}
                          {c.agent && <span className="text-[10px] text-ink-subtle font-semibold ml-auto">
                            {(AGENTS.find(a=>a.id===c.agent || a._id===c.agent)||{}).initials || ''}</span>}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
        </div>
      </div>

      {/* THREAD */}
      <div className={`${mob ? (pane==='thread'?'flex w-full':'hidden') : 'flex flex-1'} flex-col min-w-0 bg-app-bg`}>
        <div className="px-4 @md:px-5 py-3 border-b border-line bg-app-surface flex items-center justify-between gap-3">
          {mob && (
            <button onClick={()=>setPane('list')} aria-label="Back to list"
              className="text-xs font-semibold text-se-primary shrink-0 focus-se">Back</button>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-ink truncate">{active?.name || 'Conversation'}</h2>
              <Badge>{(CH[active?.channel] || {}).label || active?.channel || ''}</Badge>
              <Badge tone="brand">{(STAGES.find(s=>s.key===active?.stage) || {}).label || active?.stage || ''}</Badge>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">{active?.phone || ''} | {active?.persona || ''}</p>
          </div>
          <div className="flex items-center gap-2 @md:gap-3 shrink-0">
            {mob && (
              <button onClick={()=>setPane('context')} aria-label="Lead details"
                className="text-xs font-semibold text-se-primary focus-se">Details</button>
            )}
            <WindowTimer expires={active?.expires} channel={active?.channel}/>
            <select value={active?.agent || ''} aria-label="Assign this conversation to an agent" onChange={e=>assign(e.target.value||null)}
              style={{display: mob ? 'none':undefined}}
              className="border border-line-strong rounded-md h-8 px-2 text-xs outline-none focus:border-se-primary bg-white">
              <option value="">Unassigned</option>
              {AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        </div>

        <div ref={scroller} className="flex-1 overflow-y-auto px-5 py-4">
          {(active?.msgs || []).map((m,i)=><MessageBubble key={i} m={m}/>)}
        </div>

        <Composer convo={active || {}} onSend={send} onTakeover={takeover}/>
      </div>

      <div className={`${mob ? (pane==='context'?'block w-full overflow-y-auto':'hidden') : 'block'}`}>
        {mob && (
          <button onClick={()=>setPane('thread')}
            className="w-full text-left px-4 py-2.5 border-b border-line text-xs font-semibold text-se-primary bg-app-surface focus-se">
            Back to conversation
          </button>
        )}
        <ContextPane c={active || {}} onStage={setStage} onAssign={(id,a)=>assign(a)} notes={notes} onNote={onNote} canEdit={canEdit}/>
      </div>
      {lostFor && <LostModal name={(convos.find(c=>c.id===lostFor)||{}).name}
        onClose={()=>setLostFor(null)}
        onSave={reason=>{ setConvos(p=>p.map(c=>c.id!==lostFor?c:{...c,stage:'lost'}));
          onLost(lostFor, reason); setLostFor(null); }}/>}
    </div>
  );
}

/* Pipeline */

export { Inbox };
