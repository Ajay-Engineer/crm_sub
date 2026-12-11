import React, { useState, useMemo } from 'react';
import { AGENTS, CH, I, NOT_WIRED, SAVED_VIEWS, STAGES, consentOf, scoreBand, useToast, useView } from '../data/seed.js';
import { buildContacts } from '../lib/contacts.js';
import { Avatar, Button, ConsentChip, EmptyState, Icon, ScoreChip } from '../components/ui.jsx';


function Contacts({ convos, go, onBulkAssign, onBulkStage, onMessage, onOptOut, onExport, canEdit=true }) {
  const toast = useToast();
  const vp = useView();
  const mob = vp.dev==='mobile';
  const [view, setView] = useState('');
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState('score');
  const [sortDir, setSortDir] = useState('desc');
  const [sel, setSel] = useState([]);
  const [stageF, setStageF] = useState('');
  const [agentF, setAgentF] = useState('');
  const [blocked, setBlocked] = useState(0);
  const [bulkAgent, setBulkAgent] = useState('');
  const [bulkStage, setBulkStage] = useState('');
  const [scoreF, setScoreF] = useState('');
  const [chanF, setChanF] = useState('');
  const [consentF, setConsentF] = useState('');

  const rows = useMemo(()=>{
    let r = buildContacts(convos);
    if (q.trim()) {
      const t = q.toLowerCase();
      r = r.filter(x => (x.name+' '+x.phone+' '+x.suburb+' '+x.persona).toLowerCase().includes(t));
    }
    if (stageF)   r = r.filter(x=>x.stage===stageF);
    if (agentF)   r = r.filter(x=>agentF==='none' ? !x.agent : x.agent===agentF);
    if (scoreF)   r = r.filter(x=>scoreBand(x.score)===scoreF);
    if (chanF)    r = r.filter(x=>x.channel===chanF);
    if (consentF) r = r.filter(x=>consentOf(x.id).m===consentF);
    return r.sort((a,b)=>{
      const pick = x => sortKey==='consent' ? consentOf(x.id).m
                      : sortKey==='agent'   ? (x.agent ? (AGENTS.find(g=>g.id===x.agent)||{}).name : 'zzz')
                      : sortKey==='stage'   ? STAGES.findIndex(st=>st.key===x.stage)
                      : x[sortKey];
      let va=pick(a), vb=pick(b);
      if (va==null) va = sortKey==='score' ? -1 : '';
      if (vb==null) vb = sortKey==='score' ? -1 : '';
      const cmp = typeof va==='number' ? va-vb : String(va).localeCompare(String(vb));
      return sortDir==='asc' ? cmp : -cmp;
    });
  },[convos,q,sortKey,sortDir,stageF,agentF,scoreF,chanF,consentF]);

  const toggleSort = k => {
    if (sortKey===k) setSortDir(d=>d==='asc'?'desc':'asc');
    else { setSortKey(k); setSortDir('desc'); }
  };
  const allSel = sel.length>0 && sel.length===rows.length;

  const COLS = [
    ['name','Name'], ['phone','Phone'], ['persona','Persona'], ['score','Score'],
    ['stage','Stage'], ['consent','Consent'], ['agent','Agent'], ['suburb','Area'], ['last','Last contact']
  ];
  const rowChannel = r => r.channel || 'whatsapp';
  const selOut = sel.filter(id=>consentOf(id).m==='out').length;

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-ink">Contacts</h1>
            <p className="text-xs text-ink-muted mt-0.5">{rows.length} of {buildContacts(convos).length} contacts</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select value={view} aria-label="Saved view"
              onChange={e=>{ const v=e.target.value; setView(v);
                const f=(SAVED_VIEWS.find(x=>x.id===v)||{}).f||{};
                // set every filter, so nothing leaks between views
                setQ(f.q||''); setStageF(f.stage||''); setAgentF(f.agent||'');
                setScoreF(f.score||''); setChanF(f.channel||''); setConsentF(f.consent||''); }}
              className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
              <option value="">All contacts</option>
              {SAVED_VIEWS.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search name, phone, suburb"
              className="border border-line-strong rounded-md h-8 px-3 text-xs w-64 outline-none focus:border-se-primary"/>
            <select value={stageF} aria-label="Filter by stage" onChange={e=>setStageF(e.target.value)}
              className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
              <option value="">All stages</option>
              {STAGES.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
            <select value={agentF} onChange={e=>setAgentF(e.target.value)} aria-label="Filter by agent"
              className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
              <option value="">All agents</option>
              <option value="none">Unassigned</option>
              {AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2.5 border-t border-line">
          <span className="text-[10px] text-ink-subtle uppercase tracking-wide">Filter</span>
          <select value={scoreF} onChange={e=>setScoreF(e.target.value)} aria-label="Filter by score"
            className="border border-line-strong rounded-md h-7 px-2 text-[11px] bg-white outline-none focus:border-se-primary">
            <option value="">Any score</option>
            <option value="hot">Hot (65+)</option>
            <option value="warm">Warm (35 to 64)</option>
            <option value="cold">Cold (under 35)</option>
          </select>
          <select value={chanF} onChange={e=>setChanF(e.target.value)} aria-label="Filter by channel"
            className="border border-line-strong rounded-md h-7 px-2 text-[11px] bg-white outline-none focus:border-se-primary">
            <option value="">Any channel</option>
            {Object.entries(CH).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
          </select>
          <select value={consentF} onChange={e=>setConsentF(e.target.value)} aria-label="Filter by consent"
            className="border border-line-strong rounded-md h-7 px-2 text-[11px] bg-white outline-none focus:border-se-primary">
            <option value="">Any consent</option>
            <option value="on">Marketing on</option>
            <option value="off">No consent</option>
            <option value="out">Opted out</option>
          </select>
          {(q||stageF||agentF||scoreF||chanF||consentF||view) && (
            <button onClick={()=>{setQ('');setStageF('');setAgentF('');setScoreF('');setChanF('');setConsentF('');setView('');}}
              className="text-[11px] font-semibold text-se-primary focus-se">
              Clear all ({[q,stageF,agentF,scoreF,chanF,consentF].filter(Boolean).length} active)
            </button>
          )}
          <span className="text-[11px] text-ink-muted ml-auto">
            Sorted by {(COLS.find(c=>c[0]===sortKey)||[,sortKey])[1]}, {sortDir==='asc'?'ascending':'descending'}
          </span>
        </div>
        {sel.length>0 && !canEdit && (
          <div className="mt-3 bg-app-sunken border border-line-strong rounded-md px-3 py-2">
            <p className="text-xs text-ink">
              Your group has <strong>view only</strong> access to Contacts, so bulk actions are not available.
            </p>
          </div>
        )}
        {sel.length>0 && canEdit && (
          <div className="mt-3 space-y-2">
            <div className="bg-se-soft border border-se-gold rounded-md px-3 py-2 flex items-center gap-3">
              <span className="text-xs font-semibold text-ink">{sel.length} selected</span>
              <select value={bulkAgent} aria-label="Bulk assign to agent"
                onChange={e=>{ const a=e.target.value; if(!a) return;
                  onBulkAssign(sel, a); setBulkAgent('');
                  toast('Reassigned '+sel.length+' leads', AGENTS.find(x=>x.id===a).name+' now owns them. One audit entry written per record, not one for the batch.');
                  setSel([]); }}
                className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
                <option value="">Assign to...</option>
                {AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select value={bulkStage} aria-label="Bulk change stage"
                onChange={e=>{ const st=e.target.value; if(!st) return;
                  onBulkStage(sel, st); setBulkStage('');
                  toast('Moved '+sel.length+' leads', 'Stage set to ' + ((STAGES.find(x=>x.key===st)||{}).label || st) + '.');
                  setSel([]); }}
                className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
                <option value="">Move to stage...</option>
                {STAGES.map(st=><option key={st.key} value={st.key}>{st.label}</option>)}
              </select>
              <Button size="sm" variant="secondary" onClick={()=>toast('Add tag', NOT_WIRED)}>Add tag</Button>
              <Button size="sm" variant="secondary" onClick={()=>setBlocked(selOut)}>Send marketing template</Button>
              <Button size="sm" variant="secondary" onClick={()=>{
                onOptOut(sel);
                toast('Opt-out recorded', sel.length+' contact'+(sel.length===1?'':'s')+' set to Opted out. Marketing templates are now blocked for them. Written to the audit trail.');
                setSel([]); }}>Record opt-out</Button>
              <Button size="sm" variant="secondary" onClick={()=>{
                onExport(sel.length);
                toast('Export logged', sel.length+' rows. Your name, the time and the row count are now in the audit trail.'); }}>Export CSV</Button>
              <button onClick={()=>{setSel([]);setBlocked(0);}} className="text-xs font-semibold text-se-primary ml-auto focus-se">Clear</button>
            </div>

            {selOut>0 && (
              <div className="bg-red-50 border border-red-200 rounded-md px-3 py-2 flex items-start gap-2.5">
                <Icon d={I.alert} cls="w-4 h-4 text-st-bad shrink-0 mt-0.5"/>
                <div className="text-xs text-ink leading-relaxed">
                  <strong>{selOut} of these {sel.length} contacts have opted out.</strong> They are excluded from any
                  marketing send. Sending a commercial message to an unsubscribed person is a separate contravention
                  of the Spam Act 2003 per message. Service messages about an active enquiry are still allowed.
                </div>
              </div>
            )}

            {blocked>0 && (
              <div className="bg-app-sunken border border-line-strong rounded-md px-3 py-2 flex items-start gap-2.5">
                <Icon d={I.lock} cls="w-4 h-4 text-ink-subtle shrink-0 mt-0.5"/>
                <div className="text-xs text-ink leading-relaxed">
                  <strong>Send blocked by the API for {blocked} contact{blocked===1?'':'s'}.</strong> The remaining
                  {' '}{sel.length-blocked} would proceed. This block is enforced server-side, not just in this screen,
                  and every blocked attempt is written to the audit log.
                </div>
              </div>
            )}

            <p className="text-[11px] text-ink-muted">
              Exports contain budget and finance status, which is personal information under the Privacy Act 1988.
              Every export is logged with your name, the time and the row count.
            </p>
          </div>
        )}
      </div>

      {mob ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="flex gap-2 pb-1">
            <select value={sortKey} aria-label="Sort by" onChange={e=>setSortKey(e.target.value)}
              className="flex-1 border border-line-strong rounded-md h-8 px-2 text-[11px] bg-white outline-none focus:border-se-primary">
              {COLS.map(([k,l])=><option key={k} value={k}>Sort by {l}</option>)}
            </select>
            <button onClick={()=>setSortDir(d=>d==='asc'?'desc':'asc')}
              className="px-3 h-8 rounded-md border border-line-strong text-[11px] font-semibold text-ink focus-se">
              {sortDir==='asc'?'Ascending':'Descending'}
            </button>
          </div>
          {rows.length===0
            ? <EmptyState title="No contacts match this search." body="Try clearing a filter."/>
            : rows.map(r=>(
              <div key={r.id} role="button" tabIndex={0} onClick={()=>go('lead', r.id)}
                onKeyDown={e=>{ if(e.key==='Enter'||e.key===' ') go('lead', r.id); }}
                className="w-full text-left bg-app-surface border border-line rounded-lg p-3 focus-se cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <Avatar name={r.name} ch={r.channel} size="sm"/>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-ink">{r.name}</span>
                      <ScoreChip score={r.score}/>
                      <ConsentChip state={consentOf(r.id).m}/>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-1">{r.persona} | {r.suburb} | {r.budget}</p>
                    <p className="text-[11px] text-ink-subtle mt-0.5">
                      {((STAGES.find(s=>s.key===r.stage)||{}).label || r.stage || '')} |
                      {r.agent ? ' ' + ((AGENTS.find(a=>a.id===r.agent || a._id===r.agent)||{}).name || 'Unassigned') : ' Unassigned'} | {r.last}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 pt-2.5 border-t border-line" onClick={e=>e.stopPropagation()}>
                  <Button size="sm" variant="secondary" onClick={()=>onMessage(r.id)}>Message</Button>
                </div>
              </div>
            ))}
        </div>
      ) : (
      <div className="flex-1 overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-app-sunken border-b border-line z-10">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <input type="checkbox" aria-label="Select every contact in this list" checked={allSel} onChange={()=>setSel(allSel?[]:rows.map(r=>r.id))}
                  className="accent-se-primary"/>
              </th>
              {COLS.map(([k,l])=>(
                <th key={k} className="text-left px-3 py-2.5">
                  <button onClick={()=>toggleSort(k)}
                    className={`text-[11px] font-semibold uppercase tracking-wide focus-se inline-flex items-center gap-1
                      ${sortKey===k?'text-se-primary':'text-ink-subtle hover:text-ink'}`}>
                    {l}
                    <Icon d={sortKey===k ? (sortDir==='asc'?I.arrowUp:I.arrowDown) : I.arrowDown}
                      cls={`w-3 h-3 ${sortKey===k?'':'opacity-25'}`}/>
                  </button>
                </th>
              ))}
              <th className="px-3 py-2.5"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length===0 ? (
              <tr><td colSpan="11" className="px-3 py-12 text-center text-sm text-ink-muted">
                No contacts match this search.</td></tr>
            ) : rows.map(r=>(
              <tr key={r.id} className={`hover:bg-app-sunken cursor-pointer ${sel.includes(r.id)?'bg-se-soft':''}`}
                onClick={()=>go('lead', r.id)}>
                <td className="px-3 py-2.5" onClick={e=>e.stopPropagation()}>
                  <input type="checkbox" aria-label={'Select '+r.name} checked={sel.includes(r.id)}
                    onChange={()=>setSel(s=>s.includes(r.id)?s.filter(x=>x!==r.id):[...s,r.id])}
                    className="accent-se-primary"/>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Avatar name={r.name} ch={r.channel} size="sm"/>
                    <span className="font-medium text-ink">{r.name}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-ink-muted text-xs font-mono">{r.phone}</td>
                <td className="px-3 py-2.5 text-ink-muted text-xs">{r.persona}</td>
                <td className="px-3 py-2.5"><ScoreChip score={r.score}/></td>
                <td className="px-3 py-2.5 text-xs text-ink">{((STAGES.find(s=>s.key===r.stage)||{}).label || r.stage || '')}</td>
                <td className="px-3 py-2.5"><ConsentChip state={consentOf(r.id).m}/></td>
                <td className="px-3 py-2.5 text-xs text-ink-muted">
                  {r.agent ? ((AGENTS.find(a=>a.id===r.agent || a._id===r.agent)||{}).name || 'Unassigned') : 'Unassigned'}</td>
                <td className="px-3 py-2.5 text-xs text-ink-muted">{r.suburb}</td>
                <td className="px-3 py-2.5 text-xs text-ink-subtle">{r.last}</td>
                <td className="px-3 py-2.5 text-right" onClick={e=>e.stopPropagation()}>
                  <Button size="sm" variant="secondary" onClick={()=>onMessage(r.id)}>
                    Message
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}

/* Reports */

export { Contacts };
