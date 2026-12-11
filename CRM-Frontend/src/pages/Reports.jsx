import React, { useState } from 'react';
import { AGENTS, AGENT_ROWS, PERSONA_ROWS, RANGE_MULT, SOURCE_ROWS, TOTALS, derive, useToast } from '../data/seed.js';
import { Avatar, Badge, BarRow, Button, FormFunnel, Funnel, Kpi } from '../components/ui.jsx';
import { TEAM_MEDIAN_REPLY } from '../lib/revenue.js';


function Reports({ meId='a1' }) {
  const [range, setRange] = useState('30');
  const toast = useToast();
  const mult = RANGE_MULT[range];
  const D = derive(mult);
  const k = n => '$'+(n/1000).toFixed(1);
  const RANGES = [['7','7 days'],['30','30 days'],['90','90 days'],['q','This quarter']];
  const fmt = n => '$'+n.toLocaleString('en-AU');
  const rows = D.rows;   // exactly the rows the KPI cards were derived from
  const adTotals = { spend:D.spend, leads:D.leads, sessions:D.sess };

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-ink">Reports</h1>
          <p className="text-xs text-ink-muted mt-0.5">Compared against the previous period</p>
        </div>
        <div className="flex items-center gap-1 bg-app-sunken rounded-md p-0.5">
          {RANGES.map(([k,l])=>(
            <button key={k} onClick={()=>setRange(k)}
              className={`px-3 h-7 rounded text-xs font-semibold transition-colors focus-se
                ${range===k ? 'bg-app-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="p-6 space-y-5">
        <div className="grid grid-cols-2 @md:grid-cols-3 @xl:grid-cols-6 gap-3 @md:gap-4">
          <Kpi label="New leads" value={String(D.leads)} delta="+18.3%" up/>
          <Kpi label="Qualified" value={String(D.qual)} delta="+11%" up/>
          <Kpi label="Sessions booked" value={String(D.sess)} delta="+6%" up/>
          <Kpi label="To session" value={D.conv.toFixed(1)} suffix="%" delta="-2.1pt" up={false}/>
          <Kpi label="Ad spend" value={k(D.spend)} suffix="K" delta="+9%" up={false}/>
          <Kpi label="Cost per session" value={'$'+D.cps} delta="-$18" up/>
        </div>

        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-5">
          <Funnel mult={mult} label={RANGES.find(r=>r[0]===range)[1].toLowerCase()}/>
          <FormFunnel mult={mult}/>
        </div>

        <div className="grid grid-cols-1 @lg:grid-cols-2 gap-5">
          <div className="bg-app-surface border border-line rounded-lg p-5">
            <h3 className="text-sm font-semibold text-ink mb-4">Leads by source</h3>
            <p className="text-[11px] text-ink-muted mb-3">
              Arrival channel, how they first reached us. This is a different cut from the campaign table below.
            </p>
            <div className="space-y-3">
              {SOURCE_ROWS.map(r=>{
                const n=Math.round(r.n*mult), pct=Math.round(r.n/TOTALS.leads*100);
                return <BarRow key={r.s} label={r.s} value={n} pct={pct} sub={pct+'%'}/>;
              })}
            </div>
          </div>
          <div className="bg-app-surface border border-line rounded-lg p-5">
            <h3 className="text-sm font-semibold text-ink mb-4">Leads by persona</h3>
            <div className="space-y-3">
              {PERSONA_ROWS.map(r=>{
                const n=Math.round(r.n*mult), pct=Math.round(r.n/TOTALS.leads*100);
                return <BarRow key={r.s} label={r.s} value={n} pct={pct} sub={pct+'%'}/>;
              })}
            </div>
          </div>
        </div>

        <div className="bg-app-surface border border-line rounded-lg overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Ad performance</h3>
            <Button size="sm" variant="secondary" onClick={()=>toast('Export logged','Every export records your name, the time, the row count and the filter used. Admin only.')}>Export CSV</Button>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-app-sunken border-b border-line">
              <tr>
                {['Campaign','Channel','Spend','Leads','Cost per lead','Sessions','Cost per session'].map(h=>(
                  <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(r=>{
                const cpl = r.leads ? r.spend/r.leads : 0;
                const cps = r.sessions ? r.spend/r.sessions : 0;
                const good = cps>0 && cps < 200;
                return (
                  <tr key={r.c} className="hover:bg-app-sunken">
                    <td className="px-4 py-2.5 font-medium text-ink">{r.c}</td>
                    <td className="px-4 py-2.5 text-xs text-ink-muted">{r.ch}</td>
                    <td className="px-4 py-2.5 text-ink">{r.spend ? fmt(r.spend) : 'No spend'}</td>
                    <td className="px-4 py-2.5 text-ink">{r.leads}</td>
                    <td className="px-4 py-2.5 text-ink-muted">{cpl ? fmt(Math.round(cpl)) : 'n/a'}</td>
                    <td className="px-4 py-2.5 text-ink">{r.sessions}</td>
                    <td className={`px-4 py-2.5 font-semibold ${cps===0?'text-ink-muted':good?'text-st-ok':'text-st-warm'}`}>
                      {cps ? fmt(Math.round(cps)) : 'n/a'}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-app-sunken font-semibold">
                <td className="px-4 py-2.5 text-ink">Total</td>
                <td className="px-4 py-2.5"></td>
                <td className="px-4 py-2.5 text-ink">{fmt(adTotals.spend)}</td>
                <td className="px-4 py-2.5 text-ink">{adTotals.leads}</td>
                <td className="px-4 py-2.5 text-ink">{fmt(Math.round(adTotals.spend/adTotals.leads))}</td>
                <td className="px-4 py-2.5 text-ink">{adTotals.sessions}</td>
                <td className="px-4 py-2.5 text-ink">{fmt(Math.round(adTotals.spend/adTotals.sessions))}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="bg-app-surface border border-line rounded-lg">
          <div className="px-5 py-3.5 border-b border-line">
            <h3 className="text-sm font-semibold text-ink">Agent performance</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Everyone can see everyone. Four agents, transparency beats hiding it.
              Median first reply across the team is {TEAM_MEDIAN_REPLY}m, the median of the four figures below.
            </p>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-app-sunken border-b border-line">
              <tr>
                {['Agent','Leads assigned','Median first reply','Sessions booked','Conversion'].map(h=>(
                  <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {AGENT_ROWS.map(r0=>{
                const r={...r0, leads:Math.round(r0.leads*mult), sessions:Math.round(r0.sessions*mult)};
                r.conv = Math.round(r.sessions/r.leads*100);
                const ag = AGENTS.find(a=>a.id===r.a || a._id===r.a) || { name: 'Agent', away: false };
                const me = r.a===meId;
                return (
                  <tr key={r.a} className={me?'bg-se-soft':'hover:bg-app-sunken'}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Avatar name={ag.name} size="sm"/>
                        <span className="font-medium text-ink">{ag.name}</span>
                        {me && <Badge tone="brand">You</Badge>}
                        {ag.away && <Badge>Away</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-ink">{r.leads}</td>
                    <td className="px-4 py-2.5 text-ink">{r.median}</td>
                    <td className="px-4 py-2.5 text-ink">{r.sessions}</td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{r.conv}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* Form Admin */

export { Reports };
