import { money } from './format.js';

const PLAN_DEFAULT = {
  setBy:'Chandra Vasudevan', setAt:'29 Jul 2026', year:'FY2026-27',
  revenue:      { annual:1000000, kind:'flow', label:'Revenue',              fmt:'money',
                  note:'Fees on signed agreements, less discounts.' },
  agreements:   { annual:61,      kind:'flow', label:'Agreements signed',    fmt:'count',
                  note:'1,000,000 divided by the 16,500 average fee target.' },
  avgFee:       { annual:16500,   kind:'rate', label:'Average dollar sale',  fmt:'money',
                  note:'Base fee is 15,000. The lift comes from premium tier and multi-property.' },
  conversion:   { annual:3.5,     kind:'rate', label:'Conversion',           fmt:'pct',
                  note:'Enquiry through to a signed agreement, not to a booked session. Lead volume is a 30 day snapshot scaled to the window, so this reads low on the Annual tab.' },
  retention:    { annual:60,      kind:'rate', label:'Retention',            fmt:'nps',
                  note:'Net Promoter Score from the survey sent 14 days after settlement.' },
  perClient:    { annual:1.15,    kind:'rate', label:'Engagements per client',fmt:'ratio',
                  note:'Repeat business and portfolio reviews. Moves over years, not quarters.' },
  margin:       { annual:62,      kind:'rate', label:'Profit margin',        fmt:'pct',
                  note:'Contribution margin. Excludes overheads and is not net profit.' }
};

/* A flow target scales with the period. A rate target does not. */


/* A flow target scales with the period. A rate target does not. */
const targetFor = (plan, key, days) => {
  const t = plan[key];
  if(!t || t.annual==null || t.annual==='') return null;
  return t.kind==='flow' ? t.annual * (days/365) : t.annual;
};


const fmtPlan = (v, fmt) =>
  v==null ? 'Not set'
  : fmt==='money' ? money(v)
  : fmt==='pct'   ? Number(v).toFixed(1)+'%'
  : fmt==='ratio' ? Number(v).toFixed(2)
  :                 Math.round(v).toLocaleString('en-AU');

/**
 * Actual against target for every lever.
 *
 * against = (actual - target) / target, as a percentage. A negative number is
 * behind. Margin can be negative in a bad period, so the sign is taken from the
 * difference and not from the actual, which would read backwards.
 */


/**
 * Actual against target for every lever.
 *
 * against = (actual - target) / target, as a percentage. A negative number is
 * behind. Margin can be negative in a bad period, so the sign is taken from the
 * difference and not from the actual, which would read backwards.
 */
const buildPlanCards = (REV, plan, days) => {
  const rows = [
    ['revenue',    REV.fees],
    ['agreements', REV.signed],
    ['avgFee',     REV.avgFee],
    ['conversion', REV.d.leads ? (REV.signed/REV.d.leads*100) : 0],
    ['retention',  REV.nps],
    ['perClient',  Number(REV.perClient)],
    ['margin',     REV.marginPct]
  ];
  return rows.map(([key, actual])=>{
    const target = targetFor(plan, key, days);
    const spec = plan[key];
    const against = (target==null || target===0) ? null : ((actual - target)/Math.abs(target))*100;
    return {
      key, actual, target, spec,
      against,
      status: against==null ? 'none' : against >= 0 ? 'ahead' : 'behind',
      actualText: fmtPlan(actual, spec.fmt),
      targetText: fmtPlan(target, spec.fmt)
    };
  });
};


const PERIODS = [[30,'30 days'],[60,'60 days'],[90,'90 days'],[365,'Annual']];

/* The accordion below uses its own lever keys. This joins them to the plan keys
   so 'what to do about it' can pull the tactics for whichever lever is worst. */

const PLAN_LEVER = { leads:'agreements', conversion:'conversion', retention:'retention',
                     transactions:'perClient', avgsale:'avgFee', margin:'margin' };

export { PLAN_DEFAULT, targetFor, fmtPlan, buildPlanCards, PERIODS, PLAN_LEVER };
