import React, { useState } from 'react';
import { AGENTS, I, derive, scoreBand } from '../data/seed.js';
import { windowState } from '../lib/format.js';
import { Avatar, Badge, FormFunnel, Funnel, Icon, Kpi, ScoreChip, WindowTimer } from '../components/ui.jsx';
import { TEAM_MEDIAN_REPLY } from '../lib/revenue.js';
import { buildContacts } from '../lib/contacts.js';


function Dashboard({ convos=[], go, who='there', meId='a1', agents }) {
  const teamAgents = agents || AGENTS;
  const list = Array.isArray(convos) ? convos : [];
  const leadsCount = list.length;
  const qualCount  = list.filter(c => c.stage === 'qualified' || c.persona).length;
  const sessCount  = list.filter(c => ['booked','brief','searching','negotiating'].includes(c.stage)).length;
  const convRate   = leadsCount > 0 ? (sessCount / leadsCount * 100) : 0;

  const [scope, setScope] = useState('mine');
  const needsAction = list
    .filter(c => windowState(c.expires, c.channel).s !== 'closed' && (c.unread > 0 || scoreBand(c.score)==='hot'))
    .filter(c => scope==='all' || c.agent===meId || !c.agent)
    .sort((a,b) => (b.score||0) - (a.score||0));
  const closing = list.filter(c => ['urgent','closing'].includes(windowState(c.expires,c.channel).s));

  return (
    <div className="p-4 @md:p-6 space-y-5 overflow-y-auto h-full">
      <div>
        <h1 className="text-xl font-semibold text-ink">Good morning, {who}</h1>
        <p className="text-sm text-ink-muted mt-0.5">
          {new Date().toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}
          {' | '}{needsAction.length} conversation{needsAction.length===1?'':'s'} need{needsAction.length===1?'s':''} attention
        </p>
      </div>

      <div className="grid grid-cols-2 @md:grid-cols-3 @xl:grid-cols-6 gap-3 @md:gap-4">
        <Kpi label="New leads" value={String(leadsCount)} delta={leadsCount > 0 ? "+18.3%" : null} up/>
        <Kpi label="Qualified" value={String(qualCount)} delta={qualCount > 0 ? "+11%" : null} up/>
        <Kpi label="Sessions booked" value={String(sessCount)} delta={sessCount > 0 ? "+6%" : null} up/>
        <Kpi label="To session" value={convRate.toFixed(1)} suffix="%" delta={leadsCount > 0 ? "-2.1pt" : null} up={false}/>
        <Kpi label="Median 1st reply" value={String(TEAM_MEDIAN_REPLY)} suffix="m" delta="-6m" up/>
        <Kpi label="Cost per session" value={'$' + (sessCount > 0 ? Math.round(4820 / sessCount) : 0)} delta={sessCount > 0 ? "-$18" : null} up/>
      </div>

      <div className="grid grid-cols-1 @xl:grid-cols-3 gap-5">
        <div className="col-span-2 space-y-5">
          <div className="bg-app-surface border border-line rounded-lg">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Needs your attention</h3>
              <div className="flex items-center gap-1">
                {[['mine','Mine and unassigned'],['all','Whole team']].map(([k,l])=>(
                  <button key={k} onClick={()=>setScope(k)}
                    className={`px-2 h-6 rounded text-[11px] font-semibold focus-se
                      ${scope===k?'bg-se-primary text-white':'text-ink-muted hover:bg-app-sunken'}`}>{l}</button>
                ))}
                <button onClick={()=>go('inbox')} className="text-xs font-semibold text-se-primary hover:underline focus-se ml-2">Open inbox</button>
              </div>
            </div>
            <div className="divide-y divide-line">
              {needsAction.map(c=>{
                const w = windowState(c.expires, c.channel);
                return (
                  <button key={c.id} onClick={()=>go('inbox', c.id)}
                    className="w-full px-5 py-3 flex items-center gap-3 hover:bg-app-sunken text-left transition-colors focus-se">
                    <Avatar name={c.name} ch={c.channel}/>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-ink truncate">{c.name}</span>
                        <ScoreChip score={c.score}/>
                        {c.unread>0 && <span className="bg-se-primary text-white text-[10px] font-bold px-1.5 rounded-full">{c.unread}</span>}
                      </div>
                      <p className="text-xs text-ink-muted truncate mt-0.5">{c.last}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <WindowTimer expires={c.expires} channel={c.channel}/>
                      <p className="text-[11px] text-ink-subtle mt-1">{c.suburb}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <FormFunnel convos={list}/>
        </div>

        <div className="space-y-5">
          <div className="bg-app-surface border border-line rounded-lg p-5">
            <h3 className="text-sm font-semibold text-ink mb-3 inline-flex items-center gap-2">
              <Icon d={I.alert} cls="w-4 h-4 text-st-warm"/>Windows closing
            </h3>
            {closing.length===0
              ? <p className="text-xs text-ink-muted">Nothing closing soon.</p>
              : <div className="space-y-2.5">
                  {closing.map(c=>(
                    <button key={c.id} onClick={()=>go('inbox', c.id)}
                      className="w-full flex items-center justify-between gap-2 text-left hover:bg-app-sunken -mx-2 px-2 py-1.5 rounded focus-se">
                      <span className="text-sm font-medium text-ink truncate">{c.name}</span>
                      <WindowTimer expires={c.expires} channel={c.channel}/>
                    </button>
                  ))}
                </div>}
            <p className="text-[11px] text-ink-subtle mt-3 pt-3 border-t border-line">
              After 24 hours you can only send an approved template.
            </p>
          </div>
          <Funnel convos={list}/>
          <div className="bg-app-surface border border-line rounded-lg p-5">
            <h3 className="text-sm font-semibold text-ink mb-3">Team today</h3>
            <div className="space-y-2.5">
              {teamAgents.map((a, idx)=>{
                const aId = a.id || a._id || `ag-${idx}`;
                return (
                  <div key={aId} className="flex items-center gap-2.5">
                    <Avatar name={a.name} size="sm"/>
                    <span className="text-sm text-ink flex-1">{a.name}</span>
                    {a.away
                      ? <Badge>Away</Badge>
                      : <span className="text-xs text-ink-muted font-medium">
                          {buildContacts(convos).filter(c=>c.agent===aId).length} leads
                        </span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Inbox */

export { Dashboard };
