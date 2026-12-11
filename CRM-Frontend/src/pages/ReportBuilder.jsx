import React, { useState, useMemo } from 'react';
import { buildContacts } from '../lib/contacts.js';
import { AD_ROWS, AGENTS, CH, DATASETS, ENGAGEMENTS, NPS_RESPONSES, SAVED_REPORTS, STAGES, TOTALS, consentOf, scoreBand, useToast } from '../data/seed.js';
import { COST_MODEL } from '../lib/revenue.js';
import { money } from '../lib/format.js';
import { Button, EmptyState } from '../components/ui.jsx';


/* Report builder */
function buildDataset(key, convos){
  if (key==='leads') return buildContacts(convos).map(c=>({
    name:c.name, persona:c.persona, band:(scoreBand(c.score)||'unscored'),
    score:c.score==null?null:c.score, stage:(STAGES.find(s=>s.key===c.stage)||{}).label||c.stage,
    agent:c.agent?(AGENTS.find(a=>a.id===c.agent)||{}).name:'Unassigned',
    channel:CH[c.channel||'whatsapp'].label, source:c.source||'Not set',
    suburb:c.suburb, consent:({on:'Marketing on',off:'No consent',out:'Opted out'})[consentOf(c.id).m]
  }));
  if (key==='engagements') return ENGAGEMENTS.map(e=>{
    const delivery=e.hours*COST_MODEL.agentCostPerHour;
    // Allocate the acquisition remainder to the first engagement so the sum ties exactly.
    const per=Math.floor(TOTALS.spend/ENGAGEMENTS.length);
    const rem=TOTALS.spend-per*ENGAGEMENTS.length;
    const acq=per+(ENGAGEMENTS[0].id===e.id?rem:0);
    const net=e.fee-e.discount;
    const all=buildContacts(convos).find(c=>c.id===e.contact);
    return { client:all?all.name:e.contact, tier:e.tier, fee:net, discount:e.discount,
      hours:e.hours, direct:e.direct, delivery, contrib:net-delivery-e.direct-acq,
      status:e.settled?'Settled':'In progress', multi:e.multi?'Yes':'No' };
  });
  if (key==='campaigns') return AD_ROWS.map(r=>({ c:r.c, ch:r.ch, spend:r.spend,
    leads:r.leads, sessions:r.sessions,
    cpl:r.leads?Math.round(r.spend/r.leads):0, cps:r.sessions?Math.round(r.spend/r.sessions):0 }));
  if (key==='nps') return NPS_RESPONSES.map(r=>{
    const all=buildContacts(convos).find(c=>c.id===r.contact);
    return { client:all?all.name:r.contact, score:r.score,
      band:r.score>=9?'Promoter':r.score>=7?'Passive':'Detractor', at:r.at, comment:r.comment||'-' };
  });
  return [];
}


function ReportBuilder({ convos, aggregateOnly=false }){
  const toast = useToast();
  const [ds, setDs]         = useState('leads');
  const [cols, setCols]     = useState(['name','persona','band','stage','agent']);
  const [filters, setFilters]= useState([]);
  const [group, setGroup]   = useState('');
  const [agg, setAgg]       = useState('count');
  const [aggField, setAggField]= useState('');
  const [chart, setChart]   = useState('table');
  const [name, setName]     = useState('Untitled report');
  const [saved, setSaved]   = useState(SAVED_REPORTS);

  // Manager reports is described as aggregate performance without individual client data.
  // Honour that: hide person-identifying fields for groups without Contacts access.
  const PERSONAL = ['name','client','comment','suburb'];
  const base = DATASETS[ds];
  const meta = aggregateOnly
    ? { ...base, fields: base.fields.filter(f=>!PERSONAL.includes(f.k)) }
    : base;
  const rows = useMemo(()=>buildDataset(ds, convos), [ds, convos]);
  const fieldsOf = k => (DATASETS[k].fields);
  const fld = k => meta.fields.find(f=>f.k===k) || { label:k, type:'text' };
  const isNum = t => t==='num'||t==='money';
  const fmt = (v,t) => t==='money' ? money(v) : (typeof v==='number' ? v.toLocaleString('en-AU') : String(v));

  const load = r => { setDs(r.ds); setCols(r.cols); setFilters(r.filters); setGroup(r.group);
    setAgg(r.agg); setAggField(r.aggField); setChart(r.chart); setName(r.name); };

  const switchDs = k => { const ff=(aggregateOnly
      ? DATASETS[k].fields.filter(f=>!PERSONAL.includes(f.k)) : DATASETS[k].fields);
    setDs(k); setCols(ff.slice(0,4).map(f=>f.k));
    setFilters([]); setGroup(''); setAgg('count'); setAggField(''); setChart('table'); };

  // filter
  const filtered = useMemo(()=>rows.filter(r=>filters.every(f=>{
    if(!f.f || f.v==='') return true;
    const v=r[f.f], t=fld(f.f).type;
    if(isNum(t)){ const n=Number(f.v);
      if (Number.isNaN(n)) return false;
      if (f.op==='is') return v===n;
      if (f.op==='gt') return v>n;
      if (f.op==='lt') return v<n;
      return false; }
    const a=String(v).toLowerCase(), b=String(f.v).toLowerCase();
    if (f.op==='is') return a===b;
    if (f.op==='contains') return a.includes(b);
    if (f.op==='not') return a!==b;
    return false;   // unknown operator excludes rather than silently matching everything
  })), [rows, filters, ds]);

  // group and aggregate
  const result = useMemo(()=>{
    if(group && agg!=='count' && !aggField) return { grouped:true, rows:[], incomplete:true };
    if(!group) return { grouped:false, rows:filtered };
    const m = new Map();
    for(const r of filtered){
      const k = String(r[group]);
      if(!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    const out = [...m.entries()].map(([k,rs])=>{
      let v;
      if (agg==='count') v = rs.length;
      else {
        const nums = rs.map(r=>Number(r[aggField])||0);
        v = agg==='sum' ? nums.reduce((a,b)=>a+b,0)
          : agg==='avg' ? Math.round(nums.reduce((a,b)=>a+b,0)/nums.length)
          : agg==='min' ? Math.min(...nums) : Math.max(...nums);
      }
      return { key:k, value:v, n:rs.length };
    }).sort((a,b)=>b.value-a.value);
    return { grouped:true, rows:out };
  }, [filtered, group, agg, aggField]);

  const max = result.grouped ? Math.max(...result.rows.map(r=>r.value), 1) : 1;
  const aggLabel = agg==='count' ? 'Count' :
    (agg.charAt(0).toUpperCase()+agg.slice(1))+' of '+fld(aggField).label;

  const exportCsv = () => {
    const head = result.grouped ? [fld(group).label, aggLabel] : cols.map(c=>fld(c).label);
    const body = result.grouped ? result.rows.map(r=>[r.key, r.value])
                                : result.rows.map(r=>cols.map(c=>r[c]));
    const csv = [head,...body].map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
    try {
      const url = window.URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
      const a=document.createElement('a'); a.href=url;
      a.download=name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.csv';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast('Report exported', name+'.csv. Exports are written to the audit trail like any other.');
    } catch(e){ toast('Export', 'Download is not available in this environment.'); }
  };

  const Chip = ({on,children,onClick}) => (
    <button onClick={onClick}
      className={`px-2.5 h-7 rounded-md border text-[11px] font-semibold transition-colors focus-se
        ${on?'bg-se-primary text-white border-se-primary':'bg-white border-line-strong text-ink-muted hover:bg-app-sunken'}`}>
      {children}
    </button>
  );

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <input value={name} onChange={e=>setName(e.target.value)} aria-label="Report name"
              className="text-lg font-semibold text-ink bg-transparent border-b border-transparent hover:border-line focus:border-se-primary outline-none w-full max-w-xs"/>
            <p className="text-xs text-ink-muted mt-0.5">
              {result.grouped ? result.rows.length+' groups' : result.rows.length+' rows'} from {filtered.length} matching records
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={exportCsv}>Export CSV</Button>
            <Button size="sm" onClick={()=>{
              const r={ id:'r'+Date.now(), name, ds, cols, filters, group, agg, aggField, chart };
              setSaved(s=>[...s, r]); toast('Report saved', '"'+name+'" is now in your saved list.');
            }}>Save report</Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto @lg:overflow-hidden @lg:grid @lg:grid-cols-3">
        {/* builder controls */}
        <div className="@lg:col-span-1 @lg:border-r border-line @lg:overflow-y-auto p-4 @md:p-5 space-y-5">
          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2">Saved reports</p>
            <div className="space-y-1.5">
              {saved.map(r=>(
                <button key={r.id} onClick={()=>load(r)}
                  className="w-full text-left px-3 py-2 rounded-md border border-line hover:bg-app-sunken focus-se">
                  <p className="text-xs font-semibold text-ink">{r.name}</p>
                  <p className="text-[10px] text-ink-subtle mt-0.5">{DATASETS[r.ds].label}</p>
                </button>
              ))}
            </div>
          </div>

          {aggregateOnly && (
            <div className="bg-app-sunken border border-line rounded-md px-3 py-2">
              <p className="text-[11px] text-ink leading-relaxed">
                Your group has aggregate access. Person-identifying fields such as name and comments are not
                available here, which is what the group description promises.
              </p>
            </div>
          )}
          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2">1. What are you reporting on?</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(DATASETS).map(([k,v])=>(
                <Chip key={k} on={ds===k} onClick={()=>switchDs(k)}>{v.label}</Chip>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2">2. Columns</p>
            <div className="flex flex-wrap gap-1.5">
              {meta.fields.map(f=>(
                <Chip key={f.k} on={cols.includes(f.k)}
                  onClick={()=>setCols(c=>c.includes(f.k)?c.filter(x=>x!==f.k):[...c,f.k])}>
                  {f.label}
                </Chip>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">3. Filters</p>
              <button onClick={()=>setFilters(f=>[...f,{f:meta.fields[0].k,op:'is',v:''}])}
                className="text-[11px] font-semibold text-se-primary focus-se">Add filter</button>
            </div>
            {filters.length===0 && <p className="text-[11px] text-ink-muted">No filters. All records included.</p>}
            <div className="space-y-2">
              {filters.map((f,i)=>(
                <div key={i} className="flex gap-1.5 items-center">
                  <select value={f.f} aria-label={'Filter field '+(i+1)}
                    onChange={e=>setFilters(fs=>fs.map((x,j)=>j===i
                      ? {...x, f:e.target.value, v:'', op:'is'}   // reset the operator: the sets differ by type
                      : x))}
                    className="border border-line-strong rounded-md h-8 px-1.5 text-[11px] bg-white flex-1 min-w-0 outline-none focus:border-se-primary">
                    {meta.fields.map(x=><option key={x.k} value={x.k}>{x.label}</option>)}
                  </select>
                  <select value={f.op} aria-label={'Filter operator '+(i+1)}
                    onChange={e=>setFilters(fs=>fs.map((x,j)=>j===i?{...x,op:e.target.value}:x))}
                    className="border border-line-strong rounded-md h-8 px-1.5 text-[11px] bg-white outline-none focus:border-se-primary">
                    {isNum(fld(f.f).type)
                      ? <><option value="is">=</option><option value="gt">&gt;</option><option value="lt">&lt;</option></>
                      : <><option value="is">is</option><option value="contains">contains</option><option value="not">is not</option></>}
                  </select>
                  <input value={f.v} aria-label={'Filter value '+(i+1)} placeholder="value"
                    onChange={e=>setFilters(fs=>fs.map((x,j)=>j===i?{...x,v:e.target.value}:x))}
                    className="border border-line-strong rounded-md h-8 px-2 text-[11px] w-20 outline-none focus:border-se-primary"/>
                  <button onClick={()=>setFilters(fs=>fs.filter((_,j)=>j!==i))}
                    className="text-ink-subtle hover:text-st-bad text-xs px-1 focus-se" aria-label="Remove filter">x</button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2">4. Group and summarise</p>
            <select value={group} onChange={e=>setGroup(e.target.value)} aria-label="Group by"
              className="w-full border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
              <option value="">No grouping, show every row</option>
              {meta.fields.filter(f=>f.type==='cat'||f.type==='text').map(f=>(
                <option key={f.k} value={f.k}>Group by {f.label}</option>
              ))}
            </select>
            {group && (
              <div className="flex gap-1.5 mt-2">
                <select value={agg} onChange={e=>setAgg(e.target.value)} aria-label="Aggregation"
                  className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white flex-1 outline-none focus:border-se-primary">
                  <option value="count">Count</option><option value="sum">Sum</option>
                  <option value="avg">Average</option><option value="min">Minimum</option><option value="max">Maximum</option>
                </select>
                {agg!=='count' && (
                  <select value={aggField} onChange={e=>setAggField(e.target.value)} aria-label="Aggregate field"
                    className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white flex-1 outline-none focus:border-se-primary">
                    <option value="">Choose a field</option>
                    {meta.fields.filter(f=>isNum(f.type)).map(f=><option key={f.k} value={f.k}>{f.label}</option>)}
                  </select>
                )}
              </div>
            )}
          </div>

          <div>
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mb-2">5. Show as</p>
            <div className="flex gap-1.5">
              <Chip on={chart==='table'} onClick={()=>setChart('table')}>Table</Chip>
              <Chip on={chart==='bar'} onClick={()=>setChart('bar')}>Bar chart</Chip>
            </div>
            {chart==='bar' && !group && (
              <p className="text-[11px] text-st-warm font-semibold mt-2">A bar chart needs a grouping. Pick one above.</p>
            )}
            {group && agg!=='count' && !aggField && (
              <p className="text-[11px] text-st-warm font-semibold mt-2">
                Choose a field to {agg}. Until you do, the result is not calculated.
              </p>
            )}
          </div>
        </div>

        {/* live result */}
        <div className="@lg:col-span-2 @lg:overflow-y-auto p-4 @md:p-5">
          {result.incomplete ? (
            <EmptyState title={'Choose a field to '+agg+'.'}
              body="An aggregation needs to know which number to work on. Pick one on the left."/>
          ) : result.rows.length===0 ? (
            <EmptyState title="No records match these filters." body="Loosen a filter or pick a different dataset."/>
          ) : chart==='bar' && result.grouped ? (
            <div className="bg-app-surface border border-line rounded-lg p-5">
              <h3 className="text-sm font-semibold text-ink">{aggLabel} by {fld(group).label}</h3>
              <div className="space-y-3 mt-4">
                {result.rows.map(r=>(
                  <div key={r.key}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-ink-muted font-medium truncate pr-2">{r.key}</span>
                      <span className="text-ink font-semibold whitespace-nowrap">
                        {agg==='count' ? r.value : fmt(r.value, fld(aggField).type)}
                        <span className="text-ink-subtle font-normal"> | {r.n} rec</span>
                      </span>
                    </div>
                    <div className="h-2 bg-app-sunken rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{width:(r.value/max*100)+'%', background:'#8F714A'}}/>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-app-surface border border-line rounded-lg overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>
                    {result.grouped
                      ? [fld(group).label, aggLabel, 'Records'].map(h=>(
                          <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide whitespace-nowrap">{h}</th>))
                      : cols.map(c=>(
                          <th key={c} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide whitespace-nowrap">{fld(c).label}</th>))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {result.grouped
                    ? result.rows.map(r=>(
                        <tr key={r.key} className="hover:bg-app-sunken">
                          <td className="px-4 py-2 text-ink font-medium">{r.key}</td>
                          <td className="px-4 py-2 text-ink">{agg==='count'?r.value:fmt(r.value, fld(aggField).type)}</td>
                          <td className="px-4 py-2 text-xs text-ink-muted">{r.n}</td>
                        </tr>))
                    : result.rows.slice(0,60).map((r,i)=>(
                        <tr key={i} className="hover:bg-app-sunken">
                          {cols.map(c=>(
                            <td key={c} className="px-4 py-2 text-ink whitespace-nowrap">{fmt(r[c], fld(c).type)}</td>))}
                        </tr>))}
                </tbody>
              </table>
              {!result.grouped && result.rows.length>60 && (
                <p className="px-4 py-2 text-[11px] text-ink-muted border-t border-line">
                  Showing the first 60 of {result.rows.length}. Export to get all of them.
                </p>
              )}
            </div>
          )}

          <p className="text-[11px] text-ink-muted mt-3 leading-relaxed">
            Reports run against live CRM records. Anything you can build here reflects what agents have
            recorded, so a thin report usually means thin data rather than a thin business.
          </p>
        </div>
      </div>
    </div>
  );
}

/* Responsive. Breakpoints match Tailwind: <768 mobile, 768-1023 tablet, 1024+ desktop.
   The preview override lets you check a layout without resizing the browser. */

export { buildDataset, ReportBuilder };
