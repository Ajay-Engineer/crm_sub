import React, { useState, useMemo } from 'react';
import { AGENTS, CALLS, CH, CHANGE_LOG, ENGAGEMENTS, FILES, I, NOT_WIRED, REFERRALS, STAGES, TASKS, TOTALS, hrs, mins, useToast } from '../data/seed.js';
import { buildContacts } from '../lib/contacts.js';
import { Avatar, Badge, Button, EmptyState, Icon, ScoreChip } from '../components/ui.jsx';
import { money, relTime } from '../lib/format.js';
import { ChangeLog } from '../components/ChangeLog.jsx';


/* Lead detail with merged activity timeline */
function LeadDetail({ convos, recordId, go, onBook, onMessage, onCall, onTask, tasks:TK, calls:CL,
                     onToggleTask, notes:NT, onNote, eng:ENG, onEng, costRate=95, canEdit=true }) {
  const toast = useToast();
  const [tab, setTab] = useState('timeline');
  // Never fall back to another person's record. 12 of 21 contacts have no thread.
  const conv = convos.find(x=>x.id===recordId);
  const c = conv || buildContacts(convos).find(x=>x.id===recordId);
  if (!c) return (
    <div className="h-full grid place-items-center p-8">
      <EmptyState title="That record could not be found."
        body="It may have been merged or deleted. Go back to Contacts and try again."/>
    </div>
  );
  if (!c.msgs) c.msgs = [];
  const tasks = (TK||TASKS).filter(t=>t.rec===c.id);
  const files = FILES.filter(f=>f.rec===c.id);
  const calls = (CL||CALLS).filter(k=>k.rec===c.id);

  // merge everything into one time-ordered feed
  const feed = useMemo(()=>{
    const items = [];
    c.msgs.forEach(m=>{
      if (m.d==='sys') items.push({ t:'system', at:m.at, txt:m.t });
      else if (m.form) items.push({ t:'form', at:m.at, txt:'Qualification form submitted in '+m.formSecs+'s', ans:m.answers });
      else items.push({ t:m.d==='in'?'inbound':'outbound', at:m.at, txt:m.t, ch:c.channel, tpl:m.tpl });
    });
    // Use each record's own stated time so Activity, Files and Change log agree.
    const parseAgo = t => { const m=/(\d+)\s*(minute|hour|day|week)/.exec(t||''); if(!m) return Date.now();
      const n=+m[1]; return Date.now() - (m[2]==='minute'?mins(n):m[2]==='hour'?hrs(n):m[2]==='day'?hrs(n*24):hrs(n*168)); };
    calls.forEach(k=>items.push({ t:'call', at:parseAgo(k.at), txt:k.dir+' call, '+k.mins+' min', sub:k.note, who:k.who }));
    files.forEach(f=>items.push({ t:'file', at:parseAgo(f.at), txt:'Uploaded '+f.name, sub:f.kind+' | '+f.size, who:f.by }));
    CHANGE_LOG.filter(r=>r.rec===c.id).forEach(r=>items.push({
      t:'change', at:parseAgo(r.at),
      txt: r.field==='Note added' ? 'Note added' : r.field+' changed',
      sub:(r.from?r.from+' to ':'')+r.to, who:r.who }));
    return items.sort((a,b)=>b.at-a.at);
  },[c]);

  const ICON = { inbound:I.inbox, outbound:I.send, system:I.bot, form:I.check,
                 call:I.clock, file:I.file, change:I.note };
  const TONE = { inbound:'bg-app-sunken text-ink-muted', outbound:'bg-se-soft text-se-primary',
                 system:'bg-app-sunken text-ink-subtle', form:'bg-se-soft text-se-primary',
                 call:'bg-app-sunken text-ink-muted', file:'bg-app-sunken text-ink-muted',
                 change:'bg-app-sunken text-ink-subtle' };

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <button onClick={()=>go('pipeline')} className="text-xs font-semibold text-se-primary focus-se">Back to pipeline</button>
        <div className="flex items-start justify-between gap-4 mt-2">
          <div className="flex items-center gap-3">
            <Avatar name={c.name} ch={c.channel} size="lg"/>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold text-ink">{c.name}</h1>
                <ScoreChip score={c.score}/>
                <Badge tone="brand">{(STAGES.find(s=>s.key===c?.stage) || {}).label || c?.stage || ''}</Badge>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">
                {c.phone} | {c.persona} | {c.suburb} | {c.budget}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={()=>onMessage(c.id)}>Message on {(CH[c?.channel] || {}).label || c?.channel || 'WhatsApp'}</Button>
            <Button size="sm" variant="secondary" onClick={()=>onCall(c)}>Log a call</Button>
            <Button size="sm" onClick={()=>onBook(c)}>Book session</Button>
          </div>
        </div>
        <div className="flex gap-1 mt-3">
          {[['timeline','Activity'],['engagement','Engagement'],
            ['tasks','Tasks ('+tasks.filter(t=>!t.done).length+')'],
            ['files','Files ('+files.length+')'],['changes','Change log']].map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)}
              className={`px-3 h-7 rounded text-xs font-semibold transition-colors focus-se
                ${tab===k?'bg-se-primary text-white':'text-ink-muted hover:bg-app-sunken'}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto @lg:overflow-hidden @lg:grid @lg:grid-cols-3">
        <div className="@lg:col-span-2 @lg:overflow-y-auto p-4 @md:p-6">
          {tab==='timeline' && (
            <div className="space-y-3 max-w-2xl">
              <p className="text-xs text-ink-muted">
                Everything that has happened with this lead, newest first. Messages, calls, files,
                form answers and field changes in one place.
              </p>
              {feed.map((f,i)=>(
                <div key={i} className="flex gap-3">
                  <div className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${TONE[f.t]}`}>
                    <Icon d={ICON[f.t]} cls="w-3.5 h-3.5"/>
                  </div>
                  <div className="flex-1 min-w-0 pb-3 border-b border-line">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm text-ink leading-relaxed">{f.txt}</span>
                      <span className="text-[10px] text-ink-subtle shrink-0">{relTime(f.at)}</span>
                    </div>
                    {f.sub && <p className="text-xs text-ink-muted mt-1">{f.sub}</p>}
                    {f.ans && (
                      <dl className="mt-2 bg-se-soft border border-se-gold rounded-md px-3 py-2 space-y-1">
                        {f.ans.map(([k,v])=>(
                          <div key={k} className="flex gap-3 text-[11px]">
                            <dt className="text-ink-muted w-24 shrink-0">{k}</dt>
                            <dd className="text-ink font-medium">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {f.who && <p className="text-[10px] text-ink-subtle mt-1">{(AGENTS.find(a=>a.id===f.who || a._id===f.who)||{}).name || ''}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab==='tasks' && (
            <div className="max-w-2xl space-y-2">
              <Button size="sm" variant="secondary" onClick={()=>onTask(c)}>Add task</Button>
              {tasks.length===0 ? <EmptyState title="No tasks on this lead." body="Add the first one."/> :
                tasks.map(t=>(
                  <div key={t.id} className={`flex items-start gap-3 p-3 rounded-lg border
                    ${t.overdue?'border-red-200 bg-red-50':'border-line bg-app-surface'}`}>
                    <input type="checkbox" aria-label={'Mark done: '+t.title} checked={t.done} onChange={()=>onToggleTask(t.id)}
                      className="accent-se-primary mt-0.5"/>
                    <div className="flex-1">
                      <p className={`text-sm ${t.done?'line-through text-ink-subtle':'text-ink'}`}>{t.title}</p>
                      <p className={`text-[11px] mt-0.5 font-semibold ${t.overdue?'text-st-bad':'text-ink-muted'}`}>
                        {t.overdue && 'Overdue | '}{t.due} | {(AGENTS.find(a=>a.id===t.who || a._id===t.who)||{}).name || ''}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {tab==='files' && (
            <div className="max-w-2xl space-y-2">
              <Button size="sm" variant="secondary" onClick={()=>toast('Upload', 'Files attach to this lead. Consider SharePoint as the store given you are on Office 365.')}>Upload file</Button>
              {files.length===0 ? <EmptyState title="No documents yet." body="Buyer briefs, agreements and contracts live here."/> :
                files.map(f=>(
                  <div key={f.id} className="flex items-center gap-3 p-3 rounded-lg border border-line bg-app-surface">
                    <Icon d={I.file} cls="w-5 h-5 text-ink-subtle shrink-0"/>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{f.name}</p>
                      <p className="text-[11px] text-ink-muted">{f.kind} | {f.size} | {(AGENTS.find(a=>a.id===f.by || a._id===f.by)||{}).name || ''} | {f.at}</p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={()=>toast('Download', NOT_WIRED)}>Download</Button>
                  </div>
                ))}
            </div>
          )}

          {tab==='engagement' && (()=>{
            const e = (ENG||ENGAGEMENTS).find(x=>x.contact===c.id);
            if (!e) return (
              <div className="max-w-2xl">
                <EmptyState title="No engagement yet."
                  body="An engagement record is created when the agency agreement is signed. It holds the fee, the hours and the costs that the Revenue dashboard is built from."/>
              </div>
            );
            const delivery = e.hours * costRate;
            const acq = Math.round(TOTALS.spend / ENGAGEMENTS.length);
            const net = e.fee - e.discount;
            const contrib = net - delivery - e.direct - acq;
            const pct = (contrib/net*100);
            const Row = ({k,v,neg,bold}) => (
              <div className={`flex justify-between py-2 border-b border-line ${bold?'font-semibold':''}`}>
                <span className="text-sm text-ink-muted">{k}</span>
                <span className={`text-sm ${neg?'text-st-bad':'text-ink'} ${bold?'font-bold':''}`}>{v}</span>
              </div>
            );
            return (
              <div className="max-w-2xl space-y-4">
                <div className="bg-se-soft border border-se-gold rounded-lg p-3.5">
                  <p className="text-xs text-ink leading-relaxed">
                    This is where the money data lives. Everything on the Revenue dashboard for Average Dollar
                    Sale and Profit Margins is computed from records like this one. If it is not recorded here,
                    it does not appear there.
                  </p>
                </div>

                <div className="bg-app-surface border border-line rounded-lg p-5">
                  <h3 className="text-sm font-semibold text-ink mb-3">Fee</h3>
                  <div className="grid grid-cols-2 gap-x-6">
                    <div>
                      <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Agreed fee</label>
                      <input value={'$'+e.fee.toLocaleString('en-AU')} aria-label="Agreed fee" disabled={!canEdit}
                        onChange={ev=>onEng(e.id,{fee:Number(ev.target.value.replace(/[^0-9]/g,''))||0})}
                        className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Service tier</label>
                      <select value={e.tier} aria-label="Service tier" disabled={!canEdit}
                        onChange={ev=>onEng(e.id,{tier:ev.target.value})}
                        className="w-full mt-1 border border-line-strong rounded-md h-9 px-2 text-sm bg-white outline-none focus:border-se-primary">
                        <option>Standard</option><option>Premium</option>
                      </select>
                    </div>
                    <div className="mt-3">
                      <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Discount</label>
                      <input value={'$'+e.discount.toLocaleString('en-AU')} aria-label="Discount" disabled={!canEdit}
                        onChange={ev=>onEng(e.id,{discount:Number(ev.target.value.replace(/[^0-9]/g,''))||0})}
                        className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
                    </div>
                    <div className="mt-3 flex items-end pb-2">
                      <label className="flex items-center gap-2 text-sm text-ink">
                        <input type="checkbox" aria-label="Multi property package" checked={e.multi} disabled={!canEdit}
                          onChange={ev=>onEng(e.id,{multi:ev.target.checked})} className="accent-se-primary"/>
                        Multi-property package
                      </label>
                    </div>
                  </div>
                  {e.discount>0 && (
                    <p className="text-[11px] text-st-warm font-semibold mt-3">
                      Discounted. Every dollar off comes straight out of contribution margin.
                    </p>
                  )}
                </div>

                <div className="bg-app-surface border border-line rounded-lg p-5">
                  <h3 className="text-sm font-semibold text-ink mb-3">Cost to deliver</h3>
                  <div className="grid grid-cols-2 gap-x-6">
                    <div>
                      <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Hours logged</label>
                      <input value={e.hours} aria-label="Hours logged" disabled={!canEdit}
                        onChange={ev=>onEng(e.id,{hours:Number(ev.target.value.replace(/[^0-9]/g,''))||0})}
                        className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Direct costs</label>
                      <input value={'$'+e.direct.toLocaleString('en-AU')} aria-label="Direct costs" disabled={!canEdit}
                        onChange={ev=>onEng(e.id,{direct:Number(ev.target.value.replace(/[^0-9]/g,''))||0})}
                        className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
                    </div>
                  </div>
                  <p className="text-[11px] text-ink-muted mt-3">
                    Direct costs are things bought for this client: inspections, searches, reports. Agent time is
                    valued at {money(costRate)} an hour, set in Settings.
                  </p>
                </div>

                <div className="bg-app-surface border border-line rounded-lg p-5">
                  <h3 className="text-sm font-semibold text-ink mb-2">Contribution margin</h3>
                  <Row k="Fee, net of discount" v={money(net)}/>
                  <Row k={'Delivery, '+e.hours+' hours at '+money(costRate)} v={'-'+money(delivery)} neg/>
                  <Row k="Direct costs" v={'-'+money(e.direct)} neg/>
                  <Row k="Acquisition, attributed ad spend" v={'-'+money(acq)} neg/>
                  <Row k="Contribution" v={money(contrib)+'  ('+pct.toFixed(1)+'%)'} bold/>
                  <p className="text-[11px] text-ink-muted mt-3 leading-relaxed">
                    Contribution is what this engagement adds before company overheads. Overheads are not
                    attributed to individual clients and sit in the accounting system.
                  </p>
                </div>
              </div>
            );
          })()}

          {tab==='changes' && <div className="max-w-2xl"><ChangeLog recordId={c.id}/></div>}
        </div>

        <div className="@lg:border-l border-line bg-app-surface @lg:overflow-y-auto p-4 @md:p-5 space-y-5">
          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Next action</p>
            {tasks.filter(t=>!t.done)[0] ? (
              <div className="bg-se-soft border border-se-gold rounded-md px-3 py-2.5">
                <p className="text-sm text-ink">{tasks.filter(t=>!t.done)[0].title}</p>
                <p className="text-[11px] text-ink-muted mt-1">{tasks.filter(t=>!t.done)[0].due}</p>
              </div>
            ) : <p className="text-xs text-ink-muted">Nothing scheduled. Add a task.</p>}
          </div>

          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Source</p>
            <dl className="space-y-2">
              <div className="flex justify-between gap-3 text-xs"><dt className="text-ink-muted">Channel</dt><dd className="text-ink font-medium">{CH[c.channel].label}</dd></div>
              <div className="flex justify-between gap-3 text-xs"><dt className="text-ink-muted">Source</dt><dd className="text-ink font-medium text-right">{c.source}</dd></div>
              <div className="flex justify-between gap-3 text-xs"><dt className="text-ink-muted">Campaign</dt><dd className="text-ink font-medium text-right">{c.campaign}</dd></div>
            </dl>
            {(()=>{ const r=REFERRALS[c.id]; if(!r) return null; return (
              <div className="mt-2.5 bg-se-soft border border-se-gold rounded-md px-2.5 py-2">
                <p className="text-[11px] font-semibold text-se-primary uppercase tracking-wide">Referral</p>
                <dl className="mt-1.5 space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <dt className="text-ink-muted">Type</dt><dd className="text-ink font-medium">{r.src}</dd>
                  </div>
                  {r.by && <div className="flex justify-between text-[11px]">
                    <dt className="text-ink-muted">Referred by</dt><dd className="text-ink font-medium">{r.by}</dd>
                  </div>}
                </dl>
                <p className="text-[10px] text-ink-subtle mt-1.5 leading-relaxed">
                  Recorded on the contact, which is what makes referral share a measured figure on the
                  Revenue dashboard rather than an estimate.
                </p>
              </div>
            ); })()}
          </div>

          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2.5">Calls</p>
            {calls.length===0 ? <p className="text-xs text-ink-muted">No calls logged.</p> :
              <div className="space-y-2">
                {calls.map(k=>(
                  <div key={k.id} className="border-l-2 border-line pl-2.5">
                    <p className="text-xs font-semibold text-ink">{k.dir}, {k.mins} min</p>
                    <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">{k.note}</p>
                    <p className="text-[10px] text-ink-subtle mt-0.5">{(AGENTS.find(a=>a.id===k.who || a._id===k.who)||{}).name || ''} | {k.at}</p>
                  </div>
                ))}
              </div>}
          </div>
        </div>
      </div>
    </div>
  );
}

/* My day */

export { LeadDetail };
