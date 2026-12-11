import React, { useState, useEffect } from 'react';
import { Avatar, Button, ConsentChip, Icon, ScoreChip } from './ui.jsx';
import { AGENTS, I, NOT_WIRED, SNIPPETS, STAGES, consentOf, useToast } from '../data/seed.js';
import { clockTime, fmtLeft, windowState } from '../lib/format.js';
import { TemplateModal } from './modals.jsx';
import { ChangeLog } from './ChangeLog.jsx';


/* Inbox */
function MessageBubble({ m }) {
  if (m.form) return (
    <div className="flex justify-start mb-2.5">
      <div className="max-w-[62%] flex flex-col items-start">
        <span className="text-[10px] font-semibold text-ink-subtle mb-1 px-1">FORM SUBMITTED</span>
        <div className="rounded-lg border border-se-gold bg-se-soft overflow-hidden">
          <div className="px-3.5 py-2 border-b border-se-gold/60 flex items-center gap-2">
            <Icon d={I.check} cls="w-3.5 h-3.5 text-se-primary"/>
            <span className="text-xs font-semibold text-ink">Qualification form</span>
            <span className="text-[10px] text-ink-muted ml-auto">{m.formSecs ? `completed in ${m.formSecs}s` : 'submitted'}</span>
          </div>
          <dl className="px-3.5 py-2.5 space-y-1.5">
            {m.answers.map(([k,v])=>(
              <div key={k} className="flex gap-3 text-xs">
                <dt className="text-ink-muted w-24 shrink-0 capitalize">{k}</dt>
                <dd className="text-ink font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <span className="text-[10px] text-ink-subtle mt-1 px-1">{clockTime(m.at)}</span>
      </div>
    </div>
  );

  if (m.d === 'sys') return (
    <div className="flex justify-center my-3">
      <span className="text-[11px] text-ink-subtle bg-app-sunken border border-line px-3 py-1 rounded-full">{m.t}</span>
    </div>
  );

  const out = m.d === 'out';
  const isUnsupported = m.isUnsupported || m.type === 'unsupported' || (typeof m.t === 'string' && m.t.startsWith('[Unsupported message'));
  return (
    <div className={`flex ${out?'justify-end':'justify-start'} mb-2.5`}>
      <div className={`max-w-[62%] ${out?'items-end':'items-start'} flex flex-col`}>
        {(m.bot || m.tpl) && (
          <span className="text-[10px] font-semibold text-ink-subtle mb-1 px-1">
            {m.flowCta ? 'TEMPLATE + FORM' : m.bot ? 'BOT' : 'TEMPLATE'}
          </span>
        )}
        <div className={`rounded-lg px-3.5 py-2.5 text-sm leading-relaxed
          ${out ? 'bg-se-soft text-ink' : isUnsupported ? 'bg-amber-50/80 border border-amber-300 text-amber-900' : 'bg-app-surface border border-line text-ink'}
          ${m.bot ? 'border-l-[3px] border-l-se-gold' : ''}`}>
          {isUnsupported ? (
            <div className="flex items-start gap-2">
              <span className="text-amber-600 font-bold shrink-0 text-sm">⚠️</span>
              <div className="text-xs">
                <p className="font-semibold text-amber-900">Unsupported WhatsApp message</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  The customer sent a message format (such as a voice note, sticker, reaction, or poll) that WhatsApp Business API cannot display as text.
                </p>
              </div>
            </div>
          ) : (
            m.t || <span className="text-xs italic text-ink-subtle">[Empty message]</span>
          )}
          {m.flowCta && (
            <div className="mt-2.5 pt-2.5 border-t border-line/70">
              <div className="text-center text-xs font-semibold text-se-primary border border-line-strong rounded-md py-1.5 bg-white/70">
                {m.flowCta}
              </div>
            </div>
          )}
          {m.opts && (
            <div className="mt-2.5 pt-2.5 border-t border-line/70 flex flex-wrap gap-1.5">
              {m.opts.map(o=>(
                <span key={o} className="text-[11px] px-2 py-1 rounded border border-line-strong text-ink-subtle bg-white/60">{o}</span>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5 mt-1 px-1">
          <span className="text-[10px] text-ink-subtle">{clockTime(m.at)}</span>
          {out && m.status && (
            <span className={`text-[10px] ${m.status==='read'?'text-se-primary':'text-ink-subtle'}`}>
              {m.status==='read' ? 'Read' : m.status==='delivered' ? 'Delivered' : 'Sent'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}


function Composer({ convo, onSend, onTakeover }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [showTpl, setShowTpl] = useState(false);
  const [snip, setSnip] = useState(false);
  const [, tick] = useState(0);
  useEffect(()=>{ const t=setInterval(()=>tick(n=>n+1), 15000); return ()=>clearInterval(t); },[]);

  const w = windowState(convo.expires, convo.channel);
  const formPending = convo.formPending === true;

  const send = () => { if (!text.trim()) return; onSend(text.trim()); setText(''); };

  if (formPending) return (
    <div className="border-t border-line bg-app-surface p-4">
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-center gap-3">
        <Icon d={I.file} cls="w-5 h-5 text-st-warm shrink-0"/>
        <div className="flex-1">
          <p className="text-sm font-semibold text-ink">Qualification form sent, not submitted yet</p>
          <p className="text-xs text-ink-muted mt-0.5">
            {convo.formOpened ? 'They opened it but have not submitted.' : 'They have not opened it yet.'} Typing below takes over from the bot.
          </p>
        </div>
        <Button size="sm" onClick={onTakeover}>Take over</Button>
      </div>
      <div className="mt-3 opacity-50 pointer-events-none">
        <div className="border border-line rounded-lg px-3 py-2.5 text-sm text-ink-subtle bg-app-sunken">
          Take over to reply
        </div>
      </div>
    </div>
  );

  if (w.s === 'closed') return (
    <div className="border-t border-line bg-app-surface p-4">
      <div className="border border-line-strong rounded-lg p-4 bg-app-sunken">
        <div className="flex items-start gap-3">
          <Icon d={I.lock} cls="w-5 h-5 text-ink-subtle shrink-0 mt-0.5"/>
          <div className="flex-1">
            <p className="text-sm font-semibold text-ink">This conversation is outside the 24-hour window.</p>
            <p className="text-xs text-ink-muted mt-1">
              You can only send an approved template message. Free-form replies will be rejected by WhatsApp.
            </p>
          </div>
          <Button size="sm" onClick={()=>setShowTpl(true)}>Choose a template</Button>
        </div>
      </div>
      {showTpl && <TemplateModal onClose={()=>setShowTpl(false)} convo={convo}
        onSend={(b)=>{ onSend(b, true); setShowTpl(false); }}/>}
    </div>
  );

  return (
    <div className="border-t border-line bg-app-surface p-4">
      <div className="border border-line-strong rounded-lg focus-within:border-se-primary transition-colors">
        <textarea value={text} onChange={e=>setText(e.target.value)}
          onKeyDown={e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); send(); } }}
          rows="2" placeholder="Type a reply. Enter to send, Shift+Enter for a new line."
          className="w-full px-3.5 py-2.5 text-sm resize-none outline-none rounded-t-lg placeholder:text-ink-subtle"/>
        <div className="flex items-center justify-between px-3 py-2 border-t border-line">
          <div className="flex items-center gap-1">
            <button onClick={()=>toast('Attach file', NOT_WIRED)} className="p-1.5 rounded hover:bg-app-sunken text-ink-subtle focus-se" title="Attach file">
              <Icon d={I.paperclip}/>
            </button>
            <button onClick={()=>setShowTpl(true)}
              className="px-2 py-1 rounded hover:bg-app-sunken text-ink-muted text-xs font-semibold focus-se">
              Use template
            </button>
            <div className="relative">
              <button onClick={()=>setSnip(v=>!v)}
                className="px-2 py-1 rounded hover:bg-app-sunken text-ink-muted text-xs font-semibold focus-se">
                Snippets
              </button>
              {snip && (
                <div className="absolute bottom-8 left-0 w-72 bg-app-surface border border-line rounded-lg shadow-lg z-40 overflow-hidden">
                  {SNIPPETS.map(sn=>(
                    <button key={sn.k} onClick={()=>{ setText(t=>t?t+' '+sn.t:sn.t); setSnip(false); }}
                      className="w-full text-left px-3 py-2 border-b border-line last:border-0 hover:bg-app-sunken focus-se">
                      <p className="text-xs font-semibold text-ink">{sn.k}</p>
                      <p className="text-[11px] text-ink-muted mt-0.5 line-clamp-2">{sn.t}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <Button size="sm" onClick={send} disabled={!text.trim()}>
            <Icon d={I.send} cls="w-3.5 h-3.5"/>Send
          </Button>
        </div>
      </div>
      {w.s !== 'open' && (
        <p className="text-[11px] text-st-warm font-medium mt-2 inline-flex items-center gap-1">
          <Icon d={I.alert} cls="w-3 h-3"/>
          Window closes in {fmtLeft(w.left)}. After that, template messages only.
        </p>
      )}
      {showTpl && <TemplateModal onClose={()=>setShowTpl(false)} convo={convo}
        onSend={(b)=>{ onSend(b, true); setShowTpl(false); }}/>}
    </div>
  );
}


function ContextPane({ c, onStage, onAssign, notes:NT, onNote, canEdit=true }) {
  const toast = useToast();
  const [draft, setDraft] = useState('');
  const rows = [
    ['Persona', c.persona], ['Budget', c.budget], ['Looking in', c.suburb],
    ['Timeline', c.timeline], ['Finance', c.finance]
  ];
  return (
    <div className="w-full @md:w-72 @lg:w-80 @md:border-l border-line bg-app-surface @md:overflow-y-auto shrink-0">
      <div className="p-4 border-b border-line">
        <div className="flex items-center gap-3">
          <Avatar name={c.name} ch={c.channel} size="lg"/>
          <div className="min-w-0">
            <p className="font-semibold text-ink truncate">{c.name}</p>
            <p className="text-xs text-ink-muted">{c.phone}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-3">
          <ScoreChip score={c.score}/>
          {c.score!==null && <span className="text-xs text-ink-muted font-medium">{c.score}/100</span>}
        </div>
      </div>

      <div className="p-4 border-b border-line">
        <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Qualification</p>
        <dl className="space-y-2">
          {rows.map(([k,v])=>(
            <div key={k} className="flex justify-between gap-3 text-xs">
              <dt className="text-ink-muted shrink-0">{k}</dt>
              <dd className="text-ink font-medium text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="p-4 border-b border-line">
        <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Assigned agent</p>
        <select value={c.agent||''} aria-label="Assign agent" disabled={!canEdit}
          onChange={e=>onAssign(c.id, e.target.value||null)}
          className="w-full border border-line-strong rounded-md h-9 px-2.5 text-sm outline-none focus:border-se-primary bg-white mb-3 disabled:opacity-50">
          <option value="">Unassigned</option>
          {AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Stage</p>
        <select value={c.stage} aria-label="Stage" disabled={!canEdit}
          onChange={e=>onStage(c.id, e.target.value)}
          className="w-full border border-line-strong rounded-md h-9 px-2.5 text-sm outline-none focus:border-se-primary bg-white disabled:opacity-50">
          {STAGES.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </div>

      <div className="p-4 border-b border-line">
        <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Attribution</p>
        <dl className="space-y-2">
          <div className="flex justify-between gap-3 text-xs">
            <dt className="text-ink-muted">Source</dt><dd className="text-ink font-medium text-right">{c.source}</dd>
          </div>
          <div className="flex justify-between gap-3 text-xs">
            <dt className="text-ink-muted">Campaign</dt><dd className="text-ink font-medium text-right">{c.campaign}</dd>
          </div>
        </dl>
      </div>

      <div className="p-4 border-b border-line">
        <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Consent and privacy</p>
        {(()=>{ const k=consentOf(c.id); return (
          <div>
            <ConsentChip state={k.m}/>
            <dl className="space-y-2 mt-2.5">
              <div className="flex justify-between gap-3 text-xs">
                <dt className="text-ink-muted">Source</dt><dd className="text-ink font-medium text-right">{k.src}</dd>
              </div>
              {k.at && <div className="flex justify-between gap-3 text-xs">
                <dt className="text-ink-muted">Given</dt><dd className="text-ink font-medium text-right">{k.at}</dd>
              </div>}
              {k.ver && <div className="flex justify-between gap-3 text-xs">
                <dt className="text-ink-muted">Policy version</dt><dd className="text-ink font-medium text-right">{k.ver}</dd>
              </div>}
              {k.ip && <div className="flex justify-between gap-3 text-xs">
                <dt className="text-ink-muted">IP recorded</dt><dd className="text-ink font-mono text-[11px] text-right">{k.ip}</dd>
              </div>}
              {k.outAt && <div className="flex justify-between gap-3 text-xs">
                <dt className="text-ink-muted">Opted out</dt><dd className="text-st-bad font-medium text-right">{k.outAt}</dd>
              </div>}
            </dl>

            {k.m==='out' && (
              <div className="mt-2.5 bg-red-50 border border-red-200 rounded-md px-2.5 py-2">
                <p className="text-[11px] text-ink leading-relaxed">
                  Replied "{k.outMsg}". Marketing templates are blocked at the API for this contact.
                  Service messages about their enquiry are still permitted.
                </p>
              </div>
            )}

            <p className="text-[10px] text-ink-subtle mt-2.5 leading-relaxed">
              This record is evidence of consent and cannot be edited by anyone, including admins.
            </p>

            <div className="flex flex-wrap gap-1.5 mt-2.5">
              <Button size="sm" variant="secondary" onClick={()=>toast('Access request started','Builds a full export of every message, form answer, note and consent record. Due within 30 days.')}>Export their data</Button>
              {k.m!=='out' && <Button size="sm" variant="secondary" onClick={()=>toast('Opt-out recorded','Marketing templates are now blocked at the API for this contact. Actioned immediately, well inside the 5 business day limit.')}>Record opt-out</Button>}
            </div>
          </div>
        ); })()}
      </div>

      <div className="p-4 border-b border-line">
        <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Change log</p>
        <ChangeLog recordId={c.id} compact/>
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between mb-2.5">
          <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Notes</p>
          <button onClick={()=>{}} className="text-se-primary rounded p-1 focus-se" title="Notes" aria-hidden="true"><Icon d={I.plus} cls="w-3.5 h-3.5"/></button>
        </div>
        {canEdit && (
          <div className="mb-2.5">
            <textarea rows="2" value={draft} onChange={e=>setDraft(e.target.value)} aria-label="New note"
              placeholder="Add a note"
              className="w-full border border-line-strong rounded-md px-2.5 py-2 text-xs resize-none outline-none focus:border-se-primary"/>
            <Button size="sm" disabled={!draft.trim()}
              onClick={()=>{ onNote(c.id, draft.trim()); setDraft(''); }}>Save note</Button>
          </div>
        )}
        {(NT||[]).filter(n=>n.rec===c.id).length===0
          ? <p className="text-xs text-ink-muted">No notes yet.</p>
          : (NT||[]).filter(n=>n.rec===c.id).map(n=>(
              <div key={n.id} className="bg-app-sunken border border-line rounded-md p-2.5 mb-1.5">
                <p className="text-xs text-ink leading-relaxed">{n.body}</p>
                <p className="text-[10px] text-ink-subtle mt-1.5">
                  {(AGENTS.find(a=>a.id===n.by || a._id===n.by)||{}).name || n.byName || n.by || 'Agent'} | {n.at}
                </p>
              </div>
            ))}
      </div>
    </div>
  );
}

export { MessageBubble, Composer, ContextPane };
