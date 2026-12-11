import React, { useState } from 'react';
import { AGENTS, AUDIT_FULL, useToast } from '../data/seed.js';
import { Avatar, Button, EmptyState } from '../components/ui.jsx';


function AuditTrail({ extra }) {
  const toast = useToast();
  const [who, setWho] = useState('');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const TYPES = ['Read','Write','Export','Deny','Auth','Admin'];
  const rows = [...(extra||[]), ...AUDIT_FULL].filter(r =>
    (!who || r.who===who) && (!type || r.type===type) &&
    (!q.trim() || (r.act+' '+r.det).toLowerCase().includes(q.trim().toLowerCase()))
  );
  const tone = { Read:'bg-app-sunken text-ink-muted border-line',
                 Write:'bg-se-soft text-se-primary border-se-gold',
                 Export:'bg-amber-50 text-st-warm border-amber-200',
                 Deny:'bg-red-50 text-st-bad border-red-200',
                 Auth:'bg-app-sunken text-ink-muted border-line',
                 Admin:'bg-se-soft text-se-primary border-se-gold' };

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-ink">Audit trail</h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Append-only. Nobody can edit or delete entries, including administrators. Retained 12 months.
            </p>
          </div>
          <Button size="sm" variant="secondary"
            onClick={()=>toast('Audit export logged','Exporting the audit trail is itself an audited event.')}>
            Export
          </Button>
        </div>
        <div className="flex gap-2 mt-3">
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search actions and records"
            className="border border-line-strong rounded-md h-8 px-3 text-xs w-64 outline-none focus:border-se-primary"/>
          <select value={who} onChange={e=>setWho(e.target.value)} aria-label="Task owner"
            className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
            <option value="">All people</option>
            {AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select value={type} aria-label="Filter the audit trail by entry type" onChange={e=>setType(e.target.value)}
            className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
            <option value="">All types</option>
            {TYPES.map(t=><option key={t} value={t}>{t}</option>)}
          </select>
          <span className="text-xs text-ink-muted self-center ml-1">{rows.length} of {AUDIT_FULL.length + (extra||[]).length} events</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {rows.length===0 ? (
          <div className="p-12"><EmptyState title="No events match these filters." body="Try clearing a filter."/></div>
        ) : (
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-app-sunken border-b border-line">
            <tr>{['Person','Type','Action','Detail','When'].map(h=>(
              <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((l,i)=>(
              <tr key={i} className={l.flag?'bg-amber-50/50':'hover:bg-app-sunken'}>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Avatar name={(AGENTS.find(a=>a.id===l.who || a._id===l.who)||{}).name || l.whoName || l.who || 'User'} size="sm"/>
                    <span className="text-xs text-ink whitespace-nowrap">{(AGENTS.find(a=>a.id===l.who || a._id===l.who)||{}).name || l.whoName || l.who || 'User'}</span>
                  </div>
                </td>
                <td className="px-4 py-2.5">
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${tone[l.type]}`}>{l.type}</span>
                </td>
                <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap">{l.act}</td>
                <td className="px-4 py-2.5 text-xs text-ink-muted">{l.det}</td>
                <td className="px-4 py-2.5 text-xs text-ink-subtle whitespace-nowrap">{l.at}</td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </div>
    </div>
  );
}

/* Backups. Administrators only, because when the last backup worked is
   accountability information, not a preference. */

export { AuditTrail };
