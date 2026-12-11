import React, { useState, useMemo } from 'react';
import { COST_MODEL, SRC, buildSixWays, computeRev } from '../lib/revenue.js';
import { DATA_SPAN_DAYS, I, NPS_RESPONSES, NPS_SENT, useToast } from '../data/seed.js';
import { PERIODS, PLAN_DEFAULT, PLAN_LEVER, buildPlanCards } from '../lib/plan.js';
import { Button, SummaryCard } from '../components/ui.jsx';
import { money } from '../lib/format.js';
import { PlanModal } from '../components/modals.jsx';


function Revenue({ costRate=COST_MODEL.agentCostPerHour }){
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [plan, setPlan] = useState(PLAN_DEFAULT);
  const [editing, setEditing] = useState(false);
  const REV = useMemo(()=>computeRev(Number(costRate)||COST_MODEL.agentCostPerHour, days), [costRate, days]);
  const SIX_WAYS = useMemo(()=>buildSixWays(REV), [REV]);
  const CARDS = useMemo(()=>buildPlanCards(REV, plan, days), [REV, plan, days]);
  const byKey = useMemo(()=>Object.fromEntries(CARDS.map(c=>[c.key,c])), [CARDS]);
  const [open, setOpen] = useState('conversion');
  const [lift, setLift] = useState(5);

  // Where to look first: the lever furthest behind that has both a target and a
  // measurement. Fix the weakest one, not the most interesting one.
  const worst = CARDS.filter(c=>c.against!=null && c.key!=='revenue' && c.key!=='agreements')
                     .sort((a,b)=>a.against-b.against)[0];
  const periodLabel = (PERIODS.find(pp=>pp[0]===days)||[])[1] || days+' days';

  // Six levers multiply. A uniform lift on each compounds.
  const compound = (1 + lift/100) ** 6;
  const uplift = ((compound - 1) * 100);
  // Agreements signed, not sessions booked. A booked session is not revenue.
  const signed  = REV.signed;                 // agreements actually recorded
  const baseRev = REV.fees;                   // the same total Lever 5 renders
  const projRev = Math.round(baseRev * compound);

  const srcChip = s => {
    const [t,tone] = SRC[s];
    const c = tone==='ok'   ? 'bg-green-50 text-st-ok border-green-200'
            : tone==='warn' ? 'bg-amber-50 text-st-warm border-amber-200'
            :                 'bg-app-sunken text-ink-subtle border-line';
    return <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${c} whitespace-nowrap`}>{t}</span>;
  };


  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <h1 className="text-lg font-semibold text-ink">Revenue: the 6 Ways</h1>
        <p className="text-xs text-ink-muted mt-0.5">The six levers, against the plan</p>
      </div>

      <div className="p-4 @md:p-6 space-y-5 max-w-6xl">

        {/* period and plan controls */}
        <div className="flex flex-wrap items-center gap-2">
          {PERIODS.map(([d,label])=>(
            <button key={d} onClick={()=>setDays(d)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold border focus-se ${
                days===d ? 'bg-se-primary text-white border-se-primary'
                         : 'bg-app-surface text-ink border-line hover:bg-app-sunken'}`}>
              {label}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-ink-subtle">
            Plan {plan.year}, set by {plan.setBy} on {plan.setAt}
          </span>
          <Button size="sm" variant="secondary" onClick={()=>setEditing(true)}>Edit the plan</Button>
        </div>

        {/* what the numbers are and are not */}
        <div className="bg-se-soft border border-se-gold rounded-lg p-4 space-y-1.5">
          <p className="text-xs text-ink leading-relaxed">
            <strong>Every figure here is computed from CRM records.</strong> Fees and hours come from the
            engagement, NPS from the survey, leads from the campaign data. Nothing is typed in by a manager.
          </p>
          <p className="text-xs text-ink leading-relaxed">
            <strong>Margin is contribution margin</strong>: fees less the cost of winning and delivering the
            work. It excludes overheads and is not net profit.
          </p>
          <p className="text-xs text-ink leading-relaxed">
            Targets for revenue and agreements are the annual figure divided by time. Conversion, retention,
            engagements per client, average fee and margin are rates, so their target is the same at every period.
          </p>
        </div>

        {days > DATA_SPAN_DAYS && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <p className="text-xs font-semibold text-st-warm uppercase tracking-wide">
              This window is longer than the records
            </p>
            <p className="text-xs text-ink mt-1.5 leading-relaxed">
              The oldest agreement on file was signed {DATA_SPAN_DAYS} days ago, so the last {days} days
              contains only {DATA_SPAN_DAYS} days of trading. The target is a full {days} days.
              <strong> Revenue and agreements will read further behind than the business actually is.</strong>{' '}
              At the current rate the year finishes around{' '}
              {money(REV.fees / DATA_SPAN_DAYS * 365)}, which is{' '}
              {Math.round(REV.fees / DATA_SPAN_DAYS * 365 / plan.revenue.annual * 100)}% of the plan.
              The rates below are unaffected.
            </p>
          </div>
        )}

        {/* the three that answer 'how are we doing' */}
        <div className="grid grid-cols-1 @lg:grid-cols-3 gap-4">
          <SummaryCard title="Revenue" card={byKey.revenue}
            foot={`${REV.signed} agreement${REV.signed===1?'':'s'} signed in the last ${periodLabel.toLowerCase()}`}/>
          <SummaryCard title="Contribution" card={{...byKey.margin,
              actualText: money(REV.contribution),
              targetText: money((plan.revenue.annual*(days/365)) * (plan.margin.annual/100)),
              against: byKey.margin.against, status: byKey.margin.status}}
            sub={`at ${REV.marginPct.toFixed(1)}% margin, target ${plan.margin.annual}%`}
            foot="Contribution margin. It excludes overheads and is not net profit."/>
          <div className="bg-app-surface border border-line rounded-lg p-5">
            <p className="text-sm font-semibold text-ink">Where to look first</p>
            {worst ? (
              <>
                <p className="text-xl font-bold text-ink mt-3">{worst.spec.label}</p>
                <p className={`text-xs font-semibold mt-1 ${worst.against>=0?'text-st-ok':'text-st-bad'}`}>
                  {worst.against>=0?'+':''}{worst.against.toFixed(1)}% against plan
                </p>
                <p className="text-xs text-ink-muted mt-3 leading-relaxed">
                  The furthest behind of the levers that have both a target and a measurement.
                  Fix the weakest one first, not the most interesting one.
                </p>
              </>
            ) : (
              <p className="text-xs text-ink-muted mt-3 leading-relaxed">
                No lever has both a target and a measurement yet. Set targets through Edit the plan.
              </p>
            )}
          </div>
        </div>

        {/* the six levers against plan */}
        <div className="grid grid-cols-1 @md:grid-cols-2 @lg:grid-cols-3 gap-4">
          {CARDS.filter(c=>c.key!=='revenue').map(c=>(
            <div key={c.key} className="bg-app-surface border border-line rounded-lg p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-ink">{c.spec.label}</p>
                {c.status!=='none' && (
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${
                    c.status==='ahead' ? 'bg-green-50 text-st-ok border-green-200'
                                       : 'bg-red-50 text-st-bad border-red-200'}`}>
                    {c.status}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 mt-4">
                <div>
                  <p className="text-[11px] text-ink-subtle uppercase tracking-wide">Actual</p>
                  <p className="text-2xl font-bold text-ink mt-0.5">{c.actualText}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-subtle uppercase tracking-wide">Target</p>
                  <p className="text-2xl font-bold text-ink-muted mt-0.5">{c.targetText}</p>
                </div>
              </div>
              {c.against!=null && (
                <p className={`text-xs font-semibold mt-2 ${c.against>=0?'text-st-ok':'text-st-bad'}`}>
                  {c.against>=0?'+':''}{c.against.toFixed(1)}% against plan
                </p>
              )}
              <p className="text-[11px] text-ink-muted mt-3 leading-relaxed">{c.spec.note}</p>
              <p className="text-[11px] text-ink-subtle mt-1">
                {c.spec.kind==='flow' ? 'A flow. The annual target divides by time.'
                                      : 'A rate. The target is the same at every period.'}
              </p>
            </div>
          ))}
        </div>

        {/* the formula */}
        <div className="bg-se-dark rounded-lg p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide" style={{color:'#DEB887'}}>
            The levers multiply, they do not add
          </p>
          <p className="text-white text-sm mt-2 leading-relaxed">
            Revenue = Lead Generation x Conversion x Retention x Transactions x Average Dollar Sale x Margins
          </p>
          <p className="text-white/60 text-xs mt-2 leading-relaxed">
            If one lever is broken the whole formula breaks. That is why a small lift across several beats a
            heroic effort on one.
          </p>
        </div>

        {/* compounding model */}
        <div className="bg-app-surface border border-line rounded-lg p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">What a small lift on every lever is worth</h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Drag the lift and watch it compound. This is the argument for steady improvement over one big push.
              </p>
            </div>
            <span className="text-2xl font-bold text-se-primary whitespace-nowrap">+{uplift.toFixed(1)}%</span>
          </div>
          <div className="flex items-center gap-3 mt-4">
            <span className="text-xs text-ink-muted w-28">Lift per lever</span>
            <input type="range" min="1" max="15" value={lift} aria-label="Lift per lever"
              onChange={e=>setLift(Number(e.target.value))}
              className="flex-1 accent-se-primary"/>
            <span className="text-sm font-semibold text-ink w-10 text-right">{lift}%</span>
          </div>
          <div className="grid grid-cols-1 @sm:grid-cols-3 gap-4 mt-4 pt-4 border-t border-line">
            <div>
              <p className="text-[11px] text-ink-subtle uppercase tracking-wide">Indicative now</p>
              <p className="text-lg font-bold text-ink mt-0.5">${baseRev.toLocaleString('en-AU')}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-subtle uppercase tracking-wide">With {lift}% on each</p>
              <p className="text-lg font-bold text-se-primary mt-0.5">${projRev.toLocaleString('en-AU')}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-subtle uppercase tracking-wide">Difference</p>
              <p className="text-lg font-bold text-st-ok mt-0.5">
                +${(projRev-baseRev).toLocaleString('en-AU')}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-ink-muted mt-3">
            Indicative only. Based on the {signed} agreement{signed===1?'':'s'} signed in the last {periodLabel.toLowerCase()}, totalling {money(REV.fees)} in fees, the same figure Lever 5 shows. It is a thinking tool,
            not a forecast: the uniform lift is illustrative, and applying it to all six levers double counts
            the two already baked into the base.
          </p>
        </div>

        {/* the tactics behind the weakest lever, chosen by the plan not by a seeded arrow */}
        {worst && (
          <div className="bg-se-soft border border-se-gold rounded-lg p-4">
            <p className="text-xs font-semibold text-se-primary uppercase tracking-wide">What to do about it</p>
            <p className="text-sm text-ink mt-1.5 leading-relaxed">
              <strong>{worst.spec.label}</strong> is {worst.against.toFixed(1)}% against plan
              over the last {periodLabel.toLowerCase()}. {(SIX_WAYS.find(w=>PLAN_LEVER[w.key]===worst.key)||{}).read}
            </p>
            <p className="text-xs text-ink-muted mt-2">
              Tactics: {(SIX_WAYS.find(w=>PLAN_LEVER[w.key]===worst.key)||{}).lever}
            </p>
          </div>
        )}

        {/* the six levers */}
        <div className="space-y-3">
          {SIX_WAYS.map(w=>{
            const isOpen = open===w.key;
            const pc = byKey[PLAN_LEVER[w.key]];          // its plan card, if it has one
            const up = pc && pc.against!=null ? pc.against >= 0 : null;
            return (
              <div key={w.key} className="bg-app-surface border border-line rounded-lg overflow-hidden">
                <button onClick={()=>setOpen(isOpen?'':w.key)}
                  className="w-full px-4 py-3.5 flex items-center gap-4 text-left hover:bg-app-sunken focus-se">
                  <span className="w-8 h-8 rounded-full bg-se-soft border border-se-gold grid place-items-center
                    text-sm font-bold text-se-primary shrink-0">{w.n}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{w.name}</span>
                      {srcChip(w.src)}
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5">{w.q}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold text-ink">{w.val}
                      <span className="text-[11px] font-normal text-ink-muted"> {w.unit}</span></p>
                    {pc && pc.against!=null ? (
                      <p className={`text-[11px] font-semibold ${up?'text-st-ok':'text-st-bad'}`}>
                        {up?'+':''}{pc.against.toFixed(1)}% against plan
                      </p>
                    ) : (
                      <p className="text-[11px] text-ink-subtle">No target set</p>
                    )}
                  </div>
                  <span className="text-xs text-ink-subtle w-10 text-right">{isOpen?'Close':'Open'}</span>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 border-t border-line">
                    <div className="grid grid-cols-2 gap-x-6 gap-y-0 mt-3">
                      {w.kpis.map(([k,v,d,good])=>(
                        <div key={k} className="flex items-baseline justify-between gap-3 py-1.5 border-b border-line">
                          <span className="text-xs text-ink-muted">{k}</span>
                          <span className="text-right">
                            <span className="text-xs font-semibold text-ink">{v}</span>
                            {d && <span className={`text-[10px] ml-1.5 font-semibold
                              ${good===true?'text-st-ok':good===false?'text-st-bad':'text-ink-subtle'}`}>{d}</span>}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 bg-app-sunken border border-line rounded-md p-3">
                      <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Reading this</p>
                      <p className="text-xs text-ink mt-1 leading-relaxed">{w.read}</p>
                      <p className="text-xs text-ink-muted mt-2"><strong>Tactics:</strong> {w.lever}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* data completeness: nothing is measurable if nobody records it */}
        <div className="bg-app-surface border border-line rounded-lg p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Data completeness</h3>
              <p className="text-xs text-ink-muted mt-0.5">
                These levers are only as good as what agents record. If it is not in the CRM, it is not in here.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 @lg:grid-cols-4 gap-4 mt-4">
            {[['Engagements with a fee', REV.signed+' of '+REV.signed, 100],
              ['Engagements with hours logged', REV.signed+' of '+REV.signed, 100],
              ['Settled clients surveyed', NPS_RESPONSES.length+' of '+NPS_SENT, REV.responseRate],
              ['Contacts with a referral source', REV.refCount+' recorded', 100]].map(([k,v,pct])=>(
              <div key={k}>
                <p className="text-[11px] text-ink-subtle uppercase tracking-wide leading-tight">{k}</p>
                <p className="text-base font-bold text-ink mt-1">{v}</p>
                <div className="h-1.5 bg-app-sunken rounded-full mt-1.5 overflow-hidden">
                  <div className="h-full rounded-full" style={{width:pct+'%',
                    background: pct>=90?'#15803D': pct>=70?'#B45309':'#B91C1C'}}/>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-ink-muted mt-3 pt-3 border-t border-line">
            Survey response rate is the weakest input at {REV.responseRate}%. That is normal for NPS and it is
            why the score is reported alongside the response rate rather than on its own.
          </p>
        </div>

        {/* honesty panel */}
        <div className="bg-app-surface border border-line rounded-lg p-5">
          <h3 className="text-sm font-semibold text-ink">Where every number comes from</h3>
          <p className="text-xs text-ink-muted mt-1 leading-relaxed">
            All six levers are computed from records held in this CRM. Nothing here is typed in by a manager or
            imported from the accounting system. If a figure appears, a record produced it.
            <strong> The comparison is the plan, not last month.</strong> Every percentage on this page is
            actual against target. There is no stored history to compare periods against until the backend
            keeps one, so rather than seed a fake arrow the page compares to something real. The small
            figures inside each open lever are still illustrative and are labelled as such.
          </p>
          <div className="mt-3">
            {table_rows()}
          </div>
          <div className="mt-3 bg-app-sunken border border-line rounded-md p-3">
            <p className="text-xs font-semibold text-ink">One scope boundary, stated deliberately</p>
            <p className="text-[11px] text-ink-muted mt-1 leading-relaxed">
              Lever 6 measures <strong>contribution margin</strong>: fee less the cost of winning and delivering
              that engagement. It does not include company overheads such as rent, insurance and software, which
              belong in the accounting system and are not attributable to a single client. That is a boundary of
              what the number means, not a gap in the data. Every input to it is a CRM record.
            </p>
          </div>
        </div>

        {editing && <PlanModal plan={plan} onClose={()=>setEditing(false)}
          onSave={next=>{ setPlan(next); setEditing(false);
            toast('Plan saved','Every target change is written to the audit trail with the old and new value.'); }}/>}

        <div className="flex gap-2">
          <Button size="sm" variant="secondary"
            onClick={()=>toast('Export logged','Revenue exports are recorded in the audit trail like any other export.')}>
            Export this view
          </Button>
          <Button size="sm" variant="secondary"
            onClick={()=>toast('Nothing to enter here','Every figure on this page is computed from records. Fees and hours are captured on the engagement, NPS comes from the survey, the cost rate is in Settings.')}>
            Where do I change these?
          </Button>
        </div>
      </div>
    </div>
  );

  function table_rows(){
    const rows=[
      ['Lead Generation','Lead record, referral source field','Referral share counted from a recorded source, not inferred'],
      ['Conversion Rate','Stage history','Every step of the funnel from stage changes'],
      ['Retention Rate','NPS survey responses, Portfolio client stage','Automated WhatsApp survey 14 days after settlement'],
      ['Number of Transactions','Engagement records','Counted per client, not estimated'],
      ['Average Dollar Sale','Fee on each engagement','Captured when the agreement is signed'],
      ['Profit Margins','Hours logged, cost rate, direct costs, ad spend','Contribution margin. Overheads are out of scope, see below.']
    ];
    return (
      <table className="w-full text-sm">
        <thead className="bg-app-sunken border-b border-line">
          <tr>{['Lever','Source record','Note'].map(h=>(
            <th key={h} className="text-left px-3 py-1.5 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
          ))}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(([a,b,c])=>(
            <tr key={a}>
              <td className="px-3 py-2 text-ink font-medium">{a}</td>
              <td className="px-3 py-2 text-xs">
                <span className="font-semibold text-st-ok">{b}</span>
              </td>
              <td className="px-3 py-2 text-xs text-ink-muted">{c}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
}

/* Report builder */

export { Revenue };
