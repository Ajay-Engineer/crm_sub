import React, { useState, useEffect, useMemo } from 'react';
import { AGENTS, BP, I, STAGES, scoreBand } from '../data/seed.js';
import { buildContacts } from '../lib/contacts.js';
import { Avatar, Icon, ScoreChip } from './ui.jsx';


function useViewport(preview){
  const [w, setW] = useState(typeof window!=='undefined' ? window.innerWidth : 1440);
  useEffect(()=>{
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return ()=>window.removeEventListener('resize', on);
  },[]);
  const eff = preview || w;
  return { w:eff, real:w,
    dev: eff<=BP.mobile ? 'mobile' : eff<=BP.tablet ? 'tablet' : 'desktop' };
}


function DevicePreview({ preview, setPreview }){
  const opts = [['Mobile',390],['Tablet',900],['Desktop',null]];
  return (
    <div className="flex items-center gap-1 bg-white/10 rounded-md p-0.5">
      {opts.map(([l,v])=>(
        <button key={l} onClick={()=>setPreview(v)} aria-label={'Preview '+l}
          className={`px-2 h-6 rounded text-[10px] font-semibold transition-colors focus-se
            ${preview===v ? 'bg-white/25 text-white' : 'text-white/50 hover:text-white'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/* Toast, so nothing fails silently */


function ToastHost({ msgs }) {
  if (msgs.length===0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 space-y-2 w-80" role="status" aria-live="polite">
      {msgs.map(m=>(
        <div key={m.id} className="bg-se-dark text-white rounded-lg px-4 py-3 shadow-lg">
          <p className="text-sm font-semibold">{m.title}</p>
          {m.body && <p className="text-xs text-white/70 mt-1 leading-relaxed">{m.body}</p>}
        </div>
      ))}
    </div>
  );
}

/* Global search */


/* Global search */
function GlobalSearch({ convos, go, inputRef }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);

  const results = useMemo(()=>{
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    return buildContacts(convos).filter(c => {
      const band  = scoreBand(c.score);
      const stage = (STAGES.find(x=>x.key===c.stage)||{}).label || '';
      const agent = c.agent ? (AGENTS.find(a=>a.id===c.agent)||{}).name || '' : 'unassigned';
      const hay = [c.name, c.phone, c.suburb, c.persona, c.budget, c.source,
                   stage, agent, band, band==='hot'?'hot lead':''].join(' ').toLowerCase();
      return hay.includes(t);
    }).sort((a,b)=>(b.score||0)-(a.score||0)).slice(0,8);
  },[q,convos]);

  useEffect(()=>{ setHi(0); },[q]);

  const choose = r => {
    setQ(''); setOpen(false);
    if (inputRef.current) inputRef.current.blur();
    go('inbox', r.id);
  };

  const onKey = e => {
    if (e.key==='Escape') { setQ(''); setOpen(false); e.currentTarget.blur(); return; }
    if (results.length===0) return;
    if (e.key==='ArrowDown') { e.preventDefault(); setHi(h=>(h+1)%results.length); }
    if (e.key==='ArrowUp')   { e.preventDefault(); setHi(h=>(h-1+results.length)%results.length); }
    if (e.key==='Enter')     { e.preventDefault(); choose(results[hi]); }
  };

  const show = open && q.trim().length>0;

  return (
    <div className="relative flex-1 max-w-md">
      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none">
        <Icon d={I.search}/>
      </span>
      <input ref={inputRef} value={q} onChange={e=>{setQ(e.target.value); setOpen(true);}}
        onFocus={()=>setOpen(true)} onBlur={()=>setTimeout(()=>setOpen(false),150)} onKeyDown={onKey}
        placeholder="Search contacts, suburbs (Ctrl+K)" aria-label="Search contacts"
        className="w-full bg-white/10 border border-white/10 rounded-md h-8 pl-8 pr-3 text-sm text-white placeholder:text-white/40 outline-none focus:border-se-gold"/>

      {show && (
        <div className="absolute top-9 left-0 right-0 bg-app-surface border border-line rounded-lg shadow-lg overflow-hidden z-50">
          {q.trim().length<2 ? (
            <div className="px-3 py-3">
              <p className="text-xs text-ink-muted">Type at least 2 characters.</p>
              <p className="text-[11px] text-ink-subtle mt-1.5">
                Search names, phone numbers, suburbs, personas, stages and agents. Type
                <strong className="text-ink"> hot</strong>, <strong className="text-ink">warm</strong> or
                <strong className="text-ink"> cold</strong> to find leads by score.
              </p>
            </div>
          ) : results.length===0 ? (
            <p className="px-3 py-3 text-xs text-ink-muted">No contacts match "{q}".</p>
          ) : (
            <>
              {results.map((r,i)=>(
                <button key={r.id} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(r)}
                  onMouseEnter={()=>setHi(i)}
                  className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 border-b border-line last:border-0
                    ${i===hi?'bg-se-soft':'hover:bg-app-sunken'}`}>
                  <Avatar name={r.name} ch={r.channel} size="sm"/>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink truncate">{r.name}</p>
                    <p className="text-[11px] text-ink-muted truncate">
                      {r.suburb} | {r.persona} | {(STAGES.find(x=>x.key===r.stage)||{}).label}
                    </p>
                  </div>
                  <ScoreChip score={r.score}/>
                </button>
              ))}
              <p className="px-3 py-1.5 text-[10px] text-ink-subtle bg-app-sunken">
                Up and down arrows to move, Enter to open, Esc to close
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* Shell */

export { useViewport, DevicePreview, ToastHost, GlobalSearch };
