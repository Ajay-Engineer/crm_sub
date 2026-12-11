import React, { useState } from 'react';
import { CH, I, SNIPPETS, TEMPLATES, consentOf, useToast } from '../data/seed.js';
import { Avatar, Badge, Button, Icon, WindowTimer, useDialog } from './ui.jsx';
import { money, windowState } from '../lib/format.js';


function TemplateModal({ onClose, onSend, convo }) {
  const dlg = useDialog(onClose);
  // Only approved templates can be sent, and marketing is blocked for opted-out contacts.
  const optedOut = consentOf(convo?.id).m==='out';
  const usable = TEMPLATES.filter(t=>t.status==='Approved' && (!optedOut || t.cat==='Utility'));
  const blocked = TEMPLATES.filter(t=>!usable.includes(t));
  const [sel, setSel] = useState(usable[0] || TEMPLATES[0]);
  const [v1, setV1] = useState((convo?.name || '').split(' ')[0]);
  const [v2, setV2] = useState(convo?.suburb && convo?.suburb !== 'Not set' ? convo.suburb.split(',')[0] : '');
  const preview = sel.body.replace('{{1}}', v1 || '{{1}}').replace('{{2}}', v2 || '{{2}}');
  const ready = v1.trim() && (!sel.body.includes('{{2}}') || v2.trim());

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-6" onClick={onClose}>
      <div ref={dlg} role="dialog" aria-modal="true" aria-label="Choose a message template"
           className="bg-app-surface rounded-lg w-full max-w-2xl shadow-xl" onClick={e=>e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-line flex items-center justify-between">
          <h3 className="font-semibold text-ink">Choose a template</h3>
          <button onClick={onClose} className="text-ink-subtle hover:text-ink text-sm font-semibold leading-none focus-se px-1" aria-label="Close">Close</button>
        </div>
        <div className="grid grid-cols-2 divide-x divide-line">
          <div className="p-3 max-h-80 overflow-y-auto">
            {optedOut && (
              <div className="mb-2 bg-red-50 border border-red-200 rounded-md px-2.5 py-2">
                <p className="text-[11px] text-ink leading-relaxed">
                  <strong>This contact has opted out of marketing.</strong> Only utility templates about
                  their own enquiry are available. Sending a commercial message to an unsubscribed person
                  is a separate contravention of the Spam Act 2003 per message.
                </p>
              </div>
            )}
            {usable.map(t=>(
              <button key={t.name} onClick={()=>setSel(t)}
                className={`w-full text-left px-3 py-2.5 rounded-md mb-1 transition-colors focus-se
                  ${sel.name===t.name ? 'bg-se-soft border border-se-gold' : 'hover:bg-app-sunken border border-transparent'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink font-mono truncate">{t.name}</span>
                  <Badge tone={t.cat==='Utility'?'neutral':'brand'}>{t.cat}</Badge>
                </div>
                <p className="text-[11px] text-ink-muted mt-1 line-clamp-2">{t.body}</p>
              </button>
            ))}
            {blocked.length>0 && (
              <div className="mt-2 pt-2 border-t border-line">
                <p className="text-[10px] font-semibold text-ink-subtle uppercase tracking-wide mb-1.5">
                  Not available
                </p>
                {blocked.map(t=>(
                  <div key={t.name} className="px-3 py-2 rounded-md mb-1 bg-app-sunken opacity-70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink-subtle font-mono truncate">{t.name}</span>
                      <span className="text-[10px] font-semibold text-st-bad whitespace-nowrap">
                        {t.status!=='Approved' ? t.status+' with Meta' : 'Marketing, contact opted out'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="p-5 space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Variable 1: Name</label>
              <input value={v1} onChange={e=>setV1(e.target.value)}
                className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
            </div>
            {sel.body.includes('{{2}}') && (
              <div>
                <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Variable 2: Suburb</label>
                <input value={v2} onChange={e=>setV2(e.target.value)}
                  className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
              </div>
            )}
            <div>
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Preview</label>
              <div className="mt-1 bg-se-soft border border-line rounded-lg px-3.5 py-2.5 text-sm leading-relaxed text-ink">{preview}</div>
            </div>
          </div>
        </div>
        <div className="px-5 py-3.5 border-t border-line flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!ready} onClick={()=>onSend({ templateName: sel.name, text: preview, variables: sel.body.includes('{{2}}') ? [v1, v2] : [v1] })}>Send template</Button>
        </div>
      </div>
    </div>
  );
}


/* Marking a lead Lost requires a reason. The reason is the only useful part. */
function LostModal({ name, onClose, onSave }){
  const dlg = useDialog(onClose);
  const REASONS=['Went with a competitor','Bought privately','Not ready yet','No response','Out of scope'];
  const [r,setR]=useState('');
  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-4" onClick={onClose}>
      <div ref={dlg} role="dialog" aria-modal="true" aria-label="Mark this lead as lost"
           className="bg-app-surface rounded-lg w-full max-w-sm shadow-xl" onClick={e=>e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-line">
          <h3 className="font-semibold text-ink">Why are we losing {name}?</h3>
          <p className="text-xs text-ink-muted mt-0.5">
            The reason is the most valuable thing on a lost lead. Losing to competitors is a pricing problem.
            No response is a follow-up problem. They need different fixes.
          </p>
        </div>
        <div className="p-4 space-y-1.5">
          {REASONS.map(x=>(
            <button key={x} onClick={()=>setR(x)}
              className={`w-full text-left px-3 h-9 rounded-md border text-xs font-semibold focus-se
                ${r===x?'bg-se-primary text-white border-se-primary':'border-line-strong text-ink hover:bg-app-sunken'}`}>
              {x}
            </button>
          ))}
        </div>
        <div className="px-5 py-3.5 border-t border-line flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!r} onClick={()=>onSave(r)}>Mark as Lost</Button>
        </div>
      </div>
    </div>
  );
}

/* Log a call, with the fields it always claimed to record */


/* Log a call, with the fields it always claimed to record */
function CallModal({ lead, onClose, onSave }){
  const dlg = useDialog(onClose);
  const [dir, setDir]   = useState('Outbound');
  const [mins, setMins] = useState('');
  const [note, setNote] = useState('');
  const ok = mins.trim() && Number(mins)>0;
  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-4 @md:p-6" onClick={onClose}>
      <div ref={dlg} role="dialog" aria-modal="true" aria-label="Log a call"
           className="bg-app-surface rounded-lg w-full max-w-md shadow-xl" onClick={e=>e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-line">
          <h3 className="font-semibold text-ink">Log a call</h3>
          <p className="text-xs text-ink-muted mt-0.5">{lead.name}</p>
        </div>
        <div className="p-5 space-y-3">
          <div className="flex gap-2">
            {['Outbound','Inbound'].map(d=>(
              <button key={d} onClick={()=>setDir(d)}
                className={`flex-1 h-9 rounded-md border text-xs font-semibold focus-se
                  ${dir===d?'bg-se-primary text-white border-se-primary':'border-line-strong text-ink hover:bg-app-sunken'}`}>
                {d}
              </button>
            ))}
          </div>
          <div>
            <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Minutes</label>
            <input value={mins} onChange={e=>setMins(e.target.value)} autoFocus aria-label="Call duration"
              className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">What was said</label>
            <textarea rows="3" value={note} onChange={e=>setNote(e.target.value)} aria-label="Call notes"
              placeholder="What they want, what you agreed. Two sentences is enough."
              className="w-full mt-1 border border-line-strong rounded-md px-3 py-2 text-sm resize-none outline-none focus:border-se-primary"/>
          </div>
        </div>
        <div className="px-5 py-3.5 border-t border-line flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!ok} onClick={()=>{ onSave(dir, Number(mins), note.trim()); onClose(); }}>
            Save call
          </Button>
        </div>
      </div>
    </div>
  );
}

/* Add a task, with a due date */


/* Add a task, with a due date */
function TaskModal({ lead, onClose, onSave }){
  const dlg = useDialog(onClose);
  const [title, setTitle] = useState('');
  const [due, setDue]     = useState('Today');
  const DUES = ['Today','Tomorrow','Thursday','Next week'];
  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-4 @md:p-6" onClick={onClose}>
      <div ref={dlg} role="dialog" aria-modal="true" aria-label="Add a task"
           className="bg-app-surface rounded-lg w-full max-w-md shadow-xl" onClick={e=>e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-line">
          <h3 className="font-semibold text-ink">Add a task</h3>
          {lead && <p className="text-xs text-ink-muted mt-0.5">{lead.name}</p>}
        </div>
        <div className="p-5 space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">What needs doing</label>
            <input value={title} onChange={e=>setTitle(e.target.value)} autoFocus aria-label="Task title"
              placeholder="Send Rebecca the Blacktown suburb report"
              className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Due</label>
            <div className="flex gap-1.5 mt-1">
              {DUES.map(d=>(
                <button key={d} onClick={()=>setDue(d)}
                  className={`flex-1 h-8 rounded-md border text-[11px] font-semibold focus-se
                    ${due===d?'bg-se-primary text-white border-se-primary':'border-line-strong text-ink hover:bg-app-sunken'}`}>
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="px-5 py-3.5 border-t border-line flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!title.trim()} onClick={()=>{ onSave(title.trim(), due); onClose(); }}>
            Save task
          </Button>
        </div>
      </div>
    </div>
  );
}

/* Book a strategy session */


/* Book a strategy session */
function BookModal({ lead, onClose }) {
  const dlg = useDialog(onClose);
  const toast = useToast();
  const [slot, setSlot] = useState('Thu 30 Jul, 2:00pm');
  const SLOTS = ['Thu 30 Jul, 10:00am','Thu 30 Jul, 2:00pm','Thu 30 Jul, 4:30pm',
                 'Fri 31 Jul, 9:00am','Fri 31 Jul, 11:30am','Fri 31 Jul, 3:00pm'];
  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-6" onClick={onClose}>
      <div ref={dlg} role="dialog" aria-modal="true" aria-label="Book a strategy session"
           className="bg-app-surface rounded-lg w-full max-w-lg shadow-xl" onClick={e=>e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-line">
          <h3 className="font-semibold text-ink">Book strategy session</h3>
          <p className="text-xs text-ink-muted mt-0.5">{lead.name} | 60 minutes | free, no obligation</p>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Available slots</label>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {SLOTS.map(s=>(
                <button key={s} onClick={()=>setSlot(s)}
                  className={`px-3 py-2 rounded-md border text-xs font-semibold transition-colors focus-se
                    ${slot===s?'bg-se-primary text-white border-se-primary':'border-line-strong text-ink hover:bg-app-sunken'}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="bg-app-sunken border border-line rounded-md p-3">
            <p className="text-xs text-ink leading-relaxed">
              Reads live availability from the agent's Outlook calendar through Microsoft Graph, creates the
              event, invites {lead.name}, and moves the stage to Session booked automatically.
            </p>
          </div>
        </div>
        <div className="px-5 py-3.5 border-t border-line flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={()=>{ toast('Session booked', slot+' | invite sent | stage moved to Session booked'); onClose(); }}>
            Book and invite
          </Button>
        </div>
      </div>
    </div>
  );
}

/* Message a contact from the CRM */


/* Message a contact from the CRM */
function MessageModal({ contact, onClose, onSent }) {
  const dlg = useDialog(onClose);
  const toast = useToast();
  const [text, setText] = useState('');
  const [tpl, setTpl] = useState(null);
  const [v1, setV1] = useState((contact.name||'').split(' ')[0]);
  const [v2, setV2] = useState(contact.suburb && contact.suburb!=='Not set' ? contact.suburb.split(',')[0] : '');

  const consent = consentOf(contact.id);
  const w = windowState(contact.expires, contact.channel);
  const openWindow = w.s!=='closed';
  const optedOut = consent.m==='out';
  const usable = TEMPLATES.filter(t=>t.status==='Approved' && (!optedOut || t.cat==='Utility'));
  const preview = tpl ? tpl.body.replace('{{1}}', v1||'{{1}}').replace('{{2}}', v2||'{{2}}') : '';
  const canSend = openWindow ? text.trim().length>0 : (tpl && v1.trim() && (!tpl.body.includes('{{2}}') || v2.trim()));

  const send = () => {
    if (openWindow) {
      onSent(contact.id, text.trim(), false);
    } else {
      const vars = tpl.body.includes('{{2}}') ? [v1, v2] : [v1];
      onSent(contact.id, { templateName: tpl.name, text: preview, variables: vars }, true);
    }
    toast('Sent on '+CH[contact.channel].label,
      openWindow ? 'Free-form message, inside the 24 hour window.'
                 : 'Template "'+(tpl?.name||'')+'" sent. Logged in the audit trail.');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-6" onClick={onClose}>
      <div ref={dlg} role="dialog" aria-modal="true" aria-label="Send a message"
           className="bg-app-surface rounded-lg w-full max-w-xl shadow-xl" onClick={e=>e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-line flex items-center gap-3">
          <Avatar name={contact.name} ch={contact.channel} size="sm"/>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-ink text-sm">Message {contact.name}</h3>
            <p className="text-[11px] text-ink-muted">{contact.phone} | {CH[contact.channel].label}</p>
          </div>
          <WindowTimer expires={contact.expires} channel={contact.channel}/>
        </div>

        <div className="p-5 space-y-3">
          {optedOut && (
            <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2.5 flex items-start gap-2.5">
              <Icon d={I.alert} cls="w-4 h-4 text-st-bad shrink-0 mt-0.5"/>
              <p className="text-xs text-ink leading-relaxed">
                <strong>This contact has opted out of marketing.</strong> Only utility templates about their
                own enquiry are available. Marketing templates are hidden here and blocked at the API.
              </p>
            </div>
          )}

          {openWindow ? (
            <div>
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Message</label>
              <textarea value={text} onChange={e=>setText(e.target.value)} rows="4" autoFocus
                placeholder="Type your message"
                className="w-full mt-1 border border-line-strong rounded-md px-3 py-2 text-sm resize-none outline-none focus:border-se-primary"/>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {SNIPPETS.map(sn=>(
                  <button key={sn.k} onClick={()=>setText(t=>t?t+' '+sn.t:sn.t)}
                    className="px-2 py-1 rounded border border-line-strong text-[11px] font-semibold text-ink-muted hover:bg-app-sunken focus-se">
                    {sn.k}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <div className="bg-app-sunken border border-line-strong rounded-md px-3 py-2.5 mb-3">
                <p className="text-xs text-ink leading-relaxed">
                  Outside the 24 hour window. Free-form messages will be rejected by WhatsApp, so only an
                  approved template can be sent.
                </p>
              </div>
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Template</label>
              <select value={tpl?tpl.name:''} aria-label="Choose template"
                onChange={e=>setTpl(usable.find(t=>t.name===e.target.value)||null)}
                className="w-full mt-1 border border-line-strong rounded-md h-9 px-2 text-sm bg-white outline-none focus:border-se-primary">
                <option value="">Choose an approved template</option>
                {usable.map(t=><option key={t.name} value={t.name}>{t.name} ({t.cat})</option>)}
              </select>
              {tpl && (
                <div className="mt-3 space-y-2">
                  <div>
                    <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Name</label>
                    <input value={v1} onChange={e=>setV1(e.target.value)}
                      className="w-full mt-1 border border-line-strong rounded-md px-3 h-8 text-sm outline-none focus:border-se-primary"/>
                  </div>
                  {tpl.body.includes('{{2}}') && (
                    <div>
                      <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Suburb</label>
                      <input value={v2} onChange={e=>setV2(e.target.value)}
                        className="w-full mt-1 border border-line-strong rounded-md px-3 h-8 text-sm outline-none focus:border-se-primary"/>
                    </div>
                  )}
                  <div className="bg-se-soft border border-line rounded-md px-3 py-2.5 text-sm leading-relaxed text-ink">
                    {preview}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-line flex items-center justify-between">
          <span className="text-[11px] text-ink-muted">
            {openWindow
              ? 'Free inside the 24 hour window. Charges for service messages change 1 Oct 2026.'
              : 'Billed as a template message'}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
            <Button size="sm" disabled={!canSend} onClick={send}>Send</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Duplicates */


/**
 * Edit the plan.
 *
 * Two rules worth stating. Revenue and agreements are linked through the average
 * fee, so the dialog shows the arithmetic and warns when the three disagree by
 * more than five percent. And a blank target is allowed: an honest 'not set'
 * beats a made up number that everyone then measures against.
 */
function PlanModal({ plan, onClose, onSave }){
  const dlg = useDialog(onClose);
  const KEYS = ['revenue','agreements','avgFee','conversion','retention','perClient','margin'];
  const [v, setV] = useState(()=>Object.fromEntries(KEYS.map(k=>[k, String(plan[k].annual ?? '')])));
  const [err, setErr] = useState('');

  const num = k => v[k]==='' ? null : Number(v[k]);
  const implied = (num('avgFee') ? Math.round((num('revenue')||0)/num('avgFee')) : null);
  const drift = (implied!=null && num('agreements'))
    ? Math.abs(implied - num('agreements'))/num('agreements')*100 : 0;

  const save = () => {
    for(const k of KEYS){
      if(v[k]==='') continue;
      const n = Number(v[k]);
      if(!isFinite(n) || n < 0){ setErr(`${plan[k].label} must be a number of zero or more.`); return; }
    }
    const next = {...plan, setBy:'Chandra Vasudevan', setAt:'today'};
    for(const k of KEYS) next[k] = {...plan[k], annual: v[k]==='' ? null : Number(v[k])};
    onSave(next);
  };

  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-4" onClick={onClose}>
      <div ref={dlg} role="dialog" aria-modal="true" aria-label="Edit the revenue plan"
           className="bg-app-surface rounded-lg w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto"
           onClick={e=>e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-line">
          <h3 className="font-semibold text-ink">Edit the plan</h3>
          <p className="text-xs text-ink-muted mt-0.5">
            Annual figures. Revenue and agreements are divided by time on the page. The rates are not.
            Leave a field blank to show no target rather than a made up one.
          </p>
        </div>

        <div className="p-5 space-y-3">
          {KEYS.map(k=>(
            <div key={k} className="flex items-center gap-3">
              <label htmlFor={'plan-'+k} className="text-xs text-ink flex-1">
                {plan[k].label}
                <span className="block text-[11px] text-ink-subtle">
                  {plan[k].kind==='flow' ? 'A year' : 'A rate, same at every period'}
                </span>
              </label>
              <input id={'plan-'+k} type="number" min="0" step="any" value={v[k]}
                onChange={e=>{ setV({...v, [k]:e.target.value}); setErr(''); }}
                placeholder="Not set"
                className="w-36 h-9 px-2.5 rounded-md border border-line-strong bg-app-surface
                           text-sm text-ink text-right focus-se"/>
            </div>
          ))}

          <div className="bg-app-sunken border border-line rounded-md p-3">
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Check the arithmetic</p>
            <p className="text-xs text-ink mt-1 leading-relaxed">
              {implied==null
                ? 'Set an average fee to see how many agreements the revenue target needs.'
                : <>Revenue of {money(num('revenue')||0)} at {money(num('avgFee'))} a time needs{' '}
                   <strong>{implied.toLocaleString('en-AU')} agreements a year</strong>
                   {num('agreements') ? <>, and you have set {num('agreements')}.</> : '.'}</>}
            </p>
            {drift > 5 && (
              <p className="text-xs text-st-bad font-semibold mt-1.5">
                Those three numbers do not agree, {drift.toFixed(0)}% apart. The page will show it either way,
                but the plan will not add up.
              </p>
            )}
          </div>

          {err && <p className="text-xs text-st-bad font-semibold">{err}</p>}
        </div>

        <div className="px-5 py-3.5 border-t border-line flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={save}>Save the plan</Button>
        </div>
      </div>
    </div>
  );
}

export { TemplateModal, LostModal, CallModal, TaskModal, BookModal, MessageModal, PlanModal };
